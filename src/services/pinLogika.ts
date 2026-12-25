/** Čista pravila zaključavanja, bez pristupa memoriji telefona. */

export const DUZINA_PINA = 4;
/** Koliko sekundi aplikacija sme da bude u pozadini pre nego što ponovo traži PIN. */
export const ZAKLJUCAJ_POSLE = [0, 60, 300] as const;
/** Posle ovoliko pogrešnih zaredom sledeći pokušaj čeka. */
export const BEZ_CEKANJA = 5;
const NAJDUZE_CEKANJE = 15 * 60000;

export interface Pin {
  so: string;
  otisak: string;
  posle: number;
  /** Pogrešni pokušaji zaredom. Pamte se i kad se aplikacija ugasi. */
  pogresnih: number;
  cekaDo: number;
}

const K = new Uint32Array(64), H0 = new Uint32Array(8);
{
  // Konstante SHA-256: razlomljeni delovi kvadratnih i kubnih korena prvih prostih brojeva
  const deo = (x: number) => ((x - Math.floor(x)) * 0x100000000) >>> 0;
  for (let n = 2, i = 0; i < 64; n++) {
    let prost = true;
    for (let d = 2; d * d <= n; d++) if (n % d === 0) { prost = false; break; }
    if (!prost) continue;
    if (i < 8) H0[i] = deo(Math.sqrt(n));
    K[i++] = deo(Math.cbrt(n));
  }
}

/** SHA-256 za običan ASCII tekst. Isti rezultat na telefonu i u pregledaču, bez dodatnog modula. */
export function sha256(t: string): string {
  const duzina = t.length, blokova = ((duzina + 8) >> 6) + 1;
  const r = new Uint32Array(blokova * 16);
  for (let i = 0; i < duzina; i++) r[i >> 2] |= (t.charCodeAt(i) & 255) << (24 - (i % 4) * 8);
  r[duzina >> 2] |= 0x80 << (24 - (duzina % 4) * 8);
  r[blokova * 16 - 1] = duzina * 8;
  const h = Uint32Array.from(H0), w = new Uint32Array(64);
  const rot = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let b = 0; b < blokova; b++) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { w[i] = r[b * 16 + i]; continue; }
      const x = w[i - 15], y = w[i - 2];
      w[i] = w[i - 16] + (rot(x, 7) ^ rot(x, 18) ^ (x >>> 3)) + w[i - 7] + (rot(y, 17) ^ rot(y, 19) ^ (y >>> 10));
    }
    let [A, B, C, D, E, F, G, H] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (H + (rot(E, 6) ^ rot(E, 11) ^ rot(E, 25)) + ((E & F) ^ (~E & G)) + K[i] + w[i]) | 0;
      const t2 = ((rot(A, 2) ^ rot(A, 13) ^ rot(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0;
      H = G; G = F; F = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0;
    }
    [A, B, C, D, E, F, G, H].forEach((x, i) => { h[i] += x; });
  }
  return [...h].map(x => x.toString(16).padStart(8, '0')).join('');
}

export function otisakPina(pin: string, so: string): string {
  let o = `${so}:${pin}`;
  for (let i = 0; i < 500; i++) o = sha256(`${so}:${o}`);
  return o;
}

export const napraviPin = (pin: string, so: string, posle = 60): Pin => ({ so, otisak: otisakPina(pin, so), posle, pogresnih: 0, cekaDo: 0 });

/** Koliko milisekundi još mora da se čeka. Pomeren sat ne sme da produži čekanje preko najdužeg. */
export const josCeka = (p: Pin, sada: number) => (p.cekaDo - sada > NAJDUZE_CEKANJE ? NAJDUZE_CEKANJE : Math.max(0, p.cekaDo - sada));

export function pokusaj(p: Pin, pin: string, sada: number): { ok: boolean; pin: Pin } {
  if (josCeka(p, sada)) return { ok: false, pin: p };
  if (otisakPina(pin, p.so) === p.otisak) return { ok: true, pin: { ...p, pogresnih: 0, cekaDo: 0 } };
  const pogresnih = p.pogresnih + 1;
  const ceka = pogresnih < BEZ_CEKANJA ? 0 : Math.min(NAJDUZE_CEKANJE, 30000 * 2 ** (pogresnih - BEZ_CEKANJA));
  return { ok: false, pin: { ...p, pogresnih, cekaDo: ceka ? sada + ceka : 0 } };
}

/** Lako se pogađa: četiri iste cifre ili cifre po redu. */
export const lakPin = (pin: string) => /^(\d)\1+$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);

/** Neispravan zapis se ne prihvata kao „nema PIN-a“, nego ostaje zaključano. */
export function procitajPin(raw: string | null): Pin | null {
  if (raw === null) return null;
  try {
    const p = JSON.parse(raw);
    if (typeof p?.so === 'string' && typeof p.otisak === 'string') {
      return { so: p.so, otisak: p.otisak, posle: ZAKLJUCAJ_POSLE.includes(p.posle) ? p.posle : 60, pogresnih: Number(p.pogresnih) || 0, cekaDo: Number(p.cekaDo) || 0 };
    }
  } catch (e) { /* ispod */ }
  return { so: '', otisak: '', posle: 60, pogresnih: 0, cekaDo: 0 };
}

export const vremeCekanja = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
};
