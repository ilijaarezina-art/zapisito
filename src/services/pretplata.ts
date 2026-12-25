import type { LicencaCache, TipBeleske } from './storage';

/** MySQL vraća "2026-12-31 23:59:59", a Hermes na Androidu ne čita sigurno datum sa razmakom. */
export function citajDatum(v: string | null | undefined): Date | null {
  if (!v) return null;
  const d = new Date(v.replace(' ', 'T'));
  return isNaN(d.getTime()) ? null : d;
}

type Licenca = Pick<LicencaCache, 'token_active' | 'token_expires_at'>;

export function pretplataVazi(l: Licenca | null, sada = new Date()): boolean {
  const istek = citajDatum(l?.token_expires_at);
  return Number(l?.token_active) === 1 && !!istek && istek > sada;
}

/** 1 proba, 2 probe, 5 proba, 21 proba */
function oblik(n: number, jedan: string, dva: string, pet: string): string {
  const d = n % 10, s = n % 100;
  if (d === 1 && s !== 11) return jedan;
  return d >= 2 && d <= 4 && (s < 12 || s > 14) ? dva : pet;
}

// ---------------- Pravila: šta je besplatno, a šta se naplaćuje ----------------

/** Sve što super admin može da podesi, svaka stavka za sebe. */
export type Proba = 'beleska' | 'zapisnik' | 'lista' | 'nabavka' | 'posao' | 'zakazano' | 'slanje' | 'pdf' | 'predracun' | 'podsetnici' | 'sabloni' | 'kopija' | 'server' | 'klijenti' | 'zarada' | 'slike' | 'zajednicke';
/** Pravilo je broj: -1 je besplatno bez ograničenja, 0 je samo uz pretplatu, a 1 do 100 je broj besplatnih proba. */
export type Pravila = Record<Proba, number>;
export const BESPLATNO = -1;
export const UZ_PRETPLATU = 0;
export const POCETNO_PROBA = 10;
export const NAJVISE_PROBA = 100;

/** Važi dok server ne odgovori. Iste vrednosti su i u api.php. */
export const pocetneProbe = (): Pravila => ({
  beleska: BESPLATNO, zapisnik: BESPLATNO, lista: BESPLATNO, nabavka: BESPLATNO, posao: POCETNO_PROBA, zakazano: POCETNO_PROBA,
  slanje: POCETNO_PROBA, pdf: POCETNO_PROBA, predracun: UZ_PRETPLATU, podsetnici: BESPLATNO, sabloni: BESPLATNO, kopija: BESPLATNO, server: UZ_PRETPLATU,
  klijenti: UZ_PRETPLATU, zarada: UZ_PRETPLATU, slike: POCETNO_PROBA, zajednicke: UZ_PRETPLATU
});
export const PROBE = Object.keys(pocetneProbe()) as Proba[];
/** Ovo je uključeno ili nije, pa probe tu nemaju smisla. */
const BEZ_PROBA: Proba[] = ['server', 'klijenti', 'zarada', 'zajednicke'];
export const imaProbe = (k: Proba) => !BEZ_PROBA.includes(k);
export const ispravnoPravilo = (k: Proba, n: unknown): n is number =>
  Number.isInteger(n) && (n as number) >= BESPLATNO && (n as number) <= (imaProbe(k) ? NAJVISE_PROBA : UZ_PRETPLATU);
/** Ispravna pravila iz odgovora servera ili sa uređaja; za ostalo ostaje dosadašnje. */
export const procitajPravila = (x: any, dosad: Pravila): Pravila =>
  Object.fromEntries(PROBE.map(k => [k, ispravnoPravilo(k, x?.[k]) ? x[k] : dosad[k]])) as Pravila;

/** `kljuc` je null za ono što je uvek besplatno i ne podešava se. `proba` kaže administratoru šta troši jednu probu. */
export interface Mogucnost { naziv: string; kljuc: Proba | null; proba?: string }
/** Jedino mesto na kome piše koje mogućnosti postoje. Isti spisak vide korisnik i administrator. */
export const MOGUCNOSTI: { grupa: string; stavke: Mogucnost[] }[] = [
  { grupa: 'Upisivanje kucanjem', stavke: [{ naziv: 'Sve vrste unosa, bez ograničenja', kljuc: null }] },
  {
    grupa: 'Upisivanje govorom', stavke: [
      { naziv: 'Beleška', kljuc: 'beleska', proba: 'jedna beleška' }, { naziv: 'Zapisnik', kljuc: 'zapisnik', proba: 'jedan zapisnik' },
      { naziv: 'Lista', kljuc: 'lista', proba: 'jedna lista' }, { naziv: 'Nabavka', kljuc: 'nabavka', proba: 'jedna nabavka' },
      { naziv: 'Posao', kljuc: 'posao', proba: 'jedan posao' }, { naziv: 'Termin', kljuc: 'zakazano', proba: 'jedan termin' }
    ]
  },
  {
    grupa: 'Slanje i štampa', stavke: [
      { naziv: 'Slanje beleške ili spiska drugima (Viber, WhatsApp, mejl)', kljuc: 'slanje', proba: 'jedno slanje' },
      { naziv: 'Beleška ili spisak kao PDF, za štampu ili slanje', kljuc: 'pdf', proba: 'jedan PDF' }
    ]
  },
  {
    grupa: 'Za majstore i firme', stavke: [
      { naziv: 'Predračun u PDF-u, sa logom i podacima vaše firme', kljuc: 'predracun', proba: 'predračun za jedan posao' },
      { naziv: 'Klijenti na jednom mestu, sa poslovima, terminima i dugovanjima', kljuc: 'klijenti' },
      { naziv: 'Zarada po mesecima, naplaćeno i ono što se čeka', kljuc: 'zarada' }
    ]
  },
  {
    grupa: 'Organizacija', stavke: [
      { naziv: 'Podsetnici', kljuc: 'podsetnici', proba: 'podsetnik na jednoj belešci' }, { naziv: 'Moji šabloni', kljuc: 'sabloni', proba: 'jedna beleška iz šablona' },
      { naziv: 'Fotografije uz belešku, posao ili termin', kljuc: 'slike', proba: 'fotografije na jednoj belešci' },
      { naziv: 'Zajedničke liste. Kome pošaljete poziv, njemu pretplata ne treba', kljuc: 'zajednicke' }
    ]
  },
  {
    grupa: 'Čuvanje', stavke: [
      { naziv: 'Rezervna kopija i izvoz svih beležaka u fajl', kljuc: 'kopija', proba: 'jedan napravljen fajl' },
      { naziv: 'Čuvanje na serveru, sa istim beleškama na telefonu i računaru', kljuc: 'server' }
    ]
  }
];
export const posleIsteka = (p: Pravila) => 'Kad pretplata istekne, ništa se ne briše. ' + (p.server === BESPLATNO
  ? 'Beleške se i dalje čuvaju na serveru dok ste prijavljeni.'
  : 'Beleške koje su već na serveru ostaju tamo i njihove izmene se i dalje šalju, a nove ostaju samo na uređaju.');

// ---------------- Probe ----------------

export const ostaloProba = (iskoriscene: string[], pravilo: number) => (pravilo < 0 ? Infinity : Math.max(0, pravilo - new Set(iskoriscene).size));
/** Beleška koja je već potrošila probu ostaje otključana. */
export const smeUzProbu = (iskoriscene: string[], pravilo: number, uuid?: string) => ostaloProba(iskoriscene, pravilo) > 0 || (!!uuid && pravilo > 0 && iskoriscene.includes(uuid));
/** Koliko je koja stavka potrošena, i šta od toga server još nije potvrdio. Vodi se po nalogu. */
export interface StanjeProba { stavke: Record<Proba, string[]>; neposlato: Partial<Record<Proba, string[]>>; /** Server je bar jednom javio stanje ovog naloga. */ uskladjeno: boolean }
export const praznoStanjeProba = (): StanjeProba => ({ stavke: Object.fromEntries(PROBE.map(k => [k, []])) as any, neposlato: {}, uskladjeno: false });
export function dodajProbu(s: StanjeProba, k: Proba, oznaka: string): StanjeProba {
  if (s.stavke[k].includes(oznaka)) return s;
  return { ...s, stavke: { ...s.stavke, [k]: [...s.stavke[k], oznaka] }, neposlato: { ...s.neposlato, [k]: [...(s.neposlato[k] || []), oznaka] } };
}
/** Server je merodavan: važi njegovo stanje i ono što je na uređaju potrošeno dok je odgovor putovao. */
export function primeniProbe(s: StanjeProba, server: any, poslato: StanjeProba['neposlato']): StanjeProba {
  const novo = { ...praznoStanjeProba(), uskladjeno: true };
  for (const k of PROBE) {
    const ceka = (s.neposlato[k] || []).filter(o => !poslato[k]?.includes(o));
    if (ceka.length) novo.neposlato[k] = ceka;
    novo.stavke[k] = [...new Set([...(Array.isArray(server?.[k]) ? server[k] : []), ...ceka])];
  }
  return novo;
}
export const imaNeposlatih = (s: StanjeProba) => Object.values(s.neposlato).some(l => l!.length > 0);

export const puta = (n: number) => `${n} ${oblik(n, 'put', 'puta', 'puta')}`;

const GOVOROM = ' možete besplatno da popunite govorom';
/** Oblici uz broj, pa naslov i objašnjenje kad je zaključano. */
const TEKST: Record<Proba, { broj: [string, string, string]; naslov: string; ostaje: string }> = {
  beleska: { broj: ['belešku', 'beleške', 'beležaka'], naslov: 'Pisanje beleške govorom je deo pretplate', ostaje: 'Belešku i dalje možete da kucate, bez ograničenja.' },
  zapisnik: { broj: ['zapisnik', 'zapisnika', 'zapisnika'], naslov: 'Popunjavanje zapisnika govorom je deo pretplate', ostaje: 'Zapisnik i dalje možete da kucate, bez ograničenja.' },
  lista: { broj: ['listu', 'liste', 'lista'], naslov: 'Popunjavanje liste govorom je deo pretplate', ostaje: 'Listu i dalje možete da kucate, bez ograničenja.' },
  nabavka: { broj: ['nabavku', 'nabavke', 'nabavki'], naslov: 'Popunjavanje nabavke govorom je deo pretplate', ostaje: 'Nabavku i dalje možete da kucate, bez ograničenja.' },
  posao: { broj: ['posao', 'posla', 'poslova'], naslov: 'Popunjavanje posla govorom je deo pretplate', ostaje: 'Posao i dalje možete da kucate, bez ograničenja.' },
  zakazano: { broj: ['termin', 'termina', 'termina'], naslov: 'Popunjavanje termina govorom je deo pretplate', ostaje: 'Termin i dalje možete da kucate, bez ograničenja.' },
  slanje: { broj: ['besplatno slanje', 'besplatna slanja', 'besplatnih slanja'], naslov: 'Slanje drugima je deo pretplate', ostaje: 'Beleška ostaje sačuvana i možete da je menjate kao i do sada.' },
  pdf: { broj: ['besplatan PDF', 'besplatna PDF-a', 'besplatnih PDF-ova'], naslov: 'Pravljenje PDF-a je deo pretplate', ostaje: 'Beleška ostaje sačuvana i možete da je menjate kao i do sada.' },
  predracun: { broj: ['besplatan predračun', 'besplatna predračuna', 'besplatnih predračuna'], naslov: 'Predračun u PDF-u je deo pretplate', ostaje: 'Klijentu šaljete uredan predračun sa logom i podacima vaše firme, stavkama i PDV-om. Posao je već sačuvan.' },
  podsetnici: { broj: ['besplatan podsetnik', 'besplatna podsetnika', 'besplatnih podsetnika'], naslov: 'Podsetnici su deo pretplate', ostaje: 'Podsetnici koje ste već postavili stižu kao i do sada.' },
  sabloni: { broj: ['besplatna beleška iz šablona', 'besplatne beleške iz šablona', 'besplatnih beležaka iz šablona'], naslov: 'Moji šabloni su deo pretplate', ostaje: 'Šabloni koje ste sačuvali ostaju u aplikaciji.' },
  kopija: { broj: ['besplatan fajl', 'besplatna fajla', 'besplatnih fajlova'], naslov: 'Rezervna kopija je deo pretplate', ostaje: 'Beleške ostaju na uređaju, a kopiju koju već imate možete da vratite kad god želite.' },
  klijenti: { broj: ['', '', ''], naslov: 'Pregled klijenata je deo pretplate', ostaje: 'Za svakog klijenta vidite poslove, termine i dugovanja, uz dugmad za poziv i navigaciju. Poslovi i termini ostaju među beleškama.' },
  zarada: { broj: ['', '', ''], naslov: 'Pregled zarade je deo pretplate', ostaje: 'Vidite koliko je naplaćeno i koliko se još čeka, po mesecima. Poslovi ostaju među beleškama.' },
  slike: { broj: ['besplatna beleška sa fotografijama', 'besplatne beleške sa fotografijama', 'besplatnih beležaka sa fotografijama'], naslov: 'Fotografije uz belešku su deo pretplate', ostaje: 'Fotografije koje ste već dodali ostaju, i možete da ih gledate i šaljete.' },
  zajednicke: { broj: ['', '', ''], naslov: 'Deljenje liste je deo pretplate', ostaje: 'Listu dopunjavate zajedno, svako sa svog telefona. Pretplata treba samo onome ko deli, a drugi se pridružuju besplatnim nalogom.' },
  server: { broj: ['', '', ''], naslov: 'Čuvanje na serveru je deo pretplate', ostaje: 'Beleške ostaju sačuvane na ovom uređaju.' }
};
const zaGovor = (k: Proba) => MOGUCNOSTI[1].stavke.some(m => m.kljuc === k);

/** Šta piše na mestu gde se mogućnost koristi. Za ono što je besplatno ne piše ništa. */
export function opisProbe(k: Proba, ostalo: number): string {
  if (ostalo === Infinity) return '';
  if (!ostalo) return zaGovor(k) ? 'Popunjavanje govorom je uz pretplatu, a kucanje je besplatno' : 'Uz pretplatu';
  return `Još ${ostalo} ${oblik(ostalo, ...TEKST[k].broj)}${zaGovor(k) ? GOVOROM : ''}`;
}
const koliko = (n: number) => `${n} ${oblik(n, 'proba', 'probe', 'proba')}`;
/** Probe se vode po nalogu, pa bez njega ne mogu da se koriste. */
export const uzNalog = (n: number) => `${koliko(n)} uz besplatan nalog`;
export const potrebanNalog = (k: Proba, pravilo: number) => ({
  naslov: 'Napravite besplatan nalog',
  tekst: `Uz nalog ovde imate ${koliko(pravilo)} bez plaćanja. Stanje se čuva na serveru, pa ostaje isto i kad promenite telefon.${zaGovor(k) ? ` ${TEKST[k].ostaje}` : ''}`
});
export const nazivProbe = (k: Proba) => {
  const m = MOGUCNOSTI.flatMap(g => g.stavke).find(x => x.kljuc === k)!;
  return zaGovor(k) ? `${m.naziv} govorom` : m.naziv;
};
export const zakljucano = (k: Proba, pravilo: number) => ({
  naslov: TEKST[k].naslov, tekst: `${pravilo > 0 ? `Iskoristili ste besplatne probe (${pravilo}). ` : ''}${TEKST[k].ostaje}`
});

const dve = (n: number) => String(n).padStart(2, '0');
export const pisiDatum = (d: Date) => `${dve(d.getDate())}.${dve(d.getMonth() + 1)}.${d.getFullYear()}.`;

export interface StanjePretplate { vrsta: 'aktivna' | 'istekla' | 'nema'; naziv: string; opis: string }

export function stanjePretplate(l: Licenca | null, sada = new Date()): StanjePretplate {
  const istek = citajDatum(l?.token_expires_at);
  if (!istek) return { vrsta: 'nema', naziv: 'Besplatan nalog', opis: 'Pretplata nije aktivirana.' };
  if (!pretplataVazi(l, sada)) return { vrsta: 'istekla', naziv: 'Pretplata istekla', opis: `Važila je do ${pisiDatum(istek)}` };
  const pocetakDana = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const dana = Math.round((pocetakDana(istek) - pocetakDana(sada)) / 86400000);
  const jos = dana === 0 ? ' Ističe danas.' : dana === 1 ? ' Ističe sutra.' : dana <= 7 ? ` Ističe za ${dana} dana.` : '';
  return { vrsta: 'aktivna', naziv: 'Pretplata aktivna', opis: `Važi do ${pisiDatum(istek)}${jos}` };
}

export interface Ponuda { naslov: string; tekst: string }
const DAN = 86400000;
/** Posle "Ne sada" ponuda se ne prikazuje toliko dana. */
export const PONUDA_PAUZA_DANA = 30;

/** Kratka ponuda na početnom ekranu: tek kad se aplikacija stvarno koristi, i nikad uz važeću pretplatu. */
export function ponudaPretplate(
  l: Licenca | null, broj: { beleski: number; poslova: number }, sklonjena: number, sada = new Date(), pravila = pocetneProbe()
): Ponuda | null {
  if (pretplataVazi(l, sada) || broj.beleski < 5 || sada.getTime() - sklonjena < PONUDA_PAUZA_DANA * DAN) return null;
  if (PROBE.every(k => pravila[k] === BESPLATNO)) return null; // nema šta da se ponudi
  const naServeru = pravila.server === BESPLATNO;
  if (stanjePretplate(l, sada).vrsta === 'istekla') {
    if (naServeru) return { naslov: 'Pretplata je istekla', tekst: 'Sve beleške su sačuvane, a mogućnosti iz pretplate su opet ograničene.' };
    return { naslov: 'Pretplata je istekla', tekst: 'Nove beleške se više ne čuvaju na serveru. Ono što je već tamo ostaje sačuvano.' };
  }
  if (broj.poslova > 0 && pravila.predracun !== BESPLATNO) {
    return { naslov: 'Pošaljite klijentu predračun u PDF-u', tekst: 'Uz pretplatu od posla dobijate uredan predračun sa logom i podacima firme, stavkama i PDV-om.' };
  }
  if (naServeru) return null;
  return { naslov: 'Iste beleške na telefonu i računaru', tekst: 'Uz pretplatu se beleške same čuvaju na serveru, pa ostaju vaše i kad promenite telefon.' };
}
