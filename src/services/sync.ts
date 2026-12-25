import { podesavanja, promeniPodesavanja } from './podesavanja';
import { imaNeposlatih, procitajPravila } from './pretplata';
import { StorageService } from './storage';

export const DEFAULT_API_URL = 'https://bookmymusic.rs/zapisito/api.php';

export interface RezultatSinhronizacije {
  uspeh: boolean;
  poruka: string;
  /** Token je istekao ili je iz stare verzije: korisnik treba ponovo da se prijavi. */
  potrebnaPrijava?: boolean;
  /** Koliko beležaka je ostalo u dve verzije, jer je isto mesto menjano na dva uređaja. */
  kopija?: number;
}

let naObrisanNalog: ((token: string) => Promise<void>) | null = null;

async function posalji(akcija: string, token: string, telo: object, signal?: AbortSignal) {
  const r = await fetch(`${DEFAULT_API_URL}?action=${akcija}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(telo),
    signal
  });
  // Nalog je obrisan sa drugog mesta, na primer na zahtev poslat mejlom
  if (r.status === 410) await naObrisanNalog?.(token);
  return r;
}

let osvezeno = 0;
let probeOsvezene = 0;
let probeUToku: Promise<IshodProba> | null = null;
/** `prijava`: token više ne važi. `mreza`: server nije odgovorio. */
export type IshodProba = 'ok' | 'prijava' | 'mreza';
let uToku: Promise<RezultatSinhronizacije> | null = null;

export const SyncService = {
  /** Poziva se kad server javi da nalog više ne postoji. */
  pratiBrisanjeNaloga(f: (token: string) => Promise<void>) { naObrisanNalog = f; },

  /** Podešavanja koja važe za sve korisnike. Radi i bez naloga; bez interneta ostaje poslednje poznato. */
  async osveziPodesavanja(odmah = false): Promise<void> {
    if (!odmah && Date.now() - osvezeno < 5 * 60000) return;
    osvezeno = Date.now();
    try {
      const r = await fetch(`${DEFAULT_API_URL}?action=podesavanja`);
      const probe = procitajPravila((await r.json())?.podesavanja?.probe, podesavanja().probe);
      if (r.ok && JSON.stringify(probe) !== JSON.stringify(podesavanja().probe)) promeniPodesavanja({ probe });
    } catch (e) { osvezeno = 0; }
  },

  /** Šalje potrošene probe i preuzima stanje naloga. Bez `odmah` ide samo kad ima šta da pošalje ili kad je prošlo 5 minuta. */
  uskladiProbe(odmah = true): Promise<IshodProba> {
    if (!probeUToku) probeUToku = uskladiProbe(odmah).finally(() => { probeUToku = null; });
    return probeUToku;
  },

  /** Ako sinhronizacija već traje, vraća nju umesto da pokrene drugu. */
  izvrsiSinhronizaciju(): Promise<RezultatSinhronizacije> {
    if (!uToku) uToku = sinhronizuj().finally(() => { uToku = null; });
    return uToku;
  },

  async pozovi(akcija: string, token: string, telo: object): Promise<{ ok: boolean; poruka: string; podaci?: any }> {
    try {
      const r = await posalji(akcija, token, telo);
      const d = await r.json().catch(() => ({}));
      return { ok: r.ok, poruka: d.message || (r.ok ? '' : 'Server nije prihvatio zahtev.'), podaci: d };
    } catch (e) {
      return { ok: false, poruka: 'Nema veze sa serverom. Pokušajte ponovo.' };
    }
  },

  async odjaviSaServera(token: string): Promise<void> {
    try { await posalji('logout', token, {}); } catch (e) { /* bez interneta: token sam ističe */ }
  }
};

async function uskladiProbe(odmah: boolean, krug = 1): Promise<IshodProba> {
  const [korisnik, stanje] = await Promise.all([StorageService.getKorisnik(), StorageService.getProbe()]);
  if (!korisnik?.token || !stanje) return 'prijava';
  if (!odmah && stanje.uskladjeno && !imaNeposlatih(stanje) && Date.now() - probeOsvezene < 5 * 60000) return 'ok';
  const prekid = new AbortController();
  const t = setTimeout(() => prekid.abort(), 8000);
  try {
    const r = await posalji('probe', korisnik.token, { nove: stanje.neposlato }, prekid.signal);
    if (r.status === 401) return 'prijava';
    const d = await r.json();
    if (!r.ok || !d?.probe) return 'mreza';
    await StorageService.primeniProbe(korisnik.id, d.probe, stanje.neposlato);
    probeOsvezene = Date.now();
  } catch (e) {
    return 'mreza';
  } finally {
    clearTimeout(t);
  }
  // Dok je odgovor putovao možda je potrošena još neka
  const sada = await StorageService.getProbe();
  return sada && imaNeposlatih(sada) && krug < 3 ? uskladiProbe(true, krug + 1) : 'ok';
}

/** Podaci firme idu na server po istom pravilu kao beleške. Ako server za njih još ne zna, ostaju na uređaju. */
async function uskladiFirmu(korisnikId: number, token: string, naServeru: unknown) {
  if (typeof naServeru !== 'number') return;
  const moja = await StorageService.getSacuvanaFirma(korisnikId);
  const saljem = !!moja && !moja.poslato && (naServeru > 0 || (await StorageService.cuvaNaServeru()));
  if (!saljem && (!naServeru || naServeru === moja?.izmenjeno)) return;
  const r = await posalji('firma', token, saljem ? { podaci: moja!.podaci, izmenjeno: moja!.izmenjeno } : {});
  const d = await r.json().catch(() => null);
  if (r.ok && d?.firma?.podaci) await StorageService.primeniFirmu(korisnikId, d.firma, moja?.izmenjeno || 0);
}

async function sinhronizuj(krug = 1, ranijihKopija = 0): Promise<RezultatSinhronizacije> {
  try {
    const korisnik = await StorageService.getKorisnik();
    if (!korisnik?.token) {
      return { uspeh: false, poruka: 'Beleške su sačuvane na ovom uređaju. Za rezervnu kopiju se prijavite.' };
    }

    SyncService.uskladiProbe(false);
    const cuvao = await StorageService.cuvaNaServeru();
    const potvrdjena = [];
    for (const b of await StorageService.getBrisanja(korisnik.id)) {
      const r = await posalji('delete_podsetnik', korisnik.token, { uuid_lokalni: b.uuid, verzija: b.verzija });
      if (!r.ok) break;
      const d = await r.json().catch(() => ({}));
      // Na drugom uređaju je u međuvremenu menjana: ostaje i vraća se ovamo
      if (d.zadrzano) await StorageService.potvrdiBrisanje(b.uuid);
      else potvrdjena.push(b);
    }

    const unosi = await StorageService.getZaSlanje(korisnik.id);
    const poslato = new Map(unosi.map(b => [b.uuid_lokalni, b]));
    const odgovor = await posalji('sync', korisnik.token, {
      verzija_api: 3,
      lokalni_unosi: unosi.map(({ osnova, izKopije, izmenjeno, ...b }) => b)
    });
    const podaci = await odgovor.json().catch(() => ({}));
    if (!odgovor.ok) {
      return {
        uspeh: false,
        poruka: podaci.message || 'Greška u komunikaciji sa serverom.',
        potrebnaPrijava: odgovor.status === 401
      };
    }

    // Korisnik se možda odjavio ili promenio nalog dok je odgovor putovao
    const i_dalje = await StorageService.getKorisnik();
    if (i_dalje?.id !== korisnik.id) return { uspeh: false, poruka: 'Nalog je promenjen.' };

    const ishod = await StorageService.primeniSinhronizaciju(podaci, poslato, potvrdjena, korisnik.id);
    for (const b of potvrdjena) await StorageService.potvrdiBrisanje(b.uuid);

    if (podaci.licenca) {
      await StorageService.sacuvajLicencu({
        token_active: podaci.licenca.token_active,
        token_expires_at: podaci.licenca.token_expires_at,
        besplatni_unosi_iskorisceno: podaci.licenca.besplatni_unosi_iskorisceno,
        poslednja_sinhronizacija: podaci.licenca.server_vreme || new Date().toISOString()
      });
    }
    if (!podaci.potrebna_prijava) await uskladiFirmu(korisnik.id, korisnik.token, podaci.firma_izmenjeno).catch(() => {});
    if (podaci.potrebna_prijava) {
      return { uspeh: false, poruka: 'Prijavite se ponovo da bi se beleške čuvale na serveru.', potrebnaPrijava: true };
    }
    const cuva = await StorageService.cuvaNaServeru();
    // Pretplata je upravo aktivirana: pošalji odmah i beleške koje su dosad bile samo na telefonu
    // Isto važi i za tek spojene beleške, da ih drugi uređaj dobije bez čekanja
    const kopija = ranijihKopija + ishod.kopija;
    if (krug < 3 && ((cuva && !cuvao) || ishod.spojeno)) return sinhronizuj(krug + 1, kopija);
    const preostalo = (await StorageService.getZaSlanje(korisnik.id)).length;
    return {
      uspeh: true,
      kopija,
      poruka: cuva
        ? preostalo
          ? `Još ${preostalo} beleški čeka slanje na server. Sačuvane su na ovom uređaju.`
          : 'Sve beleške su sačuvane i na serveru.'
        : 'Beleške su sačuvane na ovom uređaju. Čuvanje novih na serveru je deo pretplate.'
    };
  } catch (e) {
    return { uspeh: false, poruka: 'Nema veze sa serverom. Beleške su sačuvane na ovom uređaju.' };
  }
}
