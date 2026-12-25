import type { LokalniPodsetnik } from './storage';

/** Fotografija uz belešku. U belešci je samo oznaka i veličina, a sama slika je poseban fajl na uređaju. */
export interface Slicica { id: string; s: number; v: number }

export const NAJVISE_SLIKA = 10;
/** Duža strana, u tačkama. Dovoljno da se pročita račun ili nalepnica. */
export const STRANICA_SLIKE = 1600;
export const NAJVECA_SLIKA = 1500000;

/** Oznaka sadrži vreme, pa se zna da je slika tek napravljena i da se beleška možda još upisuje. */
export const novaOznaka = (sada = Date.now()) => `f_${sada.toString(36)}_${Math.random().toString(36).slice(2, 12).padEnd(10, '0')}`;
export const ispravnaOznaka = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{8,40}$/.test(id);
export const cisteSlicice = (l: unknown): Slicica[] =>
  (Array.isArray(l) ? l : []).filter(x => ispravnaOznaka(x?.id)).slice(0, NAJVISE_SLIKA)
    .map(x => ({ id: x.id, s: Number(x.s) > 0 ? Number(x.s) : 4, v: Number(x.v) > 0 ? Number(x.v) : 3 }));

export const velicina = (s: number, v: number) => {
  const x = Math.min(1, STRANICA_SLIKE / Math.max(s, v, 1));
  return { s: Math.max(1, Math.round(s * x)), v: Math.max(1, Math.round(v * x)) };
};

const DAN = 86400000;
/** Slike na uređaju koje nijedna beleška više ne koristi. Tek napravljene se ne diraju. */
export function suvisne(naUredjaju: string[], beleske: LokalniPodsetnik[], sada = Date.now()): string[] {
  const koriste = new Set(beleske.flatMap(b => (b.meta?.slike || []).map(s => s.id)));
  return naUredjaju.filter(id => {
    if (koriste.has(id)) return false;
    const kada = parseInt(id.split('_')[1] || '', 36);
    return !(sada - kada < DAN);
  });
}

export interface PosaoSlike { uuid: string; id: string; kljuc: string }
/** Broj sa servera je u ključu: ako beleška tamo nestane i ponovo se upiše, i slike idu ponovo. */
export const kljucSlike = (server_id: number, id: string) => `${server_id}|${id}`;

/** Šta još nije usklađeno sa serverom. Ne računa beleške koje server nema ili čiju izmenu još nije dobio. */
export function neuskladjene(beleske: LokalniPodsetnik[], korisnikId: number, naUredjaju: Set<string>, poslate: Set<string>): { saljem: PosaoSlike[]; preuzimam: PosaoSlike[] } {
  const saljem: PosaoSlike[] = [], preuzimam: PosaoSlike[] = [];
  for (const b of beleske) {
    if (b.vlasnik_id !== korisnikId || !b.server_id || !b.is_synced) continue;
    for (const { id } of b.meta?.slike || []) {
      const x = { uuid: b.uuid_lokalni, id, kljuc: kljucSlike(b.server_id, id) };
      if (!naUredjaju.has(id)) preuzimam.push(x);
      else if (!poslate.has(x.kljuc)) saljem.push(x);
    }
  }
  return { saljem, preuzimam };
}

/** Kopija u jednom fajlu ne sme da bude prevelika za telefon. Vraća koliko slika nije stalo. */
export const NAJVECA_KOPIJA = 25000000;
