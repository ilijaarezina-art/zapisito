import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { BeleskeBaza } from './beleskeBaza';
import { Brisanje, pretplataVazi, primeniOdgovor, vidljiveBeleske, zaSlanje } from './beleskeLogika';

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
  tip_zabelezke?: 'posao' | 'nabavka' | 'zakazano';
  je_zavrseno: boolean;
  kreirano_na_uredjaju: string;
  is_synced: boolean;
  /** Nalog kome beleška pripada; prazno = napravljena bez naloga. */
  vlasnik_id?: number | null;
  /** Vreme poslednje izmene na ovom uređaju. */
  izmenjeno?: string;
}

export interface Nacrt {
  tekst: string;
  tip: 'posao' | 'nabavka' | 'zakazano';
}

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
}

const STORAGE_KEYS = {
  STARI_PODSETNICI: 'zapisito_podsetnici_v1',
  LICENCA: 'zapisito_licenca_v1',
  KORISNIK: 'zapisito_korisnik_v1',
  POSLEDNJI_KORISNIK: 'zapisito_poslednji_korisnik_v1',
  BRISANJA: 'zapisito_brisanja_v1',
  NACRT: 'zapisito_nacrt_v1'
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

const sveSaTelefona = () => BeleskeBaza.sve(stareBeleske);

async function aktivniVlasnik(): Promise<number | null> {
  const k = await citajJson<KorisnikCache | null>(STORAGE_KEYS.KORISNIK, null);
  return k ? k.id : citajJson<number | null>(STORAGE_KEYS.POSLEDNJI_KORISNIK, null);
}

export const StorageService = {
  async sacuvajPodsetnik(podsetnik: Omit<LokalniPodsetnik, 'uuid_lokalni' | 'is_synced' | 'kreirano_na_uredjaju'>): Promise<LokalniPodsetnik> {
    return redom(async () => {
      const sada = new Date().toISOString();
      const nova: LokalniPodsetnik = {
        ...podsetnik,
        uuid_lokalni: 'local_' + Date.now() + '_' + Math.random().toString(36).substring(2, 9),
        vlasnik_id: (await this.getKorisnik())?.id ?? null,
        is_synced: false,
        kreirano_na_uredjaju: sada,
        izmenjeno: sada
      };
      await BeleskeBaza.upisi([nova], stareBeleske);
      return nova;
    });
  },

  async getSviPodsetnici(): Promise<LokalniPodsetnik[]> {
    const vreme = (b: LokalniPodsetnik) => new Date(b.kreirano_na_uredjaju).getTime() || 0;
    return vidljiveBeleske(await sveSaTelefona(), await aktivniVlasnik()).sort((a, b) => vreme(b) - vreme(a));
  },

  async azurirajPodsetnik(uuid: string, updates: Partial<LokalniPodsetnik>): Promise<void> {
    return redom(async () => {
      const b = (await sveSaTelefona()).find(x => x.uuid_lokalni === uuid);
      if (!b) return;
      const nova = {
        ...b,
        ...updates,
        // Ekran može da drži stariju kopiju, a ova polja vodi sinhronizacija
        uuid_lokalni: b.uuid_lokalni,
        server_id: b.server_id,
        vlasnik_id: b.vlasnik_id,
        is_synced: false,
        izmenjeno: new Date().toISOString()
      };
      await BeleskeBaza.upisi([nova], stareBeleske);
    });
  },

  async obrisiPodsetnik(uuid: string): Promise<void> {
    return redom(async () => {
      const b = (await sveSaTelefona()).find(x => x.uuid_lokalni === uuid);
      if (b?.vlasnik_id != null) {
        // Pamti se dok server ne potvrdi, da se beleška ne bi vratila sa servera
        const brisanja = await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, []);
        brisanja.push({ uuid, vlasnik_id: b.vlasnik_id });
        await AsyncStorage.setItem(STORAGE_KEYS.BRISANJA, JSON.stringify(brisanja));
      }
      await BeleskeBaza.obrisi([uuid], stareBeleske);
    });
  },

  // ---------------- Sinhronizacija ----------------
  async getZaSlanje(korisnikId: number): Promise<LokalniPodsetnik[]> {
    return zaSlanje(await sveSaTelefona(), korisnikId, await this.imaPretplatu());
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

  async primeniSinhronizaciju(odgovor: any, poslato: Map<string, string | undefined>, potvrdjenaBrisanja: Brisanje[], korisnikId: number): Promise<void> {
    return redom(async () => {
      const brisanja = [...potvrdjenaBrisanja, ...(await citajJson<Brisanje[]>(STORAGE_KEYS.BRISANJA, []))];
      const izmenjene = primeniOdgovor(await sveSaTelefona(), odgovor, poslato, brisanja, korisnikId);
      if (izmenjene.length) await BeleskeBaza.upisi(izmenjene, stareBeleske);
    });
  },

  // ---------------- Nacrt (nedovršen unos) ----------------
  getNacrt: () => citajJson<Nacrt | null>(STORAGE_KEYS.NACRT, null),
  sacuvajNacrt: (n: Nacrt) => AsyncStorage.setItem(STORAGE_KEYS.NACRT, JSON.stringify(n)),
  obrisiNacrt: () => AsyncStorage.removeItem(STORAGE_KEYS.NACRT),

  // ---------------- Prijava i odjava ----------------
  /** Beleške napravljene bez naloga prelaze na nalog. Tuđe se ne diraju, samo se ne prikazuju. */
  async prijavi(korisnik: KorisnikCache, licenca: LicencaCache): Promise<void> {
    return redom(async () => {
      const sve = await sveSaTelefona();
      const bezVlasnika = sve.filter(b => b.vlasnik_id == null).map(b => ({ ...b, vlasnik_id: korisnik.id }));
      if (bezVlasnika.length) await BeleskeBaza.upisi(bezVlasnika, stareBeleske);
      await this.sacuvajKorisnika(korisnik);
      await this.sacuvajLicencu(licenca);
      await AsyncStorage.setItem(STORAGE_KEYS.POSLEDNJI_KORISNIK, JSON.stringify(korisnik.id));
    });
  },

  /**
   * Na telefonu beleške ostaju. Na webu (računar može da bude zajednički) uklanjaju se one
   * koje su bezbedno na serveru, a neposlate ostaju da ne bi bile izgubljene.
   */
  async odjavi(): Promise<void> {
    return redom(async () => {
      const k = await this.getKorisnik();
      if (k) {
        const sve = await sveSaTelefona(); // pre brisanja naloga, zbog prenosa starih beležaka
        await AsyncStorage.setItem(STORAGE_KEYS.POSLEDNJI_KORISNIK, JSON.stringify(k.id));
        if (Platform.OS === 'web') {
          const naServeru = sve.filter(b => b.vlasnik_id === k.id && b.is_synced).map(b => b.uuid_lokalni);
          await BeleskeBaza.obrisi(naServeru, stareBeleske);
        }
      }
      await AsyncStorage.removeItem(STORAGE_KEYS.KORISNIK);
      await AsyncStorage.removeItem(STORAGE_KEYS.LICENCA);
    });
  },

  /** Posle brisanja naloga beleške na telefonu ostaju, ali više ne pripadaju nijednom nalogu. */
  async odvojOdNaloga(korisnikId: number): Promise<void> {
    return redom(async () => {
      const njegove = (await sveSaTelefona()).filter(b => b.vlasnik_id === korisnikId);
      await BeleskeBaza.upisi(
        njegove.map(b => ({ ...b, vlasnik_id: null, server_id: undefined, is_synced: false })),
        stareBeleske
      );
    });
  },

  // ---------------- Pretplata ----------------
  async imaPretplatu(): Promise<boolean> {
    return pretplataVazi(await this.getLicenca());
  },

  // Licenca i Korisnik
  async getLicenca(): Promise<LicencaCache | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LICENCA);
    return raw ? JSON.parse(raw) : null;
  },

  async sacuvajLicencu(licenca: LicencaCache): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.LICENCA, JSON.stringify(licenca));
  },

  async getKorisnik(): Promise<KorisnikCache | null> {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.KORISNIK);
    return raw ? JSON.parse(raw) : null;
  },

  async sacuvajKorisnika(korisnik: KorisnikCache): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEYS.KORISNIK, JSON.stringify(korisnik));
  }
};
