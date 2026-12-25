import type { LicencaCache, TipBeleske } from './storage';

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

/** 1 proba, 2 probe, 5 proba, 21 proba */
function oblik(n: number, jedan: string, dva: string, pet: string): string {
  const d = n % 10, s = n % 100;
  if (d === 1 && s !== 11) return jedan;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? dva : pet;
}

/** Mogućnosti koje bez pretplate imaju ograničen broj proba. Svaka se broji za sebe. */
export type Proba = 'posao' | 'zakazano' | 'slanje' | 'pdf';
export const PROBE: Proba[] = ['posao', 'zakazano', 'slanje', 'pdf'];
/** Broj proba određuje super admin, a dok server ne odgovori važi ovaj. */
export const POCETNO_PROBA = 10;
export const NAJVISE_PROBA = 100;
export const pocetneProbe = (): Record<Proba, number> => ({ posao: POCETNO_PROBA, zakazano: POCETNO_PROBA, slanje: POCETNO_PROBA, pdf: POCETNO_PROBA });

export const NAZIV_PROBE: Record<Proba, string> = {
  posao: 'Popunjavanje posla govorom',
  zakazano: 'Popunjavanje termina govorom',
  slanje: 'Slanje beleške ili spiska drugima (Viber, WhatsApp, mejl)',
  pdf: 'Beleška ili spisak kao PDF, za štampu ili slanje'
};

export interface Mogucnost { naziv: string; /** Bez pretplate: da, ne, ili samo određen broj puta. */ besplatno: boolean | Proba }
/** Jedino mesto na kome piše šta je besplatno, a šta pretplata. Isto vide korisnik i administrator. */
export const MOGUCNOSTI: { grupa: string; stavke: Mogucnost[] }[] = [
  { grupa: 'Upisivanje kucanjem', stavke: [{ naziv: 'Sve vrste unosa, bez ograničenja', besplatno: true }] },
  {
    grupa: 'Upisivanje govorom', stavke: [
      { naziv: 'Beleška', besplatno: true }, { naziv: 'Zapisnik', besplatno: true }, { naziv: 'Lista', besplatno: true }, { naziv: 'Nabavka', besplatno: true },
      { naziv: 'Posao', besplatno: 'posao' }, { naziv: 'Termin', besplatno: 'zakazano' }
    ]
  },
  {
    grupa: 'Slanje i štampa', stavke: [
      { naziv: NAZIV_PROBE.slanje, besplatno: 'slanje' }, { naziv: NAZIV_PROBE.pdf, besplatno: 'pdf' },
      { naziv: 'Predračun za klijenta u PDF-u, sa cenama i PDV-om', besplatno: false }
    ]
  },
  { grupa: 'Organizacija', stavke: [{ naziv: 'Podsetnici', besplatno: true }, { naziv: 'Šabloni', besplatno: true }] },
  {
    grupa: 'Čuvanje', stavke: [
      { naziv: 'Rezervna kopija u fajl', besplatno: true }, { naziv: 'Automatsko čuvanje na serveru', besplatno: false },
      { naziv: 'Iste beleške na telefonu i računaru', besplatno: false }
    ]
  }
];
export const POSLE_ISTEKA = 'Kad pretplata istekne, ništa se ne briše. Beleške koje su već na serveru ostaju tamo i njihove izmene se i dalje šalju, a nove ostaju samo na uređaju.';

// ---------------- Probe ----------------

export const ostaloProba = (iskoriscene: string[], broj: number) => Math.max(0, broj - new Set(iskoriscene).size);
/** Posao ili termin koji je već potrošio probu ostaje otključan. */
export const smeUzProbu = (iskoriscene: string[], broj: number, uuid?: string) => ostaloProba(iskoriscene, broj) > 0 || (!!uuid && iskoriscene.includes(uuid));
/** Unos glasom je ograničen samo kod posla i termina. */
export const probaZaGovor = (tip: TipBeleske): Proba | null => (tip === 'posao' || tip === 'zakazano' ? tip : null);
export const puta = (n: number) => `${n} ${oblik(n, 'put', 'puta', 'puta')}`;

export function opisProbe(k: Proba, ostalo: number): string {
  if (!ostalo) return k === 'slanje' || k === 'pdf' ? 'Uz pretplatu' : 'Popunjavanje govorom je uz pretplatu, a kucanje je besplatno';
  const o = (a: string, b: string, c: string) => `Još ${ostalo} ${oblik(ostalo, a, b, c)}`;
  if (k === 'slanje') return o('besplatno slanje', 'besplatna slanja', 'besplatnih slanja');
  if (k === 'pdf') return o('besplatan PDF', 'besplatna PDF-a', 'besplatnih PDF-ova');
  return k === 'posao'
    ? o('posao možete besplatno da popunite govorom', 'posla možete besplatno da popunite govorom', 'poslova možete besplatno da popunite govorom')
    : o('termin možete besplatno da popunite govorom', 'termina možete besplatno da popunite govorom', 'termina možete besplatno da popunite govorom');
}
const ZAKLJUCANO: Record<Proba, [string, string]> = {
  posao: ['Popunjavanje posla govorom je deo pretplate', 'Posao i dalje možete da kucate, bez ograničenja.'],
  zakazano: ['Popunjavanje termina govorom je deo pretplate', 'Termin i dalje možete da kucate, bez ograničenja.'],
  slanje: ['Slanje drugima je deo pretplate', 'Beleška ostaje sačuvana i možete da je menjate kao i do sada.'],
  pdf: ['Pravljenje PDF-a je deo pretplate', 'Beleška ostaje sačuvana i možete da je menjate kao i do sada.']
};
export const zakljucano = (k: Proba, broj: number) => ({
  naslov: ZAKLJUCANO[k][0], tekst: `${broj ? `Iskoristili ste besplatne probe (${broj}). ` : ''}${ZAKLJUCANO[k][1]}`
});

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
