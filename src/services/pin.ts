import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { pauzaTraje } from './pinPauza';
import { napraviPin, Pin, pokusaj, procitajPin } from './pinLogika';
import { StorageService } from './storage';
import { SyncService } from './sync';
import { VoiceService } from './voiceService';

/** PIN važi za ovaj uređaj i ne šalje se na server. Zaključava ekran, a ne menja zapis beležaka. */
const KLJUC = 'zapisito_pin_v1';

interface Stanje { spremno: boolean; pin: Pin | null; zakljucano: boolean }
let stanje: Stanje = { spremno: false, pin: null, zakljucano: true };
const slusaoci = new Set<() => void>();
const postavi = (s: Partial<Stanje>) => { stanje = { ...stanje, ...s }; slusaoci.forEach(f => f()); };
const pretplati = (f: () => void) => { slusaoci.add(f); return () => { slusaoci.delete(f); }; };
export const usePin = () => useSyncExternalStore(pretplati, () => stanje, () => stanje);

async function upisi(pin: Pin | null) {
  if (pin) await AsyncStorage.setItem(KLJUC, JSON.stringify(pin)); else await AsyncStorage.removeItem(KLJUC);
  postavi({ pin });
}

let uPozadiniOd = 0;
export async function ucitajPin() {
  if (stanje.spremno) return;
  const pin = procitajPin(await AsyncStorage.getItem(KLJUC));
  postavi({ spremno: true, pin, zakljucano: !!pin });
  AppState.addEventListener('change', s => {
    if (s !== 'active') { uPozadiniOd = uPozadiniOd || Date.now(); return; }
    const proslo = Date.now() - uPozadiniOd;
    const bila = uPozadiniOd > 0;
    uPozadiniOd = 0;
    // Sat pomeren unazad daje negativno vreme, i tada se zaključava
    if (!bila || !stanje.pin || stanje.zakljucano || pauzaTraje() || (proslo >= 0 && proslo < stanje.pin.posle * 1000)) return;
    VoiceService.zaustavi();
    postavi({ zakljucano: true });
  });
}

const nasumicno = () => {
  const c = (globalThis as any).crypto;
  if (c?.getRandomValues) return [...c.getRandomValues(new Uint8Array(16))].map((x: number) => x.toString(16).padStart(2, '0')).join('');
  return Array.from({ length: 4 }, () => Math.random().toString(36).slice(2)).join('');
};
export const postaviPin = (pin: string) => upisi(napraviPin(pin, nasumicno(), stanje.pin?.posle));
export const promeniVreme = (posle: number) => (stanje.pin ? upisi({ ...stanje.pin, posle }) : Promise.resolve());
export const ukloniPin = () => upisi(null);
export const otkljucaj = () => postavi({ zakljucano: false });

/** Pogrešan pokušaj se upisuje pre odgovora, da gašenje aplikacije ne vrati brojač. */
export async function probajPin(pin: string): Promise<boolean> {
  if (!stanje.pin) return true;
  const r = pokusaj(stanje.pin, pin, Date.now());
  if (r.pin !== stanje.pin) await upisi(r.pin);
  return r.ok;
}

/** Zaboravljen PIN: lozinka naloga čije su beleške na ovom uređaju. Vraća poruku o grešci, ili prazno kad je uspelo. */
export async function otkljucajLozinkom(korisnicko_ime: string, lozinka: string): Promise<string> {
  const vlasnik = await StorageService.getVlasnik();
  const r = await SyncService.pozovi('login', '', { korisnicko_ime, lozinka });
  if (!r.ok) return r.poruka;
  if (r.podaci?.token) SyncService.odjaviSaServera(r.podaci.token); // prijava je služila samo za proveru
  if (vlasnik == null || r.podaci?.korisnik?.id !== vlasnik) return 'Ovo nije nalog čije su beleške na ovom uređaju.';
  await ukloniPin();
  otkljucaj();
  return '';
}
