/**
 * Diktiranje po stavkama, nezavisno od mikrofona (motor se prosleđuje).
 *
 * Prepoznavanje govora šalje dve vrste rezultata:
 *  - privremeni: tekst celine koja još traje, svaki put ispočetka
 *  - završni: konačan tekst te celine; sledeći rezultat počinje NOVU celinu
 * Zato se završni tekst uvek dodaje, a samo privremeni zamenjuje.
 */

import { srediDatume } from './datumi.ts';

export interface DogadjajiMotora {
  pocetak: () => void;
  rezultat: (tekst: string, zavrsni: boolean) => void;
  greska: (kod: string, poruka?: string) => void;
  kraj: () => void;
}

export interface MotorGovora {
  /** Pretraživači na Androidu u svakoj celini ponavljaju i prethodnu. */
  ponavljaPrethodno?: boolean;
  /** Telefon ume posle pauze da počne privremeni tekst ispočetka, a da prethodni nikad ne potvrdi. */
  odbacujePrivremeno?: boolean;
  /** Razmak između dve sesije. Dok traje, ništa se ne čuje, pa treba da bude što kraći. */
  razmakMs?: number;
  pokreni: (d: DogadjajiMotora) => Promise<void>;
  /** Završi i predaj poslednji rezultat. */
  stani: () => void;
  /** Prekini bez rezultata. */
  prekini: () => void;
}

export interface StanjeDiktata {
  tekst: string;
  tekucaStavka: string;
}

export interface OpcijeDiktata {
  pocetniTekst?: string;
  pauzaMs?: number;
  onPocetak?: () => void;
  onPromena?: (s: StanjeDiktata) => void;
  onStavka?: (tekst: string, redniBroj: number) => void;
  onGreska?: (kod: string, poruka: string) => void;
  onKraj?: (tekst: string) => void;
}

const CIRILICA: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ж: 'ž', з: 'z', и: 'i', ј: 'j', к: 'k',
  л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u',
  ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š'
};

/** Prepoznavanje za sr-RS ume da vrati ćirilicu, a ostatak aplikacije radi sa latinicom. */
export function uLatinicu(tekst: string): string {
  return tekst.replace(/[\u0400-\u04FF]/g, z => {
    const malo = z.toLowerCase();
    const lat = CIRILICA[malo];
    if (!lat) return z;
    return z === malo ? lat : lat.charAt(0).toUpperCase() + lat.slice(1);
  });
}

const KOMANDA_NOVA_STAVKA = /(?:^|[\s,.;])(?:(?:nova|sledeća|sledeca)\s+stavka|novi\s+red)(?=$|[\s,.;:])[\s,.;:]*/i;

const spoji = (a: string, b: string) => [a.trim(), b.trim()].filter(Boolean).join(' ');
/** Kao spoji, ali čuva nov red na kraju prvog dela. */
const nastavi = (a: string, b: string) => (!a ? b : !b ? a : a.endsWith('\n') ? a + b : `${a} ${b}`);

/** Pauza napravljena usred celine: posle koliko reči i posle koje reči počinje nov red. */
interface Granica { posle: number; rec: string }

/**
 * Umeće nov red na mesta pauza. Prepoznavanje naknadno ispravlja reči ("dvadeset pet" postaje "25"),
 * pa se mesto traži po poslednjoj izgovorenoj reči, a broj reči je samo oslonac.
 */
function saGranicama(tekst: string, granice: Granica[]): string {
  if (!granice.length || !tekst) return tekst;
  const r = tekst.split(/\s+/).filter(Boolean);
  const mesta = new Set(granice.map(g => {
    for (let d = 0; d <= 4; d++) {
      for (const i of [g.posle - d, g.posle + d]) {
        if (i > 0 && i <= r.length && r[i - 1].toLowerCase() === g.rec) return i;
      }
    }
    return Math.min(g.posle, r.length);
  }));
  return r.map((x, i) => x + (mesta.has(i + 1) ? '\n' : i < r.length - 1 ? ' ' : '')).join('');
}

const reci = (t: string) => t.toLowerCase().split(/[\s,.;:!?]+/).filter(Boolean);

/** Novi privremeni tekst nema ništa zajedničko sa starim: to je nova rečenica, a ne ispravka stare. */
function novaRecenica(staro: string, novo: string): boolean {
  const s = reci(staro), n = reci(novo);
  return s.length >= 3 && n.length > 0 && n.length <= s.length / 2 && !/\d/.test(novo) && !n.some(r => s.includes(r));
}

export class SastavljacGovora {
  private stavke: string[] = [];
  private tekuca = '';
  private privremeno = '';
  private odlozeno = ''; // izgovoreno koje motor nije potvrdio, a počeo je novu rečenicu
  private sirovoPrivremeno = '';
  private granice: Granica[] = [];
  private poslednjaCelina = '';
  private preskociReci = 0;
  private ponavljaPrethodno: boolean;

  private odbacujePrivremeno: boolean;

  constructor(ponavljaPrethodno = false, odbacujePrivremeno = false) {
    this.ponavljaPrethodno = ponavljaPrethodno;
    this.odbacujePrivremeno = odbacujePrivremeno;
  }

  /** Vraća stavke koje su ovim rezultatom zaključene. */
  primi(sirovo: string, zavrsni: boolean): string[] {
    const ceo = uLatinicu(sirovo).trim();
    let tekst = ceo;

    if (zavrsni && !ceo) {
      // Prazan završni rezultat ne sme da obriše reči koje su već prikazane
      const pre = this.sirovoPrivremeno;
      const zakljucene = this.potvrdiPrivremeno();
      this.poslednjaCelina = pre;
      return zakljucene;
    }

    if (this.ponavljaPrethodno && this.poslednjaCelina) {
      const pre = this.poslednjaCelina;
      if (tekst.toLowerCase() === pre.toLowerCase()) tekst = '';
      else if (tekst.toLowerCase().startsWith(pre.toLowerCase() + ' ')) tekst = tekst.slice(pre.length).trim();
      else {
        // Ponovljena celina sa ispravljenom poslednjom rečju: "kupi hleb i mlek", pa "kupi hleb i mleko i jaja"
        const p = pre.toLowerCase().split(/\s+/), n = tekst.split(/\s+/);
        if (p.length >= 4 && n.length >= p.length && p.slice(0, -1).every((r, i) => r === n[i].toLowerCase())) tekst = n.slice(p.length).join(' ');
      }
    }
    if (this.preskociReci > 0) {
      tekst = tekst.split(/\s+/).slice(this.preskociReci).join(' ');
    }

    if (this.odlozeno) {
      const ima = reci(tekst);
      if (reci(this.odlozeno).filter(r => ima.includes(r)).length * 2 > reci(this.odlozeno).length) this.odlozeno = '';
    }
    if (!zavrsni) {
      if (this.odbacujePrivremeno && novaRecenica(this.privremeno, tekst)) {
        this.odlozeno = nastavi(this.odlozeno, saGranicama(this.privremeno, this.granice));
        this.granice = [];
      }
      this.privremeno = tekst;
      this.sirovoPrivremeno = ceo;
      return [];
    }
    tekst = nastavi(this.odlozeno, saGranicama(tekst, this.granice));
    this.granice = [];
    this.odlozeno = '';
    this.privremeno = '';
    this.sirovoPrivremeno = '';
    this.preskociReci = 0;
    if (ceo) this.poslednjaCelina = ceo;
    return this.dodaj(tekst);
  }

  private dodaj(tekst: string): string[] {
    const zakljucene: string[] = [];
    const delovi = tekst.split('\n').flatMap(red => red.split(KOMANDA_NOVA_STAVKA));
    delovi.forEach((deo, i) => {
      if (i > 0) zakljucene.push(...this.zakljuciStavku());
      if (deo.trim()) this.tekuca = srediDatume(spoji(this.tekuca, deo));
    });
    return zakljucene;
  }

  /** Pauza usred celine: reči koje slede idu u nov red i kad motor sve potvrdi odjednom. */
  oznaciPauzu() {
    const r = this.privremeno.split(/\s+/).filter(Boolean);
    if (!r.length || this.granice.some(g => g.posle === r.length)) return;
    this.granice.push({ posle: r.length, rec: r[r.length - 1].toLowerCase() });
  }

  /** Mikrofon se ugasio pre završnog rezultata: sačuvaj ono što je već viđeno. */
  potvrdiPrivremeno(): string[] {
    const t = nastavi(this.odlozeno, saGranicama(this.privremeno, this.granice));
    this.granice = [];
    this.odlozeno = '';
    this.privremeno = '';
    this.sirovoPrivremeno = '';
    this.preskociReci = 0;
    this.poslednjaCelina = '';
    return t ? this.dodaj(t) : [];
  }

  zakljuciStavku(): string[] {
    const t = this.tekuca.trim();
    this.tekuca = '';
    if (!t) return [];
    this.stavke.push(t);
    return [t];
  }

  /** Ručna izmena teksta dok snimanje traje. Reči koje su već u polju se ne dodaju ponovo. */
  postaviTekst(tekst: string) {
    const redovi = tekst.split('\n');
    this.tekuca = redovi.pop() || '';
    this.stavke = redovi;
    this.odlozeno = '';
    this.granice = [];
    if (this.privremeno) {
      this.preskociReci += this.privremeno.split(/\s+/).length;
      this.privremeno = '';
    }
  }

  get imaPrivremeno() { return !!(this.privremeno || this.odlozeno); }
  get brojStavki() { return this.stavke.filter(s => s.trim()).length; }

  stanje(): StanjeDiktata {
    const nepotvrdjeno = nastavi(this.odlozeno, saGranicama(this.privremeno, this.granice));
    // Dok korisnik kuca, razmak na kraju reda mora da ostane
    const zaPrikaz = nepotvrdjeno ? srediDatume(nastavi(this.tekuca.trim(), nepotvrdjeno)) : this.tekuca;
    return { tekst: [...this.stavke, zaPrikaz].join('\n'), tekucaStavka: zaPrikaz.split('\n').pop()!.trim() };
  }
}

const KONACNE_GRESKE = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'];
const PORUKE: Record<string, string> = {
  'not-allowed': 'Pristup mikrofonu nije odobren. Dozvolite mikrofon u podešavanjima.',
  'service-not-allowed': 'Prepoznavanje govora nije dostupno na ovom uređaju.',
  'audio-capture': 'Mikrofon nije dostupan. Možda ga koristi druga aplikacija.',
  'language-not-supported': 'Srpski govor nije podržan na ovom uređaju.',
  network: 'Prepoznavanje govora trenutno nema vezu sa internetom. Izgovoreni tekst je sačuvan.',
  prekidi: 'Mikrofon se stalno prekida. Izgovoreni tekst je sačuvan, pokušajte ponovo.',
  tisina: 'Slušanje je zaustavljeno jer se dva minuta ništa nije čulo. Za nastavak dodirnite „Govori“.'
};

const MAX_BRZIH_PREKIDA = 6;
const MAX_MREZNIH_GRESAKA = 3;
const TISINA_ZA_GASENJE_MS = 120000;
const CEKANJE_ZAVRSNOG_MS = 3000;
/** Ponovo otvoren mikrofon mora da se javi za ovoliko, inače se otvara nova sesija. */
const CEKANJE_POCETKA_MS = 4000;
/**
 * Prepoznavanje posle otprilike minut ume da zanemi: mikrofon izgleda uključeno, a reči ne stižu, ni greška, ni kraj.
 * Zato se sesija menja novom u prvoj pauzi posle pola minuta, dok niko ne govori.
 */
const STARA_SESIJA_MS = 30000;
const ZATISJE_MS = 1500;
/** Ako je ipak zanemela, ne čeka se duže od ovoga. */
const BEZ_REZULTATA_MS = 10000;
/** Koliko se čeka da se stara sesija uredno zatvori. */
const CEKANJE_ZATVARANJA_MS = 700;

export class Diktat {
  private motor: MotorGovora;
  private o: OpcijeDiktata;
  private s: SastavljacGovora;
  private sesija = 0;
  private aktivan = false;
  private zavrsen = false;
  private pocetakSesije = 0;
  private biloRezultata = false;
  private brziPrekidi = 0;
  private mrezneGreske = 0;
  private tPauza: any = null;
  private tTisina: any = null;
  private tRestart: any = null;
  private tKraj: any = null;
  private tPocetak: any = null;
  private tObnova: any = null;
  private slusaoJe = false;
  private gasenje: Promise<string> | null = null;
  private cekaKraj: (() => void) | null = null;

  constructor(motor: MotorGovora, opcije: OpcijeDiktata) {
    this.motor = motor;
    this.o = opcije;
    this.s = new SastavljacGovora(motor.ponavljaPrethodno, motor.odbacujePrivremeno);
    if (opcije.pocetniTekst) this.s.postaviTekst(opcije.pocetniTekst);
  }

  get radi() { return this.aktivan; }

  async pokreni(): Promise<boolean> {
    this.aktivan = true;
    this.osveziTisinu();
    await this.otvoriSesiju();
    return this.aktivan;
  }

  /** Završava diktat, sačeka poslednje reči i vraća ceo tekst. */
  zaustavi(): Promise<string> {
    // Drugi dodir čeka isto gašenje, umesto da preseče poslednje reči
    return (this.gasenje ??= this.ugasi());
  }

  private async ugasi(): Promise<string> {
    if (!this.zavrsen) {
      const cekaj = this.aktivan && !this.tRestart;
      this.aktivan = false;
      if (cekaj) {
        await new Promise<void>(resi => {
          this.cekaKraj = resi;
          setTimeout(resi, CEKANJE_ZAVRSNOG_MS);
          this.motor.stani();
        });
      }
      this.zavrsi();
    }
    return this.s.stanje().tekst.trim();
  }

  /** Gasi mikrofon bez ijednog daljeg poziva nazad (zatvoren ekran). */
  prekini() {
    if (this.zavrsen) return;
    this.zavrsen = true;
    this.aktivan = false;
    this.sesija++;
    this.ocistiTajmere();
    this.motor.prekini();
    this.cekaKraj?.();
  }

  novaStavka() {
    if (this.s.imaPrivremeno) {
      // Reči još nisu potvrđene: upamti mesto, a stavka se zaključuje kad stigne završni rezultat
      this.s.oznaciPauzu();
      this.javiPromenu();
      return;
    }
    this.javiStavke(this.s.zakljuciStavku());
    this.javiPromenu();
  }

  postaviTekst(tekst: string) {
    this.s.postaviTekst(tekst);
    this.osveziTisinu();
    this.zakaziPauzu();
  }

  private async otvoriSesiju() {
    const id = ++this.sesija;
    const moja = () => id === this.sesija && !this.zavrsen;
    this.pocetakSesije = Date.now();
    this.biloRezultata = false;
    // Prvi put se ne meri, jer korisnik možda još odobrava mikrofon
    clearTimeout(this.tObnova);
    if (this.slusaoJe) { this.zakaziObnovu(BEZ_REZULTATA_MS); this.tPocetak = setTimeout(() => { if (moja()) { this.motor.prekini(); this.naKraj(); } }, CEKANJE_POCETKA_MS); }
    try {
      await this.motor.pokreni({
        pocetak: () => { if (moja()) { this.slusaoJe = true; clearTimeout(this.tPocetak); this.o.onPocetak?.(); this.zakaziObnovu(BEZ_REZULTATA_MS); } },
        rezultat: (t, z) => { if (moja()) this.naRezultat(t, z); },
        greska: (k, p) => { if (moja()) this.naGresku(k, p); },
        kraj: () => { if (moja()) this.naKraj(); }
      });
    } catch (e: any) {
      // Prethodna sesija se još gasi: pokušava se ponovo, a posle više neuspeha se javlja greška
      if (moja()) this.naKraj();
    }
  }

  /** Zatvara sesiju i otvara novu. Reči koje su već prikazane ostaju. */
  private zakaziObnovu(zaMs: number) {
    clearTimeout(this.tObnova);
    const id = this.sesija;
    const vazi = () => id === this.sesija && this.aktivan && !this.zavrsen && !this.tRestart;
    this.tObnova = setTimeout(() => {
      if (!vazi()) return;
      this.tObnova = setTimeout(() => { if (vazi()) { this.motor.prekini(); this.naKraj(); } }, CEKANJE_ZATVARANJA_MS);
      this.motor.stani(); // poslednje reči stižu pre kraja
    }, zaMs);
  }

  private naRezultat(tekst: string, zavrsni: boolean) {
    if (!tekst.trim() && !(zavrsni && this.s.imaPrivremeno)) return;
    this.biloRezultata = true;
    this.slusaoJe = true;
    clearTimeout(this.tPocetak);
    this.brziPrekidi = 0;
    this.mrezneGreske = 0;
    this.osveziTisinu();
    this.zakaziObnovu(Date.now() - this.pocetakSesije > STARA_SESIJA_MS ? ZATISJE_MS : BEZ_REZULTATA_MS);
    const pre = this.s.stanje().tekst;
    const zakljucene = this.s.primi(tekst, zavrsni);
    this.javiStavke(zakljucene);
    // Pauza se meri od poslednje nove reči. Potvrda već prikazanih reči stiže sa zakašnjenjem i ne produžava je.
    const posle = this.s.stanje().tekst;
    if (zavrsni ? reci(posle).length > reci(pre).length : posle !== pre) this.zakaziPauzu();
    this.javiPromenu();
  }

  private naGresku(kod: string, poruka?: string) {
    if (KONACNE_GRESKE.includes(kod)) {
      this.odustani(kod, PORUKE[kod]);
      return;
    }
    if (kod === 'network' && ++this.mrezneGreske >= MAX_MREZNIH_GRESAKA) {
      this.odustani(kod, PORUKE.network);
      return;
    }
    // Ostalo (tišina, zauzet servis) nije kraj diktata: posle greške stiže "kraj"
    // i sesija se otvara ponovo. Ako "kraj" izostane, ne čekamo ga zauvek.
    const id = this.sesija;
    if (this.tKraj) clearTimeout(this.tKraj);
    this.tKraj = setTimeout(() => {
      if (id === this.sesija && !this.zavrsen) this.naKraj();
    }, 1000);
  }

  private naKraj() {
    if (this.tKraj) { clearTimeout(this.tKraj); this.tKraj = null; }
    clearTimeout(this.tPocetak);
    clearTimeout(this.tObnova);
    this.javiStavke(this.s.potvrdiPrivremeno());
    this.javiPromenu();

    if (!this.aktivan) {
      this.cekaKraj?.();
      return;
    }
    const kratko = Date.now() - this.pocetakSesije < 1000 && !this.biloRezultata;
    this.brziPrekidi = kratko ? this.brziPrekidi + 1 : 0;
    if (this.brziPrekidi >= MAX_BRZIH_PREKIDA) {
      this.odustani('prekidi', PORUKE.prekidi);
      return;
    }
    this.sesija++; // zakasneli događaji ugašene sesije se ne računaju
    this.tRestart = setTimeout(() => {
      this.tRestart = null;
      if (this.aktivan) this.otvoriSesiju();
    }, (this.motor.razmakMs ?? 200) + this.brziPrekidi * 300);
  }

  private odustani(kod: string, poruka: string) {
    this.aktivan = false;
    this.motor.prekini();
    this.zavrsi();
    this.o.onGreska?.(kod, poruka);
  }

  private zavrsi() {
    if (this.zavrsen) return;
    this.zavrsen = true;
    this.sesija++;
    this.ocistiTajmere();
    this.javiStavke(this.s.potvrdiPrivremeno());
    this.javiStavke(this.s.zakljuciStavku());
    this.javiPromenu();
    this.cekaKraj?.();
    this.o.onKraj?.(this.s.stanje().tekst.trim());
  }

  private zakaziPauzu() {
    if (this.tPauza) clearTimeout(this.tPauza);
    this.tPauza = setTimeout(() => {
      if (!this.aktivan) return;
      this.novaStavka();
    }, this.o.pauzaMs ?? 3000);
  }

  private osveziTisinu() {
    if (this.tTisina) clearTimeout(this.tTisina);
    this.tTisina = setTimeout(() => {
      if (this.aktivan) this.zaustavi().then(() => this.o.onGreska?.('tisina', PORUKE.tisina));
    }, TISINA_ZA_GASENJE_MS);
  }

  private ocistiTajmere() {
    [this.tPauza, this.tTisina, this.tRestart, this.tKraj, this.tPocetak, this.tObnova].forEach(t => t && clearTimeout(t));
    this.tPauza = this.tTisina = this.tRestart = this.tKraj = this.tPocetak = this.tObnova = null;
  }

  private javiStavke(stavke: string[]) {
    const ukupno = this.s.brojStavki;
    stavke.forEach((t, i) => this.o.onStavka?.(t, ukupno - stavke.length + i + 1));
  }

  private javiPromenu() { this.o.onPromena?.(this.s.stanje()); }
}
