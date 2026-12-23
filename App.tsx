import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KorisnikCache, Nacrt, StorageService, TipBeleske } from './src/services/storage';
import { SyncService } from './src/services/sync';
import AdminScreen from './src/screens/AdminScreen';
import AuthScreen from './src/screens/AuthScreen';
import BeleskaScreen from './src/screens/BeleskaScreen';
import NalogScreen from './src/screens/NalogScreen';
import ObrazacScreen from './src/screens/ObrazacScreen';
import PocetnaScreen from './src/screens/PocetnaScreen';
import SnimanjeScreen from './src/screens/SnimanjeScreen';
import { B } from './src/ui/tema';

type Ekran =
  | { ime: 'pocetna' }
  | { ime: 'snimanje'; nacrt: Nacrt | null }
  | { ime: 'beleska'; uuid: string | null }
  | { ime: 'obrazac'; uuid: string }
  | { ime: 'nalog' }
  | { ime: 'prijava' }
  | { ime: 'admin' };

const POCETNA: Ekran = { ime: 'pocetna' };

export default function App() {
  const [korisnik, setKorisnik] = useState<KorisnikCache | null>(null);
  const [spremno, setSpremno] = useState(false);
  const [ekran, setEkran] = useState<Ekran>(POCETNA);
  const [redni, setRedni] = useState(0);
  const uIstoriji = useRef(false);

  useEffect(() => {
    Promise.all([StorageService.getKorisnik(), StorageService.getNacrt()]).then(([k, nacrt]) => {
      setKorisnik(k);
      // Aplikacija je ugašena usred diktiranja: vrati nedovršen unos
      if (nacrt?.tekst.trim()) idiNa({ ime: 'snimanje', nacrt });
      setSpremno(true);
    });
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
    if (!['nalog', 'prijava', 'admin'].includes(ekran.ime)) return;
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

  if (!spremno) return <View style={st.koren} />;
  const naVrhu = ekran.ime === 'pocetna';

  return (
    <SafeAreaProvider style={st.koren}>
      <StatusBar barStyle="dark-content" />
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
          onSnimi={() => idiNa({ ime: 'snimanje', nacrt: null })}
          onNova={() => idiNa({ ime: 'beleska', uuid: null })}
          onBeleska={naBelesku}
          onNalog={naNalog}
          onPrijava={naPrijavu}
        />
      </View>
      {!naVrhu && (
        <View key={redni} style={[StyleSheet.absoluteFill, st.koren]}>
          {ekran.ime === 'snimanje' && (
            <SnimanjeScreen
              nacrt={ekran.nacrt}
              onGotovo={naBelesku}
              onOdustani={() => (ekran.nacrt?.dopunaZa ? naBelesku(ekran.nacrt.dopunaZa, 'beleska') : naPocetnu())}
            />
          )}
          {ekran.ime === 'beleska' && (
            <BeleskaScreen
              uuid={ekran.uuid}
              onNazad={naPocetnu}
              onDopuni={uuid => idiNa({ ime: 'snimanje', nacrt: { tekst: '', tip: 'beleska', dopunaZa: uuid } })}
            />
          )}
          {ekran.ime === 'obrazac' && <ObrazacScreen uuid={ekran.uuid} korisnik={korisnik} onNazad={naPocetnu} />}
          {ekran.ime === 'nalog' && (
            <NalogScreen korisnik={korisnik} onNazad={naPocetnu} onPrijava={naPrijavu} onAdmin={() => idiNa({ ime: 'admin' })} onOdjava={odjava} onPromena={setKorisnik} />
          )}
          {ekran.ime === 'prijava' && <AuthScreen onUspesanLogin={k => { setKorisnik(k); naPocetnu(); }} onNazad={naPocetnu} />}
          {ekran.ime === 'admin' && <AdminScreen onNazad={naNalog} />}
        </View>
      )}
    </SafeAreaProvider>
  );
}

const st = StyleSheet.create({
  koren: { flex: 1, backgroundColor: B.podloga },
  // Na webu visibility sklanja skriveni ekran i sa tastature
  sakriven: Platform.select({ web: { visibility: 'hidden' } as any, default: { opacity: 0 } })
});
