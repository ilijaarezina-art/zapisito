import { AppState, Platform } from 'react-native';
import { Diktat, DogadjajiMotora, MotorGovora, OpcijeDiktata } from './diktat';
import { podesavanja } from './podesavanja';

let Modul: any = null;
if (Platform.OS !== 'web') {
  try {
    Modul = require('expo-speech-recognition').ExpoSpeechRecognitionModule || null;
  } catch (e) {
    console.warn('[VoiceService] expo-speech-recognition nije dostupan');
  }
}

const webKonstruktor = () =>
  typeof window === 'undefined'
    ? null
    : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;

function napraviWebMotor(): MotorGovora {
  let rec: any = null;
  return {
    ponavljaPrethodno: /Android/i.test(navigator.userAgent),
    razmakMs: 0,
    async pokreni(d: DogadjajiMotora) {
      const Konstruktor = webKonstruktor();
      if (!Konstruktor) {
        d.greska('service-not-allowed');
        return;
      }
      rec = new Konstruktor();
      rec.lang = 'sr-RS';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      const predati = new Set<number>(); // završni rezultati ne stižu uvek redom
      rec.onstart = d.pocetak;
      rec.onresult = (e: any) => {
        let privremeno = '';
        for (let i = 0; i < e.results.length; i++) {
          if (predati.has(i)) continue;
          const t = e.results[i][0]?.transcript || '';
          if (e.results[i].isFinal) {
            d.rezultat(t, true);
            predati.add(i);
          } else {
            privremeno += ' ' + t;
          }
        }
        if (privremeno.trim()) d.rezultat(privremeno, false);
      };
      rec.onerror = (e: any) => d.greska(e.error || 'greska', e.message);
      rec.onend = d.kraj;
      rec.start();
    },
    stani() { try { rec?.stop(); } catch (e) {} },
    prekini() { try { rec?.abort(); } catch (e) {} }
  };
}

const GUGLOV_SERVIS = 'com.google.android.googlequicksearchbox';
/** Na nekim telefonima je podrazumevan servis proizvođača, koji ne zna srpski. Google-ov ga zna. */
function servisZaGovor(): string | undefined {
  if (Platform.OS !== 'android') return undefined;
  try {
    if (Modul.getDefaultRecognitionService()?.packageName === GUGLOV_SERVIS) return undefined;
    return Modul.getSpeechRecognitionServices().includes(GUGLOV_SERVIS) ? GUGLOV_SERVIS : undefined;
  } catch (e) {
    return undefined;
  }
}

// Android 12 i stariji ne podržavaju neprekidan rad: tamo Diktat sam otvara nove sesije
let neprekidno = Platform.OS !== 'android' || Number(Platform.Version) >= 33;

function napraviNativniMotor(): MotorGovora {
  let pretplate: any[] = [];
  let neuspeha = 0; // neprekidnih sesija koje su pukle pre prve reči
  const ocisti = () => {
    pretplate.forEach(p => p?.remove?.());
    pretplate = [];
  };
  return {
    odbacujePrivremeno: true,
    razmakMs: 50,
    async pokreni(d: DogadjajiMotora) {
      const dozvola = await Modul.requestPermissionsAsync();
      if (!dozvola?.granted) {
        d.greska('not-allowed');
        return;
      }
      ocisti();
      const servis = servisZaGovor();
      pretplate = [
        Modul.addListener('start', d.pocetak),
        Modul.addListener('result', (e: any) => { neuspeha = 0; d.rezultat(e?.results?.[0]?.transcript || '', !!e?.isFinal); }),
        Modul.addListener('nomatch', () => d.rezultat('', true)),
        Modul.addListener('error', (e: any) => {
          // Neki telefoni prijave neprekidan rad, a ne umeju ga: posle dva neuspeha se radi u kraćim sesijama
          if (!['no-speech', 'speech-timeout', 'network', 'not-allowed', 'aborted'].includes(e?.error) && ++neuspeha >= 2) neprekidno = false;
          d.greska(e?.error || 'greska', e?.message);
        }),
        Modul.addListener('end', d.kraj)
      ];
      Modul.start({
        lang: 'sr-RS',
        interimResults: true,
        continuous: neprekidno,
        androidRecognitionServicePackage: servis,
        requiresOnDeviceRecognition: false,
        addsPunctuation: false
      });
    },
    stani() { try { Modul.stop(); } catch (e) {} },
    prekini() {
      ocisti();
      try { Modul.abort(); } catch (e) {}
    }
  };
}

let aktivni: Diktat | null = null;

// Android u pozadini oduzima mikrofon, pa se diktat uredno završi i tekst ostane sačuvan
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', stanje => {
    if (stanje === 'background') aktivni?.zaustavi();
  });
}

/** Šta da korisnik uradi kad govor nije dostupan. */
export const nemaGovora = () => (Platform.OS === 'web'
  ? 'Ovaj pregledač ne prepoznaje govor. Otvorite u Chrome-u ili Edge-u, ili ukucajte tekst.'
  : 'Prepoznavanje govora nije dostupno na ovom telefonu. Možete da ukucate tekst.');

export const VoiceService = {
  async isAvailable(): Promise<boolean> {
    if (Platform.OS === 'web') return !!webKonstruktor();
    try {
      return !!Modul && !!Modul.isRecognitionAvailable();
    } catch (e) {
      return false;
    }
  },

  /** Traži mikrofon unapred, uz objašnjenje. `nema`: govor ovde uopšte ne radi. */
  async traziDozvolu(): Promise<'da' | 'ne' | 'nema'> {
    if (!(await this.isAvailable())) return 'nema';
    try {
      if (Platform.OS !== 'web') return (await Modul.requestPermissionsAsync())?.granted ? 'da' : 'ne';
      const zvuk = await navigator.mediaDevices.getUserMedia({ audio: true });
      zvuk.getTracks().forEach(t => t.stop());
      return 'da';
    } catch (e) {
      return 'ne';
    }
  },

  /** Pokreće diktat. Istovremeno može da radi samo jedan. */
  async diktiraj(opcije: OpcijeDiktata): Promise<boolean> {
    aktivni?.prekini();
    if (Platform.OS !== 'web' && !Modul) {
      opcije.onGreska?.('service-not-allowed', 'Glasovni unos nije podržan na ovom uređaju.');
      return false;
    }
    const diktat = new Diktat(Platform.OS === 'web' ? napraviWebMotor() : napraviNativniMotor(), { pauzaMs: podesavanja().pauza * 1000, ...opcije });
    aktivni = diktat;
    return diktat.pokreni();
  },

  /** Završava diktat i vraća ceo tekst, ili null ako diktat nije pokretan. */
  async zaustavi(): Promise<string | null> {
    const diktat = aktivni;
    if (!diktat) return null;
    const tekst = await diktat.zaustavi();
    if (aktivni === diktat) aktivni = null;
    return tekst;
  },

  prekini() {
    aktivni?.prekini();
    aktivni = null;
  },

  novaStavka() { aktivni?.novaStavka(); },

  /** Javlja diktatu da je korisnik ručno izmenio tekst. */
  postaviTekst(tekst: string) { if (aktivni?.radi) aktivni.postaviTekst(tekst); }
};
