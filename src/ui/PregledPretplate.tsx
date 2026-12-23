import React from 'react';
import { Text, View } from 'react-native';
import { mogucnosti, POSLE_ISTEKA } from '../services/pretplata';
import { usePodesavanja } from '../services/podesavanja';
import { B, stilovi } from './tema';

/** Uporedni pregled: šta radi besplatno, a šta uz pretplatu. */
export default function PregledPretplate() {
  const { brojProba } = usePodesavanja();
  return (
    <View style={{ gap: 12 }}>
      <View style={st.tabela}>
        <View style={st.red}>
          <Text style={[st.naziv, st.zaglavlje]}>Mogućnost</Text>
          <Text style={[st.polje, st.zaglavlje]}>Besplatno</Text>
          <Text style={[st.polje, st.zaglavlje]}>Pretplata</Text>
        </View>
        {mogucnosti(brojProba).map(m => (
          <View key={m.naziv} style={[st.red, st.crta]} accessible accessibilityLabel={`${m.naziv}: ${m.besplatno === true ? 'besplatno i uz pretplatu' : m.besplatno ? `besplatno ${m.besplatno}, uz pretplatu bez ograničenja` : 'samo uz pretplatu'}`}>
            <Text style={st.naziv}>{m.naziv}</Text>
            <Text style={[st.polje, m.besplatno === true ? st.da : st.ne]}>{m.besplatno === true ? 'Da' : m.besplatno || 'Ne'}</Text>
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
