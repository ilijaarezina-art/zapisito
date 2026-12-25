import type { Slika } from './spajanje';
import type { LokalniPodsetnik } from './storage';

/** Čista pravila nad beleškama, bez pristupa memoriji telefona. */

export interface Brisanje { uuid: string; vlasnik_id: number; /** Verzija koja se briše: novija sa drugog uređaja ostaje. */ verzija?: number; }

/** Koga gledamo: prijavljeni korisnik, a posle odjave poslednji prijavljeni na ovom telefonu. */
export function vidljiveBeleske(sve: LokalniPodsetnik[], korisnikId: number | null): LokalniPodsetnik[] {
  return sve.filter(b => b.vlasnik_id == null || b.vlasnik_id === korisnikId);
}

/** Bez pretplate se šalju samo izmene beležaka koje su već na serveru, i lista koja se deli. */
export function zaSlanje(sve: LokalniPodsetnik[], korisnikId: number, pretplata: boolean): LokalniPodsetnik[] {
  return sve.filter(b => b.vlasnik_id === korisnikId && !b.is_synced && (pretplata || !!b.server_id || !!b.meta?.deljena));
}

/** Kopija zajedničke liste koja više nema veze sa njom. */
export const kaoSvoja = (b: LokalniPodsetnik, uuid: string): LokalniPodsetnik => ({
  ...b, uuid_lokalni: uuid, server_id: undefined, verzija: undefined, osnova: undefined, deljeno: undefined, is_synced: false,
  meta: { ...b.meta, deljena: false }
});

export interface OdgovorSync {
  snimljeni_uuid?: { uuid_lokalni: string; server_id: number; verzija?: number }[];
  server_podsetnici?: LokalniPodsetnik[];
  /** Trajno obrisane na bilo kom uređaju. */
  obrisane?: string[];
}
export interface Ishod { upisi: LokalniPodsetnik[]; obrisi: string[]; spojeno: number; kopija: number; }

/** Pravila spajanja se prosleđuju, da ovaj fajl ostane bez zavisnosti. */
export interface Spajanje {
  slika(b: LokalniPodsetnik): Slika;
  isto(a: Slika, b: Slika): boolean;
  spoji(osnova: Slika, moja: Slika, njihova: Slika): { spojena: Slika; sukob: boolean };
}

/**
 * Šta posle odgovora servera treba upisati i obrisati na ovom uređaju.
 * `poslato` čuva svaku belešku kakva je poslata: ako ju je korisnik menjao dok je slanje
 * trajalo, ostaje neposlata, a poslato stanje postaje osnova za sledeće poređenje.
 * Otvorene beleške se ne diraju, jer ekran drži svoju kopiju; na red dolaze kad se zatvore.
 */
export function primeniOdgovor(
  trenutne: LokalniPodsetnik[], odgovor: OdgovorSync, poslato: Map<string, LokalniPodsetnik>, brisanja: Brisanje[],
  korisnikId: number, { slika, isto, spoji }: Spajanje, otvorene: Set<string>, noviUuid: () => string
): Ishod {
  const mapa = new Map(trenutne.map(b => [b.uuid_lokalni, b]));
  const izmenjene = new Map<string, LokalniPodsetnik>();
  const obrisi: string[] = [];
  let spojeno = 0, kopija = 0;
  const upisi = (b: LokalniPodsetnik) => { mapa.set(b.uuid_lokalni, b); izmenjene.set(b.uuid_lokalni, b); };
  const tudja = (b?: LokalniPodsetnik) => !!b && b.vlasnik_id != null && b.vlasnik_id !== korisnikId;
  const cista = { osnova: undefined, izKopije: undefined, is_synced: true };

  for (const s of odgovor.snimljeni_uuid || []) {
    const b = mapa.get(s.uuid_lokalni), p = poslato.get(s.uuid_lokalni);
    if (!b || !p || tudja(b)) continue;
    const zajedno = { ...b, server_id: s.server_id, verzija: s.verzija, izKopije: undefined };
    upisi(p.izmenjeno === b.izmenjeno ? { ...zajedno, ...cista } : { ...zajedno, is_synced: false, osnova: slika(p) });
  }

  const cekaBrisanje = new Set(brisanja.map(b => b.uuid));
  for (const s of odgovor.server_podsetnici || []) {
    if (cekaBrisanje.has(s.uuid_lokalni)) continue;
    const b = mapa.get(s.uuid_lokalni);
    if (tudja(b)) continue;
    if (!b) { upisi({ ...s, vlasnik_id: korisnikId, ...cista }); continue; }
    if (b.server_id && b.verzija === s.verzija && (s.verzija !== undefined || !b.is_synced)) {
      // Sadržaj je isti, ali se možda neko pridružio listi ili izašao iz nje
      if (JSON.stringify(b.deljeno || null) !== JSON.stringify(s.deljeno || null)) upisi({ ...b, deljeno: s.deljeno });
      continue;
    }
    if (otvorene.has(b.uuid_lokalni)) continue;
    // Beleška vraćena iz kopije ne prepisuje ono što je na serveru
    if (b.is_synced || b.izKopije || isto(slika(b), slika(s))) { upisi({ ...b, ...s, vlasnik_id: korisnikId, ...cista }); continue; }

    // Potvrda prvog slanja se izgubila: na serveru je naše ranije stanje, a ovde novije
    if (!b.osnova && !b.server_id && s.verzija === 1) {
      upisi({ ...b, server_id: s.server_id, verzija: 1, osnova: slika(s) });
      spojeno++;
      continue;
    }
    const r = b.osnova ? spoji(b.osnova, slika(b), slika(s)) : { spojena: slika(s), sukob: true };
    const sada = new Date().toISOString();
    const reseno = isto(r.spojena, slika(s));
    upisi({
      ...b, ...r.spojena, deljeno: s.deljeno, server_id: s.server_id, verzija: s.verzija, izmenjeno: sada, izKopije: undefined,
      is_synced: reseno, osnova: reseno ? undefined : slika(s)
    });
    spojeno++;
    if (r.sukob) {
      kopija++;
      upisi({
        ...b, uuid_lokalni: noviUuid(), naslov: `${(b.naslov || '').trim() || 'Beleška'} (druga verzija)`,
        // Podsetnik ostaje samo na jednoj, da ne bi zvonio dvaput
        meta: { ...b.meta, podsetnik: null, zakacena: false, deljena: false },
        deljeno: undefined,
        server_id: undefined, verzija: undefined, osnova: undefined, is_synced: false, izmenjeno: sada
      });
    }
  }

  for (const uuid of odgovor.obrisane || []) {
    const b = mapa.get(uuid);
    if (!b || tudja(b) || otvorene.has(uuid)) continue;
    if (b.is_synced || b.meta?.obrisana) { obrisi.push(uuid); izmenjene.delete(uuid); }
    // Tuđa lista više nije dostupna, a ovde je dopunjena: ostaje kao sopstvena beleška, sa svojom oznakom
    else if (b.deljeno?.uloga === 'clan') { obrisi.push(uuid); izmenjene.delete(uuid); upisi(kaoSvoja(b, noviUuid())); }
    // Menjana je ovde pre nego što je stigla vest o brisanju: ostaje, kao nova
    else if (b.server_id) upisi({ ...b, server_id: undefined, verzija: undefined, osnova: undefined });
  }
  return { upisi: [...izmenjene.values()], obrisi, spojeno, kopija };
}
