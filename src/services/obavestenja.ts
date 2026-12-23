import { sledeci } from './podsetnikLogika';
import { sadrzajObavestenja } from './obavestenjaTekst';
import type { LokalniPodsetnik } from './storage';

/** Web: pregledač ne ume da zakaže obaveštenje, pa se vreme proverava dok je stranica otvorena. */
const KLJUC = 'zapisito_podsetnici_vidjeno_v1';
let beleske: LokalniPodsetnik[] = [];
let tajmer: any = null;
let stigao: ((b: LokalniPodsetnik) => void) | null = null;
let otvori: ((uuid: string) => void) | null = null;

function proveri() {
  const sada = new Date();
  // Vreme poslednje provere je zajedničko za sve kartice, pa ista poruka ne izlazi više puta
  const od = new Date(Number(localStorage.getItem(KLJUC)) || sada.getTime());
  localStorage.setItem(KLJUC, String(sada.getTime()));
  for (const b of beleske) {
    const s = sledeci(b, od);
    if (!s || s > sada) continue;
    stigao?.(b);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') continue;
    try {
      const { naslov, tekst } = sadrzajObavestenja(b);
      const n = new Notification(naslov, { body: tekst, tag: b.uuid_lokalni });
      n.onclick = () => { window.focus(); otvori?.(b.uuid_lokalni); n.close(); };
    } catch (e) { /* Chrome na telefonu ne dozvoljava; poruka u aplikaciji je već prikazana */ }
  }
}

export const Obavestenja = {
  samoDokJeOtvoreno: true,

  async trazi(): Promise<boolean> {
    if (typeof Notification === 'undefined') return true;
    if (Notification.permission === 'default') await Notification.requestPermission();
    return true; // i bez dozvole podsetnik izlazi unutar stranice
  },

  async uskladi(sve: LokalniPodsetnik[]): Promise<void> {
    beleske = sve;
    proveri();
    tajmer ??= setInterval(proveri, 10000);
  },

  naDodir(f: (uuid: string) => void): () => void { otvori = f; return () => { otvori = null; }; },
  naStigao(f: (b: LokalniPodsetnik) => void): () => void { stigao = f; return () => { stigao = null; }; }
};
