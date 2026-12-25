import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { Redosled } from './pregled';
import { NAJVISE_PROBA, pocetneProbe, PROBE, Proba } from './pretplata';
import type { TipBeleske } from './storage';

/** Šta može da se napravi: tipovi beležaka, i zapisnik i lista koji su beleške sa svojim rasporedom. */
export type Vrsta = TipBeleske | 'zapisnik' | 'lista';

/** Podešavanja važe za ovaj uređaj i ne šalju se na server. */
export interface Podesavanja {
  tema: 'sistem' | 'svetla' | 'tamna';
  /** Pozadina kad je tema svetla, odnosno tamna. */
  svetla: string;
  tamna: string;
  velicina: 1 | 1.15 | 1.3;
  raspored: 'kartice' | 'lista';
  grupisanje: 'kategorije' | 'zajedno';
  /** Kategorije koje je korisnik skupio na početnom ekranu, odvojene zarezom. */
  skupljene: string;
  redosled: Redosled;
  zavrseneNaKraj: boolean;
  /** Sekunde tišine posle kojih počinje nova stavka. */
  pauza: 2 | 3 | 5;
  /** Minuti od ponoći. */
  jutro: number;
  vece: number;
  /** Kad je ponuda pretplate poslednji put sklonjena, u milisekundama. */
  ponudaSklonjena: number;
  /** Koliko puta je šta besplatno. Određuje super admin, stiže sa servera. */
  probe: Record<Proba, number>;
}

const POCETNA: Podesavanja = {
  tema: 'sistem', svetla: 'osnovna', tamna: 'osnovna', velicina: 1, raspored: 'kartice', grupisanje: 'kategorije', skupljene: '', redosled: 'pravljenje',
  zavrseneNaKraj: true, pauza: 3, jutro: 540, vece: 1200, ponudaSklonjena: 0,
  probe: pocetneProbe()
};
const DOZVOLJENO: Partial<Record<keyof Podesavanja, unknown[]>> = {
  tema: ['sistem', 'svetla', 'tamna'], velicina: [1, 1.15, 1.3], raspored: ['kartice', 'lista'], grupisanje: ['kategorije', 'zajedno'],
  redosled: ['pravljenje', 'izmena', 'naziv'], pauza: [2, 3, 5]
};
const KLJUC = 'zapisito_podesavanja_v1';

let stanje = POCETNA;
const slusaoci = new Set<() => void>();

export const podesavanja = () => stanje;
export function naPromenuPodesavanja(f: () => void) {
  slusaoci.add(f);
  return () => { slusaoci.delete(f); };
}
/** Ispravni brojevi proba iz odgovora servera ili sa uređaja; za ostalo ostaje dosadašnje. */
export function procitajProbe(x: any, dosad: Record<Proba, number>): Record<Proba, number> {
  const dobar = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= NAJVISE_PROBA;
  return Object.fromEntries(PROBE.map(k => [k, dobar(x?.[k]) ? x[k] : dosad[k]])) as Record<Proba, number>;
}
/** Ponovo iscrtava ekrane i kad se promenilo samo nešto spolja, na primer tema telefona. */
export function osveziPrikaz() {
  stanje = { ...stanje };
  slusaoci.forEach(f => f());
}
export function promeniPodesavanja(p: Partial<Podesavanja>) {
  stanje = { ...stanje, ...p };
  slusaoci.forEach(f => f());
  AsyncStorage.setItem(KLJUC, JSON.stringify(stanje)).catch(() => {});
}
export async function ucitajPodesavanja() {
  try {
    const p = JSON.parse((await AsyncStorage.getItem(KLJUC)) || '{}');
    const dobra = Object.entries(p).filter(([k, v]) =>
      k in POCETNA && typeof v === typeof (POCETNA as any)[k] && ((DOZVOLJENO as any)[k]?.includes(v) ?? true));
    stanje = { ...POCETNA, ...Object.fromEntries(dobra), probe: procitajProbe(p.probe, pocetneProbe()) };
  } catch (e) { /* neispravan zapis: ostaju početna */ }
  slusaoci.forEach(f => f());
}
export const usePodesavanja = () => useSyncExternalStore(naPromenuPodesavanja, podesavanja, podesavanja);
