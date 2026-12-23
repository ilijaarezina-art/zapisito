import React, { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { posaljiPoruku } from '../services/deljenje';
import { opisPodsetnika } from '../services/podsetnikLogika';
import { ObrazacProps, Polje } from '../screens/ObrazacScreen';
import { podesavanja } from '../services/podesavanja';
import BiracVremena from '../ui/BiracVremena';
import { Cip, Dugme } from '../ui/Dugmad';
import { B, stilovi } from '../ui/tema';

const DANI = ['Danas', 'Sutra', 'Prekosutra'];

export default function TerminObrazac({ beleska, onIzmena, onPodsetnik }: ObrazacProps) {
  const [p, setP] = useState({
    klijent_ime: beleska.klijent_ime || '',
    klijent_telefon: beleska.klijent_telefon || '',
    lokacija: beleska.lokacija || '',
    opis_zadatka: beleska.opis_zadatka || '',
    rok_datum: beleska.rok_datum || null
  });
  const termin = p.rok_datum ? new Date(p.rok_datum) : null;

  const promeni = (deo: Partial<typeof p>) => {
    const n = { ...p, ...deo };
    setP(n);
    onIzmena({
      klijent_ime: n.klijent_ime.trim(),
      klijent_telefon: n.klijent_telefon.trim() || null,
      lokacija: n.lokacija.trim(),
      opis_zadatka: n.opis_zadatka.trim(),
      rok_datum: n.rok_datum,
      ...(deo.klijent_ime === undefined ? {} : { naslov: n.klijent_ime.trim() ? `Termin: ${n.klijent_ime.trim()}` : 'Zakazan termin' })
    });
  };
  const naTermin = (d: Date | null) => promeni({ rok_datum: d ? d.toISOString() : null });
  const zaDana = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(termin?.getHours() ?? 9, termin?.getMinutes() ?? 0, 0, 0);
    return d;
  };
  const podsetnik = opisPodsetnika({ ...beleska, rok_datum: p.rok_datum });

  const mapa = () => {
    const q = encodeURIComponent(p.lokacija);
    Linking.openURL(Platform.OS === 'android' ? `geo:0,0?q=${q}` : `https://www.openstreetmap.org/search?query=${q}`).catch(() => {});
  };

  return (
    <View style={st.obrazac}>
      <Polje naziv="Ime i prezime" value={p.klijent_ime} onChangeText={klijent_ime => promeni({ klijent_ime })} />
      <View style={st.grupa}>
        <View style={st.red}>
          <BiracVremena naziv="Datum" vrsta="date" style={{ flexGrow: 3, flexBasis: 140 * podesavanja().velicina }} vrednost={termin} onPromena={naTermin} />
          <BiracVremena naziv="Vreme" vrsta="time" style={{ flexGrow: 2, flexBasis: 130 * podesavanja().velicina }} vrednost={termin} onPromena={naTermin} />
        </View>
        <View style={st.cipovi}>
          {DANI.map((d, i) => <Cip key={d} tekst={d} aktivan={termin?.toDateString() === zaDana(i).toDateString()} onPress={() => naTermin(zaDana(i))} />)}
        </View>
      </View>
      {!!termin && <Dugme tekst={podsetnik ? `Podsetnik: ${podsetnik.tekst}` : 'Dodaj podsetnik'} vrsta="sporedno" onPress={onPodsetnik} />}
      <View style={st.grupa}>
        <Polje naziv="Telefon" value={p.klijent_telefon} onChangeText={klijent_telefon => promeni({ klijent_telefon })} keyboardType="phone-pad" placeholder="064 123 4567" />
        {!!p.klijent_telefon.trim() && <Dugme tekst="Pozovi" vrsta="sporedno" onPress={() => { Linking.openURL(`tel:${p.klijent_telefon.replace(/[^\d+]/g, '')}`).catch(() => {}); }} />}
      </View>
      <View style={st.grupa}>
        <Polje naziv="Adresa" value={p.lokacija} onChangeText={lokacija => promeni({ lokacija })} placeholder="Ulica i broj, grad" />
        {!!p.lokacija.trim() && <Dugme tekst="Prikaži na mapi" vrsta="sporedno" onPress={mapa} />}
      </View>
      <Polje naziv="Opis" value={p.opis_zadatka} onChangeText={opis_zadatka => promeni({ opis_zadatka })} multiline />
      <Dugme tekst="Pošalji potvrdu porukom" onPress={() => posaljiPoruku({ ...beleska, ...p })} />
    </View>
  );
}

const st = stilovi(() => ({
  obrazac: { gap: 22 },
  grupa: { gap: 10 },
  red: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
}));
