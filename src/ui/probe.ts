import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { podesavanja, usePodesavanja } from '../services/podesavanja';
import { opisProbe, ostaloProba, potrebanNalog, Proba, smeUzProbu, uzNalog, zakljucano } from '../services/pretplata';
import { naPromenuProba, StorageService } from '../services/storage';
import { SyncService } from '../services/sync';

/** Šta je od proba potrošeno. `potroseno` je null dok server ne javi stanje, bez naloga, i uz pretplatu, kad se ništa ne broji. */
export function useProbe() {
  const { probe } = usePodesavanja();
  const [potroseno, setPotroseno] = useState<Record<Proba, string[]> | null>(null);
  const [bezPretplate, setBezPretplate] = useState(false);
  const [bezNaloga, setBezNaloga] = useState(false);
  const osvezi = useCallback(async () => {
    const [ima, p] = await Promise.all([StorageService.imaPretplatu(), StorageService.getProbe()]);
    setPotroseno(!ima && p?.uskladjeno ? p.stavke : null);
    setBezPretplate(!ima);
    setBezNaloga(!ima && !p);
  }, []);
  useEffect(() => { osvezi(); return naPromenuProba(osvezi); }, [osvezi]);
  /** Uz `uuid` ne piše ništa ako je ta beleška već potrošila probu, jer je onda otključana. */
  const opis = (k: Proba, uuid?: string | null) => {
    if (!bezPretplate || probe[k] < 0) return '';
    if (!probe[k]) return opisProbe(k, 0);
    if (bezNaloga) return uzNalog(probe[k]);
    if (!potroseno || (uuid && potroseno[k].includes(uuid))) return '';
    return opisProbe(k, ostaloProba(potroseno[k], probe[k]));
  };
  return { potroseno, opis };
}

type Brava = { k: Proba; nalog: boolean };
let javi: ((b: Brava | null) => void) | null = null;
/** Panel za zaključanu mogućnost je jedan za celu aplikaciju i stoji u App.tsx. */
export function useZakljucano() {
  const [b, setB] = useState<Brava | null>(null);
  const { probe } = usePodesavanja();
  useEffect(() => { javi = setB; return () => { javi = null; }; }, []);
  return { nalog: !!b?.nalog, panel: b && (b.nalog ? potrebanNalog : zakljucano)(b.k, probe[b.k]), zatvori: () => setB(null) };
}

/** Probe se vode po nalogu na serveru, pa ponovna instalacija ne vraća potrošene. Bez interneta važi poslednje poznato stanje. */
export async function smeProbu(k: Proba, uuid?: string): Promise<boolean> {
  const pravilo = podesavanja().probe[k];
  if (pravilo < 0 || (await StorageService.imaPretplatu())) return true;
  if (pravilo > 0) {
    let s = await StorageService.getProbe();
    const sme = () => !!s?.uskladjeno && smeUzProbu(s.stavke[k], pravilo, uuid);
    if (sme()) return true;
    // Nov uređaj, ili je super admin u međuvremenu vratio probe: pitaj server pre odbijanja
    const ishod = s ? await SyncService.uskladiProbe() : 'prijava';
    s = await StorageService.getProbe();
    if (sme()) return true;
    if (ishod === 'prijava') { javi?.({ k, nalog: true }); return false; }
    if (!s?.uskladjeno) {
      Alert.alert('Potreban je internet', 'Povežite se na kratko da proverimo koliko vam je proba ostalo. Posle toga radi i bez interneta.');
      return false;
    }
  }
  javi?.({ k, nalog: false });
  return false;
}

/** Upisuje iskorišćenu probu i odmah je javlja serveru. Uz pretplatu i za ono što je besplatno ne broji ništa. */
export async function potrosi(k: Proba, oznaka = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`) {
  if (podesavanja().probe[k] <= 0 || (await StorageService.imaPretplatu())) return;
  await StorageService.iskoristiProbu(k, oznaka);
  SyncService.uskladiProbe();
}

/** Proverava da li sme, uradi, i tek kad uspe potroši jednu probu. `radi` vraća false ako je korisnik odustao. Ista beleška troši najviše jednu. */
export async function uzProbu(k: Proba, radi: () => unknown, uuid?: string) {
  if ((await smeProbu(k, uuid)) && (await radi()) !== false) await potrosi(k, uuid);
}
