import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, Platform, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Obavestenja } from './src/services/obavestenja';
import { proveriAzuriranje } from './src/services/azuriranje';
import { ucitajPodesavanja, usePodesavanja } from './src/services/podesavanja';
import { sadrzajObavestenja } from './src/services/obavestenjaTekst';
import { tipBeleske } from './src/services/pregled';
import { KorisnikCache, LokalniPodsetnik, Nacrt, StorageService, TipBeleske } from './src/services/storage';
import { SyncService } from './src/services/sync';
import AdminScreen from './src/screens/AdminScreen';
import AuthScreen from './src/screens/AuthScreen';
import BeleskaScreen from './src/screens/BeleskaScreen';
import NalogScreen from './src/screens/NalogScreen';
import ObrazacScreen from './src/screens/ObrazacScreen';
import PodesavanjaScreen from './src/screens/PodesavanjaScreen';
import PocetnaScreen from './src/screens/PocetnaScreen';
import SnimanjeScreen from './src/screens/SnimanjeScreen';
import { Dugme, DugmeIkona } from './src/ui/Dugmad';
import { B, jeTamna, stilovi } from './src/ui/tema';

type Ekran =
  | { ime: 'pocetna' }
  | { ime: 'snimanje'; nacrt: Nacrt | null }
  | { ime: 'beleska'; uuid: string | null }
  | { ime: 'obrazac'; uuid: string }
  | { ime: 'nalog' }
  | { ime: 'podesavanja' }
  | { ime: 'prijava' }
  | { ime: 'admin' };

const POCETNA: Ekran = { ime: 'pocetna' };

export default function App() {
  usePodesavanja(); // promena teme iscrtava sve ekrane, bez ponovnog otvaranja
  const [korisnik, setKorisnik] = useState<KorisnikCache | null>(null);
  const [spremno, setSpremno] = useState(false);
  const [ekran, setEkran] = useState<Ekran>(POCETNA);
  const [redni, setRedni] = useState(0);
  const uIstoriji = useRef(false);

  useEffect(() => {
    Promise.all([StorageService.getKorisnik(), StorageService.getNacrt(), ucitajPodesavanja()]).then(([k, nacrt]) => {
      setKorisnik(k);
      // Aplikacija je ugašena usred diktiranja: vrati nedovršen unos
      if (nacrt?.tekst.trim()) idiNa({ ime: 'snimanje', nacrt });
      setSpremno(true);
      SyncService.osveziPodesavanja();
      proveriAzuriranje();
    });
    const a = AppState.addEventListener('change', s => {
      if (s !== 'active') return;
      SyncService.osveziPodesavanja();
      proveriAzuriranje();
    });
    return () => a.remove();
  }, []);

  const idiNa = useCallback((e: Ekran) => {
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

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const f = () => { uIstoriji.current = false; setEkran(POCETNA); };
    window.addEventListener('popstate', f);
    return () => window.removeEventListener('popstate', f);
  }, []);

  useEffect(() => {
    if (!['nalog', 'podesavanja', 'prijava', 'admin'].includes(ekran.ime)) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => { naPocetnu(); return true; });
    return () => h.remove();
  }, [ekran.ime, naPocetnu]);

  const odjava = async () => {
    const token = korisnik?.token;
    await StorageService.odjavi();
    if (token) SyncService.odjaviSaServera(token);
    setKorisnik(null);
    naPocetnu();
  };

  const naBelesku = useCallback(
    (uuid: string, tip: TipBeleske) => idiNa({ ime: tip === 'posao' || tip === 'zakazano' ? 'obrazac' : 'beleska', uuid }),
    [idiNa]
  );
  const naNalog = useCallback(() => idiNa({ ime: 'nalog' }), [idiNa]);
  const naPrijavu = useCallback(() => idiNa({ ime: 'prijava' }), [idiNa]);

  // Dodir na podsetnik otvara belešku, ali nikad ne prekida snimanje koje traje
  const [cekaUuid, setCekaUuid] = useState<string | null>(null);
  const [stigli, setStigli] = useState<LokalniPodsetnik[]>([]);
  useEffect(() => {
    const a = Obavestenja.naDodir(setCekaUuid);
    const b = Obavestenja.naStigao(x => setStigli(l => [...l.filter(y => y.uuid_lokalni !== x.uuid_lokalni), x]));
    return () => { a(); b(); };
  }, []);
  useEffect(() => {
    if (!cekaUuid || !spremno || ekran.ime === 'snimanje') return;
    setCekaUuid(null);
    setStigli(l => l.filter(x => x.uuid_lokalni !== cekaUuid));
    StorageService.getPodsetnik(cekaUuid).then(b => { if (b && !b.meta?.obrisana) naBelesku(b.uuid_lokalni, tipBeleske(b)); });
  }, [cekaUuid, spremno, ekran.ime, naBelesku]);

  if (!spremno) return <View style={st.koren} />;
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
          onSnimi={async () => {
            // Nedovršen unos se nastavlja i kad je korisnik usput otišao da pogleda pretplatu
            const n = await StorageService.getNacrt();
            idiNa({ ime: 'snimanje', nacrt: n?.tekst.trim() ? n : null });
          }}
          onNova={() => idiNa({ ime: 'beleska', uuid: null })}
          onBeleska={naBelesku}
          onNalog={naNalog}
          onPodesavanja={() => idiNa({ ime: 'podesavanja' })}
          onPrijava={naPrijavu}
          onAdmin={() => idiNa({ ime: 'admin' })}
        />
      </View>
      {!naVrhu && (
        <View key={redni} style={[StyleSheet.absoluteFill, st.koren]}>
          {ekran.ime === 'snimanje' && (
            <SnimanjeScreen
              nacrt={ekran.nacrt}
              onGotovo={naBelesku}
              onOdustani={() => (ekran.nacrt?.dopunaZa ? naBelesku(ekran.nacrt.dopunaZa, 'beleska') : naPocetnu())}
              onPretplata={naNalog}
            />
          )}
          {ekran.ime === 'beleska' && (
            <BeleskaScreen
              uuid={ekran.uuid}
              onNazad={naPocetnu}
              onDopuni={uuid => idiNa({ ime: 'snimanje', nacrt: { tekst: '', tip: 'beleska', dopunaZa: uuid } })}
            />
          )}
          {ekran.ime === 'obrazac' && <ObrazacScreen uuid={ekran.uuid} korisnik={korisnik} onNazad={naPocetnu} onPretplata={naNalog} />}
          {ekran.ime === 'nalog' && (
            <NalogScreen korisnik={korisnik} onNazad={naPocetnu} onPrijava={naPrijavu} onAdmin={() => idiNa({ ime: 'admin' })} onOdjava={odjava} onPromena={setKorisnik} />
          )}
          {ekran.ime === 'podesavanja' && <PodesavanjaScreen korisnik={korisnik} onNazad={naPocetnu} onNalog={naNalog} />}
          {ekran.ime === 'prijava' && <AuthScreen onUspesanLogin={k => { setKorisnik(k); naPocetnu(); }} onNazad={naPocetnu} />}
          {ekran.ime === 'admin' && <AdminScreen onNazad={naNalog} />}
        </View>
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
