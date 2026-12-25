import { NAJVECA_SLIKA, novaOznaka, Slicica, velicina } from './slikeLogika';

/** Web: slike su u bazi pregledača (IndexedDB), jer je običan prostor za podatke premali. */
let baza: Promise<IDBDatabase> | null = null;
function otvori(): Promise<IDBDatabase> {
  return (baza = baza || new Promise<IDBDatabase>((resi, odbij) => {
    const z = indexedDB.open('zapisito_slike', 1);
    z.onupgradeneeded = () => z.result.createObjectStore('slike');
    z.onsuccess = () => resi(z.result);
    z.onerror = () => { baza = null; odbij(z.error); };
  }));
}
async function uradi<T>(nacin: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const t = (await otvori()).transaction('slike', nacin);
  const z = f(t.objectStore('slike'));
  return new Promise((resi, odbij) => {
    t.oncomplete = () => resi(z.result);
    t.onabort = t.onerror = () => odbij(t.error || z.error);
  });
}

const adrese = new Map<string, string>();
const citaj = (id: string) => uradi<Blob | undefined>('readonly', s => s.get(id));

export async function uriSlike(id: string): Promise<string | null> {
  if (!adrese.has(id)) {
    const b = await citaj(id).catch(() => undefined);
    if (!b) return null;
    if (!adrese.has(id)) adrese.set(id, URL.createObjectURL(b));
  }
  return adrese.get(id)!;
}
export async function base64Slike(id: string): Promise<string | null> {
  const b = await citaj(id).catch(() => undefined);
  if (!b) return null;
  return new Promise((resi, odbij) => {
    const r = new FileReader();
    r.onload = () => resi(String(r.result).split(',')[1] || null);
    r.onerror = () => odbij(r.error);
    r.readAsDataURL(b);
  });
}
export async function upisiSliku(id: string, base64: string): Promise<void> {
  const bajtovi = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  await uradi('readwrite', s => s.put(new Blob([bajtovi], { type: 'image/jpeg' }), id));
}
export async function sveSlike(): Promise<string[]> {
  return (await uradi('readonly', s => s.getAllKeys()).catch(() => [])) as string[];
}
export async function obrisiSlike(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await uradi('readwrite', s => { ids.forEach(id => s.delete(id)); return s.count(); }).catch(() => {});
  ids.forEach(id => { const a = adrese.get(id); if (a) URL.revokeObjectURL(a); adrese.delete(id); });
}

/** Ima li uređaj kameru koju pregledač ume da otvori. Na računaru se samo bira fajl. */
export const imaKameru = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
export const vratiPrekinutu = async (): Promise<{ uuid: string; slike: Slicica[] } | null> => null;

/** Smanjuje sliku i pravi novi JPG, pa podaci o mestu i vremenu snimanja ne ostaju u njoj. */
async function smanji(f: File): Promise<Slicica> {
  const url = URL.createObjectURL(f);
  try {
    const slika = document.createElement('img');
    await new Promise((resi, odbij) => { slika.onload = resi; slika.onerror = odbij; slika.src = url; });
    const { s, v } = velicina(slika.naturalWidth || 1200, slika.naturalHeight || 1200);
    const p = document.createElement('canvas');
    p.width = s;
    p.height = v;
    const c = p.getContext('2d')!;
    c.fillStyle = '#fff';
    c.fillRect(0, 0, s, v);
    c.drawImage(slika, 0, 0, s, v);
    let b: Blob | null = null;
    for (const kvalitet of [0.75, 0.5, 0.3]) {
      b = await new Promise<Blob | null>(r => p.toBlob(r, 'image/jpeg', kvalitet));
      if (b && b.size <= NAJVECA_SLIKA) break;
    }
    if (!b || b.size > NAJVECA_SLIKA) throw new Error();
    const id = novaOznaka();
    await uradi('readwrite', x => x.put(b!, id));
    return { id, s, v };
  } finally { URL.revokeObjectURL(url); }
}

/** Prazan spisak znači da je korisnik odustao. */
export function izaberiSlike(kamera: boolean, najvise: number, _uuid: string): Promise<Slicica[]> {
  return new Promise((resi, odbij) => {
    const u = document.createElement('input');
    u.type = 'file';
    u.accept = 'image/*';
    if (kamera) u.setAttribute('capture', 'environment'); else u.multiple = najvise > 1;
    u.oncancel = () => resi([]);
    u.onchange = async () => {
      const nove: Slicica[] = [];
      let losih = 0;
      for (const f of Array.from(u.files || []).slice(0, najvise)) {
        try { nove.push(await smanji(f)); } catch (e) { losih++; }
      }
      if (losih && !nove.length) odbij(new Error('Ova slika ne može da se otvori ili nema dovoljno mesta. Izaberite drugu, u JPG ili PNG formatu.'));
      else resi(nove);
    };
    u.click();
  });
}

export async function podeliSliku(id: string): Promise<void> {
  const b = await citaj(id);
  if (!b) throw new Error('Fotografija još nije stigla na ovaj uređaj.');
  const f = new File([b], 'ZapisiTo fotografija.jpg', { type: 'image/jpeg' });
  if (imaKameru() && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); } catch (e: any) { if (e?.name !== 'AbortError') throw e; }
    return;
  }
  const a = document.createElement('a');
  a.href = (await uriSlike(id))!;
  a.download = f.name;
  a.click();
}
