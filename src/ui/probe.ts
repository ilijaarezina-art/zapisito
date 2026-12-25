import { useCallback, useEffect, useState } from 'react';
import { podesavanja, usePodesavanja } from '../services/podesavanja';
import { opisProbe, ostaloProba, Proba, smeUzProbu, zakljucano } from '../services/pretplata';
import { StorageService } from '../services/storage';

/** Šta je od proba potrošeno. `null` dok se ne učita, i uz pretplatu, kad se ništa ne broji. */
export function useProbe() {
  const { probe } = usePodesavanja();
  const [potroseno, setPotroseno] = useState<Record<Proba, string[]> | null>(null);
  const osvezi = useCallback(async () => {
    const [ima, p] = await Promise.all([StorageService.imaPretplatu(), StorageService.getProbe()]);
    setPotroseno(ima ? null : p);
  }, []);
  useEffect(() => { osvezi(); }, [osvezi]);
  /** Uz `uuid` ne piše ništa ako je ta beleška već potrošila probu, jer je onda otključana. */
  const opis = (k: Proba, uuid?: string | null) => {
    if (!potroseno || (uuid && probe[k] > 0 && potroseno[k].includes(uuid))) return '';
    return opisProbe(k, ostaloProba(potroseno[k], probe[k]));
  };
  return { osvezi, potroseno, opis };
}

let javi: ((k: Proba | null) => void) | null = null;
/** Panel za zaključanu mogućnost je jedan za celu aplikaciju i stoji u App.tsx. */
export function useZakljucano() {
  const [k, setK] = useState<Proba | null>(null);
  const { probe } = usePodesavanja();
  useEffect(() => { javi = setK; return () => { javi = null; }; }, []);
  return { panel: k && zakljucano(k, probe[k]), zatvori: () => setK(null) };
}

export async function smeProbu(k: Proba, uuid?: string): Promise<boolean> {
  if ((await StorageService.imaPretplatu()) || smeUzProbu((await StorageService.getProbe())[k], podesavanja().probe[k], uuid)) return true;
  javi?.(k);
  return false;
}

/** Upisuje iskorišćenu probu. Uz pretplatu i za ono što je besplatno ne broji ništa. */
export async function potrosi(k: Proba, oznaka = `${Date.now()}`) {
  if (podesavanja().probe[k] > 0 && !(await StorageService.imaPretplatu())) await StorageService.iskoristiProbu(k, oznaka);
}

/** Proverava da li sme, uradi, i tek kad uspe potroši jednu probu. `radi` vraća false ako je korisnik odustao. Ista beleška troši najviše jednu. */
export async function uzProbu(k: Proba, radi: () => unknown, uuid?: string) {
  if ((await smeProbu(k, uuid)) && (await radi()) !== false) await potrosi(k, uuid);
}
