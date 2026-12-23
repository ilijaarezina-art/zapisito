import type { LokalniPodsetnik } from './storage';

export type Osnova = Partial<LokalniPodsetnik>;

const stavka = (opis: string) => ({ opis, iznos: 0, valuta: 'RSD' as const, kupljeno: false });

export const UGRADJENI: { naziv: string; opis: string; napravi: (sada: Date) => Osnova }[] = [
  // Prazna beleška je posebno, a ovaj redosled je i na početnom ekranu
  {
    naziv: 'Zapisnik', opis: 'Prisutni, teme, dogovoreno, zaduženja',
    napravi: d => ({
      tip_zabelezke: 'beleska',
      naslov: `Zapisnik, ${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`,
      stavke: ['Prisutni: ', 'Teme: ', 'Dogovoreno: ', 'Zaduženja i rokovi: '].map(stavka)
    })
  },
  { naziv: 'Lista', opis: 'Stavke sa kućicama za štikliranje', napravi: () => ({ tip_zabelezke: 'beleska', meta: { kucice: true } }) },
  { naziv: 'Nabavka', opis: 'Artikli i količine', napravi: () => ({ tip_zabelezke: 'nabavka' }) },
  { naziv: 'Posao', opis: 'Materijal, radovi, cene i PDV', napravi: () => ({ tip_zabelezke: 'posao', obracunaj_pdv: true }) },
  { naziv: 'Termin', opis: 'Klijent, vreme i adresa', napravi: () => ({ tip_zabelezke: 'zakazano' }) }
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

/** Beleška u koju ništa nije upisano. */
export const prazna = (b: LokalniPodsetnik) =>
  ![b.naslov, b.sirovi_tekst, b.klijent_ime, b.klijent_telefon, b.lokacija, b.opis_zadatka].some(x => (x || '').trim())
  && !(b.stavke || []).some(s => (s.opis || '').trim()) && !b.rok_datum && !b.iznos;
