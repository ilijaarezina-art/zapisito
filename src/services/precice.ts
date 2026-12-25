/** Šta može da se snima iz prečice ili vidžeta. */
export type BrzaVrsta = 'beleska' | 'lista' | 'nabavka';
const VRSTE: string[] = ['beleska', 'lista', 'nabavka'];
/** Spor telefon može da otvara aplikaciju i duže od pola minuta. */
const VAZI = 60000;

/** Adresa iz vidžeta ili prečice na telefonu. Važi samo kratko posle dodira, da povratak u aplikaciju ne uključi snimanje. */
export function izAdrese(adresa: string | null, sada: number): BrzaVrsta | null {
  const m = adresa?.match(/^zapisito:\/\/snimi\/(\w+)\?t=(\d+)$/);
  if (!m || !VRSTE.includes(m[1])) return null;
  const proslo = sada - Number(m[2]);
  return proslo >= -5000 && proslo <= VAZI ? (m[1] as BrzaVrsta) : null;
}

/** Prečica instalirane web aplikacije: ?snimi=beleska */
export function izUpita(upit: string): BrzaVrsta | null {
  const v = upit.match(/[?&]snimi=(\w+)(?:&|$)/)?.[1];
  return v && VRSTE.includes(v) ? (v as BrzaVrsta) : null;
}
