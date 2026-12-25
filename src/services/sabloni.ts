import type { Vrsta } from './podesavanja';
import type { LokalniPodsetnik } from './storage';

export type Osnova = Partial<LokalniPodsetnik>;

const stavka = (opis: string) => ({ opis, iznos: 0, valuta: 'RSD' as const, kupljeno: false });

/** Delovi zapisnika. U belešci su stavke "Prisutni: ...", pa deljenje, PDF i pretraga rade bez izuzetaka. */
export const POLJA_ZAPISNIKA = [
  { naziv: 'Prisutni', primer: 'Na primer: Marko, Ana, Jovan' },
  { naziv: 'Teme', primer: 'O čemu se razgovaralo' },
  { naziv: 'Dogovoreno', primer: 'Šta je odlučeno' },
  { naziv: 'Zaduženja i rokovi', primer: 'Ko šta radi i do kada' }
];

/** Naziv i sadržaj polja zapisnika, ili null ako je stavka običan tekst. */
export function poljeZapisnika(opis: string): { naziv: string; vrednost: string } | null {
  const p = POLJA_ZAPISNIKA.find(x => opis.startsWith(`${x.naziv}:`));
  return p ? { naziv: p.naziv, vrednost: opis.slice(p.naziv.length + 1).replace(/^ /, '') } : null;
}
export const upisiPolje = (naziv: string, vrednost: string) => `${naziv}: ${vrednost}`;
/** Prazni redovi u polju zapisnika služe samo dok se kuca i ne čuvaju se. */
export function bezPraznihRedova(opis: string): string {
  const p = poljeZapisnika(opis);
  return p ? upisiPolje(p.naziv, p.vrednost.split('\n').filter(r => r.trim()).join('\n')) : opis;
}
export const jeZapisnik = (stavke: { opis: string }[]) => stavke.filter(s => poljeZapisnika(s.opis || '')).length > 1;

/** Kategorije na početnom ekranu, istim redom kao u izboru „Novo“. */
export const KATEGORIJE: { vrsta: Vrsta; naziv: string }[] = [
  { vrsta: 'beleska', naziv: 'Beleške' }, { vrsta: 'zapisnik', naziv: 'Zapisnici' }, { vrsta: 'lista', naziv: 'Liste' },
  { vrsta: 'nabavka', naziv: 'Nabavke' }, { vrsta: 'posao', naziv: 'Poslovi' }, { vrsta: 'zakazano', naziv: 'Termini' }
];
/** Zapisnik i lista nemaju svoj tip u bazi, prepoznaju se po sadržaju. */
export function kategorija(b: LokalniPodsetnik): Vrsta {
  const tip = b.tip_zabelezke || 'posao';
  if (tip !== 'beleska') return tip;
  return jeZapisnik(b.stavke || []) ? 'zapisnik' : b.meta?.kucice ? 'lista' : 'beleska';
}
/** Samo kategorije u kojima nečeg ima. Redosled beležaka unutar njih ostaje. */
export const poKategorijama = (sve: LokalniPodsetnik[]) =>
  KATEGORIJE.map(k => ({ ...k, beleske: sve.filter(b => kategorija(b) === k.vrsta) })).filter(k => k.beleske.length > 0);

export const UGRADJENI: { vrsta: Vrsta; naziv: string; opis: string; napravi: (sada: Date) => Osnova }[] = [
  // Prazna beleška je posebno, a ovaj redosled je u izboru „Novo“
  {
    vrsta: 'zapisnik', naziv: 'Zapisnik', opis: 'Prisutni, teme, dogovoreno, zaduženja',
    napravi: d => ({
      tip_zabelezke: 'beleska',
      naslov: `Zapisnik, ${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`,
      stavke: POLJA_ZAPISNIKA.map(p => stavka(upisiPolje(p.naziv, '')))
    })
  },
  { vrsta: 'lista', naziv: 'Lista', opis: 'Stavke sa kućicama za štikliranje', napravi: () => ({ tip_zabelezke: 'beleska', meta: { kucice: true } }) },
  { vrsta: 'nabavka', naziv: 'Nabavka', opis: 'Artikli i količine', napravi: () => ({ tip_zabelezke: 'nabavka' }) },
  { vrsta: 'posao', naziv: 'Posao', opis: 'Materijal, radovi, cene i PDV', napravi: () => ({ tip_zabelezke: 'posao', obracunaj_pdv: true }) },
  { vrsta: 'zakazano', naziv: 'Termin', opis: 'Klijent, vreme i adresa', napravi: () => ({ tip_zabelezke: 'zakazano' }) }
];

/** Ono što se prenosi u šablon i iz njega: sadržaj bez klijenta, rokova, podsetnika i kvačica. */
export function osnovaOd(b: LokalniPodsetnik): Osnova {
  return {
    tip_zabelezke: b.tip_zabelezke, naslov: b.naslov, sirovi_tekst: b.sirovi_tekst, napomene: b.napomene,
    opis_zadatka: b.opis_zadatka, iznos: b.iznos, valuta: b.valuta, obracunaj_pdv: b.obracunaj_pdv,
    pdv_procenat: b.pdv_procenat, pdv_iznos: b.pdv_iznos, ukupno_sa_pdv: b.ukupno_sa_pdv,
    stavke: (b.stavke || []).map(({ id, ...s }) => ({ ...s, kupljeno: false })),
    meta: { boja: b.meta?.boja, oznake: b.meta?.oznake, kucice: b.meta?.kucice }
  };
}

/** Beleška u koju ništa nije upisano. Zapisnik je prazan i kad ima samo datum i nazive polja. */
export const prazna = (b: LokalniPodsetnik) =>
  ![/^Zapisnik, [\d. ]+$/.test(b.naslov || '') ? '' : b.naslov, (b.stavke || []).some(s => poljeZapisnika(s.opis || '')) ? '' : b.sirovi_tekst, b.klijent_ime, b.klijent_telefon, b.lokacija, b.opis_zadatka].some(x => (x || '').trim())
  && !(b.stavke || []).some(s => (poljeZapisnika(s.opis || '')?.vrednost ?? s.opis ?? '').trim()) && !b.rok_datum && !b.iznos && !b.meta?.slike?.length
  && !b.deljeno; // zajednička lista ostaje i kad se iz nje sve obriše
