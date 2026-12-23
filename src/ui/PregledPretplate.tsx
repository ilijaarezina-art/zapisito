import React from 'react';
import { Text, View } from 'react-native';
import { MOGUCNOSTI, POSLE_ISTEKA } from '../services/pretplata';
import { B, stilovi } from './tema';

/** Uporedni pregled: šta radi besplatno, a šta uz pretplatu. */
export default function PregledPretplate() {
  return (
    <View style={{ gap: 12 }}>
      <View style={st.tabela}>
        <View style={st.red}>
          <Text style={[st.naziv, st.zaglavlje]}>Mogućnost</Text>
          <Text style={[st.polje, st.zaglavlje]}>Besplatno</Text>
          <Text style={[st.polje, st.zaglavlje]}>Pretplata</Text>
        </View>
        {MOGUCNOSTI.map(m => (
          <View key={m.naziv} style={[st.red, st.crta]} accessible accessibilityLabel={`${m.naziv}: ${m.besplatno ? 'besplatno i uz pretplatu' : 'samo uz pretplatu'}`}>
            <Text style={st.naziv}>{m.naziv}</Text>
            <Text style={[st.polje, m.besplatno ? st.da : st.ne]}>{m.besplatno ? 'Da' : 'Ne'}</Text>
            <Text style={[st.polje, st.da]}>Da</Text>
          </View>
        ))}
      </View>
      <Text style={st.tekst}>{POSLE_ISTEKA}</Text>
    </View>
  );
}

const st = stilovi(() => ({
  tabela: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 14, paddingHorizontal: 14 },
  red: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 11 },
  crta: { borderTopWidth: 1, borderTopColor: B.linija },
  naziv: { flex: 1, fontSize: 15, lineHeight: 20, color: B.tekst },
  polje: { minWidth: 68, textAlign: 'center', fontSize: 15 },
  zaglavlje: { fontSize: 13, fontWeight: '600', color: B.prigusen },
  da: { fontWeight: '700', color: B.akcenat },
  ne: { color: B.prigusen },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen }
}));
