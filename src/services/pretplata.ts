import type { LicencaCache } from './storage';

/** MySQL vraća "2026-12-31 23:59:59", a Hermes na Androidu ne čita sigurno datum sa razmakom. */
export function citajDatum(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}

type Licenca = Pick<LicencaCache, 'token_active' | 'token_expires_at'>;

export function pretplataVazi(l: Licenca | null, sada = new Date()): boolean {
  const istek = citajDatum(l?.token_expires_at);
  return Number(l?.token_active) === 1 && !!istek && istek > sada;
}

/** Jedino mesto na kome piše šta je besplatno, a šta pretplata. Isto vide korisnik i administrator. */
export const MOGUCNOSTI: { naziv: string; besplatno: boolean }[] = [
  { naziv: 'Beleške, nabavke, poslovi i termini, bez ograničenja broja', besplatno: true },
  { naziv: 'Pisanje glasom', besplatno: true },
  { naziv: 'Podsetnici i šabloni', besplatno: true },
  { naziv: 'Deljenje i PDF beležaka i spiskova', besplatno: true },
  { naziv: 'Rezervna kopija u fajl', besplatno: true },
  { naziv: 'Automatsko čuvanje beležaka na serveru', besplatno: false },
  { naziv: 'Iste beleške na telefonu i računaru', besplatno: false },
  { naziv: 'Predračun u PDF-u za posao', besplatno: false }
];
export const POSLE_ISTEKA = 'Kad pretplata istekne, ništa se ne briše. Beleške koje su već na serveru ostaju tamo i njihove izmene se i dalje šalju, a nove ostaju samo na uređaju.';

const dve = (n: number) => String(n).padStart(2, '0');
export const pisiDatum = (d: Date) => `${dve(d.getDate())}.${dve(d.getMonth() + 1)}.${d.getFullYear()}.`;

export interface StanjePretplate { vrsta: 'aktivna' | 'istekla' | 'nema'; naziv: string; opis: string }

export function stanjePretplate(l: Licenca | null, sada = new Date()): StanjePretplate {
  const istek = citajDatum(l?.token_expires_at);
  if (!istek) return { vrsta: 'nema', naziv: 'Besplatan nalog', opis: 'Pretplata nije aktivirana.' };
  if (!pretplataVazi(l, sada)) return { vrsta: 'istekla', naziv: 'Pretplata istekla', opis: `Važila je do ${pisiDatum(istek)}` };
  const pocetakDana = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const dana = Math.round((pocetakDana(istek) - pocetakDana(sada)) / 86400000);
  const jos = dana === 0 ? ' Ističe danas.' : dana === 1 ? ' Ističe sutra.' : dana <= 7 ? ` Ističe za ${dana} dana.` : '';
  return { vrsta: 'aktivna', naziv: 'Pretplata aktivna', opis: `Važi do ${pisiDatum(istek)}${jos}` };
}

export interface Ponuda { naslov: string; tekst: string }
const DAN = 86400000;
/** Posle "Ne sada" ponuda se ne prikazuje toliko dana. */
export const PONUDA_PAUZA_DANA = 30;

/** Kratka ponuda na početnom ekranu: tek kad se aplikacija stvarno koristi, i nikad uz važeću pretplatu. */
export function ponudaPretplate(
  l: Licenca | null, broj: { beleski: number; poslova: number }, sklonjena: number, sada = new Date()
): Ponuda | null {
  if (pretplataVazi(l, sada) || broj.beleski < 5 || sada.getTime() - sklonjena < PONUDA_PAUZA_DANA * DAN) return null;
  if (stanjePretplate(l, sada).vrsta === 'istekla') {
    return { naslov: 'Pretplata je istekla', tekst: 'Nove beleške se više ne čuvaju na serveru. Ono što je već tamo ostaje sačuvano.' };
  }
  if (broj.poslova > 0) {
    return { naslov: 'Pošaljite klijentu predračun u PDF-u', tekst: 'Uz pretplatu od posla dobijate uredan predračun sa stavkama, PDV-om i ukupnim iznosom.' };
  }
  return { naslov: 'Iste beleške na telefonu i računaru', tekst: 'Uz pretplatu se beleške same čuvaju na serveru, pa ostaju vaše i kad promenite telefon.' };
}
