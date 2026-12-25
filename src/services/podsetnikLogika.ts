import type { LokalniPodsetnik } from './storage';

/** Čista pravila za podsetnike: kada je sledeći, šta zakazati na telefonu, šta je rečeno glasom. */

export type Ponavljanje = 'ne' | 'dan' | 'nedelja' | 'mesec';
export interface Podsetnik {
  kada?: string;
  ponavljanje?: Ponavljanje;
  /** Koliko minuta pre termina. Tada se vreme računa od termina i prati njegovu izmenu. */
  pre?: number;
}

export const PONAVLJANJA: { kljuc: Ponavljanje; naziv: string }[] = [
  { kljuc: 'ne', naziv: 'Jednom' },
  { kljuc: 'dan', naziv: 'Svakog dana' },
  { kljuc: 'nedelja', naziv: 'Svake nedelje' },
  { kljuc: 'mesec', naziv: 'Svakog meseca' }
];

export function prvoVreme(b: LokalniPodsetnik): Date | null {
  const p = b.meta?.podsetnik;
  if (!p || b.meta?.obrisana || b.meta?.sablon) return null;
  const izvor = p.pre != null ? b.rok_datum : p.kada;
  const d = izvor ? new Date(izvor) : null;
  if (!d || isNaN(d.getTime())) return null;
  if (p.pre != null) d.setMinutes(d.getMinutes() - p.pre);
  return d;
}

/** N-to ponavljanje. Računa se po kalendaru, pa sat ostaje isti i posle pomeranja sata. */
export function pojava(prvo: Date, p: Ponavljanje, n: number): Date {
  const d = new Date(prvo);
  if (p === 'dan') d.setDate(d.getDate() + n);
  if (p === 'nedelja') d.setDate(d.getDate() + 7 * n);
  if (p === 'mesec') {
    d.setDate(1);
    d.setMonth(d.getMonth() + n);
    // 31. u mesecu od 30 dana pada na poslednji dan
    d.setDate(Math.min(prvo.getDate(), new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  }
  return d;
}

const DUZINA = { dan: 864e5, nedelja: 7 * 864e5, mesec: 31 * 864e5 };

/** Prvo vreme podsetnika posle datog trenutka, ili null ako ga više nema. */
export function sledeci(b: LokalniPodsetnik, posle: Date): Date | null {
  const prvo = prvoVreme(b);
  if (!prvo) return null;
  if (prvo > posle) return prvo;
  const p = b.meta!.podsetnik!.ponavljanje || 'ne';
  if (p === 'ne') return null;
  let n = Math.max(1, Math.floor((posle.getTime() - prvo.getTime()) / DUZINA[p]) - 1);
  while (pojava(prvo, p, n) <= posle) n++;
  return pojava(prvo, p, n);
}

export interface Danasnje { b: LokalniPodsetnik; kada: Date; vrsta: 'termin' | 'podsetnik'; prosao: boolean }
/** Današnji termini i podsetnici. Prvo ono što tek dolazi, a ono što je prošlo na kraju. */
export function danasnje(beleske: LokalniPodsetnik[], sada: Date): Danasnje[] {
  const pocetak = new Date(sada.getFullYear(), sada.getMonth(), sada.getDate());
  const kraj = new Date(sada.getFullYear(), sada.getMonth(), sada.getDate() + 1);
  const r: Danasnje[] = [];
  for (const b of beleske) {
    const termin = b.tip_zabelezke === 'zakazano' && b.rok_datum ? new Date(b.rok_datum) : null;
    // Termin sa podsetnikom je jedan red, sa vremenom termina
    const danas = !!termin && termin >= pocetak && termin < kraj;
    const kada = danas ? termin : sledeci(b, new Date(pocetak.getTime() - 1));
    if (kada && kada < kraj) r.push({ b, kada, vrsta: danas ? 'termin' : 'podsetnik', prosao: kada < sada });
  }
  return r.sort((x, y) => Number(x.prosao) - Number(y.prosao) || x.kada.getTime() - y.kada.getTime());
}

export type Okidac =
  | { vrsta: 'datum'; vremena: Date[] }
  | { vrsta: 'dan' | 'nedelja' | 'mesec'; vreme: Date };

/**
 * Šta zakazati na telefonu. Sistemsko ponavljanje kreće odmah, zato se koristi samo ako je
 * sledeći podsetnik zaista prvi naredni. Inače se zakazuje nekoliko sledećih datuma.
 */
export function okidac(b: LokalniPodsetnik, sada: Date): Okidac | null {
  const s = sledeci(b, sada);
  if (!s) return null;
  const p = b.meta!.podsetnik!.ponavljanje || 'ne';
  if (p === 'ne') return { vrsta: 'datum', vremena: [s] };
  const prvo = prvoVreme(b)!;
  if (pojava(s, p, -1) <= sada && !(p === 'mesec' && prvo.getDate() > 28)) return { vrsta: p, vreme: s };
  const vremena = [s];
  while (vremena.length < 10) vremena.push(sledeci(b, vremena[vremena.length - 1])!);
  return { vrsta: 'datum', vremena };
}

const dve = (n: number) => String(n).padStart(2, '0');
const DANI = ['nedelju', 'ponedeljak', 'utorak', 'sredu', 'četvrtak', 'petak', 'subotu'];

export function opisVremena(d: Date, sada = new Date()): string {
  const ponoc = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const dana = Math.round((ponoc(d) - ponoc(sada)) / 864e5);
  const sat = `${d.getHours()}:${dve(d.getMinutes())}`;
  if (dana === 0) return `danas u ${sat}`;
  if (dana === 1) return `sutra u ${sat}`;
  if (dana === -1) return `juče u ${sat}`;
  if (dana > 1 && dana < 7) return `u ${DANI[d.getDay()]} u ${sat}`;
  const godina = d.getFullYear() === sada.getFullYear() ? '' : ` ${d.getFullYear()}.`;
  return `${d.getDate()}. ${d.getMonth() + 1}.${godina} u ${sat}`;
}

/** Tekst za karticu i belešku, na primer "sutra u 9:00, svake nedelje". */
export function opisPodsetnika(b: LokalniPodsetnik, sada = new Date()): { tekst: string; prosao: boolean } | null {
  const s = sledeci(b, sada);
  const vreme = s || prvoVreme(b);
  if (!vreme) return null;
  const p = b.meta!.podsetnik!.ponavljanje || 'ne';
  const jos = p === 'ne' ? '' : `, ${PONAVLJANJA.find(x => x.kljuc === p)!.naziv.toLowerCase()}`;
  return { tekst: opisVremena(vreme, sada) + jos, prosao: !s };
}

// ---------------- "Podseti me sutra u 10" ----------------

const BROJEVI: Record<string, number> = {
  jedan: 1, jedna: 1, jednu: 1, dva: 2, dve: 2, tri: 3, cetiri: 4, pet: 5, sest: 6, sedam: 7, osam: 8, devet: 9, deset: 10, jedanaest: 11, dvanaest: 12
};
const BR = `\\d{1,3}|${Object.keys(BROJEVI).join('|')}`;
const broj = (t: string) => BROJEVI[t] ?? parseInt(t, 10);
const DAN_U_NEDELJI = [/\bnedelj[aeu]\b/, /\bponedelj(?:ak|ka|kom)\b/, /\butor(?:ak|ka|kom)\b/, /\bsred(?:a|u|e|om)\b/, /\bcetvrt(?:ak|ka|kom)\b/, /\bpet(?:ak|ka|kom)\b/, /\bsubot[aeu]\b/];

const MESECI = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septemb', 'oktob', 'novemb', 'decemb'];
const DATUM = new RegExp(`\\b(\\d{1,2})\\. ?(?:(${MESECI.join('|')})[a-z]*|(\\d{1,2})\\.)(?: (20\\d{2}))?`);

/** Vreme kad je rečeno samo "ujutru" ili "uveče", u minutima od ponoći. */
export interface DelovDana { jutro: number; vece: number; }

/** Vreme iz izgovorenog teksta. Vraća null ako nije traženo podsećanje ili vreme nije jasno. */
export function prepoznajPodsetnik(tekst: string, sada = new Date(), dan: DelovDana = { jutro: 540, vece: 1200 }): Podsetnik | null {
  const sve = tekst.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const pocetak = sve.search(/\bpodset/);
  if (pocetak < 0) return null;
  const t = sve.slice(pocetak).split('\n')[0];
  const gotovo = (d: Date, ponavljanje: Ponavljanje = 'ne'): Podsetnik | null =>
    d > sada ? { kada: d.toISOString(), ponavljanje } : null;

  const za = t.match(new RegExp(`\\bza (?:(${BR}|pola) )?(minut|sat|dan|nedelj)[a-z]*`));
  if (za) {
    const d = new Date(sada);
    const n = za[1] === 'pola' ? 0.5 : za[1] ? broj(za[1]) : 1;
    if (za[2] === 'minut') d.setMinutes(d.getMinutes() + n);
    if (za[2] === 'sat') d.setMinutes(d.getMinutes() + n * 60);
    if (za[2] === 'dan') d.setDate(d.getDate() + n);
    if (za[2] === 'nedelj') d.setDate(d.getDate() + 7 * n);
    return gotovo(d);
  }

  let ponavljanje: Ponavljanje = 'ne';
  let ostatak = t;
  if (/\bsvak(?:i dan|og dana|og jutra|o jutro|o vece|e veceri)\b/.test(t)) ponavljanje = 'dan';
  else if (/\bsvakog meseca\b/.test(t)) ponavljanje = 'mesec';
  else if (/\bsvak(?:e|og|i)\b/.test(t)) {
    ponavljanje = 'nedelja';
    ostatak = t.replace(/\bsvake nedelje\b/, '');
  }

  const vece = /\b(?:uvece|veceras|vece|veceri|popodne)\b/.test(t);
  let sat: number | null = null;
  let uzmiPodrazumevano = false;
  let minut = 0;
  const uzmi = (minuta: number) => { sat = Math.floor(minuta / 60); minut = minuta % 60; };
  const m = ostatak.match(new RegExp(`\\bu (pola )?(${BR})(?:(?::|\\.| i )(\\d{2}))?\\b(?! (?:dan|kom|kil|metr))`));
  if (m && broj(m[2]) < 24 && +(m[3] || 0) < 60) {
    sat = broj(m[2]);
    minut = +(m[3] || 0);
    if (m[1]) { sat = (sat + 23) % 24; minut = 30; }
    if (vece && sat < 12) sat += 12;
  } else if (/\b(?:ujutru|ujutro|jutro|jutra)\b/.test(t)) uzmi(dan.jutro);
  else if (/\bpopodne\b/.test(t)) sat = 17;
  else if (vece) uzmi(dan.vece);
  else uzmiPodrazumevano = true;

  const d = new Date(sada);
  const danUNedelji = DAN_U_NEDELJI.findIndex(r => r.test(ostatak));
  // "podseti me 15. marta u 10": tačan datum je važniji od dana u nedelji
  const dat = DATUM.exec(t);
  if (uzmiPodrazumevano && (dat || ponavljanje !== 'ne' || danUNedelji >= 0 || /\b(?:preko)?sutra\b/.test(t))) uzmi(dan.jutro);
  const postavi = () => d.setHours(sat ?? 9, minut, 0, 0);
  if (dat) {
    const mesec = dat[2] ? MESECI.indexOf(dat[2]) : +dat[3] - 1;
    d.setFullYear(dat[4] ? +dat[4] : sada.getFullYear(), mesec, +dat[1]);
    if (d.getDate() !== +dat[1] || d.getMonth() !== mesec) return null;
    postavi();
    if (!dat[4] && d <= sada) d.setFullYear(d.getFullYear() + 1);
  } else if (/\bprekosutra\b/.test(t)) { d.setDate(d.getDate() + 2); postavi(); }
  else if (/\bsutra\b/.test(t)) { d.setDate(d.getDate() + 1); postavi(); }
  else if (danUNedelji >= 0) {
    d.setDate(d.getDate() + ((danUNedelji - d.getDay() + 7) % 7));
    postavi();
    if (d <= sada) d.setDate(d.getDate() + 7);
  } else {
    if (sat === null && ponavljanje === 'ne') return null;
    postavi();
    if (d <= sada && !/\b(?:danas|veceras)\b/.test(t)) d.setDate(d.getDate() + 1);
  }
  return gotovo(d, ponavljanje);
}
