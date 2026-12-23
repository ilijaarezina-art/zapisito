import React from 'react';
import { Alert, Text, View } from 'react-native';
import { azuriraj, useAzuriranje, VERZIJA } from '../services/azuriranje';
import { Dugme } from './Dugmad';
import { B, stilovi } from './tema';

/** Broj verzije, a kad postoji novija i dugme za ažuriranje. */
export default function Verzija() {
  const dostupno = useAzuriranje();
  return (
    <View style={st.red}>
      <Text style={st.tekst}>Verzija {VERZIJA}</Text>
      {dostupno && (
        <Dugme tekst="Dostupno ažuriranje" onPress={() => azuriraj().catch(() => Alert.alert('Google Play nije otvoren', 'Otvorite Google Play i potražite ZapišiTo.'))} />
      )}
    </View>
  );
}

const st = stilovi(() => ({
  red: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 14, rowGap: 4 },
  tekst: { fontSize: 13, lineHeight: 18, color: B.prigusen }
}));
