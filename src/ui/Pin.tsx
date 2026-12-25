import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { otkljucaj, otkljucajLozinkom, postaviPin, probajPin, ukloniPin, usePin } from '../services/pin';
import { DUZINA_PINA, josCeka, lakPin, vremeCekanja } from '../services/pinLogika';
import { StorageService } from '../services/storage';
import { Dugme } from './Dugmad';
import Ikona from './Ikona';
import { B, stilovi } from './tema';

const TASTERI = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'brisi'];

/** Tačke i tasteri. Na računaru rade i cifre sa tastature. */
function Unos({ naslov, tekst, greska, ceka, onPin }: { naslov: string; tekst?: string; greska: string; ceka: number; onPin: (pin: string) => Promise<void> }) {
  const [pin, setPin] = useState('');
  const zauzeto = useRef(false);
  const pritisni = (t: string) => {
    if (zauzeto.current || ceka || !t) return;
    setPin(p => (t === 'brisi' ? p.slice(0, -1) : (p + t).slice(0, DUZINA_PINA)));
  };
  useEffect(() => {
    if (pin.length < DUZINA_PINA) return;
    zauzeto.current = true;
    // Poslednja tačka se prvo iscrta
    const t = setTimeout(() => onPin(pin).finally(() => { zauzeto.current = false; setPin(''); }), 60);
    return () => clearTimeout(t);
  }, [pin]);
  const pritisniRef = useRef(pritisni);
  pritisniRef.current = pritisni;
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const f = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) pritisniRef.current(e.key);
      else if (e.key === 'Backspace') pritisniRef.current('brisi');
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);
  return (
    <>
      <Text style={st.naslov} accessibilityRole="header">{naslov}</Text>
      {!!tekst && <Text style={st.tekst}>{tekst}</Text>}
      <View style={st.tacke} accessible accessibilityLabel={`Upisano ${pin.length} od ${DUZINA_PINA} cifre`} accessibilityLiveRegion="polite">
        {Array.from({ length: DUZINA_PINA }, (_, i) => <View key={i} style={[st.tacka, i < pin.length && st.tackaPuna]} />)}
      </View>
      <Text style={st.greska} accessibilityLiveRegion="assertive">{ceka ? `Previše pogrešnih pokušaja. Sačekajte ${vremeCekanja(ceka)}.` : greska}</Text>
      <View style={st.tasteri}>
        {TASTERI.map((t, i) => !t ? <View key={i} style={st.mesto} /> : (
          <Pressable
            key={i} accessibilityRole="button" accessibilityLabel={t === 'brisi' ? 'Obriši cifru' : t} disabled={!!ceka} onPress={() => pritisni(t)}
            style={({ pressed }) => [st.mesto, st.taster, t === 'brisi' && st.brisi, pressed && { backgroundColor: B.akcenatSvetli }, !!ceka && { opacity: 0.4 }]}
          >
            {t === 'brisi' ? <Ikona naziv="nazad" velicina={26} /> : <Text style={st.cifra}>{t}</Text>}
          </Pressable>
        ))}
      </View>
    </>
  );
}

/** Provera postojećeg PIN-a, sa čekanjem posle više pogrešnih. */
function Provera({ naslov, tekst, onTacan }: { naslov: string; tekst?: string; onTacan: () => void }) {
  const { pin } = usePin();
  const [greska, setGreska] = useState('');
  const [sada, setSada] = useState(Date.now());
  const ceka = pin ? josCeka(pin, sada) : 0;
  useEffect(() => {
    if (!ceka) return;
    const t = setInterval(() => setSada(Date.now()), 500);
    return () => clearInterval(t);
  }, [!!ceka]);
  return (
    <Unos naslov={naslov} tekst={tekst} greska={greska} ceka={ceka} onPin={async p => {
      if (await probajPin(p)) return onTacan();
      setSada(Date.now());
      setGreska('PIN nije tačan. Pokušajte ponovo.');
    }} />
  );
}

function Zaboravljen({ onNazad }: { onNazad: () => void }) {
  const [ime, setIme] = useState('');
  const [lozinka, setLozinka] = useState('');
  const [greska, setGreska] = useState('');
  const [radi, setRadi] = useState(false);
  const [vlasnik, setVlasnik] = useState<number | null | undefined>(undefined);
  useEffect(() => { StorageService.getVlasnik().then(setVlasnik); StorageService.getKorisnik().then(k => k && setIme(k.korisnicko_ime)); }, []);
  if (vlasnik === undefined) return <ActivityIndicator color={B.akcenat} />;
  const proveri = async () => {
    setRadi(true);
    setGreska('');
    const poruka = await otkljucajLozinkom(ime.trim(), lozinka.trim());
    if (poruka) { setGreska(poruka); setRadi(false); }
  };
  return (
    <>
      <Text style={st.naslov} accessibilityRole="header">Zaboravljen PIN</Text>
      {vlasnik === null ? (
        <Text style={st.tekst}>Ovaj uređaj nije povezan sa nalogom, pa PIN ne može da se zameni. Ako ga se ne setite, ostaje samo da obrišete podatke aplikacije u podešavanjima {Platform.OS === 'web' ? 'pregledača' : 'telefona'}. Time se brišu i beleške koje nisu u rezervnoj kopiji.</Text>
      ) : (
        <>
          <Text style={st.tekst}>Upišite lozinku svog ZapišiTo naloga. PIN se tada isključuje, a novi postavljate u podešavanjima. Potreban je internet.</Text>
          <TextInput style={st.unos} value={ime} onChangeText={setIme} accessibilityLabel="Korisničko ime" placeholder="Korisničko ime" placeholderTextColor={B.nagovestaj} autoCapitalize="none" autoCorrect={false} />
          <TextInput style={st.unos} value={lozinka} onChangeText={setLozinka} accessibilityLabel="Lozinka naloga" placeholder="Lozinka naloga" placeholderTextColor={B.nagovestaj} secureTextEntry autoCapitalize="none" autoCorrect={false} onSubmitEditing={proveri} />
          {!!greska && <Text style={st.greska} accessibilityLiveRegion="assertive">{greska}</Text>}
          <Dugme tekst={radi ? 'Proverava se...' : 'Otključaj'} onemoguceno={radi || !ime.trim() || !lozinka.trim()} onPress={proveri} />
        </>
      )}
      <Dugme tekst="Nazad na PIN" vrsta="sporedno" onPress={onNazad} />
    </>
  );
}

function Okvir({ children, dno }: { children: React.ReactNode; dno?: React.ReactNode }) {
  const ivice = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: B.podloga }}>
      <ScrollView contentContainerStyle={[st.sadrzaj, { paddingTop: 24 + ivice.top, paddingBottom: 24 + ivice.bottom }]} keyboardShouldPersistTaps="handled">
        {children}
        {dno}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Stoji preko svega, i preko otvorenih panela. Ono što je ispod ostaje kakvo je bilo. */
export function Zakljucano() {
  const [zaboravljen, setZaboravljen] = useState(false);
  return (
    <Modal animationType="none" onRequestClose={() => (zaboravljen ? setZaboravljen(false) : BackHandler.exitApp())} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        {zaboravljen ? <Okvir><Zaboravljen onNazad={() => setZaboravljen(false)} /></Okvir> : (
          <Okvir dno={<Dugme tekst="Zaboravili ste PIN?" vrsta="sporedno" onPress={() => setZaboravljen(true)} />}>
            <Provera naslov="Upišite PIN" tekst="ZapišiTo je zaključan." onTacan={otkljucaj} />
          </Okvir>
        )}
      </SafeAreaProvider>
    </Modal>
  );
}

/** Postavljanje, promena i isključivanje. Za promenu i isključivanje prvo treba dosadašnji PIN. */
export function PanelPina({ radnja, onGotovo, onOdustani }: { radnja: 'novi' | 'promeni' | 'iskljuci'; onGotovo: (poruka: string) => void; onOdustani: () => void }) {
  const [korak, setKorak] = useState<'stari' | 'novi' | 'ponovo'>(radnja === 'novi' ? 'novi' : 'stari');
  const [prvi, setPrvi] = useState('');
  const [greska, setGreska] = useState('');
  const [bezNaloga, setBezNaloga] = useState(false);
  useEffect(() => { StorageService.getVlasnik().then(v => setBezNaloga(v == null)); }, []);
  return (
    <Modal animationType="fade" onRequestClose={onOdustani} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>
        <Okvir dno={<Dugme tekst="Odustani" vrsta="sporedno" onPress={onOdustani} />}>
          {korak === 'stari' && (
            <Provera key="stari" naslov="Upišite dosadašnji PIN" onTacan={async () => {
              if (radnja === 'promeni') return setKorak('novi');
              await ukloniPin();
              onGotovo('PIN je isključen.');
            }} />
          )}
          {korak === 'novi' && (
            <Unos
              key="novi" naslov="Izaberite PIN" greska={greska} ceka={0}
              tekst={`Četiri cifre koje ćete lako zapamtiti. ${bezNaloga ? 'Niste prijavljeni na nalog, pa zaboravljen PIN ne može da se zameni. Zapišite ga na sigurnom mestu.' : 'Ako ga zaboravite, otključavate lozinkom svog naloga.'}`}
              onPin={async p => {
                if (lakPin(p)) return setGreska('Taj PIN se lako pogađa. Izaberite drugi.');
                setGreska('');
                setPrvi(p);
                setKorak('ponovo');
              }}
            />
          )}
          {korak === 'ponovo' && (
            <Unos key="ponovo" naslov="Upišite isti PIN još jednom" greska="" ceka={0} onPin={async p => {
              if (p !== prvi) { setGreska('PIN-ovi nisu isti. Izaberite ponovo.'); return setKorak('novi'); }
              await postaviPin(p);
              onGotovo(radnja === 'novi' ? 'PIN je uključen.' : 'PIN je promenjen.');
            }} />
          )}
        </Okvir>
      </SafeAreaProvider>
    </Modal>
  );
}

const st = stilovi(() => ({
  sadrzaj: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 360, alignSelf: 'center', paddingHorizontal: 20, gap: 16 },
  naslov: { fontSize: 24, lineHeight: 31, fontWeight: '700', color: B.tekst, textAlign: 'center' },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen, textAlign: 'center' },
  tacke: { flexDirection: 'row', justifyContent: 'center', gap: 18, paddingVertical: 8 },
  tacka: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: B.prigusen },
  tackaPuna: { backgroundColor: B.akcenat, borderColor: B.akcenat },
  greska: { minHeight: 22, fontSize: 15, lineHeight: 21, fontWeight: '600', color: B.opasno, textAlign: 'center' },
  tasteri: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, width: 256, alignSelf: 'center' },
  mesto: { width: 74, height: 74 },
  taster: { borderRadius: 37, alignItems: 'center', justifyContent: 'center', backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija },
  brisi: { backgroundColor: 'transparent', borderColor: 'transparent' },
  cifra: { fontSize: 28, fontWeight: '600', color: B.tekst },
  unos: { width: '100%', minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 16, color: B.tekst }
}));
