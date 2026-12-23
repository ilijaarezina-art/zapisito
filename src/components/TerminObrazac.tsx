import React, { useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { posaljiPoruku } from '../services/deljenje';
import { citajTermin, datumZaUnos, vremeZaUnos } from '../services/pregled';
import { ObrazacProps, Polje } from '../screens/ObrazacScreen';
import { Cip, Dugme } from '../ui/Dugmad';

const DANI = ['Danas', 'Sutra', 'Prekosutra'];

export default function TerminObrazac({ beleska, onIzmena }: ObrazacProps) {
  const rok = beleska.rok_datum ? new Date(beleska.rok_datum) : null;
  const [p, setP] = useState({
    klijent_ime: beleska.klijent_ime || '',
    klijent_telefon: beleska.klijent_telefon || '',
    lokacija: beleska.lokacija || '',
    opis_zadatka: beleska.opis_zadatka || '',
    datum: rok ? datumZaUnos(rok) : '',
    vreme: rok ? vremeZaUnos(rok) : ''
  });

  const termin = p.datum.trim() ? citajTermin(p.datum, p.vreme) : null;
  const neispravan = !!p.datum.trim() && !termin;

  const promeni = (deo: Partial<typeof p>) => {
    const n = { ...p, ...deo };
    setP(n);
    const novi = n.datum.trim() ? citajTermin(n.datum, n.vreme) : null;
    onIzmena({
      klijent_ime: n.klijent_ime.trim(),
      klijent_telefon: n.klijent_telefon.trim() || null,
      lokacija: n.lokacija.trim(),
      opis_zadatka: n.opis_zadatka.trim(),
      ...(deo.klijent_ime === undefined ? {} : { naslov: n.klijent_ime.trim() ? `Termin: ${n.klijent_ime.trim()}` : 'Zakazan termin' }),
      // Dok je datum napola otkucan, ostaje prethodni
      ...(n.datum.trim() && !novi ? {} : { rok_datum: novi ? novi.toISOString() : null })
    });
  };

  const zaDana = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return datumZaUnos(d); };
  const mapa = () => {
    const q = encodeURIComponent(p.lokacija);
    Linking.openURL(Platform.OS === 'android' ? `geo:0,0?q=${q}` : `https://www.openstreetmap.org/search?query=${q}`).catch(() => {});
  };

  return (
    <View style={st.obrazac}>
      <Polje naziv="Ime i prezime" value={p.klijent_ime} onChangeText={klijent_ime => promeni({ klijent_ime })} />
      <View style={st.grupa}>
        <View style={st.red}>
          <Polje naziv="Datum" style={{ flex: 3 }} value={p.datum} onChangeText={datum => promeni({ datum })} placeholder="25.10.2026." greska={neispravan ? 'Upišite kao 25.10.2026. i 10:30' : undefined} />
          <Polje naziv="Vreme" style={{ flex: 2 }} value={p.vreme} onChangeText={vreme => promeni({ vreme })} placeholder="10:30" />
        </View>
        <View style={st.cipovi}>
          {DANI.map((d, i) => <Cip key={d} tekst={d} aktivan={!!termin && datumZaUnos(termin) === zaDana(i)} onPress={() => promeni({ datum: zaDana(i) })} />)}
        </View>
      </View>
      <View style={st.grupa}>
        <Polje naziv="Telefon" value={p.klijent_telefon} onChangeText={klijent_telefon => promeni({ klijent_telefon })} keyboardType="phone-pad" placeholder="064 123 4567" />
        {!!p.klijent_telefon.trim() && <Dugme tekst="Pozovi" vrsta="sporedno" onPress={() => { Linking.openURL(`tel:${p.klijent_telefon.replace(/[^\d+]/g, '')}`).catch(() => {}); }} />}
      </View>
      <View style={st.grupa}>
        <Polje naziv="Adresa" value={p.lokacija} onChangeText={lokacija => promeni({ lokacija })} placeholder="Ulica i broj, grad" />
        {!!p.lokacija.trim() && <Dugme tekst="Prikaži na mapi" vrsta="sporedno" onPress={mapa} />}
      </View>
      <Polje naziv="Opis" value={p.opis_zadatka} onChangeText={opis_zadatka => promeni({ opis_zadatka })} multiline />
      <Dugme tekst="Pošalji potvrdu porukom" onPress={() => posaljiPoruku({ ...beleska, ...p, rok_datum: termin?.toISOString() || null })} />
    </View>
  );
}

const st = StyleSheet.create({
  obrazac: { gap: 22 },
  grupa: { gap: 10 },
  red: { flexDirection: 'row', gap: 12 },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
});
