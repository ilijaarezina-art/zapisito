import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { imaNoviPaket, vremeZaProveru } from './verzija';

export const VERZIJA: string = require('../../package.json').version;
// Otvara Google Play, a market:// na nekim telefonima otvara prodavnicu proizvođača
const PRODAVNICA = 'https://play.google.com/store/apps/details?id=com.zapisito.app';

// Zvanična Google Play provera (Play In-App Updates). Nema je na webu ni kad aplikacija nije iz ugrađenog paketa.
const Play = Platform.OS === 'android'
  ? requireOptionalNativeModule<{ checkForUpdate(): Promise<{ updateAvailable: boolean }> }>('ExpoInAppUpdates')
  : null;

let dostupno = false;
let poslednja = 0;
let uToku = false;
const slusaoci = new Set<() => void>();

const ucitaniPaket = () => Array.from(document.scripts).map(s => s.src).join(' ');

async function imaNovija(): Promise<boolean> {
  if (Platform.OS !== 'web') return !!Play && (await Play.checkForUpdate()).updateAvailable;
  const r = await fetch(window.location.pathname, { cache: 'no-store' });
  return r.ok && imaNoviPaket(ucitaniPaket(), await r.text());
}

/** Tiha provera: bez interneta ili bez Google Play-a ostaje poslednje poznato stanje. */
export async function proveriAzuriranje(): Promise<void> {
  if (uToku || !vremeZaProveru(poslednja, Date.now(), dostupno)) return;
  uToku = true;
  try {
    const ima = await imaNovija();
    poslednja = Date.now();
    if (ima !== dostupno) {
      dostupno = ima;
      slusaoci.forEach(f => f());
    }
  } catch (e) {
    // sledeći povratak u aplikaciju pokušava ponovo
  } finally {
    uToku = false;
  }
}

export async function azuriraj(): Promise<void> {
  if (Platform.OS === 'web') window.location.reload();
  else await Linking.openURL(PRODAVNICA);
}

export const useAzuriranje = () => useSyncExternalStore(f => { slusaoci.add(f); return () => { slusaoci.delete(f); }; }, () => dostupno, () => false);
