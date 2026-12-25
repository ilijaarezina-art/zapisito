import React, { useEffect, useState } from 'react';
import { Alert, Image, ImageStyle, Modal, Platform, Pressable, StyleProp, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { imaKameru, izaberiSlike, podeliSliku, uriSlike } from '../services/slike';
import { NAJVISE_SLIKA, Slicica } from '../services/slikeLogika';
import { naSliku } from '../services/sync';
import { DugmeIkona } from './Dugmad';
import Ikona from './Ikona';
import { PanelAkcija } from './Panel';
import { potrosi, smeProbu, useProbe } from './probe';
import { B, potvrdi, stilovi } from './tema';

/** Adresa slike na uređaju. Dok sa drugog uređaja ne stigne, vraća null. */
function useSlika(id: string) {
  const [uri, setUri] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let ziv = true;
    const ucitaj = () => { uriSlike(id).catch(() => null).then(u => { if (ziv) setUri(u); }); };
    ucitaj();
    const prekini = naSliku(x => { if (x === id) ucitaj(); });
    return () => { ziv = false; prekini(); };
  }, [id]);
  return uri;
}

export function Fotografija({ id, style, cela }: { id: string; style: StyleProp<ImageStyle>; /** Bez sečenja ivica. */ cela?: boolean }) {
  const uri = useSlika(id);
  if (uri) return <Image source={{ uri }} style={style} resizeMode={cela ? 'contain' : 'cover'} resizeMethod="resize" />;
  return <View style={[style as any, st.ceka]}>{uri === null && <Text style={[st.cekaTekst, cela && { color: '#FFFFFF' }]}>Čeka se sa drugog uređaja</Text>}</View>;
}

function Pregled({ slike, pocetna, onUkloni, onZatvori }: { slike: Slicica[]; pocetna: number; onUkloni: (id: string) => Promise<void>; onZatvori: () => void }) {
  const [i, setI] = useState(pocetna);
  const ivice = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const s = slike[Math.min(i, slike.length - 1)];
  useEffect(() => { if (!s) onZatvori(); }, [s]);
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const f = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setI(x => Math.max(0, x - 1));
      if (e.key === 'ArrowRight') setI(x => Math.min(slike.length - 1, x + 1));
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [slike.length]);
  if (!s) return null;
  const redni = slike.indexOf(s);
  return (
    <View style={st.pregled}>
      <View style={[st.pregledVrh, { paddingTop: 8 + ivice.top }]}>
        <DugmeIkona ikona="zatvori" naziv="Zatvori fotografiju" boja="#FFFFFF" onPress={onZatvori} />
        <Text style={st.broj}>{slike.length > 1 ? `${redni + 1} od ${slike.length}` : ''}</Text>
        <DugmeIkona ikona="podeli" naziv="Pošalji ili sačuvaj fotografiju" boja="#FFFFFF" onPress={() => podeliSliku(s.id).catch(e => Alert.alert('Nije uspelo', e?.message || 'Pokušajte ponovo.'))} />
        <DugmeIkona ikona="korpa" naziv="Obriši fotografiju" boja="#FFFFFF" onPress={async () => {
          if (!(await potvrdi('Obrisati fotografiju?', 'Ovo ne može da se vrati.', 'Obriši'))) return;
          if (redni === slike.length - 1) setI(Math.max(0, redni - 1));
          await onUkloni(s.id);
        }} />
      </View>
      <Fotografija key={s.id} id={s.id} cela style={{ width, height: Math.max(100, height - 130 - ivice.top - ivice.bottom) }} />
      <View style={[st.pregledDno, { paddingBottom: 8 + ivice.bottom }]}>
        {redni > 0 ? <DugmeIkona ikona="nazad" naziv="Prethodna fotografija" boja="#FFFFFF" onPress={() => setI(redni - 1)} /> : <View style={{ width: 44 }} />}
        {redni < slike.length - 1 && <DugmeIkona ikona="nazad" naziv="Sledeća fotografija" boja="#FFFFFF" style={{ transform: [{ rotate: '180deg' }] }} onPress={() => setI(redni + 1)} />}
      </View>
    </View>
  );
}

/** Fotografije uz belešku, posao ili termin. Dugme za dodavanje je uvek na istom mestu. */
export default function Fotografije({ slike, uuid, oznaka, onDodaj, onUkloni }: {
  slike: Slicica[];
  uuid: string | null;
  /** Upisuje belešku ako još nije i vraća njenu oznaku. */
  oznaka: () => Promise<string>;
  onDodaj: (nove: Slicica[]) => Promise<void>;
  onUkloni: (id: string) => Promise<void>;
}) {
  const [izbor, setIzbor] = useState(false);
  const [radi, setRadi] = useState(false);
  const [otvorena, setOtvorena] = useState<number | null>(null);
  const probe = useProbe();
  const mesta = NAJVISE_SLIKA - slike.length;

  const dodaj = async (kamera: boolean) => {
    setRadi(true);
    try {
      const id = await oznaka();
      const nove = await izaberiSlike(kamera, mesta, id);
      if (nove.length) { await onDodaj(nove); await potrosi('slike', id); }
    } catch (e: any) {
      Alert.alert('Fotografija nije dodata', e?.message || 'Pokušajte ponovo.');
    } finally { setRadi(false); }
  };
  const pocni = async () => {
    if (radi) return;
    if (mesta <= 0) return Alert.alert('Najviše 10 fotografija', 'Da biste dodali novu, prvo obrišite neku od postojećih.');
    if (!(await smeProbu('slike', uuid || undefined))) return;
    if (imaKameru()) setIzbor(true); else dodaj(false);
  };
  const opis = probe.opis('slike', uuid);
  return (
    <View style={st.okvir}>
      {slike.length > 0 && (
        <View style={st.red}>
          {slike.map((s, i) => (
            <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={`Otvori fotografiju ${i + 1} od ${slike.length}`} onPress={() => setOtvorena(i)} style={({ pressed }) => pressed && { opacity: 0.7 }}>
              <Fotografija id={s.id} style={st.mala} />
            </Pressable>
          ))}
        </View>
      )}
      <Pressable accessibilityRole="button" disabled={radi} onPress={pocni} style={({ pressed }) => [st.dodaj, (pressed || radi) && { opacity: 0.6 }]}>
        <Ikona naziv="kamera" velicina={20} boja={B.akcenat} />
        <Text style={st.dodajTekst}>{radi ? 'Dodaje se...' : slike.length ? 'Dodaj još fotografija' : 'Dodaj fotografiju'}</Text>
      </Pressable>
      {!!opis && <Text style={st.opis}>{opis}</Text>}
      {izbor && (
        <PanelAkcija naslov="Dodaj fotografiju" onZatvori={() => setIzbor(false)} akcije={[
          { naziv: 'Slikaj', opis: 'Otvara kameru', ikona: 'kamera', onPress: () => { dodaj(true); } },
          { naziv: 'Izaberi iz galerije', opis: mesta > 1 ? `Možete da izaberete više, najviše ${mesta}` : undefined, ikona: 'slika', onPress: () => { dodaj(false); } }
        ]} />
      )}
      {otvorena !== null && (
        <Modal animationType="fade" onRequestClose={() => setOtvorena(null)} statusBarTranslucent navigationBarTranslucent>
          <SafeAreaProvider><Pregled slike={slike} pocetna={otvorena} onUkloni={onUkloni} onZatvori={() => setOtvorena(null)} /></SafeAreaProvider>
        </Modal>
      )}
    </View>
  );
}

const st = stilovi(() => ({
  okvir: { gap: 8, paddingHorizontal: 8, marginBottom: 12 },
  red: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mala: { width: 96, height: 96, borderRadius: 12, borderWidth: 1, borderColor: B.linija },
  ceka: { alignItems: 'center', justifyContent: 'center', padding: 6 },
  cekaTekst: { fontSize: 12, lineHeight: 16, color: B.prigusen, textAlign: 'center' },
  dodaj: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: B.akcenatSvetli },
  dodajTekst: { fontSize: 15, fontWeight: '700', color: B.akcenat },
  opis: { fontSize: 14, lineHeight: 19, color: B.prigusen, paddingHorizontal: 4 },
  // Pozadina fotografije je uvek crna, u obe teme
  pregled: { flex: 1, backgroundColor: '#000000' },
  pregledVrh: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingBottom: 8 },
  broj: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
  pregledDno: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingTop: 8, minHeight: 60 }
}));
