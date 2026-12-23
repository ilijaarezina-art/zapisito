import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { BiracProps } from './BiracVremena';
import { B } from './tema';

const dve = (n: number) => String(n).padStart(2, '0');

/** Otvara Androidov kalendar ili sat. */
export default function BiracVremena({ naziv, vrsta, vrednost, onPromena, style }: BiracProps) {
  const tekst = !vrednost ? 'Izaberi' : vrsta === 'date'
    ? `${dve(vrednost.getDate())}.${dve(vrednost.getMonth() + 1)}.${vrednost.getFullYear()}.`
    : `${dve(vrednost.getHours())}:${dve(vrednost.getMinutes())}`;
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={st.oznaka}>{naziv}</Text>
      <Pressable
        accessibilityRole="button" accessibilityLabel={`${naziv}: ${tekst}`} style={({ pressed }) => [st.polje, pressed && { opacity: 0.6 }]}
        onPress={() => DateTimePickerAndroid.open({ value: vrednost || new Date(), mode: vrsta, is24Hour: true, onValueChange: (_e, d) => onPromena(d) })}
      >
        <Text style={[st.tekst, !vrednost && { color: B.prigusen }]}>{tekst}</Text>
      </Pressable>
    </View>
  );
}

const st = StyleSheet.create({
  oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst },
  polje: { minHeight: 48, justifyContent: 'center', borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14 },
  tekst: { fontSize: 16, color: B.tekst }
});
