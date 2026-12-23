import React from 'react';
import { Pressable, Text, ViewStyle } from 'react-native';
import Ikona, { NazivIkone } from './Ikona';
import { B, stilovi } from './tema';

/** Dugme koje je samo ikona. Naziv čitaju čitači ekrana. */
export function DugmeIkona({ ikona, naziv, onPress, boja = B.tekst, aktivno, style }: {
  ikona: NazivIkone; naziv: string; onPress: () => void; boja?: string; aktivno?: boolean; style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={naziv}
      accessibilityState={aktivno === undefined ? undefined : { selected: aktivno }}
      hitSlop={4}
      style={({ pressed }) => [st.ikona, aktivno && st.ikonaAktivna, pressed && st.pritisnuto, style]}
    >
      <Ikona naziv={ikona} boja={aktivno ? B.akcenat : boja} />
    </Pressable>
  );
}

/** Ikona sa nazivom ispod, za radnje koje moraju odmah da se razumeju. */
export function DugmeSaNazivom({ ikona, naziv, opis, aktivno, onPress }: {
  ikona: NazivIkone; naziv: string; /** Duži naziv za čitače ekrana. */ opis?: string; aktivno?: boolean; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={opis || naziv} accessibilityState={aktivno === undefined ? undefined : { selected: aktivno }}
      style={({ pressed }) => [st.saNazivom, aktivno && st.saNazivomAktivno, pressed && st.pritisnuto]}>
      <Ikona naziv={ikona} boja={aktivno ? B.akcenat : B.tekst} />
      <Text style={[st.nazivIspod, aktivno && { color: B.akcenat }]} numberOfLines={1}>{naziv}</Text>
    </Pressable>
  );
}

export function Dugme({ tekst, onPress, vrsta = 'glavno', onemoguceno, style }: {
  tekst: string; onPress: () => void; vrsta?: 'glavno' | 'sporedno' | 'opasno'; onemoguceno?: boolean; style?: ViewStyle;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={onemoguceno}
      accessibilityRole="button"
      style={({ pressed }) => [st.dugme, vrsta === 'glavno' ? st.glavno : st.sporedno, (pressed || onemoguceno) && st.pritisnuto, style]}
    >
      <Text style={[st.dugmeTekst, vrsta === 'glavno' && { color: B.naAkcentu }, vrsta === 'opasno' && { color: B.opasno }]}>{tekst}</Text>
    </Pressable>
  );
}

export function Cip({ tekst, aktivan, onPress }: { tekst: string; aktivan?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!aktivan }}
      hitSlop={{ top: 5, bottom: 5 }}
      style={({ pressed }) => [st.cip, aktivan && st.cipAktivan, pressed && st.pritisnuto]}
    >
      <Text style={[st.cipTekst, aktivan && { color: B.naAkcentu }]}>{tekst}</Text>
    </Pressable>
  );
}

const st = stilovi(() => ({
  ikona: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  ikonaAktivna: { backgroundColor: B.akcenatSvetli },
  saNazivom: { minWidth: 52, minHeight: 48, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: 2 },
  saNazivomAktivno: { backgroundColor: B.akcenatSvetli, borderRadius: 12 },
  nazivIspod: { fontSize: 12, fontWeight: '600', color: B.tekst },
  pritisnuto: { opacity: 0.55 },
  dugme: { minHeight: 48, borderRadius: 12, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  glavno: { backgroundColor: B.akcenat },
  sporedno: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija },
  dugmeTekst: { fontSize: 16, fontWeight: '600', color: B.tekst },
  cip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija },
  cipAktivan: { backgroundColor: B.akcenat, borderColor: B.akcenat },
  cipTekst: { fontSize: 14, fontWeight: '600', color: B.tekst }
}));
