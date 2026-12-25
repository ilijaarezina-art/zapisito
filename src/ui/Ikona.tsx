import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { B } from './tema';

const PUTANJE = {
  mikrofon: 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
  olovka: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  pretraga: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  zatvori: 'M18 6 6 18M6 6l12 12',
  nazad: 'M19 12H5M12 19l-7-7 7-7',
  zakaci: 'M12 17v5M9 3h6l-1 7 4 4v3H6v-3l4-4z',
  arhiva: 'M3 4h18v5H3zM5 9v11h14V9M10 13h4',
  korpa: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 11v6M14 11v6',
  boja: 'M12 3s-6 6.4-6 11a6 6 0 0 0 12 0c0-4.600-6-11-6-11z',
  oznaka: 'M3 3h8l10 10-8 8L3 11zM7.500 7.500h.01',
  jos: 'M12 5h.01M12 12h.01M12 19h.01',
  plus: 'M12 5v14M5 12h14',
  pauza: 'M8 5v14M16 5v14',
  kvaka: 'M5 12.500l4.500 4.500L19 7.500',
  rucka: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  nalog: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21a8 8 0 0 1 16 0',
  vrati: 'M4 5v5h5M4.500 10a8 8 0 1 1-.5 4',
  poruka: 'M4 4h16v12H9l-5 4z',
  novired: 'M20 5v7H6M10 8l-4 4 4 4',
  zvono: 'M6 9a6 6 0 0 1 12 0c0 6 2.500 7 2.500 7h-17S6 15 6 9zM10 20a2.200 2.200 0 0 0 4 0',
  podeli: 'M12 3v12M7.500 7.500L12 3l4.500 4.500M5 12v8h14v-8',
  dokument: 'M6 2h8l5 5v15H6zM14 2v5h5M9 13h7M9 17h7',
  sablon: 'M4 4h16v5H4zM4 13h7v7H4zM15 13h5v7h-5z',
  podesavanja: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 14a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  ljudi: 'M9 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM2 21a7 7 0 0 1 14 0M16 4.500a4 4 0 0 1 0 7M18 14.500a7 7 0 0 1 4 6.500',
  grafikon: 'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  radnja: 'M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-6h4v6',
  meni: 'M4 6h16M4 12h16M4 18h16',
  lista: 'M3 6l1.500 1.500L7.500 4.500M3 12.500L4.500 14l3-3M3 19l1.500 1.500 3-3M11.500 6H21M11.500 12.500H21M11.500 19H21',
  kolica: 'M2 3h3l2.500 12h11L21 7H6M9 19a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM17 19a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z',
  torba: 'M3 8h18v12H3zM8.500 8V4h7v4M3 13h18M12 12v2.500',
  kamera: 'M3 7h4l2-3h6l2 3h4v13H3zM12 9.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  slika: 'M3 4h18v16H3zM8.500 8a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM3 17l5-4 4 3 4-5 5 5',
  kalendar: 'M4 5h16v16H4zM4 10h16M8 2.500V7M16 2.500V7M8 14.500h3'
};
export type NazivIkone = keyof typeof PUTANJE;

const TACKASTE: NazivIkone[] = ['jos', 'rucka'];

export default function Ikona({ naziv, velicina = 22, boja = B.tekst }: { naziv: NazivIkone; velicina?: number; boja?: string }) {
  return (
    <Svg width={velicina} height={velicina} viewBox="0 0 24 24" fill="none">
      <Path d={PUTANJE[naziv]} stroke={boja} strokeWidth={TACKASTE.includes(naziv) ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}
