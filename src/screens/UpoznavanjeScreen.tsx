import React, { useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Vrsta } from '../services/podesavanja';
import { nemaGovora, VoiceService } from '../services/voiceService';
import { Dugme } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import { IZGLED } from '../ui/izgled';
import { useProbe } from '../ui/probe';
import { B, boja, pauzaRecima, stilovi } from '../ui/tema';

/** Tri kratka ekrana pri prvom pokretanju. Mikrofon se traži tek kad je jasno čemu služi. */
export default function UpoznavanjeScreen({ onKraj }: { onKraj: () => void }) {
  const ivice = useSafeAreaInsets();
  const [korak, setKorak] = useState(0);
  const [mikrofon, setMikrofon] = useState<'pita' | 'da' | 'ne' | 'nema' | null>(null);
  const slanje = useProbe().opis('slanje');

  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { korak ? setKorak(korak - 1) : onKraj(); return true; });
    return () => h.remove();
  }, [korak, onKraj]);

  const dozvoli = async () => { setMikrofon('pita'); setMikrofon(await VoiceService.traziDozvolu()); };
  const trazi = korak === 1 && (mikrofon === null || mikrofon === 'pita');
  const ishod = mikrofon === 'da' ? 'Mikrofon je dozvoljen.'
    : mikrofon === 'nema' ? nemaGovora()
    : mikrofon === 'ne' ? `Možete da kucate, a mikrofon da dozvolite kasnije u podešavanjima ${Platform.OS === 'web' ? 'pregledača' : 'telefona'}.` : '';

  const koraci = [
    {
      naslov: 'Izaberite šta pravite',
      tekst: 'Dodirnite „Novo“, pa izaberite vrstu. Svaka ima svoju boju i polja koja joj trebaju.',
      slika: (
        <View style={st.vrste}>
          {(Object.keys(IZGLED) as Vrsta[]).map(v => {
            const c = boja(IZGLED[v].boja);
            return (
              <View key={v} style={[st.vrsta, { backgroundColor: c.podloga, borderColor: c.linija }]}>
                <Ikona naziv={IZGLED[v].ikona} velicina={24} />
                <Text style={st.vrstaTekst}>{IZGLED[v].naziv}</Text>
              </View>
            );
          })}
        </View>
      )
    },
    {
      naslov: 'Govorite, a ZapišiTo piše',
      tekst: `Dodirnite „Govori“ i pričajte. Posle pauze od ${pauzaRecima()} počinje nova stavka. Zato aplikaciji treba mikrofon. Ona ne čuva zvuk, samo tekst.`,
      slika: (
        <View style={{ alignItems: 'center', gap: 18 }}>
          <View style={st.krug}><Ikona naziv="mikrofon" velicina={42} boja={B.naAkcentu} /></View>
          <View style={st.primer}>
            {['Dva hleba', 'Mleko, 1 litar', 'Kafa'].map(t => (
              <View key={t} style={st.primerRed}><View style={st.kucica} /><Text style={st.primerTekst}>{t}</Text></View>
            ))}
          </View>
        </View>
      )
    },
    {
      naslov: 'Pošaljite kome treba',
      tekst: 'Belešku pošaljite kao poruku ili PDF, aplikacijom koju već koristite. Sve ostaje sačuvano na vašem uređaju, i bez naloga.',
      slika: (
        <View style={{ width: '100%', maxWidth: 300, gap: 12 }}>
          <View style={st.poruka}><Text style={st.porukaTekst}>Krečenje stana, 45.000 RSD.{'\n'}Počinjem u ponedeljak u 9.</Text></View>
          <View style={st.odgovor}><Text style={st.primerTekst}>Odlično, vidimo se!</Text></View>
        </View>
      )
    }
  ];
  const k = koraci[korak];
  const zadnji = korak === koraci.length - 1;

  return (
    <View style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        {!zadnji && <Pressable accessibilityRole="button" onPress={onKraj} style={({ pressed }) => [st.preskoci, pressed && { opacity: 0.6 }]}><Text style={st.preskociTekst}>Preskoči</Text></Pressable>}
      </View>
      <ScrollView key={korak} contentContainerStyle={st.sadrzaj}>
        <View style={st.slika} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>{k.slika}</View>
        <Text style={st.naslov} accessibilityRole="header">{k.naslov}</Text>
        <Text style={st.tekst}>{k.tekst}</Text>
        {zadnji && !!slanje && <Text style={st.napomena}>Slanje: {slanje.charAt(0).toLowerCase() + slanje.slice(1)}</Text>}
        {korak === 1 && !!ishod && <Text style={st.napomena} accessibilityLiveRegion="polite">{ishod}</Text>}
      </ScrollView>
      <View style={[st.dno, { paddingBottom: 16 + ivice.bottom }]}>
        <View style={st.tacke} accessible accessibilityLabel={`Korak ${korak + 1} od ${koraci.length}`}>
          {koraci.map((_, i) => <View key={i} style={[st.tacka, i === korak && st.tackaSada]} />)}
        </View>
        <Dugme tekst={trazi ? (mikrofon === 'pita' ? 'Čekam odgovor...' : 'Dozvoli mikrofon') : zadnji ? 'Počni' : 'Dalje'} onemoguceno={mikrofon === 'pita' && korak === 1} onPress={() => (trazi ? dozvoli() : zadnji ? onKraj() : setKorak(korak + 1))} />
        {trazi && <Dugme tekst="Ne sada" vrsta="sporedno" onPress={() => setKorak(2)} />}
      </View>
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { height: 56, flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 8 },
  preskoci: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  preskociTekst: { fontSize: 16, fontWeight: '600', color: B.akcenat },
  sadrzaj: { flexGrow: 1, width: '100%', maxWidth: 440, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingBottom: 16, gap: 12 },
  slika: { alignItems: 'center', marginBottom: 20 },
  vrste: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%' },
  vrsta: { flexGrow: 1, flexBasis: '30%', minHeight: 84, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 8 },
  vrstaTekst: { fontSize: 14, fontWeight: '700', color: B.tekst },
  krug: { width: 96, height: 96, borderRadius: 48, backgroundColor: B.akcenat, alignItems: 'center', justifyContent: 'center' },
  primer: { width: 240, backgroundColor: B.povrsina, borderRadius: 20, borderWidth: 1, borderColor: B.linija, padding: 16, gap: 10 },
  primerRed: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  primerTekst: { flexShrink: 1, fontSize: 16, lineHeight: 22, color: B.tekst },
  kucica: { width: 18, height: 18, borderRadius: 5, borderWidth: 1.5, borderColor: B.prigusen },
  poruka: { alignSelf: 'flex-end', backgroundColor: B.akcenat, borderRadius: 20, borderBottomRightRadius: 6, padding: 14 },
  porukaTekst: { fontSize: 16, lineHeight: 22, color: B.naAkcentu },
  odgovor: { alignSelf: 'flex-start', backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 20, borderBottomLeftRadius: 6, padding: 14 },
  naslov: { fontSize: 26, lineHeight: 32, fontWeight: '700', color: B.tekst, textAlign: 'center' },
  tekst: { fontSize: 17, lineHeight: 25, color: B.prigusen, textAlign: 'center' },
  napomena: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: B.akcenat, textAlign: 'center' },
  dno: { width: '100%', maxWidth: 440, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 8, gap: 10 },
  tacke: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 },
  tacka: { width: 8, height: 8, borderRadius: 4, backgroundColor: B.linija },
  tackaSada: { width: 24, backgroundColor: B.akcenat }
}));
