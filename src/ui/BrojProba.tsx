import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { promeniPodesavanja, usePodesavanja } from '../services/podesavanja';
import { NAJVISE_PROBA, NAZIV_PROBE, PROBE, Proba } from '../services/pretplata';
import type { KorisnikCache } from '../services/storage';
import { SyncService } from '../services/sync';
import { Dugme } from './Dugmad';
import { B, stilovi } from './tema';

/** Samo za super admina: koliko puta je šta besplatno. Svaka mogućnost ima svoj broj. */
export default function BrojProba({ korisnik }: { korisnik: KorisnikCache }) {
  const { probe } = usePodesavanja();
  const [broj, setBroj] = useState(probe);
  const [radi, setRadi] = useState(false);
  const [poruka, setPoruka] = useState('');
  useEffect(() => { SyncService.osveziPodesavanja(true); }, []);
  useEffect(() => { setBroj(probe); }, [probe]);

  const promeni = (k: Proba, za: number) => { setPoruka(''); setBroj(b => ({ ...b, [k]: Math.min(NAJVISE_PROBA, Math.max(0, b[k] + za)) })); };
  const sacuvaj = async () => {
    setRadi(true);
    const r = await SyncService.pozovi('admin_podesavanja', korisnik.token, { probe: broj });
    setRadi(false);
    if (r.ok) promeniPodesavanja({ probe: broj });
    setPoruka(r.ok ? 'Sačuvano. Korisnici dobijaju nove brojeve čim otvore aplikaciju uz internet.' : r.poruka);
  };
  return (
    <View style={st.okvir}>
      <Text style={st.naslov}>Koliko puta je besplatno</Text>
      <Text style={st.tekst}>Važi za svakog korisnika bez pretplate. Nula znači da je mogućnost samo uz pretplatu.</Text>
      {PROBE.map(k => (
        <View key={k} style={st.proba}>
          <Text style={st.naziv}>{NAZIV_PROBE[k]}</Text>
          <View style={st.red}>
            <Dugme tekst="Manje" vrsta="sporedno" onemoguceno={radi || broj[k] <= 0} onPress={() => promeni(k, -1)} />
            <Text style={st.broj} accessibilityLiveRegion="polite" accessibilityLabel={`${NAZIV_PROBE[k]}: ${broj[k]}`}>{broj[k]}</Text>
            <Dugme tekst="Više" vrsta="sporedno" onemoguceno={radi || broj[k] >= NAJVISE_PROBA} onPress={() => promeni(k, 1)} />
          </View>
        </View>
      ))}
      <Dugme tekst={radi ? 'Čuva se...' : 'Sačuvaj'} onemoguceno={radi || PROBE.every(k => broj[k] === probe[k])} onPress={sacuvaj} />
      {!!poruka && <Text style={st.tekst} accessibilityLiveRegion="polite">{poruka}</Text>}
    </View>
  );
}

const st = stilovi(() => ({
  okvir: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 14, padding: 14, gap: 12 },
  naslov: { fontSize: 16, fontWeight: '700', color: B.tekst },
  tekst: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  proba: { gap: 8, borderTopWidth: 1, borderTopColor: B.linija, paddingTop: 12 },
  naziv: { fontSize: 15, lineHeight: 20, color: B.tekst },
  red: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  broj: { minWidth: 36, textAlign: 'center', fontSize: 22, fontWeight: '700', color: B.tekst }
}));
