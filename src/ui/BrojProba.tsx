import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { promeniPodesavanja, usePodesavanja } from '../services/podesavanja';
import { NAJVISE_PROBA } from '../services/pretplata';
import type { KorisnikCache } from '../services/storage';
import { SyncService } from '../services/sync';
import { Dugme } from './Dugmad';
import { B, stilovi } from './tema';

/** Samo za super admina: koliko besplatnih snimanja posla i termina ima svaki korisnik. */
export default function BrojProba({ korisnik }: { korisnik: KorisnikCache }) {
  const { brojProba } = usePodesavanja();
  const [broj, setBroj] = useState(brojProba);
  const [radi, setRadi] = useState(false);
  const [poruka, setPoruka] = useState('');
  useEffect(() => { SyncService.osveziPodesavanja(true); }, []);
  useEffect(() => { setBroj(brojProba); }, [brojProba]);

  const promeni = (za: number) => { setPoruka(''); setBroj(b => Math.min(NAJVISE_PROBA, Math.max(0, b + za))); };
  const sacuvaj = async () => {
    setRadi(true);
    const r = await SyncService.pozovi('admin_podesavanja', korisnik.token, { probnih_snimanja: broj });
    setRadi(false);
    if (r.ok) promeniPodesavanja({ brojProba: broj });
    setPoruka(r.ok ? 'Sačuvano. Korisnici dobijaju novi broj čim otvore aplikaciju uz internet.' : r.poruka);
  };
  return (
    <View style={st.okvir}>
      <Text style={st.naslov}>Besplatna snimanja posla i termina</Text>
      <Text style={st.tekst}>Važi za sve korisnike bez pretplate. Posle toga je snimanje posla i termina zaključano. Nula znači bez proba.</Text>
      <View style={st.red}>
        <Dugme tekst="Manje" vrsta="sporedno" onemoguceno={radi || broj <= 0} onPress={() => promeni(-1)} />
        <Text style={st.broj} accessibilityLiveRegion="polite" accessibilityLabel={`Broj proba: ${broj}`}>{broj}</Text>
        <Dugme tekst="Više" vrsta="sporedno" onemoguceno={radi || broj >= NAJVISE_PROBA} onPress={() => promeni(1)} />
        <Dugme tekst={radi ? 'Čuva se...' : 'Sačuvaj'} onemoguceno={radi || broj === brojProba} onPress={sacuvaj} style={{ flexGrow: 1 }} />
      </View>
      {!!poruka && <Text style={st.tekst} accessibilityLiveRegion="polite">{poruka}</Text>}
    </View>
  );
}

const st = stilovi(() => ({
  okvir: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 14, padding: 14, gap: 10 },
  naslov: { fontSize: 16, fontWeight: '700', color: B.tekst },
  tekst: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  red: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  broj: { minWidth: 36, textAlign: 'center', fontSize: 22, fontWeight: '700', color: B.tekst }
}));
