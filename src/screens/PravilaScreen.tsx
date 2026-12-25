import React, { useEffect, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { podesavanja, promeniPodesavanja, usePodesavanja } from '../services/podesavanja';
import { BESPLATNO, imaProbe, Mogucnost, MOGUCNOSTI, NAJVISE_PROBA, POCETNO_PROBA, Pravila, Proba, PROBE, UZ_PRETPLATU } from '../services/pretplata';
import type { KorisnikCache } from '../services/storage';
import { SyncService } from '../services/sync';
import { Dugme, DugmeIkona } from '../ui/Dugmad';
import { B, potvrdi, stilovi } from '../ui/tema';

/** Nesačuvane izmene prežive i slučajno „nazad“ u pregledaču. */
let nacrt: Partial<Pravila> = {};

/** Samo za super admina: tabela u kojoj svaka stavka ima svoje pravilo. */
export default function PravilaScreen({ korisnik, onNazad }: { korisnik: KorisnikCache; onNazad: () => void }) {
  const ivice = useSafeAreaInsets();
  const { probe } = usePodesavanja();
  const [izmene, setIzmene] = useState(nacrt);
  const [radi, setRadi] = useState(false);
  const [poruka, setPoruka] = useState('');
  useEffect(() => { SyncService.osveziPodesavanja(true); }, []);
  const zapamti = (x: Partial<Pravila>) => { nacrt = x; setIzmene(x); };

  const v = (k: Proba) => izmene[k] ?? probe[k];
  const menjane = PROBE.filter(k => v(k) !== probe[k]);
  const promeni = (k: Proba, n: number) => { setPoruka(''); zapamti({ ...nacrt, [k]: n }); };

  const sacuvaj = async () => {
    setRadi(true);
    // Šalje se samo ono što je menjano, da se ne pregazi izmena sa drugog uređaja
    const novo = Object.fromEntries(menjane.map(k => [k, v(k)])) as Partial<Pravila>;
    const r = await SyncService.pozovi('admin_podesavanja', korisnik.token, { probe: novo });
    setRadi(false);
    if (r.ok) {
      promeniPodesavanja({ probe: { ...podesavanja().probe, ...novo } });
      zapamti({});
    }
    setPoruka(r.ok ? 'Sačuvano. Korisnici dobijaju izmene kad otvore aplikaciju uz internet.' : r.poruka);
  };
  const nazad = async () => {
    if (radi) return;
    if (menjane.length && !(await potvrdi('Izaći bez čuvanja?', 'Izmene u tabeli nisu sačuvane.', 'Izađi'))) return;
    nacrt = {};
    onNazad();
  };
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { nazad(); return true; });
    return () => h.remove();
  });

  const red = (m: Mogucnost) => (
    <View key={m.naziv} style={[st.red, !!m.kljuc && v(m.kljuc) !== probe[m.kljuc] && st.menjan]}>
      <View style={st.opis}>
        <Text style={st.naziv}>{m.naziv}</Text>
        {!!m.kljuc && v(m.kljuc) > 0 && <Text style={st.pomoc}>Jednu probu troši {m.proba}.</Text>}
        {!!m.kljuc && !imaProbe(m.kljuc) && <Text style={st.pomoc}>{m.kljuc === 'server' ? 'Korisnik mora da ima nalog. ' : ''}Probe ovde nisu moguće.</Text>}
      </View>
      {m.kljuc
        ? <Pravilo naziv={m.naziv} vrednost={v(m.kljuc)} saProbama={imaProbe(m.kljuc)} onPromena={n => promeni(m.kljuc!, n)} />
        : <Text style={st.uvek}>Uvek besplatno</Text>}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={nazad} />
        <Text style={st.naslov} accessibilityRole="header">Besplatno i pretplata</Text>
      </View>
      <ScrollView contentContainerStyle={st.sadrzaj} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 4 }}>
          <Text style={st.tekst}>Izaberite šta dobija korisnik koji nema pretplatu. Uz pretplatu je sve otključano.</Text>
          <Text style={st.tekst}><Text style={st.jako}>Besplatno:</Text> koristi bez ograničenja.</Text>
          <Text style={st.tekst}><Text style={st.jako}>Probe:</Text> koristi onoliko puta koliko upišete, a onda mu treba pretplata. Broje se po nalogu, na serveru, pa ih ponovna instalacija ne vraća.</Text>
          <Text style={st.tekst}><Text style={st.jako}>Pretplata:</Text> može tek kad plati.</Text>
        </View>
        {MOGUCNOSTI.map(g => (
          <View key={g.grupa} style={st.tabela}>
            <Text style={st.grupa} accessibilityRole="header">{g.grupa}</Text>
            {g.stavke.map(red)}
          </View>
        ))}
      </ScrollView>
      <View style={[st.dno, { paddingBottom: 10 + ivice.bottom }]}>
        <Text style={st.stanje} accessibilityLiveRegion="polite">
          {poruka || (menjane.length ? `Nesačuvanih izmena: ${menjane.length}` : 'Sve je sačuvano.')}
        </Text>
        <View style={st.dugmad}>
          {menjane.length > 0 && <Dugme tekst="Odustani" vrsta="sporedno" onemoguceno={radi} onPress={() => { setPoruka(''); zapamti({}); }} />}
          <Dugme tekst={radi ? 'Čuva se...' : 'Sačuvaj'} onemoguceno={radi || !menjane.length} onPress={sacuvaj} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function Pravilo({ naziv, vrednost, saProbama, onPromena }: { naziv: string; vrednost: number; saProbama: boolean; onPromena: (n: number) => void }) {
  // Kad se posle „Besplatno“ vrati na „Probe“, broj ostaje isti
  const [broj, setBroj] = useState(vrednost > 0 ? vrednost : POCETNO_PROBA);
  const [unos, setUnos] = useState<string | null>(null);
  useEffect(() => { if (vrednost > 0) setBroj(vrednost); }, [vrednost]);
  const postavi = (n: number) => { setUnos(null); onPromena(Math.min(NAJVISE_PROBA, Math.max(1, n))); };
  const izbor: [string, boolean, number][] = [
    ['Besplatno', vrednost === BESPLATNO, BESPLATNO],
    ...(saProbama ? [['Probe', vrednost > 0, broj] as [string, boolean, number]] : []),
    ['Pretplata', vrednost === UZ_PRETPLATU, UZ_PRETPLATU]
  ];
  return (
    <View style={st.pravilo}>
      <View style={st.izbor} accessibilityRole="radiogroup" accessibilityLabel={naziv}>
        {izbor.map(([tekst, izabrano, n]) => (
          <Pressable
            key={tekst} accessibilityRole="radio" accessibilityLabel={`${naziv}: ${tekst}`} aria-checked={izabrano}
            onPress={() => onPromena(n)} style={({ pressed }) => [st.deo, izabrano && st.izabran, pressed && { opacity: 0.55 }]}
          >
            <Text style={[st.deoTekst, izabrano && { color: B.naAkcentu }]} numberOfLines={1}>{tekst}</Text>
          </Pressable>
        ))}
      </View>
      {vrednost > 0 && (
        <View style={st.brojRed}>
          <Text style={st.brojNaziv}>Broj proba</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={`${naziv}: jedna proba manje`} disabled={vrednost <= 1} onPress={() => postavi(vrednost - 1)} style={({ pressed }) => [st.korak, (pressed || vrednost <= 1) && { opacity: 0.4 }]}>
            <Text style={st.korakTekst}>−</Text>
          </Pressable>
          <TextInput
            style={st.unos} value={unos ?? String(vrednost)} accessibilityLabel={`${naziv}: broj proba`} keyboardType="number-pad" maxLength={3} selectTextOnFocus
            onChangeText={t => { const c = t.replace(/\D/g, ''); if (Number(c) > 0) postavi(Number(c)); else setUnos(''); }} onBlur={() => setUnos(null)}
          />
          <Pressable accessibilityRole="button" accessibilityLabel={`${naziv}: jedna proba više`} disabled={vrednost >= NAJVISE_PROBA} onPress={() => postavi(vrednost + 1)} style={({ pressed }) => [st.korak, (pressed || vrednost >= NAJVISE_PROBA) && { opacity: 0.4 }]}>
            <Text style={st.korakTekst}>+</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { flex: 1, minWidth: 0, fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: 860, alignSelf: 'center', paddingHorizontal: 16, gap: 16, paddingTop: 8, paddingBottom: 24 },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen },
  jako: { fontWeight: '700', color: B.tekst },
  tabela: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 14, overflow: 'hidden' },
  grupa: { fontSize: 16, fontWeight: '700', color: B.tekst, padding: 12 },
  // Na širokom ekranu izbor je pored naziva, na telefonu ispod njega
  red: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12, borderTopWidth: 1, borderTopColor: B.linija },
  menjan: { backgroundColor: B.akcenatSvetli },
  opis: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0, gap: 2 },
  naziv: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: B.tekst },
  pomoc: { fontSize: 14, lineHeight: 19, color: B.prigusen },
  uvek: { fontSize: 15, fontWeight: '700', color: B.akcenat },
  pravilo: { flexGrow: 1, flexShrink: 1, flexBasis: 280, minWidth: 0, maxWidth: 400, gap: 10 },
  izbor: { flexDirection: 'row', borderWidth: 1, borderColor: B.linija, borderRadius: 12, overflow: 'hidden', backgroundColor: B.podloga },
  deo: { flex: 1, minWidth: 0, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  izabran: { backgroundColor: B.akcenat },
  deoTekst: { fontSize: 14, fontWeight: '600', color: B.tekst },
  brojRed: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brojNaziv: { flex: 1, minWidth: 0, fontSize: 15, color: B.tekst },
  korak: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: B.linija, backgroundColor: B.povrsina, alignItems: 'center', justifyContent: 'center' },
  korakTekst: { fontSize: 22, fontWeight: '600', color: B.tekst },
  unos: { width: 68, height: 44, textAlign: 'center', borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, fontSize: 18, fontWeight: '700', color: B.tekst },
  dno: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: B.linija, backgroundColor: B.podloga },
  stanje: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, fontSize: 15, lineHeight: 21, color: B.tekst },
  dugmad: { flexDirection: 'row', gap: 8 }
}));
