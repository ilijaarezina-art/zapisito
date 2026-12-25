import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Osnova, osnovaOd, UGRADJENI } from '../services/sabloni';
import type { LokalniPodsetnik } from '../services/storage';
import { DugmeIkona } from './Dugmad';
import { Panel } from './Panel';
import { useProbe } from './probe';
import { B, stilovi } from './tema';

export default function PanelSablona({ moji, onPrazna, onIzaberi, onObrisi, onZatvori }: {
  moji: LokalniPodsetnik[];
  onPrazna: () => void;
  /** `moj` je šablon koji je korisnik sam sačuvao. */
  onIzaberi: (o: Osnova, moj?: boolean) => void;
  onObrisi: (s: LokalniPodsetnik) => void;
  onZatvori: () => void;
}) {
  const opis = useProbe().opis('sabloni');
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
    <Panel naslov="Šta pravite?" onZatvori={onZatvori}>
      {red('prazna', 'Beleška', 'Slobodan tekst', onPrazna)}
      {UGRADJENI.map(s => red(s.naziv, s.naziv, s.opis, () => onIzaberi(s.napravi(new Date()))))}
      {moji.length > 0 && <Text style={st.odeljak}>Moji šabloni</Text>}
      {moji.length > 0 && !!opis && <Text style={st.opis}>{opis}</Text>}
      {moji.map(s => red(s.uuid_lokalni, s.naslov || 'Šablon', (s.stavke || []).map(x => x.opis).filter(Boolean).join(', '), () => onIzaberi(osnovaOd(s), true), () => onObrisi(s)))}
    </Panel>
  );
}

const st = stilovi(() => ({
  red: { flexDirection: 'row', alignItems: 'center' },
  dodir: { flex: 1, minWidth: 0, minHeight: 56, justifyContent: 'center', paddingVertical: 6 },
  naziv: { fontSize: 16, fontWeight: '600', color: B.tekst },
  opis: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  odeljak: { fontSize: 14, fontWeight: '600', color: B.prigusen, marginTop: 16, marginBottom: 6 }
}));
