import React, { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, Text, View } from 'react-native';
import { Osnova, osnovaOd, UGRADJENI } from '../services/sabloni';
import type { Vrsta } from '../services/podesavanja';
import type { LokalniPodsetnik } from '../services/storage';
import { DugmeIkona } from './Dugmad';
import Ikona from './Ikona';
import { IZGLED } from './izgled';
import { Panel } from './Panel';
import { useProbe } from './probe';
import { B, boja, stilovi } from './tema';

let bezPokreta = false;
AccessibilityInfo.isReduceMotionEnabled().then(x => { bezPokreta = x; }).catch(() => {});

/** Kartica se blago podigne na svoje mesto, jedna za drugom. Vidljiva je od početka, i kad se pokret ne izvrši. */
function Kartica({ redni, naziv, opis, vrsta, onPress }: { redni: number; naziv: string; opis: string; vrsta: Vrsta; onPress: () => void }) {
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
  const c = boja(IZGLED[vrsta].boja);
  return (
    <Animated.View style={[st.mesto, { transform: [{ translateY: pomak.interpolate({ inputRange: [0, 1], outputRange: [0, 24] }) }, { scale: stisak }] }]}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={naziv} accessibilityHint={opis}
        onPress={onPress} onPressIn={() => naStisak(0.96)} onPressOut={() => naStisak(1)}
        style={[st.kartica, { backgroundColor: c.podloga, borderColor: c.linija }]}
      >
        <View style={st.zaglavlje}>
          <Text style={[st.naziv, { flex: 1, minWidth: 0 }]}>{naziv}</Text>
          <Ikona naziv={IZGLED[vrsta].ikona} velicina={24} />
        </View>
        <Text style={st.opis}>{opis}</Text>
      </Pressable>
    </Animated.View>
  );
}

export default function PanelSablona({ moji, onPrazna, onIzaberi, onObrisi, onPridruzi, onZatvori }: {
  moji: LokalniPodsetnik[];
  onPrazna: () => void;
  /** `moj` je šablon koji je korisnik sam sačuvao. */
  onIzaberi: (o: Osnova, moj?: boolean) => void;
  onObrisi: (s: LokalniPodsetnik) => void;
  /** Lista koju deli neko drugi. */
  onPridruzi: () => void;
  onZatvori: () => void;
}) {
  const opis = useProbe().opis('sabloni');
  const izaberi = (f: () => void) => () => { onZatvori(); f(); };
  const vrste: { vrsta: Vrsta; naziv: string; opis: string; napravi: () => void }[] = [
    { vrsta: 'beleska', naziv: 'Beleška', opis: 'Slobodan tekst', napravi: onPrazna },
    ...UGRADJENI.map(s => ({ vrsta: s.vrsta, naziv: s.naziv, opis: s.opis, napravi: () => onIzaberi(s.napravi(new Date())) }))
  ];
  return (
    <Panel naslov="Šta pravite?" onZatvori={onZatvori}>
      <View style={st.mreza}>
        {vrste.map((v, i) => <Kartica key={v.naziv} redni={i} naziv={v.naziv} opis={v.opis} vrsta={v.vrsta} onPress={izaberi(v.napravi)} />)}
      </View>
      <Pressable accessibilityRole="button" onPress={izaberi(onPridruzi)} style={({ pressed }) => [st.moj, st.pridruzi, pressed && { opacity: 0.55 }]}>
        <Ikona naziv="ljudi" velicina={24} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={st.nazivMali}>Pridruži se zajedničkoj listi</Text>
          <Text style={st.opis}>Ako ste dobili poziv sa kodom</Text>
        </View>
      </Pressable>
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
  pridruzi: { gap: 12, minHeight: 60, paddingHorizontal: 16, paddingVertical: 10, borderColor: B.linija, marginTop: 4 },
  nazivMali: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: B.tekst },
  naziv: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: B.tekst },
  opis: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  odeljak: { fontSize: 14, fontWeight: '600', color: B.prigusen, marginTop: 16, marginBottom: 6 }
}));
