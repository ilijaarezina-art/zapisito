import { requireOptionalNativeModule } from 'expo';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { BrzaVrsta, izAdrese, izUpita } from './precice';

const Telefon = Platform.OS === 'android' ? requireOptionalNativeModule<{ dodajVidzet(): Promise<boolean> }>('BrzoSnimanje') : null;

let poslednja: string | null = null; // ista adresa može da stigne i pri pokretanju i kao događaj

/** Javlja kad korisnik dodirne vidžet ili prečicu, i kad je time tek otvorio aplikaciju. */
export function naBrzoSnimanje(f: (v: BrzaVrsta) => void): () => void {
  if (Platform.OS === 'web') {
    const v = izUpita(window.location.search);
    if (v) {
      // Osvežavanje stranice ne sme ponovo da uključi snimanje
      window.history.replaceState(window.history.state, '', window.location.pathname);
      f(v);
    }
    return () => {};
  }
  const stigla = (adresa: string | null) => {
    const v = adresa === poslednja ? null : izAdrese(adresa, Date.now());
    if (!v) return;
    poslednja = adresa;
    f(v);
  };
  const a = Linking.addEventListener('url', e => stigla(e.url));
  Linking.getInitialURL().then(stigla).catch(() => {});
  return () => a.remove();
}

// ---------------- Web: instalacija na početni ekran ----------------
let ponuda: any = null;
const slusaoci = new Set<() => void>();
const javi = (p: any) => { ponuda = p; slusaoci.forEach(f => f()); };
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); javi(e); });
  window.addEventListener('appinstalled', () => javi(null));
}
const pretplati = (f: () => void) => { slusaoci.add(f); return () => { slusaoci.delete(f); }; };

/** Može li dugme samo da doda vidžet, odnosno web aplikaciju. Ako ne može, korisniku piše kako to da uradi. */
export const useMozeDodati = () => useSyncExternalStore(pretplati, () => !!(Telefon || ponuda), () => false);

/** Vraća false kad telefon ne ume sam da doda vidžet. */
export async function dodajNaPocetniEkran(): Promise<boolean> {
  if (Telefon) return Telefon.dodajVidzet().catch(() => false);
  if (!ponuda) return false;
  const p = ponuda;
  javi(null); // pregledač dozvoljava samo jedno pitanje
  p.prompt();
  await p.userChoice;
  return true;
}
