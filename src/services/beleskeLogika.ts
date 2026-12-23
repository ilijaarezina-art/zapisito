import type { LicencaCache, LokalniPodsetnik } from './storage';

/** Čista pravila nad beleškama, bez pristupa memoriji telefona. */

export interface Brisanje { uuid: string; vlasnik_id: number; }

/** Koga gledamo: prijavljeni korisnik, a posle odjave poslednji prijavljeni na ovom telefonu. */
export function vidljiveBeleske(sve: LokalniPodsetnik[], korisnikId: number | null): LokalniPodsetnik[] {
  return sve.filter(b => b.vlasnik_id == null || b.vlasnik_id === korisnikId);
}

/** Bez pretplate se šalju samo izmene beležaka koje su već na serveru. */
export function zaSlanje(sve: LokalniPodsetnik[], korisnikId: number, pretplata: boolean): LokalniPodsetnik[] {
  return sve.filter(b => b.vlasnik_id === korisnikId && !b.is_synced && (pretplata || !!b.server_id));
}

/**
 * Spaja odgovor servera sa beleškama na telefonu i vraća samo one koje treba upisati.
 * `poslato` pamti verziju svake poslate beleške: ako ju je korisnik menjao dok je
 * slanje trajalo, ona ostaje neposlata i ide u sledećem krugu.
 */
export function primeniOdgovor(
  trenutne: LokalniPodsetnik[],
  odgovor: { snimljeni_uuid?: { uuid_lokalni: string; server_id: number }[]; server_podsetnici?: LokalniPodsetnik[] },
  poslato: Map<string, string | undefined>,
  brisanja: Brisanje[],
  korisnikId: number
): LokalniPodsetnik[] {
  const mapa = new Map(trenutne.map(b => [b.uuid_lokalni, b]));
  const izmenjene = new Map<string, LokalniPodsetnik>();
  const upisi = (b: LokalniPodsetnik) => { mapa.set(b.uuid_lokalni, b); izmenjene.set(b.uuid_lokalni, b); };

  for (const s of odgovor.snimljeni_uuid || []) {
    const b = mapa.get(s.uuid_lokalni);
    if (!b) continue;
    upisi({ ...b, server_id: s.server_id, is_synced: poslato.has(s.uuid_lokalni) && poslato.get(s.uuid_lokalni) === b.izmenjeno });
  }
  const obrisane = new Set(brisanja.map(b => b.uuid));
  for (const s of odgovor.server_podsetnici || []) {
    if (obrisane.has(s.uuid_lokalni)) continue;
    const b = mapa.get(s.uuid_lokalni);
    if (!b) upisi({ ...s, vlasnik_id: korisnikId, is_synced: true });
    else if (b.is_synced) upisi({ ...b, ...s, vlasnik_id: korisnikId, is_synced: true });
    else if (!b.server_id) upisi({ ...b, server_id: s.server_id });
  }
  return [...izmenjene.values()];
}

/** MySQL vraća "2026-12-31 23:59:59", a Hermes na Androidu ne čita sigurno datum sa razmakom. */
export function citajDatum(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}

export function pretplataVazi(l: LicencaCache | null, sada = new Date()): boolean {
  const istek = citajDatum(l?.token_expires_at);
  return l?.token_active === 1 && !!istek && istek > sada;
}
