import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { BeleskeBaza } from './beleskeBaza';
import { novaStavka, stavkeIzTeksta } from './pregled';
import { obrisiSlike, sveSlike } from './slike';
import { kljucSlike, Slicica, suvisne } from './slikeLogika';
import { Brisanje, kaoSvoja, OdgovorSync, primeniOdgovor, vidljiveBeleske, zaSlanje } from './beleskeLogika';
import { podesavanja } from './podesavanja';
import { BESPLATNO, dodajProbu, praznoStanjeProba, pretplataVazi, primeniProbe, Proba, StanjeProba } from './pretplata';
import { isto, saOznakama, slika, Slika, spoji } from './spajanje';
import { parsirajTekst } from './parser';
import type { Podsetnik } from './podsetnikLogika';
import { cistaFirma, Firma, Kupac, praznaFirma, Predracun, SacuvanaFirma } from './firma';

export interface StavkaSpecifikacije {
  id?: string;
  br?: number;
  opis: string;
  jed_mere?: string;
  kolicina?: number | string;
  jed_cena?: number;
  iznos: number;
  valuta: 'RSD' | 'EUR';
  kupljeno?: boolean;
}

export type TipBeleske = 'beleska' | 'posao' | 'nabavka' | 'zakazano';

export interface MetaBeleske {
  boja?: string;
  oznake?: string[];
  zakacena?: boolean;
  arhivirana?: boolean;
  /** Vreme premeštanja u korpu. */
  obrisana?: string | null;
  /** Stavke sa kućicama za štikliranje. */
  kucice?: boolean;
  podsetnik?: Podsetnik | null;
  /** Korisnikov šablon: ne prikazuje se među beleškama. */
  sablon?: boolean;
  /** Kada je posao označen kao naplaćen. */
  naplaceno?: string | null;
  /** Broj, datum i uslovi predračuna. Upisuju se kad se prvi put napravi PDF. */
  predracun?: Predracun | null;
  /** Poreski podaci klijenta koji je firma. */
  kupac?: Kupac | null;
  slike?: Slicica[];
  /** Vlasnik je uključio deljenje, pa lista ide na server i bez pretplate ako je tako podešeno. */
  deljena?: boolean;
}

export interface LokalniPodsetnik {
  uuid_lokalni: string;
  server_id?: number;
  sirovi_tekst: string;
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
  opis_zadatka: string;
  napomene?: string;
  stavke?: StavkaSpecifikacije[];
  tip_zabelezke?: TipBeleske;
  meta?: MetaBeleske | null;
  je_zavrseno: boolean;
  kreirano_na_uredjaju: string;
  is_synced: boolean;
  /** Nalog kome beleška pripada; prazno = napravljena bez naloga. */
  vlasnik_id?: number | null;
  /** Vreme poslednje izmene na ovom uređaju. */
  izmenjeno?: string;
  /** Verzija na serveru od koje je ova kopija krenula. */
  verzija?: number;
  /** Sadržaj te verzije, dok na ovom uređaju ima neposlatih izmena. */
  osnova?: Slika;
  /** Vraćena iz rezervne kopije i još nije upoređena sa serverom. */
  izKopije?: boolean;
  /** Zajednička lista. Ovo određuje server. */
  deljeno?: Deljeno | null;
}

export interface Deljeno { uloga: 'vlasnik' | 'clan'; /** Ime onoga ko deli, kad to nije ovaj korisnik. */ vlasnik: string | null; /** Koliko se osoba pridružilo. */ clanova: number }

/** Otvorena zajednička lista: tuđe izmene ulaze u nju dok je na ekranu. */
export interface ZiviEkran {
  /** Upisuje ono što je na ekranu. */
  sacuvaj(): Promise<unknown>;
  /** Ništa ne čeka upis i ne diktira se, pa smeju da uđu tuđe izmene. */
  slobodan(): boolean;
  /** Novo stanje, ili null kad lista više nije dostupna. */
  postavi(b: LokalniPodsetnik | null): void;
}

/** Nedovršeno snimanje iz verzija pre 1.0.27. */
export interface Nacrt { tekst: string }

export interface LicencaCache {
  token_active: number;
  token_expires_at: string | null;
  besplatni_unosi_iskorisceno: number;
  poslednja_sinhronizacija: string; // ISO string
}

export interface KorisnikCache {
  id: number;
  role_id: number;
  role: string;
  korisnicko_ime: string;
  ime: string | null;
  token: string;
  /** Prijavljen je lozinkom koju mu je dao administrator, pa treba da je promeni. */
  privremena_lozinka?: boolean;
}

const STORAGE_KEYS = {
  STARI_PODSETNICI: 'zapisito_podsetnici_v1',
  LICENCA: 'zapisito_licenca_v1',
  KORISNIK: 'zapisito_korisnik_v1',
  POSLEDNJI_KORISNIK: 'zapisito_poslednji_korisnik_v1',
  BRISANJA: 'zapisito_brisanja_v1',
  NACRT: 'zapisito_nacrt_v1',
  PROBE: 'zapisito_probe_v3',
  /** Fotografije za koje se zna da su na serveru. */
  POSLATE_SLIKE: 'zapisito_slike_poslate_v1',
  /** Poseban zapis za svaki nalog. */
  FIRMA: 'zapisito_firma_v1_'
};

async function citajJson<T>(kljuc: string, podrazumevano: T): Promise<T> {
  const raw = await AsyncStorage.getItem(kljuc);
  return raw ? JSON.parse(raw) : podrazumevano;
}

/** Beleške iz verzija do 1.0.15. Stari zapis se ne briše, ostaje kao rezerva. */
async function stareBeleske(): Promise<LokalniPodsetnik[]> {
  const stare = await citajJson<LokalniPodsetnik[]>(STORAGE_KEYS.STARI_PODSETNICI, []);
  const korisnik = await citajJson<KorisnikCache | null>(STORAGE_KEYS.KORISNIK, null);
  return stare.map(b => ({ ...b, vlasnik_id: korisnik?.id ?? null }));
}

// Upisi idu jedan za drugim, da sinhronizacija i korisnik ne pregaze jedno drugom izmene
let red: Promise<unknown> = Promise.resolve();
function redom<T>(rad: () => Promise<T>): Promise<T> {
  const rez = red.then(rad, rad);
  red = rez.catch(() => {});
  return rez;
}

const noviUuid = () => 'local_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9);

/** Svaka izmena na ovom uređaju. Pamti od čega se krenulo, da bi mogla da se spoji sa izmenom sa drugog. */
const izmenjena = (b: LokalniPodsetnik, izmene: Partial<LokalniPodsetnik>): LokalniPodsetnik => ({
  ...b,
  ...izmene,
  // Ekran može da drži stariju kopiju, a ova polja vodi sinhronizacija
  uuid_lokalni: b.uuid_lokalni,
  server_id: b.server_id,
  deljeno: b.deljeno,
  vlasnik_id: b.vlasnik_id,
  verzija: b.verzija,
  osnova: b.is_synced ? slika(b) : b.osnova,
  izKopije: undefined,
  is_synced: false,
  izmenjeno: new Date().toISOString()
});

/** Beleške otvorene na ekranu: sinhronizacija ih ne menja dok se ne zatvore. */
const otvorene = new Map<string, number>();
const zivi = new Map<string, ZiviEkran>();

const sveSaTelefona = () => BeleskeBaza.sve(stareBeleske);

async function aktivniVlasnik(): Promise<number | null> {
  const k = await citajJson<KorisnikCache | null>(STORAGE_KEYS.KORISNIK, null);
  return k ? k.id : citajJson<number | null>(STORAGE_KEYS.POSLEDNJI_KORISNIK, null);
}

/** "2 hleba" postaje hleb, količina 2. Red koji parser ne razume ostaje kako je izgovoren. */
export function stavkeNabavke(tekst: string): StavkaSpecifikacije[] {
  return tekst.split('\n').filter(r => r.trim()).flatMap(r => {
    const p = parsirajTekst(r, 'nabavka').stavke;
    return p?.length ? p.map(s => ({ ...s, id: undefined, kupljeno: false })) : stavkeIzTeksta(r);
  });
}

const kljucFirme = (vlasnik: number | null) => STORAGE_KEYS.FIRMA + (vlasnik ?? 'bez');
const citajFirmu = async (vlasnik: number | null): Promise<SacuvanaFirma | null> => {
  const x = await citajJson<SacuvanaFirma | null>(kljucFirme(vlasnik), null);
  return x && { ...x, podaci: cistaFirma(x.podaci) };
};
/** Podaci prelaze na drugog vlasnika samo ako ih on već nema. */
async function prenesiFirmu(od: number | null, na: number | null) {
  const x = await citajFirmu(od);
  if (!x) return;
  if (!(await citajFirmu(na))) await AsyncStorage.setItem(kljucFirme(na), JSON.stringify({ ...x, poslato: false }));
  await AsyncStorage.removeItem(kljucFirme(od));
}

const slusaociProba = new Set<() => void>();
/** Javlja kad se promeni broj potrošenih proba, ovde ili na serveru. */
export function naPromenuProba(f: () => void) {
  slusaociProba.add(f);
  return () => { slusaociProba.delete(f); };
}
async function izmeniProbe(korisnikId: number, f: (s: StanjeProba) => StanjeProba | null) {
  await redom(async () => {
    const { [korisnikId]: moje, ...ostali } = await citajJson<Record<string, StanjeProba>>(STORAGE_KEYS.PROBE, {});
    const novo = f(moje || praznoStanjeProba());
    await AsyncStorage.setItem(STORAGE_KEYS.PROBE, JSON.stringify(novo ? { ...ostali, [korisnikId]: novo } : ostali));
  });
  slusaociProba.forEach(x => x());
}

/** Posao ili termin napravljen iz klijenta, dok se u njega ništa ne upiše. */
let netaknut: string | null = null;
/** Poslednji upis ekrana koji se upravo zatvara. */
let izlaz: Promise<unknown> = Promise.resolve();

export const StorageService = {
  /** Od sada ostaje, jer je u njega nešto upisano. */
  zadrzi(uuid: string) { if (netaknut === uuid) netaknut = null; },
  /** Poziva se pre prikaza spiska: ono što je samo otvoreno i zatvoreno ne ostaje među beleškama. */
  ukloniNetaknut() {
    const uuid = netaknut;
    netaknut = null;
    if (uuid) this.obrisiPodsetnik(uuid);
  },
  async napraviZaKlijenta(o: Partial<LokalniPodsetnik>): Promise<LokalniPodsetnik> {
    const b = await this.napraviOd(o);
    netaknut = b.uuid_lokalni;
    return b;
  },

  async sacuvajPodsetnik(podsetnik: Omit<LokalniPodsetnik, 'uuid_lokalni' | 'is_synced' | 'kreirano_na_uredjaju'>): Promise<LokalniPodsetnik> {
    return redom(async () => {
      const sada = new Date().toISOString();
      const nova: LokalniPodsetnik = {
        ...podsetnik,
        uuid_lokalni: noviUuid(),
        vlasnik_id: (await this.getKorisnik())?.id ?? null,
        is_synced: false,
        kreirano_na_uredjaju: sada,
        izmenjeno: sada
      };
      await BeleskeBaza.upisi([nova], stareBeleske);
      return nova;
    });
  },

  /** Spisak koji se otvara posle ovoga čeka da se upis završi, pa odmah pokazuje novo stanje. */
  sacekaj(upis: Promise<unknown>) { izlaz = upis.catch(() => {}); },

  async getSviPodsetnici(): Promise<LokalniPodsetnik[]> {
    await izlaz;
    await red; // sačekaj upise koji su već krenuli
    const vreme = (b: LokalniPodsetnik) => new Date(b.kreirano_na_uredjaju).getTime() || 0;
    return vidljiveBeleske(await sveSaTelefona(), await aktivniVlasnik()).sort((a, b) => vreme(b) - vreme(a));
  },

  async azurirajPodsetnik(uuid: string, updates: Partial<LokalniPodsetnik>): Promise<void> {
    this.zadrzi(uuid);
    return redom(async () => {
      const b = (await sveSaTelefona()).find(x => x.uuid_lokalni === uuid);
      if (!b) return;
      await BeleskeBaza.upisi([izmenjena(b, updates)], stareBeleske);
    });
  },

  async getPodsetnik(uuid: string): Promise<LokalniPodsetnik | null> {
    await red; // sačekaj upise koji su već krenuli
    const b = (await sveSaTelefona()).find(x => x.uuid_lokalni === uuid);
    return b ? { ...b, stavke: b.stavke && saOznakama(b.stavke) } : null;
  },

  /** Vraća funkciju koja se poziva kad je ekran zatvoren i poslednja izmena upisana. */
  otvori(uuid: string): () => void {
    otvorene.set(uuid, (otvorene.get(uuid) || 0) + 1);
    return () => {
      const n = (otvorene.get(uuid) || 1) - 1;
      if (n) otvorene.set(uuid, n); else otvorene.delete(uuid);
    };
  },

  /** Zajednička lista na ekranu. Vraća funkciju za prekid. */
  uzivo(uuid: string, e: ZiviEkran): () => void {
    zivi.set(uuid, e);
    return () => { if (zivi.get(uuid) === e) zivi.delete(uuid); };
  },
  async sacuvajZive(): Promise<void> { for (const e of [...zivi.values()]) await e.sacuvaj(); },

  // ---------------- Fotografije ----------------
  async dodajSlike(uuid: string, nove: Slicica[]): Promise<void> {
    const b = await this.getPodsetnik(uuid);
    if (b) await this.azurirajMetu(uuid, { slike: [...(b.meta?.slike || []), ...nove] });
  },
  async ukloniSliku(uuid: string, id: string): Promise<void> {
    const b = await this.getPodsetnik(uuid);
    if (!b) return;
    await this.azurirajMetu(uuid, { slike: (b.meta?.slike || []).filter(s => s.id !== id) });
    await this.ocistiSlike([id]);
  },
  /** Briše sa uređaja slike koje nijedna beleška ne koristi. Navedene odmah, a ostale kad prođe dan od nastanka. */
  async ocistiSlike(odmah: string[] = []): Promise<void> {
    try {
      const ids = await sveSlike();
      if (!ids.length) return;
      await redom(async () => {
        const sve = await sveSaTelefona();
        await obrisiSlike([...new Set([...suvisne(ids, sve), ...suvisne(odmah, sve, Infinity)])]);
      });
    } catch (e) { /* ostaje za sledeće pokretanje */ }
  },
  async getPoslateSlike(): Promise<Set<string>> { return new Set(await citajJson<string[]>(STORAGE_KEYS.POSLATE_SLIKE, [])); },
  /** Zadržava samo oznake beležaka kojih još ima. */
  async zapamtiPoslate(kljucevi: string[]): Promise<void> {
    return redom(async () => {
      const vaze = new Set((await sveSaTelefona()).flatMap(b => (b.server_id ? (b.meta?.slike || []).map(s => kljucSlike(b.server_id!, s.id)) : [])));
      const sve = new Set([...(await citajJson<string[]>(STORAGE_KEYS.POSLATE_SLIKE, [])), ...kljucevi]);
      await AsyncStorage.setItem(STORAGE_KEYS.POSLATE_SLIKE, JSON.stringify([...sve].filter(k => vaze.has(k))));
    });
  },

  async napraviBelesku(tekst: string): Promise<LokalniPodsetnik> {
    const stavke = stavkeIzTeksta(tekst);
    return this.sacuvajPodsetnik({
      tip_zabelezke: 'beleska',
      naslov: '',
      sirovi_tekst: tekst,
      stavke: stavke.length ? stavke : [novaStavka()],
      klijent_ime: '', lokacija: '', iznos: 0, valuta: 'RSD', je_kapara: false,
      rok_datum: null, opis_zadatka: '', je_zavrseno: false,
      meta: { kucice: stavke.length > 1 }
    });
  },

  /** Nova beleška iz šablona. */
  napraviOd(o: Partial<LokalniPodsetnik>): Promise<LokalniPodsetnik> {
    return this.sacuvajPodsetnik({
      tip_zabelezke: 'beleska', naslov: '', sirovi_tekst: '', klijent_ime: '', lokacija: '', iznos: 0, valuta: 'RSD',
      je_kapara: false, rok_datum: null, opis_zadatka: '', je_zavrseno: false, ...o,
      stavke: (o.stavke || []).map(s => ({ ...s, id: novaStavka().id }))
    });
  },

  /** Dodaje samo beleške kojih nema. Ono što je već na uređaju kopija nikad ne menja. */
  async vratiIzKopije(beleske: LokalniPodsetnik[]): Promise<number> {
    return redom(async () => {
      const ima = new Set((await sveSaTelefona()).map(b => b.uuid_lokalni));
      const vlasnik_id = (await this.getKorisnik())?.id ?? null;
      const nove = beleske.filter(b => !ima.has(b.uuid_lokalni) && ima.add(b.uuid_lokalni))
        .map(b => ({ ...b, vlasnik_id, is_synced: false, izKopije: true, izmenjeno: new Date().toISOString() }));
      if (!nove.length) return 0;
      await BeleskeBaza.upisi(nove, stareBeleske);
      // Vraćena beleška više ne čeka brisanje na serveru
      const vracene = new Set(nove.map(b => b.uuid_lokalni));
      const brisanja = await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, []);
      await AsyncStorage.setItem(STORAGE_KEYS.BRISANJA, JSON.stringify(brisanja.filter(b => !vracene.has(b.uuid))));
      return nove.length;
    });
  },

  /** Menja samo navedena svojstva, na osnovu najnovijeg stanja beleške. */
  async azurirajMetu(uuid: string, izmene: Partial<MetaBeleske>): Promise<void> {
    this.zadrzi(uuid);
    return redom(async () => {
      const b = (await sveSaTelefona()).find(x => x.uuid_lokalni === uuid);
      if (!b) return;
      await BeleskeBaza.upisi([izmenjena(b, {
        meta: { ...b.meta, ...izmene },
        // Stara aplikacija zna samo za "završeno"
        je_zavrseno: izmene.arhivirana ?? b.je_zavrseno
      })], stareBeleske);
    });
  },

  async obrisiPodsetnik(uuid: string): Promise<void> {
    let slike: string[] = [];
    await redom(async () => {
      const b = (await sveSaTelefona()).find(x => x.uuid_lokalni === uuid);
      slike = (b?.meta?.slike || []).map(s => s.id);
      if (b?.vlasnik_id != null) {
        // Pamti se dok server ne potvrdi, da se beleška ne bi vratila sa servera
        const brisanja = await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, []);
        brisanja.push({ uuid, vlasnik_id: b.vlasnik_id, verzija: b.verzija });
        await AsyncStorage.setItem(STORAGE_KEYS.BRISANJA, JSON.stringify(brisanja));
      }
      await BeleskeBaza.obrisi([uuid], stareBeleske);
    });
    if (slike.length) await this.ocistiSlike(slike);
  },

  // ---------------- Sinhronizacija ----------------
  async getZaSlanje(korisnikId: number): Promise<LokalniPodsetnik[]> {
    return zaSlanje(await sveSaTelefona(), korisnikId, await this.cuvaNaServeru());
  },

  async getBrisanja(korisnikId: number): Promise<Brisanje[]> {
    return (await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, [])).filter(b => b.vlasnik_id === korisnikId);
  },

  async potvrdiBrisanje(uuid: string): Promise<void> {
    return redom(async () => {
      const ostala = (await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, [])).filter(b => b.uuid !== uuid);
      await AsyncStorage.setItem(STORAGE_KEYS.BRISANJA, JSON.stringify(ostala));
    });
  },

  async primeniSinhronizaciju(odgovor: OdgovorSync, poslato: Map<string, LokalniPodsetnik>, potvrdjenaBrisanja: Brisanje[], korisnikId: number): Promise<{ spojeno: number; kopija: number }> {
    let slikeObrisanih: string[] = [];
    const ishod = await redom(async () => {
      const brisanja = [...potvrdjenaBrisanja, ...(await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, []))];
      const zauzete = new Set(otvorene.keys());
      const uzivo = new Map<string, ZiviEkran>();
      zivi.forEach((e, uuid) => { if (e.slobodan()) { zauzete.delete(uuid); uzivo.set(uuid, e); } else zauzete.add(uuid); });
      const pre = new Map((await sveSaTelefona()).map(b => [b.uuid_lokalni, b]));
      const r = primeniOdgovor([...pre.values()], odgovor, poslato, brisanja, korisnikId, { slika, isto, spoji }, zauzete, noviUuid);
      if (r.upisi.length) await BeleskeBaza.upisi(r.upisi, stareBeleske);
      if (r.obrisi.length) await BeleskeBaza.obrisi(r.obrisi, stareBeleske);
      slikeObrisanih = r.obrisi.flatMap(u => (pre.get(u)?.meta?.slike || []).map(s => s.id));
      for (const [uuid, e] of uzivo) {
        if (r.obrisi.includes(uuid)) { e.postavi(null); continue; }
        const staro = pre.get(uuid), novo = r.upisi.find(b => b.uuid_lokalni === uuid);
        if (novo && staro && !(isto(slika(staro), slika(novo)) && JSON.stringify(staro.deljeno || null) === JSON.stringify(novo.deljeno || null))) e.postavi(novo);
      }
      return r;
    });
    if (slikeObrisanih.length) await this.ocistiSlike(slikeObrisanih);
    return ishod;
  },

  // ---------------- Nacrt (nedovršen unos) ----------------
  getNacrt: () => citajJson<Nacrt | null>(STORAGE_KEYS.NACRT, null),
  obrisiNacrt: () => AsyncStorage.removeItem(STORAGE_KEYS.NACRT),

  // ---------------- Podaci firme ----------------
  /** Podaci za zaglavlje predračuna. Dok ništa nije upisano, sva polja su prazna. */
  async getFirma(): Promise<Firma> {
    await red;
    return (await citajFirmu(await aktivniVlasnik()))?.podaci || praznaFirma();
  },
  async sacuvajFirmu(podaci: Firma): Promise<void> {
    return redom(async () => {
      const vlasnik = await aktivniVlasnik();
      const dosad = await citajFirmu(vlasnik);
      // Vreme uvek raste, i kad je sat na uređaju vraćen
      await AsyncStorage.setItem(kljucFirme(vlasnik), JSON.stringify({ podaci: cistaFirma(podaci), izmenjeno: Math.max(Date.now(), (dosad?.izmenjeno || 0) + 1), poslato: false }));
    });
  },
  getSacuvanaFirma: (korisnikId: number) => citajFirmu(korisnikId),
  /** Odgovor servera važi, osim ako je u međuvremenu nešto izmenjeno na uređaju. */
  async primeniFirmu(korisnikId: number, server: { podaci: unknown; izmenjeno: number }, poslatoVreme: number): Promise<void> {
    return redom(async () => {
      if (((await citajFirmu(korisnikId))?.izmenjeno || 0) !== poslatoVreme) return;
      await AsyncStorage.setItem(kljucFirme(korisnikId), JSON.stringify({ podaci: cistaFirma(server.podaci), izmenjeno: server.izmenjeno, poslato: true }));
    });
  },

  // ---------------- Prijava i odjava ----------------
  /** Beleške napravljene bez naloga prelaze na nalog. Tuđe se ne diraju, samo se ne prikazuju. */
  async prijavi(korisnik: KorisnikCache, licenca: LicencaCache): Promise<void> {
    return redom(async () => {
      const sve = await sveSaTelefona();
      const bezVlasnika = sve.filter(b => b.vlasnik_id == null).map(b => ({ ...b, vlasnik_id: korisnik.id }));
      if (bezVlasnika.length) await BeleskeBaza.upisi(bezVlasnika, stareBeleske);
      await prenesiFirmu(null, korisnik.id);
      await this.sacuvajKorisnika(korisnik);
      await this.sacuvajLicencu(licenca);
      await AsyncStorage.setItem(STORAGE_KEYS.POSLEDNJI_KORISNIK, JSON.stringify(korisnik.id));
    });
  },

  /**
   * Na telefonu beleške ostaju. Na webu (računar može da bude zajednički) uklanjaju se one
   * koje su bezbedno na serveru, a neposlate ostaju da ne bi bile izgubljene.
   */
  async odjavi(nalogObrisan = false): Promise<void> {
    return redom(async () => {
      const k = await this.getKorisnik();
      if (k) {
        const sve = await sveSaTelefona(); // pre brisanja naloga, zbog prenosa starih beležaka
        await AsyncStorage.setItem(STORAGE_KEYS.POSLEDNJI_KORISNIK, JSON.stringify(k.id));
        if (Platform.OS === 'web') {
          const poslate = await this.getPoslateSlike();
          const naServeru = sve.filter(b => b.vlasnik_id === k.id && b.is_synced && (b.meta?.slike || []).every(s => poslate.has(kljucSlike(b.server_id!, s.id))));
          await BeleskeBaza.obrisi(naServeru.map(b => b.uuid_lokalni), stareBeleske);
          const idu = new Set(naServeru.map(b => b.uuid_lokalni));
          const slike = naServeru.flatMap(b => (b.meta?.slike || []).map(s => s.id));
          await obrisiSlike(suvisne(slike, sve.filter(b => !idu.has(b.uuid_lokalni)), Infinity));
          if ((await citajFirmu(k.id))?.poslato) await AsyncStorage.removeItem(kljucFirme(k.id));
        }
      }
      // Obrisan nalog više nije ničiji, pa ni podaci na uređaju ne čekaju njegovu ponovnu prijavu
      if (nalogObrisan) await AsyncStorage.removeItem(STORAGE_KEYS.POSLEDNJI_KORISNIK);
      await AsyncStorage.removeItem(STORAGE_KEYS.KORISNIK);
      await AsyncStorage.removeItem(STORAGE_KEYS.LICENCA);
    });
  },

  /** Posle brisanja naloga beleške na telefonu ostaju, ali više ne pripadaju nijednom nalogu. */
  async odvojOdNaloga(korisnikId: number): Promise<void> {
    return redom(async () => {
      const njegove = (await sveSaTelefona()).filter(b => b.vlasnik_id === korisnikId);
      // Tuđa zajednička lista na serveru i dalje postoji, pa ovde ostaje samo njena kopija, sa svojom oznakom
      const tudje = njegove.filter(b => b.deljeno?.uloga === 'clan').map(b => b.uuid_lokalni);
      await BeleskeBaza.upisi(
        njegove.map(b => ({ ...kaoSvoja(b, tudje.includes(b.uuid_lokalni) ? noviUuid() : b.uuid_lokalni), vlasnik_id: null })),
        stareBeleske
      );
      if (tudje.length) await BeleskeBaza.obrisi(tudje, stareBeleske);
      await AsyncStorage.removeItem(STORAGE_KEYS.POSLATE_SLIKE);
      await prenesiFirmu(korisnikId, null);
    });
  },

  // ---------------- Pretplata ----------------
  async imaPretplatu(): Promise<boolean> {
    return pretplataVazi(await this.getLicenca());
  },
  /** Nove beleške idu na server uz pretplatu, ili svima ako je super admin tako odredio. */
  async cuvaNaServeru(): Promise<boolean> {
    return podesavanja().probe.server === BESPLATNO || this.imaPretplatu();
  },

  /** Probe prijavljenog korisnika, ili null bez naloga. Posle odjave stanje ostaje, da neposlato ne propadne. */
  async getProbe(): Promise<StanjeProba | null> {
    const id = (await this.getKorisnik())?.id;
    return id == null ? null : (await citajJson<Record<string, StanjeProba>>(STORAGE_KEYS.PROBE, {}))[id] || praznoStanjeProba();
  },
  async iskoristiProbu(k: Proba, oznaka: string): Promise<void> {
    const id = (await this.getKorisnik())?.id;
    if (id != null) await izmeniProbe(id, s => dodajProbu(s, k, oznaka));
  },
  primeniProbe: (korisnikId: number, server: unknown, poslato: StanjeProba['neposlato']) => izmeniProbe(korisnikId, s => primeniProbe(s, server, poslato)),
  obrisiProbe: (korisnikId: number) => izmeniProbe(korisnikId, () => null),

  // Licenca i Korisnik
  async getLicenca(): Promise<LicencaCache | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LICENCA);
    return raw ? JSON.parse(raw) : null;
  },

  async sacuvajLicencu(licenca: LicencaCache): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.LICENCA, JSON.stringify(licenca));
  },

  /** Nalog čije su beleške na ovom uređaju, i posle odjave. */
  getVlasnik: aktivniVlasnik,

  async getKorisnik(): Promise<KorisnikCache | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.KORISNIK);
    return raw ? JSON.parse(raw) : null;
  },

  async sacuvajKorisnika(korisnik: KorisnikCache): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.KORISNIK, JSON.stringify(korisnik));
  }
};
