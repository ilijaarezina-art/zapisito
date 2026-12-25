import type { LokalniPodsetnik, StavkaSpecifikacije, TipBeleske } from './storage';

/** Čista pravila za početni ekran: šta se vidi, kojim redom i u kojoj koloni. */

export type Prikaz = 'beleske' | 'arhiva' | 'korpa';
export const DANA_U_KORPI = 30;

export const uKorpi = (b: LokalniPodsetnik) => !!b.meta?.obrisana;
/** Zapisi iz stare aplikacije nemaju oznaku arhive: tamo je "završeno" značilo isto. */
export const uArhivi = (b: LokalniPodsetnik) => b.meta?.arhivirana ?? !!b.je_zavrseno;
export const tipBeleske = (b: LokalniPodsetnik): TipBeleske => b.tip_zabelezke || 'posao';

/** Pretraga ne pravi razliku između č i c, đ i d. */
export const uprosti = (t: string) =>
  t.toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function sadrzi(b: LokalniPodsetnik, upit: string): boolean {
  const sve = uprosti([
    b.naslov, b.klijent_ime, b.klijent_telefon, b.lokacija, b.opis_zadatka, b.napomene,
    ...(b.stavke || []).map(s => s.opis),
    ...(b.meta?.oznake || [])
  ].filter(Boolean).join(' '));
  return uprosti(upit).split(/\s+/).filter(Boolean).every(rec => sve.includes(rec));
}

export type Redosled = 'pravljenje' | 'izmena' | 'naziv';

export function poredjaj(sve: LokalniPodsetnik[], redosled: Redosled): LokalniPodsetnik[] {
  const pravljenje = (b: LokalniPodsetnik) => new Date(b.kreirano_na_uredjaju).getTime() || 0;
  const izmena = (b: LokalniPodsetnik) => (b.izmenjeno ? new Date(b.izmenjeno).getTime() || 0 : 0) || pravljenje(b);
  const naziv = (b: LokalniPodsetnik) => b.naslov?.trim() || b.stavke?.find(s => s.opis.trim())?.opis || b.opis_zadatka || '';
  return [...sve].sort((a, b) => {
    if (redosled === 'izmena') return izmena(b) - izmena(a);
    if (redosled === 'pravljenje') return pravljenje(b) - pravljenje(a);
    // Beleške bez ijedne reči idu na kraj
    const x = naziv(a), y = naziv(b);
    return !x || !y ? Number(!x) - Number(!y) : x.localeCompare(y, 'sr-Latn', { numeric: true, sensitivity: 'base' });
  });
}

export interface Filter { prikaz: Prikaz; pretraga?: string; tip?: TipBeleske | null; oznaka?: string | null; podsetnik?: boolean; }

export function izdvoji(sve: LokalniPodsetnik[], f: Filter): { zakacene: LokalniPodsetnik[]; ostale: LokalniPodsetnik[] } {
  const vidljive = sve.filter(b => {
    const mesto: Prikaz = uKorpi(b) ? 'korpa' : uArhivi(b) ? 'arhiva' : 'beleske';
    return mesto === f.prikaz
      && !b.meta?.sablon
      && (!f.podsetnik || !!b.meta?.podsetnik)
      && (!f.tip || tipBeleske(b) === f.tip)
      && (!f.oznaka || !!b.meta?.oznake?.includes(f.oznaka))
      && (!f.pretraga?.trim() || sadrzi(b, f.pretraga));
  });
  if (f.prikaz !== 'beleske') return { zakacene: [], ostale: vidljive };
  return { zakacene: vidljive.filter(b => b.meta?.zakacena), ostale: vidljive.filter(b => !b.meta?.zakacena) };
}

export function sveOznake(sve: LokalniPodsetnik[]): string[] {
  const skup = new Set<string>();
  sve.filter(b => !uKorpi(b) && !b.meta?.sablon).forEach(b => b.meta?.oznake?.forEach(o => skup.add(o)));
  return [...skup].sort((a, b) => a.localeCompare(b, 'sr-Latn'));
}

export function zaTrajnoBrisanje(sve: LokalniPodsetnik[], sada = Date.now()): string[] {
  return sve
    .filter(b => {
      const kad = b.meta?.obrisana ? new Date(b.meta.obrisana).getTime() : NaN;
      return !isNaN(kad) && sada - kad > DANA_U_KORPI * 86400000;
    })
    .map(b => b.uuid_lokalni);
}

export const NAJVISE_STAVKI_NA_KARTICI = 7;

/** Gruba visina kartice u redovima, dovoljna da kolone budu ujednačene. */
export function visinaKartice(b: LokalniPodsetnik, slovaURedu = 22): number {
  const redova = (t?: string) => (t ? Math.min(4, Math.ceil(t.length / slovaURedu)) : 0);
  const stavke = (b.stavke || []).slice(0, NAJVISE_STAVKI_NA_KARTICI);
  return 2 + redova(b.naslov) * 1.3
    + (stavke.length ? stavke.reduce((z, s) => z + redova(s.opis), 0) : redova(b.opis_zadatka))
    + (b.meta?.oznake?.length ? 1.5 : 0) + (b.meta?.podsetnik ? 1.5 : 0) + (b.meta?.slike?.length ? 6.5 : 0) + (b.deljeno ? 2.5 : 0);
}

export function uKolone(beleske: LokalniPodsetnik[], broj: number): LokalniPodsetnik[][] {
  const kolone = Array.from({ length: broj }, () => ({ visina: 0, b: [] as LokalniPodsetnik[] }));
  beleske.forEach(b => {
    const najkraca = kolone.reduce((m, k) => (k.visina < m.visina ? k : m));
    najkraca.b.push(b);
    najkraca.visina += visinaKartice(b);
  });
  return kolone.map(k => k.b);
}

let brojac = 0;
export const novaStavka = (opis = ''): StavkaSpecifikacije => ({
  id: `s_${Date.now()}_${++brojac}_${Math.random().toString(36).slice(2, 6)}`,
  opis, iznos: 0, valuta: 'RSD', kupljeno: false
});

export const stavkeIzTeksta = (tekst: string) =>
  tekst.split('\n').map(r => r.trim()).filter(Boolean)
    .map(r => novaStavka(r.charAt(0).toUpperCase() + r.slice(1)));

export const tekstIzStavki = (stavke: StavkaSpecifikacije[]) => stavke.map(s => s.opis).join('\n');

export function premesti<T>(lista: T[], sa: number, na: number): T[] {
  const nova = [...lista];
  const [x] = nova.splice(sa, 1);
  nova.splice(na, 0, x);
  return nova;
}

/** Broj kako ga ljudi kucaju: "2,5" ili "1.200" nije isto. Tačka iza koje idu tri cifre odvaja hiljade. */
export function citajBroj(t: string | number | undefined): number {
  if (typeof t === 'number') return t;
  const s = (t || '').replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  return parseFloat(s) || 0;
}
