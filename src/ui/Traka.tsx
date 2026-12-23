import React, { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { B, SIRINA_TEKSTA, stilovi } from './tema';

interface Poruka { tekst: string; dugme?: string; onDugme?: () => void }

/** Kratka poruka pri dnu ekrana: šta se desilo ili šta treba uraditi sledeće. */
export function useTraka() {
  const [p, setP] = useState<Poruka | null>(null);
  useEffect(() => {
    if (!p) return;
    const t = setTimeout(() => setP(null), 7000);
    return () => clearTimeout(t);
  }, [p]);
  const pokazi = (tekst: string, dugme?: string, onDugme?: () => void) => setP({ tekst, dugme, onDugme });
  const traka = p && (
    <View style={st.okvir} accessibilityLiveRegion="polite">
      <Text style={st.tekst}>{p.tekst}</Text>
      <Pressable accessibilityRole="button" onPress={() => { setP(null); p.onDugme?.(); }} style={({ pressed }) => [st.dugme, pressed && { opacity: 0.6 }]}>
        <Text style={st.dugmeTekst}>{p.dugme || 'U redu'}</Text>
      </Pressable>
    </View>
  );
  return { traka, pokazi, skloni: () => setP(null) };
}

const st = stilovi(() => ({
  okvir: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: B.upozorenje, borderRadius: 12, paddingLeft: 14, marginBottom: 10 },
  tekst: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 21, color: B.tekst, paddingVertical: 10 },
  dugme: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 14 },
  dugmeTekst: { fontSize: 15, fontWeight: '700', color: B.tekst, textDecorationLine: 'underline' }
}));
