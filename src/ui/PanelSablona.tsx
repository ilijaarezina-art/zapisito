import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Osnova, osnovaOd, UGRADJENI } from '../services/sabloni';
import type { LokalniPodsetnik } from '../services/storage';
import { DugmeIkona } from './Dugmad';
import { Panel } from './Panel';
import { B } from './tema';

export default function PanelSablona({ moji, onPrazna, onIzaberi, onObrisi, onZatvori }: {
  moji: LokalniPodsetnik[];
  onPrazna: () => void;
  onIzaberi: (o: Osnova) => void;
  onObrisi: (s: LokalniPodsetnik) => void;
  onZatvori: () => void;
}) {
  const red = (kljuc: string, naziv: string, opis: string, onPress: () => void, brisi?: () => void) => (
    <View key={kljuc} style={st.red}>
      <Pressable accessibilityRole="button" accessibilityLabel={naziv} onPress={() => { onZatvori(); onPress(); }} style={({ pressed }) => [st.dodir, pressed && { opacity: 0.55 }]}>
        <Text style={st.naziv} numberOfLines={2}>{naziv}</Text>
        {!!opis && <Text style={st.opis} numberOfLines={1}>{opis}</Text>}
      </Pressable>
      {brisi && <DugmeIkona ikona="korpa" naziv={`Obriši šablon: ${naziv}`} boja={B.prigusen} onPress={brisi} />}
    </View>
  );
  return (
    <Panel naslov="Nova beleška" onZatvori={onZatvori}>
      {red('prazna', 'Prazna beleška', 'Slobodan tekst', onPrazna)}
      {UGRADJENI.map(s => red(s.naziv, s.naziv, s.opis, () => onIzaberi(s.napravi(new Date()))))}
      <Text style={st.odeljak}>Moji šabloni</Text>
      {moji.length
        ? moji.map(s => red(s.uuid_lokalni, s.naslov || 'Šablon', (s.stavke || []).map(x => x.opis).filter(Boolean).join(', '), () => onIzaberi(osnovaOd(s)), () => onObrisi(s)))
        : <Text style={st.opis}>Otvorite belešku koju često ponavljate i u meniju izaberite „Sačuvaj kao šablon“.</Text>}
    </Panel>
  );
}

const st = StyleSheet.create({
  red: { flexDirection: 'row', alignItems: 'center' },
  dodir: { flex: 1, minWidth: 0, minHeight: 56, justifyContent: 'center', paddingVertical: 6 },
  naziv: { fontSize: 16, fontWeight: '600', color: B.tekst },
  opis: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  odeljak: { fontSize: 14, fontWeight: '600', color: B.prigusen, marginTop: 16, marginBottom: 6 }
});
