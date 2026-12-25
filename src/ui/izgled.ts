import type { Vrsta } from '../services/podesavanja';
import { kategorija } from '../services/sabloni';
import type { LokalniPodsetnik } from '../services/storage';
import type { NazivIkone } from './Ikona';
import { boja } from './tema';

/** Boja i ikonica svake vrste, iste pod „Novo“, na karticama, u „Danas“ i u upoznavanju. */
export const IZGLED: Record<Vrsta, { boja: string; ikona: NazivIkone; naziv: string }> = {
  beleska: { boja: 'zuta', ikona: 'olovka', naziv: 'Beleška' },
  zapisnik: { boja: 'plava', ikona: 'dokument', naziv: 'Zapisnik' },
  lista: { boja: 'zelena', ikona: 'lista', naziv: 'Lista' },
  nabavka: { boja: 'roze', ikona: 'kolica', naziv: 'Nabavka' },
  posao: { boja: 'siva', ikona: 'torba', naziv: 'Posao' },
  zakazano: { boja: 'ljubicasta', ikona: 'kalendar', naziv: 'Termin' }
};

/** Boja koju je korisnik izabrao ima prednost, i kad je to „Bez boje“. Boja vrste se ne upisuje u belešku. */
export const kljucBoje = (izabrana: string | undefined, vrsta: Vrsta) => izabrana || IZGLED[vrsta].boja;
export const bojaBeleske = (b: LokalniPodsetnik) => boja(kljucBoje(b.meta?.boja, kategorija(b)));
