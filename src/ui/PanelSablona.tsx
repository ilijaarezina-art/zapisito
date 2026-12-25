import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, Text, View } from 'react-native';
import { Osnova, osnovaOd, UGRADJENI } from '../services/sabloni';
import type { LokalniPodsetnik } from '../services/storage';
import { DugmeIkona } from './Dugmad';
import Ikona, { NazivIkone } from './Ikona';
import { Panel } from './Panel';
import { useProbe } from './probe';
import { B, boja, stilovi } from './tema';

/** Svaka vrsta ima svoju boju i ikonicu, da se prepozna i pre čitanja. Boje su iste kao za beleške, pa prate i tamnu temu. */
const IZGLED: Record<string, { boja: string; ikona: NazivIkone }> = {
  Beleška: { boja: 'zuta', ikona: 'olovka' }, Zapisnik: { boja: 'plava', ikona: 'dokument' }, Lista: { boja: 'zelena', ikona: 'lista' },
  Nabavka: { boja: 'roze', ikona: 'kolica' }, Posao: { boja: 'siva', ikona: 'torba' }, Termin: { boja: 'ljubicasta', ikona: 'kalendar' }
};

let bezPokreta = false;
AccessibilityInfo.isReduceMotionEnabled().then(x => { bezPokreta = x; }).catch(() => {});

/** Kartica se blago podigne na svoje mesto, jedna za drugom. Vidljiva je od početka, i kad se pokret ne izvrši. */
function Kartica({ redni, naziv, opis, izgled, onPress }: { redni: number; naziv: string; opis: string; izgled: { boja: string; ikona: NazivIkone }; onPress: () => void }) {
  const pomak = useRef(new Animated.Value(bezPokreta ? 0 : 1)).current;
  const stisak = useRef(new Animated.Value(1)).current;
  const drajver = Platform.OS !== 'web';
  useEffect(() => {
    if (bezPokreta) return;
    const a = Animated.spring(pomak, { toValue: 0, delay: redni * 35, speed: 16, bounciness: 5, useNativeDriver: drajver });
    a.start();
    return () => a.stop();
  }, []);
  const naStisak = (toValue: number) => { if (!bezPokreta) Animated.spring(stisak, { toValue, speed: 40, bounciness: 4, useNativeDriver: drajver }).start(); };
  const c = boja(izgled.boja);
  return (
    <Animated.View style={[st.mesto, { transform: [{ translateY: pomak.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }, { scale: stisak }] }]}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={naziv} accessibilityHint={opis}
        onPress={onPress} onPressIn={() => naStisak(0.96)} onPressOut={() => naStisak(1)}
        style={[st.kartica, { backgroundColor: c.podloga, borderColor: c.linija }]}
      >
        <View style={st.zaglavlje}>
          <Text style={[st.naziv, { flex: 1, minWidth: 0 }]}>{naziv}</Text>
          <Ikona naziv={izgled.ikona} velicina={24} />
        </View>
        <Text style={st.opis}>{opis}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function PanelSablona({ moji, onPrazna, onIzaberi, onObrisi, onZatvori }: {
  moji: LokalniPodsetnik[];
  onPrazna: () => void;
  /** `moj` je šablon koji je korisnik sam sačuvao. */
  onIzaberi: (o: Osnova, moj?: boolean) => void;
  onObrisi: (s: LokalniPodsetnik) => void;
  onZatvori: () => void;
}) {
  const opis = useProbe().opis('sabloni');
  const izaberi = (f: () => void) => () => { onZatvori(); f(); };
  const vrste = [
    { naziv: 'Beleška', opis: 'Slobodan tekst', napravi: onPrazna },
    ...UGRADJENI.map(s => ({ naziv: s.naziv, opis: s.opis, napravi: () => onIzaberi(s.napravi(new Date())) }))
  ];
  return (
    <Panel naslov="Šta pravite?" onZatvori={onZatvori}>
      <View style={st.mreza}>
        {vrste.map((v, i) => <Kartica key={v.naziv} redni={i} naziv={v.naziv} opis={v.opis} izgled={IZGLED[v.naziv]} onPress={izaberi(v.napravi)} />)}
      </View>
      {moji.length > 0 && <Text style={st.odeljak}>Moji šabloni</Text>}
      {moji.length > 0 && !!opis && <Text style={[st.opis, { marginBottom: 8 }]}>{opis}</Text>}
      <View style={{ gap: 10 }}>
        {moji.map(s => {
          const c = boja(s.meta?.boja);
          const naziv = s.naslov || 'Šablon';
          const sadrzaj = (s.stavke || []).map(x => x.opis).filter(Boolean).join(', ');
          return (
            <View key={s.uuid_lokalni} style={[st.moj, { backgroundColor: c.podloga, borderColor: c.linija }]}>
              <Pressable accessibilityRole="button" accessibilityLabel={naziv} onPress={izaberi(() => onIzaberi(osnovaOd(s), true))} style={({ pressed }) => [st.dodir, pressed && { opacity: 0.55 }]}>
                <Text style={st.naziv} numberOfLines={2}>{naziv}</Text>
                {!!sadrzaj && <Text style={st.opis} numberOfLines={1}>{sadrzaj}</Text>}
              </Pressable>
              <DugmeIkona ikona="korpa" naziv={`Obriši šablon: ${naziv}`} boja={B.prigusen} onPress={() => onObrisi(s)} />
            </View>
          );
        })}
      </View>
    </Panel>
  );
}

const st = stilovi(() => ({
  mreza: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 8, paddingBottom: 8 },
  mesto: { flexGrow: 1, flexBasis: '45%', minWidth: 0 },
  kartica: { flex: 1, minHeight: 108, borderRadius: 24, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 16, gap: 4 },
  zaglavlje: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  moj: { flexDirection: 'row', alignItems: 'center', borderRadius: 24, borderWidth: 1, paddingRight: 6 },
  dodir: { flex: 1, minWidth: 0, minHeight: 64, justifyContent: 'center', paddingVertical: 10, paddingLeft: 16 },
  naziv: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: B.tekst },
  opis: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  odeljak: { fontSize: 14, fontWeight: '600', color: B.prigusen, marginTop: 16, marginBottom: 6 }
}));
