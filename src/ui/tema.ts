import * as SystemUI from 'expo-system-ui';
import { Alert, Appearance, Platform, StyleSheet } from 'react-native';
import { naPromenuPodesavanja, osveziPrikaz, podesavanja, VrstaSnimanja } from '../services/podesavanja';
import type { TipBeleske } from '../services/storage';

const SVETLA = {
  podloga: '#F3F6F4',
  povrsina: '#FFFFFF',
  tekst: '#14211C',
  prigusen: '#52625B',
  linija: '#D5DEDA',
  akcenat: '#046A4D',
  akcenatSvetli: '#DDF1E8',
  /** Tekst i ikone na dugmetu u boji akcenta. */
  naAkcentu: '#FFFFFF',
  opasno: '#B91C1C',
  opasnoSvetli: '#FEF2F2',
  snimanje: '#DC2626',
  upozorenje: '#FFF1BF',
  nagovestaj: 'rgba(20,33,28,0.68)',
  oznaka: 'rgba(20,33,28,0.06)',
  zastor: 'rgba(20,33,28,0.45)',
  podignuto: 'rgba(255,255,255,0.92)',
  traka: '#14211C'
};
type Paleta = typeof SVETLA;
const TAMNA: Paleta = {
  podloga: '#0F1513',
  povrsina: '#1A2320',
  tekst: '#E8EFEC',
  prigusen: '#B0BEB8',
  linija: '#35443E',
  akcenat: '#3FCF98',
  akcenatSvetli: '#173B2E',
  naAkcentu: '#08221A',
  opasno: '#FCA5A5',
  opasnoSvetli: '#3B1D1D',
  snimanje: '#DC2626',
  upozorenje: '#443A15',
  nagovestaj: 'rgba(232,239,236,0.6)',
  oznaka: 'rgba(232,239,236,0.08)',
  zastor: 'rgba(0,0,0,0.6)',
  podignuto: 'rgba(44,57,52,0.96)',
  traka: '#34433D'
};

/** Pozadine koje korisnik bira. Menjaju samo ono što se razlikuje od osnovne. */
export const POZADINE: Record<'svetla' | 'tamna', { kljuc: string; naziv: string; boje: Partial<Paleta> }[]> = {
  svetla: [
    { kljuc: 'osnovna', naziv: 'Osnovna', boje: {} },
    { kljuc: 'plava', naziv: 'Svetloplava', boje: { podloga: '#E3EFFB', tekst: '#12202E', prigusen: '#4A5D70', linija: '#C3D6E9', akcenat: '#1D5FA8', akcenatSvetli: '#CFE2F7' } },
    { kljuc: 'zelena', naziv: 'Menta', boje: { podloga: '#E1F3EA', prigusen: '#4B6057', linija: '#BFDCCE', akcenatSvetli: '#C9EBDA' } },
    { kljuc: 'pesak', naziv: 'Pesak', boje: { podloga: '#F8F1E4', povrsina: '#FFFDF9', tekst: '#2A2116', prigusen: '#675A46', linija: '#E4D7BF', akcenatSvetli: '#DCEBDD' } },
    { kljuc: 'lavanda', naziv: 'Lavanda', boje: { podloga: '#EFEBFB', tekst: '#1F1A30', prigusen: '#5C5573', linija: '#D5CCEE', akcenat: '#5B45B0', akcenatSvetli: '#DFD7F7' } }
  ],
  tamna: [
    { kljuc: 'osnovna', naziv: 'Osnovna', boje: {} },
    { kljuc: 'plava', naziv: 'Tamnoplava', boje: { podloga: '#0D182A', povrsina: '#17263D', tekst: '#E6EEF8', prigusen: '#AFBED2', linija: '#304663', akcenat: '#82BAFF', akcenatSvetli: '#1E3C62', naAkcentu: '#081A30', podignuto: 'rgba(40,60,90,0.96)', traka: '#2C4261' } },
    { kljuc: 'crna', naziv: 'Crna', boje: { podloga: '#000000', povrsina: '#141615', tekst: '#F1F3F2', prigusen: '#B5BBB8', linija: '#343836', podignuto: 'rgba(40,43,41,0.96)', traka: '#333735' } },
    { kljuc: 'grafit', naziv: 'Grafit', boje: { podloga: '#1C1E22', povrsina: '#282B31', tekst: '#ECEEF1', prigusen: '#B1B6BF', linija: '#43474F', podignuto: 'rgba(58,62,70,0.96)', traka: '#444952' } },
    { kljuc: 'sljiva', naziv: 'Šljiva', boje: { podloga: '#1A1427', povrsina: '#271F39', tekst: '#EEEAF7', prigusen: '#BFB5D3', linija: '#463A61', akcenat: '#BBA6FF', akcenatSvetli: '#3B2F5E', naAkcentu: '#1B1136', podignuto: 'rgba(60,48,88,0.96)', traka: '#463A61' } }
  ]
};

/** Boje koje trenutno važe. Objekat je uvek isti, menja mu se sadržaj. */
export const B: Paleta = { ...SVETLA };

interface BojaBeleske { kljuc: string; naziv: string; podloga: string; linija: string }
const BOJE: { kljuc: string; naziv: string; svetla: [string, string]; tamna: [string, string] }[] = [
  { kljuc: 'zuta', naziv: 'Žuta', svetla: ['#FFF1BF', '#EBD78C'], tamna: ['#403714', '#625624'] },
  { kljuc: 'zelena', naziv: 'Zelena', svetla: ['#D8F1E2', '#AFD9C1'], tamna: ['#17402E', '#2B6049'] },
  { kljuc: 'plava', naziv: 'Plava', svetla: ['#DBEAFB', '#B2CDEB'], tamna: ['#1D3A57', '#33587D'] },
  { kljuc: 'ljubicasta', naziv: 'Ljubičasta', svetla: ['#E8E2FA', '#CABEEC'], tamna: ['#352B55', '#53457D'] },
  { kljuc: 'roze', naziv: 'Roze', svetla: ['#FBE0E6', '#EBB9C5'], tamna: ['#4A2631', '#6F3E4D'] },
  { kljuc: 'siva', naziv: 'Siva', svetla: ['#E3E8E6', '#C3CCC8'], tamna: ['#333B38', '#505B57'] }
];
export const boje = (): BojaBeleske[] => [
  { kljuc: 'bela', naziv: 'Bez boje', podloga: B.povrsina, linija: B.linija },
  ...BOJE.map(b => { const [podloga, linija] = tamnaJe ? b.tamna : b.svetla; return { kljuc: b.kljuc, naziv: b.naziv, podloga, linija }; })
];
export const boja = (kljuc?: string) => { const l = boje(); return l.find(b => b.kljuc === kljuc) || l[0]; };

let tamnaJe = false;
let izdanje = 0;
export const jeTamna = () => tamnaJe;

function primeni() {
  const p = podesavanja();
  if (Platform.OS !== 'web') Appearance.setColorScheme(p.tema === 'sistem' ? 'unspecified' : p.tema === 'tamna' ? 'dark' : 'light');
  tamnaJe = p.tema === 'sistem' ? Appearance.getColorScheme() === 'dark' : p.tema === 'tamna';
  const vrsta = tamnaJe ? 'tamna' : 'svetla';
  Object.assign(B, tamnaJe ? TAMNA : SVETLA, POZADINE[vrsta].find(x => x.kljuc === p[vrsta])?.boje);
  izdanje++;
  if (Platform.OS === 'web') {
    // Birači datuma, klizači i pozadina oko aplikacije
    document.documentElement.style.colorScheme = tamnaJe ? 'dark' : 'light';
    document.body.style.backgroundColor = B.podloga;
  } else SystemUI.setBackgroundColorAsync(B.podloga).catch(() => {});
}
primeni();
naPromenuPodesavanja(primeni); // prvi slušalac: boje su spremne pre nego što se ekrani iscrtaju
Appearance.addChangeListener(() => {
  if (podesavanja().tema === 'sistem' && (Appearance.getColorScheme() === 'dark') !== tamnaJe) osveziPrikaz();
});

/** Kao StyleSheet.create, ali prati temu i veličinu teksta. Ekrani se ne otvaraju ponovo, pa se ništa započeto ne gubi. */
export function stilovi<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(f: () => T & StyleSheet.NamedStyles<any>): T {
  let za = -1;
  let gotovi: any;
  const daj = () => {
    if (za === izdanje) return gotovi;
    za = izdanje;
    const x = podesavanja().velicina;
    const svi: any = f();
    if (x !== 1) for (const s of Object.values<any>(svi)) for (const p of ['fontSize', 'lineHeight']) if (s[p]) s[p] = Math.round(s[p] * x);
    return (gotovi = StyleSheet.create(svi));
  };
  const r: any = {};
  for (const k of Object.keys(daj())) Object.defineProperty(r, k, { get: () => daj()[k], enumerable: true });
  return r;
}

export const TIPOVI: { tip: TipBeleske; naziv: string; opis: string }[] = [
  { tip: 'beleska', naziv: 'Beleška', opis: 'Pričajte slobodno. Recite i: podseti me sutra u 10.' },
  { tip: 'nabavka', naziv: 'Nabavka', opis: 'Na primer: 2 hleba, mleko 1 litar, kafa 200 grama' },
  { tip: 'posao', naziv: 'Posao', opis: 'Na primer: lepak 1200 kg po 95 dinara' },
  { tip: 'zakazano', naziv: 'Termin', opis: 'Na primer: Jovan Petrović, 064 123 4567, sutra u 10, krečenje' }
];
/** Isti redosled kao „Napravi novo“ na početnom ekranu. */
export const VRSTE: { vrsta: VrstaSnimanja; tip: TipBeleske; naziv: string; opis: string }[] = [
  { vrsta: 'beleska', ...TIPOVI[0] },
  { vrsta: 'zapisnik', tip: 'beleska', naziv: 'Zapisnik', opis: 'Recite naziv dela, pa sadržaj. Na primer: prisutni Marko i Ana, teme rokovi, dogovoreno početak u ponedeljak, zaduženja Marko naručuje materijal' },
  { vrsta: 'lista', tip: 'beleska', naziv: 'Lista', opis: 'Recite prvu stavku, napravite pauzu, pa recite sledeću' },
  { vrsta: 'nabavka', ...TIPOVI[1] }, { vrsta: 'posao', ...TIPOVI[2] }, { vrsta: 'zakazano', ...TIPOVI[3] }
];
export const pauzaRecima = () => `${podesavanja().pauza} ${podesavanja().pauza === 5 ? 'sekundi' : 'sekunde'}`;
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
