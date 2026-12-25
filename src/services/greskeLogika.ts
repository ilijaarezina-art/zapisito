/** Izveštaj o grešci. Ne sadrži nalog ni tekst beležaka, samo ono što treba da se greška nađe. */
export interface Izvestaj { verzija: string; platforma: string; uredjaj: string; ekran: string; poruka: string; stek: string; puta: number; }

const NAJVISE_U_REDU = 20;

// Bez interneta, prekinut zahtev i poruke pregledača nisu greške aplikacije
const NEVAZNO = /network request failed|failed to fetch|load failed|networkerror|abort|resizeobserver loop|^script error\.?$/i;
const TUDJ_KOD = /(chrome|moz|safari-web)-extension:\/\//;

/** Navodnici mogu da sadrže ono što je korisnik upisao, a mejl i telefon mogu da se nađu bilo gde. */
export function bezLicnog(t: string): string {
  if (/JSON/.test(t)) return 'Neispravan JSON zapis';
  return t
    .replace(/[^\s@"']+@[^\s@"']+\.[^\s@"']+/g, '[mejl]')
    .replace(/(["'`„“”])([^"'`„“”]*)["'`“”]/g, (sve, _n, x) => (/^[\w$.#-]{1,40}$/.test(x) && !/^[\d.-]+$/.test(x) ? sve : '[tekst]'))
    .replace(/\+?\d[\d\s/-]{4,}\d/g, '[broj]');
}

/** Najviše 12 mesta u kodu, bez adresa i putanja. Prvi redovi steka ponavljaju poruku, pa se preskaču. */
export function skratiStek(stek: string): string {
  return stek.split('\n').map(r => r.trim())
    .filter(r => /^at |@.*:\d+/.test(r))
    .slice(0, 12)
    .map(r => r.replace(/(?:[a-z-]+:\/\/|\/)[^\s()]*\/([^/\s()]+)/gi, '$1').replace(/\?[^\s():]*/g, '').slice(0, 160))
    .join('\n');
}

export function napraviIzvestaj(greska: unknown, okolnosti: Pick<Izvestaj, 'verzija' | 'platforma' | 'uredjaj' | 'ekran'>): Izvestaj | null {
  const e = (greska && typeof greska === 'object' ? greska : {}) as { name?: unknown; message?: unknown; stack?: unknown };
  const tekst = typeof greska === 'string' ? greska : typeof e.message === 'string' ? e.message : '';
  const stek = typeof e.stack === 'string' ? e.stack : '';
  if (e.name === 'AbortError' || NEVAZNO.test(tekst) || TUDJ_KOD.test(stek)) return null;
  const ime = typeof e.name === 'string' && /^\w{1,40}$/.test(e.name) ? e.name : 'Greška';
  return { ...okolnosti, poruka: `${ime}: ${bezLicnog(tekst) || 'bez opisa'}`.slice(0, 300), stek: skratiStek(stek), puta: 1 };
}

const isti = (a: Izvestaj, b: Izvestaj) => a.poruka === b.poruka && a.stek === b.stek && a.verzija === b.verzija && a.ekran === b.ekran;

/** Ista greška povećava broj ponavljanja, da jedna petlja ne zatrpa server. Najstarije ispadaju. */
export function dodajIzvestaj(red: Izvestaj[], x: Izvestaj): Izvestaj[] {
  if (red.some(y => isti(x, y))) return red.map(y => (isti(x, y) ? { ...y, puta: Math.min(100, y.puta + 1) } : y));
  return [...red, x].slice(-NAJVISE_U_REDU);
}

/** „Chrome 131, Windows“ umesto celog potpisa pregledača. */
export function opisPregledaca(ua: string): string {
  const v = (r: RegExp) => ua.match(r)?.[1];
  const p = v(/Edg\w*\/(\d+)/) ? `Edge ${v(/Edg\w*\/(\d+)/)}`
    : v(/SamsungBrowser\/(\d+)/) ? `Samsung Internet ${v(/SamsungBrowser\/(\d+)/)}`
    : v(/Firefox\/(\d+)/) ? `Firefox ${v(/Firefox\/(\d+)/)}`
    : v(/(?:Chrome|CriOS)\/(\d+)/) ? `Chrome ${v(/(?:Chrome|CriOS)\/(\d+)/)}`
    : v(/Version\/(\d+).*Safari/) ? `Safari ${v(/Version\/(\d+).*Safari/)}` : 'Pregledač';
  const s = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return s ? `${p}, ${s}` : p;
}
