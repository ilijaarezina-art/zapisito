/**
 * Izgovoren datum u pravilnom zapisu: "petnaestog marta dve hiljade dvadeset šeste" i "15 mart 2026"
 * postaju "15. marta 2026." i "15. mart 2026.", a "15 3 2026" i "petnaestog trećeg" "15. 3. 2026." i "15. 3."
 * Menja se samo ono što je sigurno datum. Količine, cene, vreme i telefoni ostaju kako jesu.
 */

const MESECI = [
  'januar(?:a|u|om)?', 'februar(?:a|u|om)?', 'mart(?:a|u|om)?', 'april(?:a|u|om)?', 'maj(?:a|u|em)?', 'jun(?:i|a|u|om)?', 'jul(?:i|a|u|om)?', 'avgust(?:a|u|om)?',
  'septemb(?:ar|ra|ru|rom)', 'oktob(?:ar|ra|ru|rom)', 'novemb(?:ar|ra|ru|rom)', 'decemb(?:ar|ra|ru|rom)'
].map(m => new RegExp(`^${m}$`));
const DO_20 = ['prv', 'drug', 'treć', 'četvrt', 'pet', 'šest', 'sedm', 'osm', 'devet', 'deset', 'jedanaest', 'dvanaest', 'trinaest', 'četrnaest', 'petnaest', 'šesnaest', 'sedamnaest', 'osamnaest', 'devetnaest', 'dvadeset'];
const OSNOVNI: Record<string, number> = { jedan: 1, dva: 2, tri: 3, četiri: 4, sedam: 7, osam: 8 };
const DESETICE: Record<string, number> = { dvadeset: 20, trideset: 30, četrdeset: 40, pedeset: 50, šezdeset: 60, sedamdeset: 70, osamdeset: 80, devedeset: 90 };
const DANA_U_MESECU = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Iza ovoga broj nije datum: "do 15 3 metra", "15. marta 2000 dinara". */
const JEDINICA = '(?:din|rsd|eur|evr|€|%|kg|kil|gr|dkg|l(?![a-zšđčćž])|lit|m(?![a-zšđčćž])|m[23²³]|met[ar]|cm|mm|km|kvadrat|kubik|kom|pak|džak|kes|ton|sat|min|h(?![a-zšđčćž])|čas|hiljad|puta|dana(?![a-zšđčćž])|nedelj|mesec)';
const pocinjeJedinicom = new RegExp(`^${JEDINICA}`, 'i');

const ispravan = (dan: number, mesec: number) => mesec >= 1 && mesec <= 12 && dan >= 1 && dan <= DANA_U_MESECU[mesec - 1];

type Oblik = 'cifra' | 'cifraTacka' | 'osnovni' | 'og' | 'i' | 'e';
interface Broj { n: number; oblik: Oblik; do: number }

/** Broj od jedne reči: 15, 15., 15-og, petnaest, petnaestog, petnaesti, petnaeste. */
function jednaRec(rec: string, tacka: boolean): { n: number; oblik: Oblik } | null {
  const c = /^(\d{1,2})(?:-?(og|eg|tog|ti|i|te|e))?$/.exec(rec);
  if (c) return { n: +c[1], oblik: !c[2] ? (tacka ? 'cifraTacka' : 'cifra') : /g$/.test(c[2]) ? 'og' : /i$/.test(c[2]) ? 'i' : 'e' };
  if (OSNOVNI[rec]) return { n: OSNOVNI[rec], oblik: 'osnovni' };
  const r = /^(.+?)(og|eg|i|e|a|u)?$/.exec(rec);
  if (!r) return null;
  // Kratak naziv bez nastavka je osnovni broj ("pet"), a "prv" i "drug" sami ne znače ništa
  const n = DO_20.indexOf(r[1]) + 1 || DESETICE[r[1]] || 0;
  if (!n || (!r[2] && (n <= 4 || n === 7 || n === 8))) return null;
  return { n, oblik: !r[2] ? 'osnovni' : /g$/.test(r[2]) ? 'og' : r[2] === 'i' ? 'i' : 'e' };
}

function srediRed(red: string): string {
  // Zapisi sa crticom, kosom crtom ili bez razmaka
  const kraj = (posle: string) => (/^[,;:)]/.test(posle) ? '' : '.');
  red = red
    .replace(/(?<![\d.,:/-])((?:19|20)\d{2})-(\d{1,2})-(\d{1,2})(?![\d-])/g, (c, g, m, d) => (ispravan(+d, +m) ? `${+d}. ${+m}. ${g}.` : c))
    .replace(/(?<![\d.,:/-])(\d{1,2})([./-])\s?(\d{1,2})\2\s?((?:19|20)\d{2})(?!\d)\.?/g, (c, d, _z, m, g, mesto: number, ceo: string) =>
      ispravan(+d, +m) ? `${+d}. ${+m}. ${g}${kraj(ceo.slice(mesto + c.length))}` : c)
    .replace(new RegExp(`(?<![\\d.,:])(\\d{1,2})\\.(\\d{1,2})\\.(?!\\d)(?!\\s*${JEDINICA})`, 'gi'), (c, d, m) => (ispravan(+d, +m) ? `${+d}. ${+m}.` : c))
    // "završiti do 15 3", "dana 15.3"
    .replace(new RegExp(`(?<![a-zšđčćž])((?:do|dana|datum(?:a|om|u)?|rok(?:a|om|u)?(?: je)?)\\s+)(\\d{1,2})[. ](\\d{1,2})(?=\\s*(?:$|[,;!?]))`, 'gi'), (c, pre, d, m) =>
      ispravan(+d, +m) ? `${pre}${+d}. ${+m}.` : c);

  const r = red.split(/(\s+)/);
  const rec = (i: number) => (r[i] || '').toLowerCase().replace(/^[(„"]+/, '').replace(/[.,;:!?)“"]+$/, '');
  const znak = (i: number) => /[.,;:!?)“"]*$/.exec(r[i] || '')![0];
  const spojiv = (i: number) => /^\.?$/.test(znak(i));
  const mesec = (i: number) => MESECI.findIndex(m => m.test(rec(i))) + 1;
  const jeRedni = (i: number) => ['og', 'i'].includes(jednaRec(rec(i), false)?.oblik || '');

  /** Broj od jedne ili dve reči, duži prvi: "dvadeset petog" je 25, a ne 20. */
  const brojevi = (i: number): Broj[] => {
    const a = jednaRec(rec(i), znak(i).startsWith('.'));
    if (!a) return [];
    const l: Broj[] = [{ ...a, do: i }];
    if (a.n >= 20 && a.n % 10 === 0 && (a.oblik === 'osnovni' || a.oblik === 'cifra') && !znak(i)) {
      const k = rec(i + 2) === 'i' ? i + 4 : i + 2;
      const b = jednaRec(rec(k), znak(k).startsWith('.'));
      if (b && b.n < 10 && !b.oblik.startsWith('cifra')) l.unshift({ n: a.n + b.n, oblik: b.oblik, do: k });
    }
    return l;
  };

  const godina = (i: number): { n: number; do: number; redni: boolean } | null => {
    let g: { n: number; do: number; redni: boolean } | null = null;
    if (/^(?:19|20)\d{2}$/.test(rec(i))) g = { n: +rec(i), do: i, redni: false };
    const hiljada = (k: number) => /^hiljad[aeu]$/.test(rec(k));
    let osnova = 0, k = i;
    if (/^(?:dv(?:e|ije)hiljad[ae]|2000)$/.test(rec(i))) osnova = 2000;
    else if (/^(?:dve|dvije|2)$/.test(rec(i)) && !znak(i) && hiljada(i + 2)) { osnova = 2000; k = i + 2; }
    else if (/^(?:hiljadu|1000)$/.test(rec(i)) && /^(?:devetsto|900)$/.test(rec(i + 2))) { osnova = 1900; k = i + 2; }
    if (osnova && !znak(k)) {
      const j = rec(k + 2) === 'i' ? k + 4 : k + 2;
      const b = brojevi(j)[0];
      // Iza "2000" cifra je verovatnije količina, osim kad je napisana kao redni broj
      if (b && b.n > 0 && !['og', 'i'].includes(b.oblik)) g = { n: osnova + b.n, do: b.do, redni: b.oblik === 'e' || b.oblik === 'cifraTacka' };
      else if (!g && osnova === 2000 && /^godin[eiu]$/.test(rec(k + 2))) g = { n: 2000, do: k, redni: true };
    }
    return g && !pocinjeJedinicom.test(rec(g.do + 2)) ? g : null;
  };
  const saGodinom = (g: { n: number; do: number }) => {
    const z = znak(g.do).replace(/^\./, '');
    return `${g.n}${kraj(z)}${z}`;
  };

  const datumOd = (i: number): { tekst: string; do: number } | null => {
    for (const d of brojevi(i)) {
      if (!spojiv(d.do)) continue;
      const j = d.do + 2;
      const m = mesec(j);
      if (m && ispravan(d.n, m)) {
        const g = spojiv(j) ? godina(j + 2) : null;
        // "zovi u 5 Marta dolazi": ime, a ne mesec
        if (!g && /^(?:Marta|Maja)/.test(r[j])) continue;
        const naziv = r[j].slice(0, r[j].length - znak(j).length).toLowerCase();
        return { tekst: `${d.n}. ${naziv}${g ? ` ${saGodinom(g)}` : znak(j)}`, do: g ? g.do : j };
      }
      if (d.oblik === 'osnovni') continue;
      const mb = brojevi(j)[0];
      if (!mb || mb.oblik === 'osnovni' || mb.oblik === 'e' || !ispravan(d.n, mb.n)) continue;
      const g = spojiv(mb.do) ? godina(mb.do + 2) : null;
      if (g) {
        if (/^\d/.test(rec(i)) && /\d$/.test(rec(i - 2))) continue; // deo telefona
        return { tekst: `${d.n}. ${mb.n}. ${saGodinom(g)}`, do: g.do };
      }
      const obaTacka = d.oblik === 'cifraTacka' && mb.oblik === 'cifraTacka' && !pocinjeJedinicom.test(rec(mb.do + 2));
      const obaOg = (d.oblik === 'og' || d.oblik.startsWith('cifra')) && mb.oblik === 'og';
      if (!obaTacka && !obaOg) continue;
      if (obaOg) {
        // "20 petog" može da bude i dvadeset peti
        if (d.oblik === 'cifra' && d.n % 10 === 0 && d.n >= 20 && mb.n < 10) continue;
        // Nabrajanje: "prvog, drugog i trećeg", "prvog drugog trećeg"
        const n = mb.do + 2;
        if (spojiv(mb.do) && jeRedni(n)) continue;
        if (/^(?:i|ili)$/.test(rec(n)) && jeRedni(n + 2) && !datumOd(n + 2)) continue;
      }
      return { tekst: `${d.n}. ${mb.n}.${znak(mb.do).replace(/^\./, '')}`, do: mb.do };
    }
    return null;
  };

  let izlaz = '';
  for (let i = 0; i < r.length; i++) {
    if (!rec(i)) { izlaz += r[i]; continue; }
    const pre = /^[(„"]*/.exec(r[i])![0];
    const d = datumOd(i);
    if (d) { izlaz += pre + d.tekst; i = d.do; continue; }
    // "u martu 2026", "2026 godine"
    const uz = mesec(i) && !znak(i) ? godina(i + 2) : null;
    if (uz) { izlaz += `${r[i]} ${saGodinom(uz)}`; i = uz.do; continue; }
    const g = godina(i);
    if (g && ((spojiv(g.do) && /^godin[eiu]$/.test(rec(g.do + 2))) || (g.redni && g.do > i))) { izlaz += pre + saGodinom(g); i = g.do; continue; }
    izlaz += r[i];
  }
  return izlaz;
}

export const srediDatume = (tekst: string) => tekst.split('\n').map(srediRed).join('\n');
