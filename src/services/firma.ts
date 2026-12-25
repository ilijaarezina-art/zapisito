import type { LokalniPodsetnik } from './storage';

/** Podaci izdavaoca. Upisuju se jednom, a stoje u zaglavlju svakog predračuna. */
export interface Firma {
  logo: string;
  naziv: string;
  adresa: string;
  mesto: string;
  pib: string;
  mb: string;
  racun: string;
  banka: string;
  telefon: string;
  email: string;
  sajt: string;
  potpisnik: string;
  /** Obveznik PDV-a. */
  pdv: boolean;
  /** Koliko dana važi predračun, ako se na poslu ne izabere drugačije. */
  vazi: number;
  placanje: string;
}
export const VAZENJE = [7, 15, 30];
export const praznaFirma = (): Firma => ({
  logo: '', naziv: '', adresa: '', mesto: '', pib: '', mb: '', racun: '', banka: '', telefon: '', email: '', sajt: '', potpisnik: '', pdv: true, vazi: 15, placanje: ''
});
export const NAJVECI_LOGO = 300000;
/** Najveća veličina logoa u tačkama. */
export const LOGO_SIRINA = 480;
export const LOGO_VISINA = 240;
export const LOS_LOGO = 'Ova slika ne može da se otvori. Izaberite logo kao PNG ili JPG.';
export const ispravanLogo = (t: unknown): t is string =>
  typeof t === 'string' && t.length <= NAJVECI_LOGO && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(t);

/** Samo poznata polja ispravnog tipa, jer podaci stižu i sa servera. */
export function cistaFirma(x: any): Firma {
  const f: any = praznaFirma();
  for (const k of Object.keys(f)) if (typeof x?.[k] === typeof f[k]) f[k] = typeof f[k] === 'string' && k !== 'logo' ? x[k].slice(0, 300) : x[k];
  if (!ispravanLogo(f.logo)) f.logo = '';
  if (!VAZENJE.includes(f.vazi)) f.vazi = 15;
  return f;
}

/** Podaci firme na ovom uređaju i vreme izmene, po kome se zna čiji su noviji. */
export interface SacuvanaFirma { podaci: Firma; izmenjeno: number; poslato: boolean }

/** Podaci upisani na poslu, a ne na firmi. Ostaju isti i kad se predračun pravi ponovo. */
export interface Predracun { broj: string; datum: string; vazi: number; placanje: string }
export interface Kupac { pib: string; mb: string }

const cifre = (t: string) => t.replace(/\D/g, '');

/** Upozorenje uz polje, ili prazno. Ništa ne sprečava čuvanje. */
export function proveriPib(t: string): string {
  if (!t.trim()) return '';
  const c = cifre(t);
  if (c.length !== 9 || /[^\d\s]/.test(t.trim())) return 'PIB ima 9 cifara.';
  let p = 10;
  for (const x of c.slice(0, 8)) p = (((p + +x) % 10 || 10) * 2) % 11;
  return (11 - p) % 10 === +c[8] ? '' : 'Proverite PIB, jedna cifra nije tačna.';
}
export function proveriMb(t: string): string {
  return !t.trim() || (/^[\d\s]+$/.test(t.trim()) && cifre(t).length === 8) ? '' : 'Matični broj ima 8 cifara.';
}
/** Račun u obliku 160-0000000012345-67, ili null ako nije ispravan. */
export function srediRacun(t: string): string | null {
  const d = t.trim().split(/[-\s]+/);
  let c = cifre(t);
  // Srednji deo se često piše bez vodećih nula
  if (d.length === 3 && d.every(x => /^\d+$/.test(x))) c = d[0].padStart(3, '0') + d[1].padStart(13, '0') + d[2].padStart(2, '0');
  if (c.length !== 18 || /[^\d\s-]/.test(t)) return null;
  let ostatak = 0;
  for (const x of c) ostatak = (ostatak * 10 + +x) % 97;
  return ostatak === 1 ? `${c.slice(0, 3)}-${c.slice(3, 16)}-${c.slice(16)}` : null;
}
export const proveriRacun = (t: string) => (!t.trim() || srediRacun(t) ? '' : 'Proverite broj računa. Piše se kao 160-0000000012345-67.');

/** Prvi slobodan broj u toj godini: posle 4/2026 ide 5/2026. */
export function sledeciBroj(beleske: LokalniPodsetnik[], godina: number): string {
  const brojevi = beleske.map(b => new RegExp(`^(\\d{1,6})\\s*[/-]\\s*${godina}$`).exec((b.meta?.predracun?.broj || '').trim())).map(m => (m ? +m[1] : 0));
  return `${Math.max(0, ...brojevi) + 1}/${godina}`;
}
/** Posao koji već nosi taj broj predračuna. */
export const zauzetBroj = (beleske: LokalniPodsetnik[], broj: string, uuid: string) => {
  const isti = (t?: string) => (t || '').replace(/\s/g, '').toLowerCase();
  return beleske.find(b => b.uuid_lokalni !== uuid && !!isti(broj) && isti(b.meta?.predracun?.broj) === isti(broj));
};
/** U pozivu na broj su dozvoljene samo cifre i crtice. */
export const pozivNaBroj = (broj: string) => broj.replace(/[^\d]+/g, '-').replace(/^-|-$/g, '');
export function vaziDo(datum: string, dana: number): Date {
  const d = new Date(datum);
  d.setDate(d.getDate() + dana);
  return d;
}
