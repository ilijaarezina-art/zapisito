import type { StavkaSpecifikacije } from './storage';

export interface ParsiraniPodsetnik {
  naslov?: string;
  klijent_ime: string;
  klijent_telefon?: string | null;
  lokacija: string;
  iznos: number;
  valuta: 'RSD' | 'EUR';
  obracunaj_pdv?: boolean;
  pdv_procenat?: number;
  pdv_iznos?: number;
  ukupno_sa_pdv?: number;
  je_kapara: boolean;
  kapara_iznos?: number;
  rok_datum: string | null;
  /** Šta je od termina stvarno izgovoreno, a šta je dopunjeno podrazumevanim. */
  ima_dan?: boolean;
  ima_vreme?: boolean;
  opis_zadatka: string;
  napomene?: string;
  stavke?: StavkaSpecifikacije[];
  tip_zabelezke: 'posao' | 'nabavka' | 'zakazano';
}

const SLOVO = 'a-zšđčćž';
/** Kraj cele reči: \\b u JavaScript-u ne poznaje naša slova. */
const KRAJ = `(?![${SLOVO}0-9²])`;

const MERE: [string, string][] = [
  ['m²', 'm2|m²|kvadrat(?:a|nih metara|ni metar)?|kv'], ['m³', 'm3|m³|kubik(?:a|e)?'], ['kg', 'kg|kil[oae]|kilogram(?:a|i)?'], ['gr', 'gr?|gram(?:a|i)?'],
  ['deka', 'deka|dkg'], ['t', 'ton[aeu]'], ['ml', 'ml|mililitar(?:a)?'], ['l', 'l|litar(?:a)?|litr[ae]'], ['m', 'm|metar(?:a)?|metra'],
  ['kom', 'kom|komad(?:a|i)?'], ['pak', 'pak|paket(?:a|i)?|pakovanj[ea]'], ['kutija', 'kutij[aeu]'], ['džak', 'd[zž]ak(?:a|ova|ovi)?|vreć[aeu]|vrec[aeu]'], ['kanta', 'kant[aeiu]'],
  ['flaša', 'fla[sš][aeu]|boc[aeu]'], ['glavice', 'glavic[aeu]'], ['veza', 'vez[aeu]'], ['čaša', 'čaš[aeu]'], ['kesa', 'kes(?:ic)?[aeu]'], ['tegla', 'tegl[aeiu]'],
  ['konzerva', 'konzerv[aeiu]'], ['tuba', 'tub[aeu]'], ['rolna', 'roln[aeiu]|rol[aeu]'], ['gajba', 'gajb[aeiu]'], ['limenka', 'limenk[aeiu]'], ['sat', 'sat(?:a|i)?|h'], ['dan', 'dan(?:a)?|dnevnic[aeu]']
];
const MERA = `(?:${MERE.map(m => m[1]).join('|')})${KRAJ}`;
const NOVAC = `(?:din|rsd|eur|evra|evro|evr|€)${KRAJ}`;
const BROJ = '\\d+(?:[.,]\\d+)?(?![\\d.,]*\\s*(?:%|posto))';
const uBroj = (t: string) => parseFloat(t.replace(',', '.'));
const veliko = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const mera = (t?: string) => (t ? MERE.find(m => new RegExp(`^(?:${m[1]})$`, 'i').test(t))?.[0] || t.toLowerCase() : 'kom');
const jeEvro = (t?: string) => /^(?:e|€)/i.test(t || '');

// ---------------- Brojevi izgovoreni rečima ----------------

const RECI_BROJEVI: Record<string, number> = {
  jedan: 1, jedna: 1, jedno: 1, jednu: 1, jednog: 1, dva: 2, dve: 2, dvije: 2, tri: 3, četiri: 4, cetiri: 4, pet: 5, šest: 6, sest: 6, sedam: 7, osam: 8, devet: 9,
  deset: 10, jedanaest: 11, dvanaest: 12, trinaest: 13, četrnaest: 14, cetrnaest: 14, petnaest: 15, šesnaest: 16, sesnaest: 16, sedamnaest: 17, osamnaest: 18, devetnaest: 19,
  dvadeset: 20, trideset: 30, četrdeset: 40, cetrdeset: 40, pedeset: 50, šezdeset: 60, sezdeset: 60, sedamdeset: 70, osamdeset: 80, devedeset: 90,
  sto: 100, stotinu: 100, dvesta: 200, dvjesta: 200, dvesto: 200, trista: 300, tristo: 300, četiristo: 400, cetiristo: 400, petsto: 500, šesto: 600, šeststo: 600, sesto: 600, seststo: 600,
  sedamsto: 700, osamsto: 800, devetsto: 900
};
const HILJADA = /^(?:h?iljad(?:a|e|u)|som(?:a|ova)?)$/;
const MILION = /^milion(?:a|i)?$/;
const CIFRE = /^\d+(?:[.,]\d+)?$/;
const JEDAN = /^jed(?:an|na|no|nu|nog)$/;
/** "Sto" je i nameštaj, a "šesto" i redni broj: broj su samo uz meru, novac ili "po". */
const DVOSMISLEN = /^(?:sto|[šs]esto|som|soma)$/;

/**
 * "krečenje dvesta kvadrata po trista dinara" postaje "krečenje 200 kvadrata po 300 dinara".
 * Kod termina "i po" i "pola" označavaju vreme, a ne količinu.
 */
export function reciUBrojeve(tekst: string, termin = false): string {
  const r = tekst.split(/(\s+)/).filter(x => x !== '');
  const cista = (i: number) => (r[i] || '').toLowerCase().replace(/[,.;:!?]+$/, '');
  const rep = (i: number) => (r[i] || '').slice(cista(i).length);
  const jeRazmak = (i: number) => /^[^\S\n]+$/.test(r[i] || '');
  const jeBroj = (i: number) => CIFRE.test(cista(i)) || cista(i) in RECI_BROJEVI || HILJADA.test(cista(i));
  const uzMeru = new RegExp(`^(?:${MERA}|${NOVAC}|dinar|evr)`, 'i');
  let izlaz = '';
  for (let i = 0; i < r.length; i++) {
    let ukupno = 0, deo = 0, delilac = 1, k = -1, kraj = '';
    let j = i;
    while (j < r.length) {
      const w = cista(j);
      const v = RECI_BROJEVI[w];
      const prvi = k < 0;
      if (CIFRE.test(w) && (prvi ? jeRazmak(j + 1) && !rep(j) && (HILJADA.test(cista(j + 2)) || MILION.test(cista(j + 2))) : ukupno > 0 && deo === 0 && uBroj(w) < 1000)) {
        deo = uBroj(w.replace(/\.(?=\d{3}$)/, '')); delilac = 1;
      } else if (v !== undefined && (v < 10 ? deo % 10 === 0 && (deo % 100 === 0 || deo % 100 >= 20) : v < 100 ? deo % 100 === 0 : deo === 0) && (prvi || deo > 0 || ukupno > 0)) {
        deo += v; delilac = 1;
      } else if (/^stotin[ae]$/.test(w) && deo > 1 && deo < 10) { deo *= 100; delilac = 100; }
      else if (HILJADA.test(w) && ukupno % 1e6 === 0 && (deo > 0 || !/^som/.test(w))) { ukupno += (deo || 1) * 1000; deo = 0; delilac = 1000; }
      else if (MILION.test(w) && ukupno === 0) { ukupno = (deo || 1) * 1e6; deo = 0; delilac = 1e6; }
      else break;
      k = j;
      kraj = rep(j);
      if (kraj || !jeRazmak(j + 1)) break;
      // "dvadeset i pet", "hiljadu i dvesta"; "dva i tri" ostaje kako jeste
      const veza = cista(j + 2) === 'i' && !rep(j + 2) && jeRazmak(j + 3) && (deo % 100 >= 20 && deo % 10 === 0 ? RECI_BROJEVI[cista(j + 4)] < 10 : deo === 0 && ukupno > 0 && jeBroj(j + 4));
      j += veza ? 4 : 2;
    }
    const cifra = k < 0 && CIFRE.test(cista(i));
    let vrednost = cifra ? uBroj(cista(i)) : ukupno + deo;
    let ima = k >= 0;
    if (cifra) { k = i; kraj = rep(i); }
    if (ima && k === i) {
      const pre = cista(i - 2), posle = cista(i + 2);
      if (DVOSMISLEN.test(cista(i)) && !uzMeru.test(posle) && !/^(?:po|u)$/.test(pre)) ima = false;
      if (termin && JEDAN.test(cista(i)) && !/^(?:u|do|pola|oko)$/.test(pre)) ima = false;
    }
    // "dva i po", "hiljadu i po"
    if ((ima || cifra) && !termin && !kraj && cista(k + 2) === 'i' && cista(k + 4) === 'po' && (!jeBroj(k + 6) || HILJADA.test(cista(k + 6)))) {
      vrednost += delilac / 2; k += 4; kraj = rep(k); ima = true;
      if (HILJADA.test(cista(k + 2))) { vrednost *= 1000; k += 2; kraj = rep(k); }
    }
    if (!ima && !termin && /^(?:pola|četvrt|cetvrt|frtalj)$/.test(cista(i)) && !rep(i) && (new RegExp(`^${MERA}`, 'i').test(cista(i + 2)) || HILJADA.test(cista(i + 2)))) {
      ima = true; k = i; kraj = '';
      vrednost = cista(i) === 'pola' ? 0.5 : 0.25;
      if (HILJADA.test(cista(i + 2))) { vrednost *= 1000; k = i + 2; kraj = rep(k); }
    }
    if (!ima) { izlaz += r[i]; continue; }
    izlaz += String(Math.round(vrednost * 1000) / 1000).replace('.', ',') + kraj;
    i = k;
  }
  if (termin) return izlaz;
  // "kilo i po", "2 kila i po", i samo "kilo jabuka"
  const JEDNA = `(?:kilo|kilogram|litar|metar)`;
  return izlaz
    .replace(new RegExp(`(\\d+)\\s+(${MERA})\\s+i\\s+po(?=\\s|$|[,.;])(?!\\s+\\d)`, 'gi'), '$1,5 $2')
    .replace(new RegExp(`(?<![${SLOVO}\\d])(?<!\\d\\s*)(?<!po\\s)(${JEDNA})\\s+i\\s+po(?=\\s|$|[,.;])(?!\\s+\\d)`, 'gi'), '1,5 $1')
    .replace(new RegExp(`(?<![${SLOVO}\\d])(?<!\\d\\s*)(?<!po\\s)(${JEDNA})${KRAJ}`, 'gi'), '1 $1');
}

// ---------------- Dan i vreme ----------------

const MESECI = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septemb', 'oktob', 'novemb', 'decemb'];
const MESEC = `(?:${MESECI.join('|')})[a-z]*`;
const REDNI = ['prv', 'drug', 'treć', 'četvrt', 'pet', 'šest', 'sedm', 'osm', 'devet', 'deset', 'jedanaest', 'dvanaest', 'trinaest', 'četrnaest', 'petnaest', 'šesnaest', 'sedamnaest', 'osamnaest', 'devetnaest', 'dvadeset'];
const DATUM = new RegExp(`(?<!\\d)(\\d{1,2})\\.?\\s*(?:(${MESEC})|(?<=\\.\\s*)(\\d{1,2})\\.)(?:\\s*(20\\d{2})\\.?)?(?:\\s*godine)?${KRAJ}`, 'i');
const ZA_KOLIKO = new RegExp(`(?<![${SLOVO}0-9])za\\s+(?:(\\d{1,3})\\s+(dan|nedelj|mesec)[a-z]*|(nedelju)\\s+dana|(mesec)\\s+dana)${KRAJ}`, 'i');
const SLEDECE_NEDELJE = new RegExp(`(?<![${SLOVO}0-9])(?:sledeće|sledece|iduće|iduce|naredne)\\s+(?:nedelje|sedmice)${KRAJ}`, 'i');
const SATI = `(?:\\s*(?:h|sati|sata|sat|časova|časa|čas)${KRAJ})?`;

/** "u pola 5", "u 15 do 6", "u 14 i 30", "u podne" u "u 16:30" oblik, a "petnaestog januara" u "15. januara". */
function srediVreme(tekst: string): string {
  const U = `(?<![${SLOVO}0-9])(?:u|oko)\\s+`;
  const dve = (n: number) => String(n).padStart(2, '0');
  const pre = (sat: string) => (+sat + 23) % 24 || (+sat === 1 ? 12 : 0);
  return tekst
    .replace(new RegExp(`(?<![${SLOVO}])(?:(20|30|dvadeset|trideset)\\s+)?(${REDNI.join('|')})(?:og|eg)\\s+(?=${MESEC})`, 'gi'), (_c, desetica, redni) =>
      `${(/^(?:20|dv)/i.test(desetica || '') ? 20 : desetica ? 30 : 0) + REDNI.indexOf(redni.toLowerCase()) + 1}. `)
    .replace(new RegExp(`(?<![${SLOVO}])tridesetog\\s+(?=${MESEC})`, 'gi'), '30. ')
    .replace(new RegExp(`${U}pola\\s+(\\d{1,2})(?!\\d)${SATI}`, 'gi'), (_c, n) => `u ${pre(n)}:30`)
    .replace(new RegExp(`${U}(\\d{1,2}|frtalj|četvrt)\\s+do\\s+(\\d{1,2})(?!\\d)${SATI}`, 'gi'), (c, m, n) => {
      const minuta = /\d/.test(m) ? +m : 15;
      return minuta > 0 && minuta <= 30 && minuta % 5 === 0 ? `u ${pre(n)}:${dve(60 - minuta)}` : c;
    })
    .replace(new RegExp(`${U}(\\d{1,2})${SATI}\\s+i\\s+(?:po|pola|petnaest)${KRAJ}`, 'gi'), (_c, n) => `u ${n}:30`)
    .replace(new RegExp(`${U}(\\d{1,2})${SATI}\\s+i\\s+(\\d{1,2})(?:\\s*min[a-z]*)?${KRAJ}`, 'gi'), (c, n, m) => (+m < 60 && (+m >= 10 || +m === 5 || /min/i.test(c)) ? `u ${n}:${dve(+m)}` : c))
    .replace(new RegExp(`${U}(\\d{1,2})\\s+(00|15|30|45)${KRAJ}`, 'gi'), 'u $1:$2')
    .replace(new RegExp(`${U}podne${KRAJ}`, 'gi'), 'u 12:00')
    .replace(new RegExp(`(?<![${SLOVO}0-9])oko\\s+(?=\\d{1,2}(?::\\d{2})?(?:\\s*(?:h|sati|sata|sat|časova|časa)${KRAJ}|\\s*$|,))`, 'gi'), 'u ');
}

/** Govor daje "dinara" i "1.200", a šabloni ispod čekaju "din" i 1200. */
function skratiZaSablone(tekst: string): string {
  return tekst
    .replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1')
    .replace(/(^|[\s\d])dinar(?:a|i|e|ima)?(?![a-zšđčćž])/gi, '$1din')
    .replace(/(^|[\s\d])evr(?:a|i|o)(?![a-zšđčćž])/gi, '$1evra');
}

const reci = (izraz: string, z = 'i') => new RegExp(`(?<![${SLOVO}0-9])(?:${izraz})(?![${SLOVO}0-9])`, z);

const DAN = 'danas|sutra|prekosutra|(?:u\\s+)?(?:nedelj[aue]|ponedeljak|utorak|sred[aue]|četvrtak|petak|subot[aue])';
const DEO_DANA = 'ujutr[uo]|popodne|posle\\s+podne|uveče|večeras';
// Reči koje u rečenici o terminu stoje uz ime ili umesto njega
const NIJE_IME = reci(`${DAN}|${DEO_DANA}|jutro|veče|noć|podne|sledeć[a-z]*|mene|meni|mi|me|njega|nas|vas|posla|posao|rad|radovi|majstora|kuće|kuce|stana|radnje|prodavnice|nabavku|materijal|treba|imam|dolazi|dolazim|idem|zove|zovi|pozvati|pozovi|podseti|podsetnik|broj|telefon|tel|mob|adresa|ulica|grad|servis|popravka|montaža|ugradnja|zamena|pregled|sastanak|dogovor|isporuka|[a-zšđčćž]+nje`);
const NAJAVA = /^(?:zakaži|zakazi|zakazati|zakazano|zakazan|termin)(?![a-zšđčćž])[\s,:]*/i;

/**
 * Ime sa početka teksta. Prezime se uzima samo ako je napisano velikim slovom
 * (tako ga daje prepoznavanje govora) ili se završava na -ić, da "Marko servis" ne postane ime.
 */
function imeSaPocetka(tekst: string): string {
  const [prva = '', druga = ''] = tekst.trim().split(/\s+/);
  const cista = prva.replace(/[,.;:]+$/, '');
  if (!/^[a-zšđčćž]{3,}$/i.test(cista) || NIJE_IME.test(cista)) return '';
  const prezime = druga.replace(/[,.;:]+$/, '');
  const ima = cista === prva && /^[a-zšđčćž]{3,}$/i.test(prezime) && !NIJE_IME.test(prezime)
    && (/^[A-ZŠĐČĆŽ]/.test(prezime) || /ić(?:a|u|em)?$/.test(prezime));
  return [cista, ...(ima ? [prezime] : [])].map(x => x.charAt(0).toUpperCase() + x.slice(1)).join(' ');
}

/** "u Smederevu", "na adresi Knez Mihailova 12". Bez velikog slova i broja ("u kupatilu") računa se samo uz reč adresa. */
function lokacijaIz(opis: string): string {
  const m = reci('na\\s+adresi|adresa|ulica|grad|u|na').exec(opis);
  if (!m) return '';
  const mesto = opis.slice(m.index + m[0].length).split(/[,;\n]|\.\s/)[0].replace(/^[\s:]+|[\s.]+$/g, '');
  if (mesto.length < 3 || !(/^adresa|adresi$|^ulica/i.test(m[0]) || /^[A-ZŠĐČĆŽ]|\d$/.test(mesto))) return '';
  // Posle imena mesta može da ide opis posla: "u Smederevu servis bojlera"
  const deo = /^((?:[A-ZŠĐČĆŽ0-9]\S*\s*)+)/.exec(mesto)?.[1].trim();
  return (deo && !/\d$/.test(mesto) ? deo : mesto).replace(/^./, x => x.toUpperCase());
}

/** Opis termina bez onoga što već stoji u svojim poljima. Ono što nije prepoznato ostaje. */
function opisTermina(tekst: string, ime: string, telefon: string, imaDan: boolean, imaVreme: boolean, imaDeoDana: boolean): string {
  let o = tekst.trim().replace(NAJAVA, '');
  if (imaDan) o = o.replace(new RegExp(`(?:u\\s+)?${DATUM.source}`, 'i'), ' ').replace(ZA_KOLIKO, ' ').replace(SLEDECE_NEDELJE, ' ');
  if (telefon) o = o.replace(telefon, ' ').replace(reci('(?:broj\\s+)?(?:telefona?|tel)|broj'), ' ');
  if (ime) o = o.replace(reci(`(?:(?:kod|za|klijent|kupac|investitor)\\s+)?${ime}`), ' ');
  if (imaDan) o = o.replace(new RegExp(`(?<!sledeć[aeiu]g?\\s)${reci(DAN).source}`, 'i'), ' ');
  if (imaVreme) o = o.replace(/(?<![a-zšđčćž0-9])u\s+\d{1,2}(?:[:.]\d{2})?(?!\d)(?:\s*(?:h|sati|sata|sat|časova|časa)(?![a-zšđčćž]))?/i, ' ');
  if (imaDeoDana) o = o.replace(reci(DEO_DANA), ' ');
  o = o.replace(/\s+([,.;:])/g, '$1').replace(/([,;:])(?:\s*[,;:.])+/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,.;:]+|[\s,;:]+$/g, '');
  return o.charAt(0).toUpperCase() + o.slice(1);
}

interface Artikal { opis: string; broj?: string; mera?: string }

/** "2 hleba mleko 1 litar" su dva artikla i kad između nije bilo pauze. */
function razdvojiArtikle(tekst: string): Artikal[] {
  const lista: Artikal[] = [];
  const napred = new RegExp(`^(${BROJ})\\s*(${MERA})?\\s+(\\S.*)$`, 'i');
  const nazad = new RegExp(`^(.*?\\S)\\s+(${BROJ})\\s*(${MERA})?(?=\\s|$)\\s*(.*)$`, 'i');
  const samoKolicina = new RegExp(`^(${BROJ})\\s*(${MERA})?$`, 'i');
  // "2 hleba mleko 1 litar": količina stoji posle naziva, pa poslednja reč pre nje počinje nov artikal
  const kolicinaPosle = new RegExp(`(?:^|\\s)${BROJ}\\s*(?:${MERA})?$`, 'i').test(tekst);
  // Količina iza koje odmah ide nov broj nema svoj naziv ispred sebe: "mleko 1 litar 2 hleba"
  const bezNaziva = new RegExp(`^${BROJ}\\s*(?:${MERA})?\\s+\\d`, 'i');
  let c = tekst.trim();
  while (c) {
    const a = napred.exec(c);
    if (a) {
      const k = a[3].search(new RegExp(`\\s${BROJ}`));
      let opis = k < 0 ? a[3] : a[3].slice(0, k);
      c = k < 0 ? '' : a[3].slice(k).trim();
      const reciOpisa = opis.trim().split(/\s+/);
      if (c && (kolicinaPosle || bezNaziva.test(c)) && reciOpisa.length > 1) {
        opis = reciOpisa.slice(0, -1).join(' ');
        c = `${reciOpisa[reciOpisa.length - 1]} ${c}`;
      }
      lista.push({ opis: opis.trim(), broj: a[1], mera: a[2] });
      continue;
    }
    const b = nazad.exec(c);
    if (!b || samoKolicina.test(c)) { lista.push({ opis: c }); break; }
    if (!b[3] && b[4]) { // "hleb 2 mleka": broj pripada onome što sledi
      lista.push({ opis: b[1] });
      c = c.slice(b[1].length).trim();
    } else {
      lista.push({ opis: b[1], broj: b[2], mera: b[3] });
      c = b[4].trim();
    }
  }
  return lista;
}

interface DeoPosla { opis: string; kolicina?: number; jed?: string; cena?: number; valuta?: 'RSD' | 'EUR'; sirovo: string }

const CENA = `(?:(?:po(?:\\s+ceni)?(?:\\s+od)?|cena(?:\\s+je)?|košta)\\s+(${BROJ})\\s*(${NOVAC})?|(${BROJ})\\s*(${NOVAC})|(${BROJ})(?=\\s*$))(?:\\s+(?:po\\s+|za\\s+)?(?:1\\s+)?${MERA})?(?=\\s|$)`;
const NAZIV = '(?!(?:po|cena|košta)\\s)(\\S(?:.*?\\S)?)(?<!\\s(?:po|cena|košta))';
const SAMO_BROJ = new RegExp(`^(${BROJ})\\s*(${MERA})?\\s+${CENA}`, 'i');
const SAMO_CENA = new RegExp(`^${CENA}`, 'i');
const SAMO_KOLICINA = new RegExp(`^(${BROJ})\\s*(${MERA})$`, 'i');
const CENA_PUTA = new RegExp(`^${NAZIV}\\s+(${BROJ})\\s*(${NOVAC})?\\s+(?:puta|x)\\s+(${BROJ})\\s*(${MERA})?(?=\\s|$)`, 'i');
const NAZIV_KOLICINA_CENA = new RegExp(`^${NAZIV}\\s+(${BROJ})\\s*(${MERA})?\\s+${CENA}`, 'i');
const KOLICINA_NAZIV_CENA = new RegExp(`^(${BROJ})\\s*(${MERA})?\\s+${NAZIV}\\s+${CENA}`, 'i');
const NAZIV_CENA = new RegExp(`^${NAZIV}\\s+${CENA}`, 'i');
const NAZIV_KOLICINA = new RegExp(`^${NAZIV}\\s+(${BROJ})\\s*(${MERA})(?=\\s|$)`, 'i');
const KOLICINA_NAZIV = new RegExp(`^(${BROJ})\\s*(${MERA})?\\s+${NAZIV}$`, 'i');

/** Jedan izgovoreni red u stavke posla. Ono što nije prepoznato ostaje kao naziv, da se nijedna reč ne izgubi. */
function deloviPosla(red: string): DeoPosla[] {
  const lista: DeoPosla[] = [];
  let c = red.trim().replace(/^(?:kupi|nabavi|stavka|treba)\s+/i, '');
  while (c) {
    if (lista.length) c = c.replace(/^(?:i|pa|zatim|plus|onda)\s+/i, '');
    // Od grupa za cenu popunjena je samo jedna
    const cena = (m: RegExpExecArray, od: number) => {
      const novac = m[od + 1] || m[od + 3];
      return { cena: uBroj(m[od] || m[od + 2] || m[od + 4]), ...(novac ? { valuta: jeEvro(novac) ? 'EUR' as const : 'RSD' as const } : {}) };
    };
    let m: RegExpExecArray | null;
    let d: Omit<DeoPosla, 'sirovo'>;
    if ((m = SAMO_BROJ.exec(c))) d = { opis: '', kolicina: uBroj(m[1]), jed: mera(m[2]), ...cena(m, 3) };
    else if ((m = SAMO_KOLICINA.exec(c))) d = { opis: '', kolicina: uBroj(m[1]), jed: mera(m[2]) };
    else if (!CIFRE.test(c) && (m = SAMO_CENA.exec(c))) d = { opis: '', ...cena(m, 1) };
    else if ((m = CENA_PUTA.exec(c))) d = { opis: m[1], kolicina: uBroj(m[4]), jed: mera(m[5]), cena: uBroj(m[2]), ...(m[3] ? { valuta: jeEvro(m[3]) ? 'EUR' : 'RSD' } : {}) };
    else {
      // Prva cena završava stavku, a posle nje počinje sledeća
      const mogucnosti = [NAZIV_KOLICINA_CENA, KOLICINA_NAZIV_CENA, NAZIV_CENA].map(x => x.exec(c));
      const kraj = Math.min(...mogucnosti.map(x => (x ? x[0].length : Infinity)));
      const [a, b, n] = mogucnosti.map(x => (x && x[0].length === kraj ? x : null));
      const brojNaPocetku = new RegExp(`^${BROJ}\\s`).test(c);
      if (b && brojNaPocetku) { m = b; d = { opis: b[3], kolicina: uBroj(b[1]), jed: mera(b[2]), ...cena(b, 4) }; }
      else if (a) { m = a; d = { opis: a[1], kolicina: uBroj(a[2]), jed: mera(a[3]), ...cena(a, 4) }; }
      else if (n) {
        m = n;
        const x = cena(n, 2);
        // "prekidač 5" je količina, a "prevoz 3000" cena
        d = n[6] && x.cena < 50 ? { opis: n[1], kolicina: x.cena, jed: 'kom' } : { opis: n[1], ...x };
      } else if ((m = NAZIV_KOLICINA.exec(c))) d = { opis: m[1], kolicina: uBroj(m[2]), jed: mera(m[3]) };
      else if ((m = KOLICINA_NAZIV.exec(c))) d = { opis: m[3], kolicina: uBroj(m[1]), jed: mera(m[2]) };
      else { lista.push({ opis: c, sirovo: c }); break; }
    }
    lista.push({ ...d, sirovo: m[0].trim() });
    c = c.slice(m[0].length).trim();
  }
  return lista;
}

type RedPosla = { opis: string; kolicina?: number | string; jed_mere?: string; jed_cena?: number | string; iznos: number };

/**
 * Dodaje izgovoreno u spisak posla. Količina ili cena rečena posle pauze ("lepak", pa "20 kg", pa "po 95 dinara")
 * dopunjava poslednju stavku, ako joj baš to nedostaje.
 */
export function dopuniPosao<T extends RedPosla>(pre: T[], izgovoreno: string): { stavke: T[]; valuta?: 'RSD' | 'EUR' } {
  const stavke = [...pre];
  const delovi = skratiZaSablone(reciUBrojeve(izgovoreno)).split(/,(?!\d)|[;\n]/).flatMap(deloviPosla);
  for (const d of delovi) {
    const zadnja = stavke[stavke.length - 1];
    const cena = d.cena || 0;
    if (!d.opis && zadnja && !Number(zadnja.jed_cena) && (d.kolicina === undefined || Number(zadnja.kolicina ?? 1) === 1)) {
      const kolicina = d.kolicina ?? (uBroj(String(zadnja.kolicina ?? 1)) || 1);
      stavke[stavke.length - 1] = { ...zadnja, kolicina, ...(d.jed ? { jed_mere: d.jed } : {}), jed_cena: cena, iznos: Math.round(kolicina * cena) };
      continue;
    }
    const kolicina = d.opis ? d.kolicina ?? 1 : 1;
    const jedinaBezBrojeva = delovi.length === 1 && d.opis && d.kolicina === undefined && !cena;
    stavke.push({
      opis: veliko(jedinaBezBrojeva ? izgovoreno.trim() : d.opis || d.sirovo), jed_mere: d.jed || 'kom', kolicina,
      jed_cena: d.opis ? cena : 0, iznos: d.opis ? Math.round(kolicina * cena) : 0, valuta: d.valuta || 'RSD'
    } as unknown as T);
  }
  return { stavke, valuta: delovi.find(d => d.valuta)?.valuta };
}

/**
 * Pametni parser prilagođen za 3 vrste zabeleški:
 * 1. 'posao' - specifikacija materijala i radova (tabela: Br, Opis, Jed. mere, Količina, Jed. cena, Ukupno, PDV)
 * 2. 'nabavka' - lista za kupovinu artikala i količina (tabela: ✓, Namirnica, Količina, Cena procena, Korpa)
 * 3. 'zakazano' - radni nalog/termin (Ime, Telefon, Adresa/Grad, Datum/Vreme, Napomena)
 */
export function parsirajTekst(tekst: string, tipKonteksta: 'posao' | 'nabavka' | 'zakazano' = 'posao'): ParsiraniPodsetnik {
  const rez: ParsiraniPodsetnik = {
    naslov: '',
    klijent_ime: '',
    klijent_telefon: null,
    lokacija: '',
    iznos: 0,
    valuta: 'RSD',
    obracunaj_pdv: true,
    pdv_procenat: 20,
    pdv_iznos: 0,
    ukupno_sa_pdv: 0,
    je_kapara: false,
    kapara_iznos: 0,
    rok_datum: null,
    opis_zadatka: tekst.trim(),
    napomene: '',
    stavke: [],
    tip_zabelezke: tipKonteksta
  };

  if (!tekst || !tekst.trim()) return rez;

  const izgovoreno = tekst.trim();
  tekst = tipKonteksta === 'zakazano' ? srediVreme(reciUBrojeve(tekst, true)) : reciUBrojeve(tekst);
  const t = tekst.toLowerCase();

  // 1. DETEKCIJA TELEFONA KLIJENTA
  const telMatch = tekst.match(/(?<!\d)(?:\+381\s*0?\d{2}|0[1-36]\d)(?:[\s\-\/]*\d){6,7}(?!\d)/);
  if (telMatch) {
    rez.klijent_telefon = telMatch[0].replace(/[\s\-\/]/g, '');
  }

  // 2. DETEKCIJA KLIJENTA ("kod Marka", "za Nikolu", "klijent Petar Petrović", "kupac...")
  const uzKlijenta = reci('kod|za|klijent|kupac|investitor').exec(tekst);
  if (uzKlijenta) rez.klijent_ime = imeSaPocetka(tekst.slice(uzKlijenta.index + uzKlijenta[0].length));

  // Ako nije nađeno "kod..." a jeste kontekst 'zakazano', na početku je često ime
  if (!rez.klijent_ime && tipKonteksta === 'zakazano') rez.klijent_ime = imeSaPocetka(tekst.trim().replace(NAJAVA, ''));

  // 3. DETEKCIJA LOKACIJE / ADRESE ("u Smederevu", "na adresi Knez Mihailova 12", "ulica...", "grad...")
  const lokMatch = t.match(/(?:u|na|adresa|ulica|grad)\s+([a-zšđčćž0-9\s]+?)(?:,\s*|\s+(?:sutra|danas|u\s+\d|broj|telefon|tel|cena|rok|$))/i);
  if (lokMatch && lokMatch[1]) {
    const moguca = lokMatch[1].trim();
    if (moguca.length > 2 && !['toku', 'radu', 'poslu', 'nabavci', 'prodavnici', 'redu'].includes(moguca)) {
      rez.lokacija = moguca.charAt(0).toUpperCase() + moguca.slice(1);
    }
  }

  // 4. DETEKCIJA DATUMA I TERMINA
  const sada = new Date();
  let ciljaniDatum: Date | null = null;
  let imaVreme = false;
  const popodne = /popodne|posle\s+podne|uveče|večeras/.test(t);
  const imaDeoDana = popodne || /ujutr[uo]/.test(t);
  const zaDana = (n: number) => { const d = new Date(sada); d.setDate(d.getDate() + n); return d; };
  const datum = DATUM.exec(t);
  const za = ZA_KOLIKO.exec(t);
  const sledeceNedelje = SLEDECE_NEDELJE.test(t);
  if (datum) {
    const mesec = datum[2] ? MESECI.findIndex(m => datum[2].startsWith(m)) : +datum[3] - 1;
    const d = new Date(datum[4] ? +datum[4] : sada.getFullYear(), mesec, +datum[1]);
    if (mesec >= 0 && mesec < 12 && d.getDate() === +datum[1]) {
      if (!datum[4] && d < new Date(sada.getFullYear(), sada.getMonth(), sada.getDate())) d.setFullYear(d.getFullYear() + 1); // "15. januara" u decembru
      ciljaniDatum = d;
    }
  }
  if (ciljaniDatum) { /* izgovoren je tačan datum */ }
  else if (za) {
    const n = +(za[1] || 1);
    if (/^mesec/.test(za[2] || za[4] || '')) { ciljaniDatum = new Date(sada); ciljaniDatum.setMonth(sada.getMonth() + n); }
    else ciljaniDatum = zaDana(za[2] === 'dan' ? n : n * 7);
  } else if (/danas|večeras/.test(t)) ciljaniDatum = zaDana(0);
  else if (t.includes('prekosutra')) ciljaniDatum = zaDana(2); // pre "sutra", jer ga sadrži
  else if (t.includes('sutra')) ciljaniDatum = zaDana(1);
  else {
    const dani = ['nedelj', 'ponedeljak', 'utorak', 'sred', 'četvrtak', 'petak', 'subot'];
    const bez = t.replace(SLEDECE_NEDELJE, ' ');
    // Samo od početka reči: "ponedeljak" sadrži "nedelj"
    const i = dani.findIndex(d => new RegExp(`(^|[^a-zšđčćž])${d}`).test(bez));
    if (sledeceNedelje) ciljaniDatum = i < 0 ? zaDana(7) : zaDana(((8 - sada.getDay()) % 7 || 7) + (i + 6) % 7);
    else if (i >= 0) ciljaniDatum = zaDana((i - sada.getDay() + 7) % 7 || 7);
  }

  const imaDan = !!ciljaniDatum;
  // Bez dana se "u 5" računa kao vreme samo ako posle nema ničega drugog: "u 2 kupatila" nije vreme
  const satiMatch = t.match(imaDan ? /(?:^|\s)u\s+(\d{1,2})(?:[:.](\d{2}))?(?!\d)/i : /(?:^|\s)u\s+(\d{1,2})(?::(\d{2})|\s*(?:h|sati|sata|sat|časova|časa)(?![a-zšđčćž])|\s*(?=$|[,.;]))/i);
  if (satiMatch && +satiMatch[1] <= 23) {
    let sati = +satiMatch[1];
    // "u 5" kod dogovora znači popodne, osim ako je rečeno "ujutru"
    if (sati > 0 && sati < 12 && (popodne || (sati <= 5 && !/ujutr[uo]/.test(t)))) sati += 12;
    const minuta = Math.min(59, +(satiMatch[2] || 0));
    imaVreme = true;
    if (!ciljaniDatum) {
      ciljaniDatum = new Date(sada);
      ciljaniDatum.setHours(sati, minuta, 0, 0);
      if (ciljaniDatum <= sada) ciljaniDatum.setDate(ciljaniDatum.getDate() + 1);
    } else ciljaniDatum.setHours(sati, minuta, 0, 0);
  } else if (ciljaniDatum) {
    ciljaniDatum.setHours(/uveče|večeras/.test(t) ? 20 : popodne ? 17 : 9, 0, 0, 0);
  }
  if (ciljaniDatum && (imaDan || tipKonteksta === 'zakazano')) {
    rez.rok_datum = ciljaniDatum.toISOString();
    rez.ima_dan = imaDan;
    rez.ima_vreme = imaVreme || imaDeoDana;
  }

  // -------------------------------------------------------------
  // TAB 2: NABAVKA (Lista namirnica / artikala za prodavnicu)
  // -------------------------------------------------------------
  if (tipKonteksta === 'nabavka') {
    rez.naslov = 'Lista za nabavku';
    const artikli: StavkaSpecifikacije[] = [];

    // Delimo unos po zarezima, tačkama, novim redovima ili veznicima "i", "zatim", "plus"
    const delovi = skratiZaSablone(tekst).split(/,(?!\d)|[;\n]|\s+i\s+|\s+zatim\s+|\s+plus\s+/i);

    delovi.forEach(deo => {
      let cist = deo.trim().replace(/^(?:treba(?:\s+mi)?|kupi(?:\s+mi)?|kupiti|uzmi|uzeti|nabavi|spisak(?:\s+za)?|namirnice)\s+/i, '').trim();
      if (!cist) return;

      // Cena na kraju, ako je rečena: "kafa 200 gr 350 dinara"
      const cenaMatch = cist.match(/\s+(\d+(?:[.,]\d+)?)\s*(din|rsd|eur|evra|evro|evr|€)$/i);
      const procenaCena = cenaMatch ? uBroj(cenaMatch[1]) : 0;
      if (cenaMatch) cist = cist.replace(cenaMatch[0], '').trim();

      const delovi2 = razdvojiArtikle(cist);
      delovi2.forEach((a, i) => {
        const cena = i === delovi2.length - 1 ? procenaCena : 0;
        artikli.push({
          id: `item_${Date.now()}_${artikli.length}`,
          br: artikli.length + 1,
          opis: veliko(a.opis),
          kolicina: `${(a.broj || '1').replace(',', '.')} ${mera(a.mera)}`,
          jed_mere: mera(a.mera),
          jed_cena: cena > 0 ? cena : undefined,
          iznos: cena,
          valuta: cena && jeEvro(cenaMatch![2]) ? 'EUR' : 'RSD',
          kupljeno: false
        });
      });
    });

    if (artikli.length > 0) {
      rez.stavke = artikli;
      rez.opis_zadatka = `Lista: ${artikli.map(a => `${a.opis} (${a.kolicina})`).slice(0, 4).join(', ')}${artikli.length > 4 ? '...' : ''}`;
      rez.iznos = artikli.reduce((sum, a) => sum + (a.iznos || 0), 0);
    }
    return rez;
  }

  // -------------------------------------------------------------
  // TAB 1: POSAO (Specifikacija građevinskog materijala i radova)
  // -------------------------------------------------------------
  if (tipKonteksta === 'posao') {
    const nadjeno = dopuniPosao<StavkaSpecifikacije>([], izgovoreno);
    const stavkePosla = nadjeno.stavke.map((s, i) => ({ ...s, id: `posao_${Date.now()}_${i}`, br: i + 1 }));
    const ukupnoBezPdv = stavkePosla.reduce((z, s) => z + s.iznos, 0);
    const glavnaValuta = nadjeno.valuta || 'RSD';

    if (stavkePosla.length > 0) {
      rez.stavke = stavkePosla;
      rez.iznos = ukupnoBezPdv;
      rez.valuta = glavnaValuta;
      rez.pdv_iznos = Math.round(ukupnoBezPdv * 0.20);
      rez.ukupno_sa_pdv = ukupnoBezPdv + rez.pdv_iznos;
      if (!rez.naslov) {
        rez.naslov = rez.klijent_ime ? `Posao - ${rez.klijent_ime}` : `Specifikacija materijala (${stavkePosla.length} stavki)`;
      }
    }

    if (t.includes('kapar') || t.includes('avans') || t.includes('uzeo')) {
      rez.je_kapara = true;
    }

    return rez;
  }

  // -------------------------------------------------------------
  // TAB 3: ZAKAZANI POSLOVI (Radni nalozi, klijent, adresa, termin)
  // -------------------------------------------------------------
  if (tipKonteksta === 'zakazano') {
    const opis = (ime: string) => opisTermina(tekst, ime, telMatch?.[0] || '', imaDan, imaVreme, !!ciljaniDatum && imaDeoDana);
    if (!rez.klijent_ime) rez.klijent_ime = imeSaPocetka(opis('').replace(/^za\s+/i, '')); // "sutra u 9 Marko donosi ploče"
    rez.naslov = rez.klijent_ime ? `Termin: ${rez.klijent_ime}` : 'Zakazan radni nalog';
    rez.opis_zadatka = opis(rez.klijent_ime);
    rez.lokacija = lokacijaIz(rez.opis_zadatka);
    return rez;
  }

  return rez;
}

export interface PoljaTermina { klijent_ime: string; klijent_telefon: string; lokacija: string; opis_zadatka: string; rok_datum: string | null }

/** Šta izgovoreno menja u terminu. Ime i adresa koji su već upisani ostaju, a opis se dopunjava. */
export function dopuniTermin(p: PoljaTermina, tekst: string): Partial<PoljaTermina> {
  const r = parsirajTekst(tekst, 'zakazano');
  const imao = p.klijent_ime.trim();
  // Rečen samo dan zadržava već upisano vreme, a rečeno samo vreme zadržava dan
  let rok = r.rok_datum;
  if (rok && p.rok_datum && r.ima_dan !== r.ima_vreme) {
    const dan = new Date(r.ima_dan ? rok : p.rok_datum), vreme = new Date(r.ima_dan ? p.rok_datum : rok);
    dan.setHours(vreme.getHours(), vreme.getMinutes(), 0, 0);
    rok = dan.toISOString();
  }
  // Kad klijent već postoji, prva reč ("poneti merdevine") nije ime nego deo opisa
  const uOpis = imao && r.klijent_ime && !imao.toLowerCase().includes(r.klijent_ime.toLowerCase());
  const opis = uOpis ? `${r.klijent_ime} ${r.opis_zadatka.charAt(0).toLowerCase()}${r.opis_zadatka.slice(1)}`.trim() : r.opis_zadatka;
  return {
    ...(!imao && r.klijent_ime ? { klijent_ime: r.klijent_ime } : {}),
    ...(r.klijent_telefon ? { klijent_telefon: r.klijent_telefon } : {}),
    ...(!p.lokacija.trim() && r.lokacija ? { lokacija: r.lokacija } : {}),
    ...(rok ? { rok_datum: rok } : {}),
    ...(opis ? { opis_zadatka: [p.opis_zadatka.trim(), opis].filter(Boolean).join('\n') } : {})
  };
}
