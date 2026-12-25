import React from 'react';
import { KeyboardAvoidingView, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DugmeIkona } from './Dugmad';
import { B, SIRINA_TEKSTA, stilovi } from './tema';

/** Ekran sa naslovom i dugmetom nazad. */
export default function Ekran({ naslov, onNazad, children }: { naslov: string; onNazad: () => void; children: React.ReactNode }) {
  const ivice = useSafeAreaInsets();
  return (
    <View style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={onNazad} />
        <Text style={st.naslov} accessibilityRole="header" numberOfLines={2}>{naslov}</Text>
      </View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 + ivice.bottom }]} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { flex: 1, minWidth: 0, fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8, gap: 24 }
}));
