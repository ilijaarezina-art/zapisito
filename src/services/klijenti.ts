import { zaNaplatu } from './dokumenti.ts';
import type { LokalniPodsetnik } from './storage';

/** Klijenti se ne upisuju posebno: skupljaju se iz poslova i termina, po telefonu i imenu. */
export interface Klijent {
  /** Isti dok su isti telefon i ime, da se ekran vrati na istog klijenta. */
  kljuc: string;
  ime: string; telefon: string; adresa: string; pib: string; mb: string;
  /** Poslovi i termini, najnoviji prvi. */
  beleske: LokalniPodsetnik[];
}

const imeKljuc = (t?: string | null) => (t || '').toLowerCase().replace(/đ/g, 'dj').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** 064 123 45 67 i +381 64 1234567 su isti broj. */
const telKljuc = (t?: string | null) => (t || '').replace(/\D/g, '').replace(/^(?:00)?381/, '').replace(/^0+/, '');
const vreme = (b: LokalniPodsetnik) => new Date(b.kreirano_na_uredjaju).getTime() || 0;
const aktivna = (b: LokalniPodsetnik) => !b.meta?.obrisana && !b.meta?.sablon;
const saKlijentom = (b: LokalniPodsetnik) => ['posao', 'zakazano'].includes(b.tip_zabelezke || 'posao') && !!(imeKljuc(b.klijent_ime) || telKljuc(b.klijent_telefon));

export function klijenti(beleske: LokalniPodsetnik[]): Klijent[] {
  const lista = beleske.filter(b => aktivna(b) && saKlijentom(b)).sort((a, b) => vreme(b) - vreme(a));
  const grupe: { telefoni: Set<string>; imena: Set<string>; beleske: LokalniPodsetnik[] }[] = [];
  const poTelefonu = new Map<string, (typeof grupe)[number]>();
  for (const b of lista) {
    const t = telKljuc(b.klijent_telefon);
    if (!t) continue;
    let g = poTelefonu.get(t);
    if (!g) { g = { telefoni: new Set([t]), imena: new Set(), beleske: [] }; poTelefonu.set(t, g); grupe.push(g); }
    g.beleske.push(b);
    if (imeKljuc(b.klijent_ime)) g.imena.add(imeKljuc(b.klijent_ime));
  }
  for (const b of lista) {
    if (telKljuc(b.klijent_telefon)) continue;
    const ime = imeKljuc(b.klijent_ime);
    // Isto ime sa dva različita telefona su možda dve osobe, pa se ne pogađa kojoj pripada
    const iste = grupe.filter(g => g.telefoni.size && g.imena.has(ime));
    let g = iste.length === 1 ? iste[0] : grupe.find(x => !x.telefoni.size && x.imena.has(ime));
    if (!g) { g = { telefoni: new Set(), imena: new Set([ime]), beleske: [] }; grupe.push(g); }
    g.beleske.push(b);
  }
  return grupe.map(g => {
    const l = g.beleske.sort((a, b) => vreme(b) - vreme(a));
    const prvo = (f: (b: LokalniPodsetnik) => string | null | undefined) => l.map(f).find(x => (x || '').trim())?.trim() || '';
    return {
      kljuc: [...g.telefoni][0] || [...g.imena][0], ime: prvo(b => b.klijent_ime) || prvo(b => b.klijent_telefon), telefon: prvo(b => b.klijent_telefon), adresa: prvo(b => b.lokacija),
      pib: prvo(b => b.meta?.kupac?.pib), mb: prvo(b => b.meta?.kupac?.mb), beleske: l
    };
  }).sort((a, b) => vreme(b.beleske[0]) - vreme(a.beleske[0]));
}

/** Traži po početku svake reči imena, i po telefonu i adresi. */
export function nadjiKlijente(svi: Klijent[], upit: string): Klijent[] {
  const u = imeKljuc(upit);
  if (!u) return svi;
  const tel = telKljuc(upit);
  return svi.filter(k => ` ${imeKljuc(k.ime)}`.includes(` ${u}`) || imeKljuc(k.adresa).includes(u) || (/^[\d\s+/-]+$/.test(upit) && tel.length > 2 && telKljuc(k.telefon).includes(tel)));
}

// ---------------- Zarada ----------------

const jePosao = (b: LokalniPodsetnik) => aktivna(b) && (b.tip_zabelezke || 'posao') === 'posao' && zaNaplatu(b) > 0;
export const uArhiviPosao = (b: LokalniPodsetnik) => b.meta?.arhivirana ?? !!b.je_zavrseno;
/** Naplaćen posao pripada mesecu naplate, a nenaplaćen mesecu predračuna ili upisa. */
export const mesecPosla = (b: LokalniPodsetnik) => new Date(b.meta?.naplaceno || b.meta?.predracun?.datum || b.kreirano_na_uredjaju);
const racunaSe = (b: LokalniPodsetnik) => jePosao(b) && (!!b.meta?.naplaceno || !uArhiviPosao(b)) && !isNaN(mesecPosla(b).getTime());

export interface Mesec { mesec: number; naplaceno: number; ceka: number; poslovi: LokalniPodsetnik[] }
export interface Zarada { godine: number[]; valute: ('RSD' | 'EUR')[]; naplaceno: number; ceka: number; /** Čeka iz godina pre izabrane. */ ranije: number; meseci: Mesec[] }

export function zarada(beleske: LokalniPodsetnik[], godina: number, valuta: 'RSD' | 'EUR'): Zarada {
  const svi = beleske.filter(racunaSe);
  const r: Zarada = {
    godine: [...new Set([...svi.map(b => mesecPosla(b).getFullYear()), godina])].sort((a, b) => b - a),
    valute: (['RSD', 'EUR'] as const).filter(v => svi.some(b => b.valuta === v)), naplaceno: 0, ceka: 0, ranije: 0, meseci: []
  };
  const po = new Map<number, Mesec>();
  for (const b of svi) {
    if (b.valuta !== valuta) continue;
    const d = mesecPosla(b), n = zaNaplatu(b), placen = !!b.meta?.naplaceno;
    if (d.getFullYear() !== godina) { if (!placen && d.getFullYear() < godina) r.ranije += n; continue; }
    const m = po.get(d.getMonth()) || { mesec: d.getMonth(), naplaceno: 0, ceka: 0, poslovi: [] };
    m[placen ? 'naplaceno' : 'ceka'] += n;
    r[placen ? 'naplaceno' : 'ceka'] += n;
    m.poslovi.push(b);
    po.set(m.mesec, m);
  }
  r.meseci = [...po.values()].sort((a, b) => b.mesec - a.mesec);
  r.meseci.forEach(m => m.poslovi.sort((a, b) => mesecPosla(b).getTime() - mesecPosla(a).getTime()));
  return r;
}
