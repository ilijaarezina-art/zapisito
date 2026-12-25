import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Keyboard, Platform, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Obavestenja } from './src/services/obavestenja';
import { posaljiGreske, postaviEkran } from './src/services/greske';
import { naBrzoSnimanje } from './src/services/brzoSnimanje';
import type { BrzaVrsta } from './src/services/precice';
import { UGRADJENI } from './src/services/sabloni';
import { proveriAzuriranje } from './src/services/azuriranje';
import { ucitajPin, usePin } from './src/services/pin';
import { podesavanja, promeniPodesavanja, ucitajPodesavanja, usePodesavanja } from './src/services/podesavanja';
import { sadrzajObavestenja } from './src/services/obavestenjaTekst';
import { tipBeleske } from './src/services/pregled';
import type { Klijent } from './src/services/klijenti';
import { KorisnikCache, LokalniPodsetnik, StorageService, TipBeleske } from './src/services/storage';
import { SyncService } from './src/services/sync';
import { VoiceService } from './src/services/voiceService';
import PanelPretplate from './src/ui/PanelPretplate';
import { Zakljucano } from './src/ui/Pin';
import { PanelPridruzi } from './src/ui/Zajednicka';
import { kodIzAdrese } from './src/services/zajednicke';
import { vratiPrekinutu } from './src/services/slike';
import { smeProbu, useZakljucano } from './src/ui/probe';
import AdminScreen from './src/screens/AdminScreen';
import FirmaScreen from './src/screens/FirmaScreen';
import KlijentiScreen from './src/screens/KlijentiScreen';
import ZaradaScreen, { IzborZarade } from './src/screens/ZaradaScreen';
import GreskeScreen from './src/screens/GreskeScreen';
import AuthScreen from './src/screens/AuthScreen';
import BeleskaScreen from './src/screens/BeleskaScreen';
import NalogScreen from './src/screens/NalogScreen';
import ObrazacScreen from './src/screens/ObrazacScreen';
import PodesavanjaScreen from './src/screens/PodesavanjaScreen';
import PravilaScreen from './src/screens/PravilaScreen';
import UpoznavanjeScreen from './src/screens/UpoznavanjeScreen';
import PocetnaScreen from './src/screens/PocetnaScreen';
import Zastita from './src/ui/Zastita';
import { Dugme, DugmeIkona } from './src/ui/Dugmad';
import { B, jeTamna, stilovi } from './src/ui/tema';

type Ekran =
  | { ime: 'pocetna' }
  | { ime: 'beleska'; uuid: string | null; /** Otvorena iz vidžeta ili prečice: mikrofon se uključuje sam. */ snimaj?: boolean }
  | { ime: 'obrazac'; uuid: string; nov?: boolean; nazad?: Ekran }
  | { ime: 'klijenti'; /** Ključ otvorenog klijenta. */ klijent?: string; upit?: string; nazad?: Ekran }
  | { ime: 'zarada'; izbor?: IzborZarade }
  | { ime: 'firma'; nazad?: Ekran }
  | { ime: 'nalog' }
  | { ime: 'podesavanja' }
  | { ime: 'upoznavanje'; iz?: 'podesavanja' }
  | { ime: 'prijava'; /** Beleška u koju se vraća posle prijave. */ povratak?: Ekran }
  | { ime: 'admin' }
  | { ime: 'greske' }
  | { ime: 'pravila'; iz: 'admin' | 'podesavanja' };

const POCETNA: Ekran = { ime: 'pocetna' };

/** Čita se pre prvog koraka u istoriji pregledača, da povratak nazad ne bi ponovo otvorio poziv. */
const KOD_IZ_ADRESE = kodIzAdrese();

export default function App() {
  return <Zastita><Aplikacija /></Zastita>;
}

function Aplikacija() {
  usePodesavanja(); // promena teme iscrtava sve ekrane, bez ponovnog otvaranja
  const [korisnik, setKorisnik] = useState<KorisnikCache | null>(null);
  const [spremno, setSpremno] = useState(false);
  const { zakljucano } = usePin();
  // Dok se PIN prvi put ne upiše, ispod nema ničega što bi moglo da se vidi
  const otkljucavana = useRef(false);
  if (spremno && !zakljucano) otkljucavana.current = true;
  const [ekran, setEkran] = useState<Ekran>(POCETNA);
  const [redni, setRedni] = useState(0);
  /** Kod iz poziva na zajedničku listu. Prazan je kad ga korisnik tek upisuje. */
  const [kodListe, setKodListe] = useState<string | null>(null);
  const [kodPosle, setKodPosle] = useState<string | null>(null);
  const uIstoriji = useRef(false);
  postaviEkran(spremno ? ekran.ime : 'pokretanje');

  useEffect(() => {
    Promise.all([StorageService.getKorisnik(), StorageService.getNacrt(), ucitajPodesavanja(), ucitajPin()]).then(async ([k, nacrt]) => {
      setKorisnik(k);
      // Nedovršeno snimanje iz verzija pre 1.0.27 postaje obična beleška
      if (nacrt?.tekst.trim()) {
        StorageService.napraviBelesku(nacrt.tekst).then(async b => { await StorageService.obrisiNacrt(); idiNa({ ime: 'beleska', uuid: b.uuid_lokalni }); });
      }
      // Samo onome ko je tek došao, i samo jednom
      if (!podesavanja().upoznat) {
        promeniPodesavanja({ upoznat: true });
        if (!k && !nacrt?.tekst.trim() && !(await StorageService.getSviPodsetnici()).length) idiNa({ ime: 'upoznavanje' });
      }
      setSpremno(true);
      SyncService.osveziPodesavanja();
      posaljiGreske();
      proveriAzuriranje();
      if (KOD_IZ_ADRESE) setKodListe(KOD_IZ_ADRESE);
      // Fotografija snimljena dok je telefon ugasio aplikaciju
      vratiPrekinutu().then(x => x && x.slike.length && StorageService.dodajSlike(x.uuid, x.slike)).catch(() => {}).then(() => StorageService.ocistiSlike());
    });
    const a = AppState.addEventListener('change', s => {
      if (s !== 'active') return;
      SyncService.osveziPodesavanja();
      SyncService.uskladiProbe(false);
      posaljiGreske();
      proveriAzuriranje();
    });
    return () => a.remove();
  }, []);

  const idiNa = useCallback((e: Ekran) => {
    // Glas je prvi način unosa: tastatura se otvara tek kad korisnik dodirne polje, a ona od pretrage se zatvara
    Keyboard.dismiss();
    // Na webu dugme "nazad" u pregledaču vraća na beleške umesto da napusti aplikaciju
    if (Platform.OS === 'web' && !uIstoriji.current) {
      window.history.pushState({ zapisito: true }, '');
      uIstoriji.current = true;
    }
    setRedni(n => n + 1);
    setEkran(e);
  }, []);

  const naPocetnu = useCallback(() => {
    setEkran(POCETNA);
    if (Platform.OS === 'web' && uIstoriji.current) {
      uIstoriji.current = false;
      window.history.back();
    }
  }, []);

  /** Tamo odakle je ekran otvoren, a to je najčešće početna. */
  const ekranRef = useRef(ekran);
  ekranRef.current = ekran;
  // Pre nego što spisak učita beleške
  useLayoutEffect(() => { if (ekran.ime === 'pocetna' || ekran.ime === 'klijenti') StorageService.ukloniNetaknut(); }, [ekran]);
  const nazad = useCallback(() => {
    const e = ekranRef.current;
    if ('nazad' in e && e.nazad) idiNa(e.nazad); else naPocetnu();
  }, [idiNa, naPocetnu]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const f = () => {
      uIstoriji.current = false;
      const e = ekranRef.current;
      if ('nazad' in e && e.nazad) idiNa(e.nazad); else setEkran(POCETNA);
    };
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);

  useEffect(() => {
    if (!['nalog', 'podesavanja', 'prijava', 'admin', 'klijenti', 'zarada', 'firma'].includes(ekran.ime)) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { nazad(); return true; });
    return () => h.remove();
  }, [ekran.ime, nazad]);

  const odjava = async (nalogObrisan = false) => {
    const token = korisnik?.token;
    await StorageService.odjavi(nalogObrisan);
    if (token) SyncService.odjaviSaServera(token);
    setKorisnik(null);
    naPocetnu();
  };

  // Beleške ostaju na uređaju, bez vlasnika, pa ih odjava ne sakriva i ne briše
  useEffect(() => SyncService.pratiBrisanjeNaloga(async token => {
    const k = await StorageService.getKorisnik();
    if (!k || k.token !== token) return;
    await StorageService.odvojOdNaloga(k.id);
    await StorageService.obrisiProbe(k.id);
    await StorageService.odjavi(true);
    setKorisnik(null);
    Alert.alert('Nalog je obrisan', 'Beleške na ovom uređaju su ostale. Možete da nastavite bez naloga ili da napravite novi.');
  }), []);

  const naBelesku = useCallback(
    (uuid: string, tip: TipBeleske) => idiNa({ ime: tip === 'posao' || tip === 'zakazano' ? 'obrazac' : 'beleska', uuid }),
    [idiNa]
  );
  const naKlijente = useCallback(async () => { if (await smeProbu('klijenti')) idiNa({ ime: 'klijenti' }); }, [idiNa]);
  const naZaradu = useCallback(async () => { if (await smeProbu('zarada')) idiNa({ ime: 'zarada' }); }, [idiNa]);
  /** Posao ili termin za klijenta koji je otvoren, sa već upisanim podacima. */
  const novoZaKlijenta = async (vrsta: 'posao' | 'zakazano', k?: Klijent) => {
    const osnova = UGRADJENI.find(s => s.vrsta === vrsta)!.napravi(new Date());
    const b = await StorageService.napraviZaKlijenta({
      ...osnova,
      ...(k && {
        klijent_ime: k.ime === k.telefon ? '' : k.ime, klijent_telefon: k.telefon || null, lokacija: k.adresa,
        ...(vrsta === 'zakazano' && k.ime !== k.telefon && { naslov: `Termin: ${k.ime}` }),
        ...(k.pib || k.mb ? { meta: { ...osnova.meta, kupac: { pib: k.pib, mb: k.mb } } } : {})
      })
    });
    idiNa({ ime: 'obrazac', uuid: b.uuid_lokalni, nov: true, nazad: ekranRef.current });
  };
  const naNalog = useCallback(() => idiNa({ ime: 'nalog' }), [idiNa]);
  const naAdmin = useCallback(() => idiNa({ ime: 'admin' }), [idiNa]);
  const naPrijavu = useCallback(() => idiNa({ ime: 'prijava' }), [idiNa]);

  // Dodir na podsetnik otvara belešku, a ono što se upravo diktira se prvo sačuva
  const brava = useZakljucano();
  const prijavaPaNazad = () => idiNa({ ime: 'prijava', povratak: ekran.ime === 'obrazac' ? { ...ekran, nov: false } : ekran.ime === 'beleska' && ekran.uuid ? ekran : undefined });
  const izPrijave = (e?: Ekran) => (e ? idiNa(e) : naPocetnu());
  useEffect(() => { if (korisnik) SyncService.uskladiProbe(); }, [korisnik?.id]);
  const [cekaUuid, setCekaUuid] = useState<string | null>(null);
  const [stigli, setStigli] = useState<LokalniPodsetnik[]>([]);
  useEffect(() => {
    const a = Obavestenja.naDodir(setCekaUuid);
    const b = Obavestenja.naStigao(x => setStigli(l => [...l.filter(y => y.uuid_lokalni !== x.uuid_lokalni), x]));
    return () => { a(); b(); };
  }, []);
  useEffect(() => {
    if (!cekaUuid || !spremno || zakljucano) return;
    setCekaUuid(null);
    setStigli(l => l.filter(x => x.uuid_lokalni !== cekaUuid));
    VoiceService.zaustavi().then(() => StorageService.getPodsetnik(cekaUuid)).then(b => { if (b && !b.meta?.obrisana) naBelesku(b.uuid_lokalni, tipBeleske(b)); });
  }, [cekaUuid, spremno, zakljucano, naBelesku]);

  // Vidžet i prečice: nova beleška, a ono što se upravo diktira se prvo sačuva
  const [brzo, setBrzo] = useState<{ vrsta: BrzaVrsta } | null>(null);
  useEffect(() => naBrzoSnimanje(vrsta => setBrzo({ vrsta })), []);
  useEffect(() => {
    if (!brzo || !spremno || zakljucano) return;
    setBrzo(null);
    (async () => {
      await VoiceService.zaustavi();
      const osnova = UGRADJENI.find(s => s.naziv === { beleska: '', lista: 'Lista', nabavka: 'Nabavka' }[brzo.vrsta]);
      idiNa({ ime: 'beleska', uuid: osnova ? (await StorageService.napraviOd(osnova.napravi(new Date()))).uuid_lokalni : null, snimaj: true });
    })();
  }, [brzo, spremno, zakljucano, idiNa]);

  if (!spremno) return <View style={st.koren} />;
  if (zakljucano && !otkljucavana.current) return <View style={st.koren}><StatusBar barStyle={jeTamna() ? 'light-content' : 'dark-content'} /><Zakljucano /></View>;
  const naVrhu = ekran.ime === 'pocetna';

  return (
    <SafeAreaProvider style={st.koren}>
      <StatusBar barStyle={jeTamna() ? 'light-content' : 'dark-content'} />
      {/* Početna ostaje ispod, da se pretraga i mesto u listi ne izgube */}
      <View
        style={[StyleSheet.absoluteFill, !naVrhu && st.sakriven]}
        importantForAccessibility={naVrhu ? 'auto' : 'no-hide-descendants'}
        pointerEvents={naVrhu ? 'auto' : 'none'}
      >
        <PocetnaScreen
          key={korisnik?.id ?? 'bez-naloga'}
          korisnik={korisnik}
          aktivan={naVrhu}
          onNova={() => idiNa({ ime: 'beleska', uuid: null })}
          onBeleska={naBelesku}
          onNalog={naNalog}
          onPodesavanja={() => idiNa({ ime: 'podesavanja' })}
          onPrijava={naPrijavu}
          onAdmin={() => idiNa({ ime: 'admin' })}
          onKlijenti={naKlijente}
          onZarada={naZaradu}
          onFirma={() => idiNa({ ime: 'firma' })}
          onPridruzi={() => setKodListe('')}
        />
      </View>
      {!naVrhu && (
        <View key={redni} style={[StyleSheet.absoluteFill, st.koren]}>
          {ekran.ime === 'beleska' && <BeleskaScreen uuid={ekran.uuid} snimaj={ekran.snimaj} onNazad={naPocetnu} />}
          {ekran.ime === 'obrazac' && <ObrazacScreen uuid={ekran.uuid} nov={ekran.nov} korisnik={korisnik} onNazad={nazad} onFirma={() => idiNa({ ime: 'firma', nazad: { ...ekran, nov: false } })} />}
          {ekran.ime === 'firma' && <FirmaScreen onNazad={nazad} />}
          {ekran.ime === 'klijenti' && (
            <KlijentiScreen
              klijent={ekran.klijent} upit={ekran.upit} onNazad={nazad} onNovo={novoZaKlijenta}
              onKlijent={(klijent, upit) => idiNa({ ime: 'klijenti', klijent, nazad: { ime: 'klijenti', upit } })}
              onBeleska={b => idiNa({ ime: 'obrazac', uuid: b.uuid_lokalni, nazad: ekran })}
            />
          )}
          {ekran.ime === 'zarada' && <ZaradaScreen izbor={ekran.izbor} onNazad={nazad} onBeleska={(b, izbor) => idiNa({ ime: 'obrazac', uuid: b.uuid_lokalni, nazad: { ime: 'zarada', izbor } })} />}
          {ekran.ime === 'nalog' && (
            <NalogScreen korisnik={korisnik} onNazad={naPocetnu} onPrijava={naPrijavu} onAdmin={() => idiNa({ ime: 'admin' })} onOdjava={odjava} onPromena={setKorisnik} />
          )}
          {ekran.ime === 'podesavanja' && <PodesavanjaScreen korisnik={korisnik} onNazad={naPocetnu} onNalog={naNalog} onUpoznavanje={() => idiNa({ ime: 'upoznavanje', iz: 'podesavanja' })} onPravila={() => idiNa({ ime: 'pravila', iz: 'podesavanja' })} />}
          {ekran.ime === 'upoznavanje' && <UpoznavanjeScreen onKraj={() => (ekran.iz ? idiNa({ ime: ekran.iz }) : naPocetnu())} />}
          {ekran.ime === 'prijava' && <AuthScreen onUspesanLogin={k => { setKorisnik(k); if (k.privremena_lozinka) naNalog(); else izPrijave(ekran.povratak); if (kodPosle !== null) { setKodListe(kodPosle); setKodPosle(null); } }} onNazad={() => { setKodPosle(null); izPrijave(ekran.povratak); }} />}
          {ekran.ime === 'admin' && <AdminScreen onNazad={naNalog} onGreske={() => idiNa({ ime: 'greske' })} onPravila={() => idiNa({ ime: 'pravila', iz: 'admin' })} />}
          {ekran.ime === 'greske' && korisnik && <GreskeScreen korisnik={korisnik} onNazad={naAdmin} />}
          {ekran.ime === 'pravila' && korisnik && <PravilaScreen korisnik={korisnik} onNazad={() => idiNa({ ime: ekran.iz })} />}
        </View>
      )}
      {brava.panel && <PanelPretplate {...brava.panel} {...(brava.nalog && { dugme: 'Prijava ili registracija' })} onVise={brava.nalog ? prijavaPaNazad : naNalog} onZatvori={brava.zatvori} />}
      {kodListe !== null && !zakljucano && (
        <PanelPridruzi
          kod={kodListe} prijavljen={!!korisnik} onZatvori={() => setKodListe(null)}
          onPrijava={kod => { setKodListe(null); setKodPosle(kod); naPrijavu(); }}
          onOtvori={async uuid => { await VoiceService.zaustavi(); idiNa({ ime: 'beleska', uuid }); }}
        />
      )}
      {stigli.length > 0 && (
        <View style={st.podsetnik} accessibilityLiveRegion="assertive">
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={st.podsetnikVrsta}>Podsetnik</Text>
            <Text style={st.podsetnikNaslov} numberOfLines={2}>{sadrzajObavestenja(stigli[0]).naslov}</Text>
          </View>
          <Dugme tekst="Otvori" onPress={() => setCekaUuid(stigli[0].uuid_lokalni)} />
          <DugmeIkona ikona="zatvori" naziv="Skloni podsetnik" onPress={() => setStigli(l => l.slice(1))} />
        </View>
      )}
      {zakljucano && <Zakljucano />}
    </SafeAreaProvider>
  );
}

const st = stilovi(() => ({
  koren: { flex: 1, backgroundColor: B.podloga },
  podsetnik: {
    position: 'absolute', top: 12, left: 12, right: 12, maxWidth: 520, marginHorizontal: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: B.povrsina, borderRadius: 16, borderWidth: 1, borderColor: B.linija, padding: 12, paddingRight: 6,
    ...Platform.select({ web: { boxShadow: '0 8px 24px rgba(20,33,28,0.22)' } as any, default: { elevation: 8 } })
  },
  podsetnikVrsta: { fontSize: 13, color: B.prigusen },
  podsetnikNaslov: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: B.tekst },
  // Na webu visibility sklanja skriveni ekran i sa tastature
  sakriven: Platform.select({ web: { visibility: 'hidden' } as any, default: { opacity: 0 } })
}));
