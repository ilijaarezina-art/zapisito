import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { VERZIJA } from './azuriranje';
import { dodajIzvestaj, Izvestaj, napraviIzvestaj, opisPregledaca } from './greskeLogika';
import { podesavanja } from './podesavanja';
import { DEFAULT_API_URL } from './sync';

const KLJUC = 'zapisito_greske_v1';
let ekran = 'pokretanje';
let pokrenuto = false;
let lanac: Promise<unknown> = Promise.resolve();
const vecZabelezene = new WeakSet<object>();

/** Naziv ekrana ide u izveštaj, da se zna gde je greška nastala. */
export const postaviEkran = (e: string) => { ekran = e; };

function uredjaj(): string {
  if (Platform.OS === 'web') return opisPregledaca(navigator.userAgent);
  const c = Platform.constants as { Release?: string; Brand?: string; Model?: string };
  return `Android ${c.Release || ''}, ${c.Brand || ''} ${c.Model || ''}`.trim();
}

const procitaj = async (): Promise<Izvestaj[]> => {
  try { const l = JSON.parse((await AsyncStorage.getItem(KLJUC)) || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; }
};
// Upis i slanje idu jedan za drugim, da se dve greške u istom trenutku ne pregaze
const redom = (f: () => Promise<void>) => (lanac = lanac.then(f, f).catch(() => {}));

async function posalji() {
  const l = await procitaj();
  if (!l.length || !podesavanja().izvestaji) return;
  const r = await fetch(`${DEFAULT_API_URL}?action=greska`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ greske: l }) });
  // Neispravan izveštaj se ne šalje večno, a kad je server zauzet čeka sledeću priliku
  if (r.ok || r.status === 400) await AsyncStorage.removeItem(KLJUC);
}

/** Pamti grešku na uređaju. Vraća kad je zapisana, a slanje ide posle toga. */
export async function zabelezi(greska: unknown): Promise<void> {
  try {
    if (!podesavanja().izvestaji) return;
    if (greska && typeof greska === 'object') {
      if (vecZabelezene.has(greska)) return;
      vecZabelezene.add(greska);
    }
    const x = napraviIzvestaj(greska, { verzija: VERZIJA, platforma: Platform.OS, uredjaj: uredjaj(), ekran });
    if (!x) return;
    await redom(async () => AsyncStorage.setItem(KLJUC, JSON.stringify(dodajIzvestaj(await procitaj(), x))));
    redom(posalji);
  } catch (e) { /* prijava greške ne sme da napravi novu */ }
}

export const posaljiGreske = () => { redom(posalji); };
export const obrisiNeposlate = () => { redom(() => AsyncStorage.removeItem(KLJUC)); };

/** Hvata sve što nije uhvaćeno na ekranu. U razvoju ostaje običan prikaz greške. */
export function pratiGreske() {
  if (pokrenuto || __DEV__) return;
  pokrenuto = true;
  if (Platform.OS === 'web') {
    window.addEventListener('error', e => { zabelezi(e.error || e.message); });
    window.addEventListener('unhandledrejection', e => { zabelezi(e.reason); });
    return;
  }
  const g = globalThis as any;
  const stari = g.ErrorUtils?.getGlobalHandler?.();
  g.ErrorUtils?.setGlobalHandler?.((e: unknown, pad?: boolean) => {
    // Prvo zapis, pa tek onda uobičajeno zatvaranje. Šalje se odmah ili pri sledećem otvaranju.
    Promise.race([zabelezi(e), new Promise(r => setTimeout(r, 1000))]).then(() => stari?.(e, pad));
  });
  g.HermesInternal?.enablePromiseRejectionTracker?.({ allRejections: true, onUnhandled: (_id: number, e: unknown) => { zabelezi(e); }, onHandled: () => {} });
}
