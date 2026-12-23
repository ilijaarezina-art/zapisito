import { Alert, Platform } from 'react-native';
import type { TipBeleske } from '../services/storage';

export const B = {
  podloga: '#F3F6F4',
  povrsina: '#FFFFFF',
  tekst: '#14211C',
  prigusen: '#52625B',
  linija: '#D5DEDA',
  akcenat: '#047857',
  akcenatSvetli: '#DDF1E8',
  opasno: '#B91C1C',
  snimanje: '#DC2626'
};

export const BOJE: { kljuc: string; naziv: string; podloga: string; linija: string }[] = [
  { kljuc: 'bela', naziv: 'Bez boje', podloga: '#FFFFFF', linija: B.linija },
  { kljuc: 'zuta', naziv: 'Žuta', podloga: '#FFF1BF', linija: '#EBD78C' },
  { kljuc: 'zelena', naziv: 'Zelena', podloga: '#D8F1E2', linija: '#AFD9C1' },
  { kljuc: 'plava', naziv: 'Plava', podloga: '#DBEAFB', linija: '#B2CDEB' },
  { kljuc: 'ljubicasta', naziv: 'Ljubičasta', podloga: '#E8E2FA', linija: '#CABEEC' },
  { kljuc: 'roze', naziv: 'Roze', podloga: '#FBE0E6', linija: '#EBB9C5' },
  { kljuc: 'siva', naziv: 'Siva', podloga: '#E3E8E6', linija: '#C3CCC8' }
];
export const boja = (kljuc?: string) => BOJE.find(b => b.kljuc === kljuc) || BOJE[0];

export const TIPOVI: { tip: TipBeleske; naziv: string; opis: string }[] = [
  { tip: 'beleska', naziv: 'Beleška', opis: 'Pričajte slobodno. Pauza od 3 sekunde započinje novu stavku. Recite i: podseti me sutra u 10.' },
  { tip: 'nabavka', naziv: 'Nabavka', opis: 'Na primer: 2 hleba, mleko 1 litar, kafa 200 grama' },
  { tip: 'posao', naziv: 'Posao', opis: 'Na primer: lepak 1200 kg po 95 dinara' },
  { tip: 'zakazano', naziv: 'Termin', opis: 'Na primer: Jovan Petrović, 064 123 4567, sutra u 10, krečenje' }
];
export const nazivTipa = (t: TipBeleske) => TIPOVI.find(x => x.tip === t)!.naziv;

/** Najširi sadržaj na računaru, da redovi teksta ostanu čitljivi. */
export const SIRINA_TEKSTA = 720;

export function potvrdi(naslov: string, tekst: string, dugme: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${naslov}\n\n${tekst}`));
  return new Promise(resi =>
    Alert.alert(naslov, tekst, [
      { text: 'Odustani', style: 'cancel', onPress: () => resi(false) },
      { text: dugme, style: 'destructive', onPress: () => resi(true) }
    ], { cancelable: true, onDismiss: () => resi(false) })
  );
}
