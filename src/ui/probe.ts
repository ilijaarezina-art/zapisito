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
  return { osvezi, potroseno, opis: (k: Proba) => (potroseno ? opisProbe(k, ostaloProba(potroseno[k], probe[k])) : '') };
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

/** Proverava da li sme, uradi, i tek kad uspe potroši jednu probu. `radi` vraća false ako je korisnik odustao. */
export async function uzProbu(k: Proba, radi: () => unknown) {
  if (!(await smeProbu(k)) || (await radi()) === false) return;
  if (!(await StorageService.imaPretplatu())) await StorageService.iskoristiProbu(k, `${Date.now()}`);
}
