import type { Slicica } from './slikeLogika';
import type { LokalniPodsetnik, MetaBeleske, StavkaSpecifikacije } from './storage';

/**
 * Spajanje iste beleške menjane na dva uređaja. Poredi se sa osnovom, poslednjim stanjem koje su
 * oba uređaja imala: ono što je menjala samo jedna strana ulazi bez pitanja, a kad su obe menjale
 * isto mesto različito, čuva se i jedno i drugo.
 */

const POLJA = [
  'tip_zabelezke', 'naslov', 'sirovi_tekst', 'klijent_ime', 'klijent_telefon', 'lokacija', 'valuta', 'obracunaj_pdv',
  'pdv_procenat', 'je_kapara', 'kapara_iznos', 'rok_datum', 'opis_zadatka', 'napomene'
] as const;
const NOVAC = ['iznos', 'pdv_iznos', 'ukupno_sa_pdv'] as const;
const STAVKA = ['opis', 'kolicina', 'jed_mere', 'jed_cena', 'iznos', 'kupljeno'] as const;

/** Sadržaj beleške bez podataka o slanju. */
export type Slika = Pick<LokalniPodsetnik, (typeof POLJA)[number] | (typeof NOVAC)[number] | 'stavke' | 'meta' | 'je_zavrseno'>;

export function slika(b: LokalniPodsetnik): Slika {
  const s: any = { stavke: b.stavke, meta: b.meta, je_zavrseno: b.je_zavrseno };
  for (const p of [...POLJA, ...NOVAC]) s[p] = b[p];
  return s;
}

const broj = (v: unknown) => Math.round((Number(v) || 0) * 100) / 100;

/** Server i telefon isto zapisuju različito: null i prazno, 95 i "95", datum sa milisekundama i bez. */
function vrednost(b: Partial<Slika>, p: string): unknown {
  const v = (b as any)[p];
  switch (p) {
    case 'rok_datum': return v ? Math.floor(new Date(v).getTime() / 1000) : 0;
    case 'pdv_procenat': return v == null ? 20 : broj(v);
    case 'ukupno_sa_pdv': return broj(v ?? b.iznos);
    case 'iznos': case 'pdv_iznos': case 'kapara_iznos': return broj(v);
    case 'obracunaj_pdv': case 'je_kapara': return !!v;
    case 'tip_zabelezke': return v || 'posao';
    case 'valuta': return v || 'RSD';
    default: return v ?? '';
  }
}
const istoPolje = (a: Partial<Slika>, b: Partial<Slika>, p: string) => vrednost(a, p) === vrednost(b, p);
const istNovac = (a: Slika, b: Slika) => NOVAC.every(p => istoPolje(a, b, p));

const deoStavke = (s: any, p: string) => (p === 'kupljeno' ? !!s?.[p] : p === 'iznos' ? broj(s?.[p]) : String(s?.[p] ?? ''));
const istaStavka = (a: any, b: any) => STAVKA.every(p => deoStavke(a, p) === deoStavke(b, p));

/** Stavke iz starih verzija nemaju oznaku. Dobijaju istu na svakom uređaju, inače bi se pri spajanju udvojile. */
export function saOznakama(stavke: StavkaSpecifikacije[] | null | undefined): (StavkaSpecifikacije & { id: string })[] {
  const zauzete = new Set((stavke || []).map(s => s.id).filter(Boolean));
  const vidjene = new Set<string>();
  return (stavke || []).map((s, i) => {
    let id = s.id && !vidjene.has(s.id) ? s.id : '';
    for (let n = i; !id; n++) if (!zauzete.has(`s${n}`) && !vidjene.has(`s${n}`)) id = `s${n}`;
    vidjene.add(id);
    return { ...s, id };
  });
}

const metaKljuc = (b: Partial<Slika>, k: keyof MetaBeleske): string => {
  const v: any = k === 'arhivirana' ? b.meta?.arhivirana ?? !!b.je_zavrseno : b.meta?.[k];
  if (!v || (Array.isArray(v) && !v.length)) return '';
  if (k === 'slike') return v.map((s: Slicica) => s.id).join('|');
  return typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(Object.keys(v).sort().map(x => [x, v[x]])) : JSON.stringify(v);
};
const META: (keyof MetaBeleske)[] = ['boja', 'oznake', 'zakacena', 'arhivirana', 'obrisana', 'kucice', 'podsetnik', 'sablon', 'naplaceno', 'predracun', 'kupac', 'slike', 'deljena'];

function istTekst(a: Slika, b: Slika): boolean {
  const x = saOznakama(a.stavke), y = saOznakama(b.stavke);
  return POLJA.every(p => istoPolje(a, b, p)) && istNovac(a, b)
    && x.length === y.length && x.every((s, i) => s.id === y[i].id && istaStavka(s, y[i]));
}
export const isto = (a: Slika, b: Slika) => istTekst(a, b) && META.every(k => metaKljuc(a, k) === metaKljuc(b, k));

type S = StavkaSpecifikacije & { id: string };

function spojiStavke(o: S[], m: S[], n: S[], obeLinije: boolean): { stavke: S[]; sukob: boolean } {
  const po = (l: S[]) => new Map(l.map(s => [s.id, s]));
  const O = po(o), M = po(m), N = po(n);
  let sukob = false;
  const resi = (id: string): S[] => {
    const a = O.get(id), x = M.get(id), y = N.get(id);
    if (!x || !y) {
      const ima = (x || y)!;
      // Obrisana na jednoj strani: nestaje, osim ako ju je druga u međuvremenu menjala
      return a && istaStavka(a, ima) ? [] : [ima];
    }
    const spojena: any = { ...y };
    let razlika = false;
    for (const p of STAVKA) {
      if (deoStavke(x, p) === deoStavke(y, p)) continue;
      if (a && deoStavke(a, p) === deoStavke(y, p)) spojena[p] = x[p];
      else if (!a || deoStavke(a, p) !== deoStavke(x, p)) razlika = true;
    }
    if (!razlika) return [spojena];
    if (obeLinije) return [y, { ...x, id: `${id}_2` }];
    sukob = true;
    return [spojena];
  };
  // Redosled daje strana koja ga je menjala, a nove stavke druge strane ostaju iza svoje prethodne
  const zajednicke = (l: S[]) => l.filter(s => O.has(s.id) && M.has(s.id) && N.has(s.id)).map(s => s.id).join('|');
  const [prva, druga] = zajednicke(m) === zajednicke(o) ? [n, m] : [m, n];
  const red = prva.map(s => s.id);
  druga.forEach((s, i) => {
    if (red.includes(s.id)) return;
    const pre = i ? red.indexOf(druga[i - 1].id) : -1;
    red.splice(pre + 1, 0, s.id);
  });
  return { stavke: red.flatMap(resi), sukob };
}

/** `sukob`: spojena beleška ne sadrži sve moje izmene, pa moja verzija mora da ostane i kao kopija. */
export function spoji(osnova: Slika, moja: Slika, njihova: Slika): { spojena: Slika; sukob: boolean } {
  const s: any = { ...njihova };
  let sukob = false;
  const lista = ['beleska', 'nabavka'].includes(njihova.tip_zabelezke || '');
  for (const p of POLJA) {
    if (lista && p === 'sirovi_tekst') continue;
    if (istoPolje(moja, njihova, p)) continue;
    if (istoPolje(osnova, njihova, p)) s[p] = moja[p];
    else if (!istoPolje(osnova, moja, p)) sukob = true;
  }

  const r = spojiStavke(saOznakama(osnova.stavke), saOznakama(moja.stavke), saOznakama(njihova.stavke), lista);
  sukob = sukob || r.sukob;
  s.stavke = r.stavke;
  if (lista) s.sirovi_tekst = r.stavke.map(x => x.opis).join('\n');

  if (istNovac(osnova, njihova)) for (const p of NOVAC) s[p] = moja[p];
  else if (!istNovac(osnova, moja) && !istNovac(moja, njihova) && !r.stavke.length) sukob = true;
  // Stavke su sa obe strane: zbir nijedne više ne važi, čak i ako su slučajno isti
  const kao = (b: Slika) => { const x = saOznakama(b.stavke); return x.length === r.stavke.length && x.every((y, i) => y.id === r.stavke[i].id && istaStavka(y, r.stavke[i])); };
  const mesano = !lista && r.stavke.length > 0 && !kao(moja) && !kao(njihova);
  if (mesano) s.iznos = broj(r.stavke.reduce((z, x) => z + (Number(x.iznos) || 0), 0));
  if (mesano || !lista && r.stavke.length && !(istNovac(s, moja) && istoPolje(s, moja, 'obracunaj_pdv')) && !(istNovac(s, njihova) && istoPolje(s, njihova, 'obracunaj_pdv'))) {
    s.pdv_iznos = s.obracunaj_pdv ? Math.round((s.iznos * (vrednost(s, 'pdv_procenat') as number)) / 100) : 0;
    s.ukupno_sa_pdv = s.iznos + s.pdv_iznos;
  }

  // Boja, kačenje i slično: ako su obe strane menjale isto, važi ovaj uređaj
  const meta: any = { ...njihova.meta };
  for (const k of META) if (metaKljuc(osnova, k) !== metaKljuc(moja, k)) meta[k] = moja.meta?.[k] ?? (k === 'arhivirana' ? !!moja.je_zavrseno : null);
  const [ox, mx, nx] = [osnova, moja, njihova].map(b => b.meta?.oznake || []);
  meta.oznake = [...new Set([...nx, ...mx])].filter(t => !ox.includes(t) || (mx.includes(t) && nx.includes(t)));
  // Fotografije: dodate sa obe strane ostaju, a obrisana na jednoj nestaje
  const [os, ms, ns] = [osnova, moja, njihova].map(b => b.meta?.slike || []);
  const ima = (l: Slicica[], id: string) => l.some(x => x.id === id);
  const slike = [...ns, ...ms.filter(x => !ima(ns, x.id))].filter(x => !ima(os, x.id) || (ima(ms, x.id) && ima(ns, x.id)));
  if (slike.length || njihova.meta?.slike || moja.meta?.slike) meta.slike = slike;
  // Jedan uređaj je belešku bacio u korpu, a na drugom se na njoj i dalje radilo: ostaje van korpe
  const bacila = (b: Slika) => !!b.meta?.obrisana && !osnova.meta?.obrisana;
  if ((bacila(moja) && !bacila(njihova) && !istTekst(osnova, njihova)) || (bacila(njihova) && !bacila(moja) && !istTekst(osnova, moja))) meta.obrisana = null;
  s.meta = meta;
  s.je_zavrseno = meta.arhivirana ?? !!njihova.je_zavrseno;
  return { spojena: s, sukob };
}
