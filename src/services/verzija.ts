const SAT = 60 * 60000;

/** Pri pokretanju uvek, a pri povratku u aplikaciju najviše jednom na sat. Nađeno ažuriranje se proverava ponovo, da dugme nestane čim se ugradi. */
export const vremeZaProveru = (poslednja: number, sada: number, nadjeno: boolean) => !poslednja || nadjeno || sada - poslednja >= SAT;

/** Ime paketa u stranici sajta. Svaka nova verzija ima drugo ime. */
export const paketIz = (tekst: string) => tekst.match(/\/_expo\/static\/js\/web\/(index-[0-9a-f]+\.js)/)?.[1] || null;

export function imaNoviPaket(ucitan: string, stranica: string): boolean {
  const moj = paketIz(ucitan), novi = paketIz(stranica);
  return !!moj && !!novi && moj !== novi;
}
