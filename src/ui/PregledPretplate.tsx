import React from 'react';
import { Text, View } from 'react-native';
import { usePodesavanja } from '../services/podesavanja';
import { MOGUCNOSTI, Mogucnost, ostaloProba, POSLE_ISTEKA, puta } from '../services/pretplata';
import { useProbe } from './probe';
import { B, stilovi } from './tema';

/** Uporedni pregled: šta radi besplatno, a šta uz pretplatu. `licno` pokazuje i koliko je proba korisniku ostalo. */
export default function PregledPretplate({ licno = false }: { licno?: boolean }) {
  const { probe } = usePodesavanja();
  const { potroseno } = useProbe();
  const besplatno = (m: Mogucnost) => {
    if (typeof m.besplatno === 'boolean') return m.besplatno ? 'Da' : 'Ne';
    const broj = probe[m.besplatno];
    if (!broj) return 'Ne';
    if (!licno || !potroseno) return puta(broj);
    const ostalo = ostaloProba(potroseno[m.besplatno], broj);
    return ostalo ? `Još ${ostalo} od ${broj}` : 'Potrošeno';
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={st.tabela}>
        <View style={st.red}>
          <Text style={[st.naziv, st.zaglavlje]}>Mogućnost</Text>
          <Text style={[st.polje, st.zaglavlje]}>Besplatno</Text>
          <Text style={[st.polje, st.zaglavlje]}>Pretplata</Text>
        </View>
        {MOGUCNOSTI.map(g => (
          <View key={g.grupa} style={st.crta}>
            <Text style={st.grupa} accessibilityRole="header">{g.grupa}</Text>
            {g.stavke.map(m => (
              <View key={m.naziv} style={st.red} accessible accessibilityLabel={`${g.grupa}, ${m.naziv}. Besplatno: ${besplatno(m)}. Uz pretplatu: da.`}>
                <Text style={st.naziv}>{m.naziv}</Text>
                <Text style={[st.polje, m.besplatno === true ? st.da : st.ne]}>{besplatno(m)}</Text>
                <Text style={[st.polje, st.da]}>Da</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      <Text style={st.tekst}>{POSLE_ISTEKA}</Text>
    </View>
  );
}

const st = stilovi(() => ({
  tabela: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 14, paddingHorizontal: 14, paddingBottom: 6 },
  red: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  crta: { borderTopWidth: 1, borderTopColor: B.linija, paddingVertical: 6 },
  grupa: { fontSize: 14, fontWeight: '700', color: B.tekst, paddingTop: 6 },
  naziv: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 20, color: B.tekst },
  polje: { width: 80, textAlign: 'center', fontSize: 15, lineHeight: 20 },
  zaglavlje: { fontSize: 13, fontWeight: '600', color: B.prigusen },
  da: { fontWeight: '700', color: B.akcenat },
  ne: { color: B.prigusen },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen }
}));
