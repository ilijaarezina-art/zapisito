import React from 'react';
import { Text, View } from 'react-native';
import { Dugme } from './Dugmad';
import { Panel } from './Panel';
import { B, stilovi } from './tema';

/** Objašnjenje kad se dodirne mogućnost koja je deo pretplate. */
export default function PanelPretplate({ naslov, tekst, dugme = 'Šta sve uključuje pretplata', onVise, onZatvori }: {
  naslov: string; tekst: string; dugme?: string; onVise: () => void; onZatvori: () => void;
}) {
  return (
    <Panel naslov={naslov} onZatvori={onZatvori}>
      <View style={{ gap: 12, paddingVertical: 4 }}>
        <Text style={st.tekst}>{tekst}</Text>
        <Dugme tekst={dugme} onPress={() => { onZatvori(); onVise(); }} />
        <Dugme tekst="Ne sada" vrsta="sporedno" onPress={onZatvori} />
      </View>
    </Panel>
  );
}

const st = stilovi(() => ({ tekst: { fontSize: 16, lineHeight: 23, color: B.tekst } }));
