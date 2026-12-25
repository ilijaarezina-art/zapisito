import React, { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { posaljiPoruku } from '../services/deljenje';
import { dopuniTermin } from '../services/parser';
import { opisPodsetnika } from '../services/podsetnikLogika';
import { ObrazacProps, Polje, PRIMER_TERMINA } from '../screens/ObrazacScreen';
import { podesavanja } from '../services/podesavanja';
import { naMapi, pozovi } from '../services/veze';
import BiracVremena from '../ui/BiracVremena';
import { Cip, Dugme } from '../ui/Dugmad';
import { PredloziKlijenata } from '../ui/Klijent';
import { uzProbu } from '../ui/probe';
import { B, stilovi } from '../ui/tema';

const DANI = ['Danas', 'Sutra', 'Prekosutra'];

export default function TerminObrazac({ beleska, onIzmena, onPodsetnik, primac, sve }: ObrazacProps) {
  const [p, setP] = useState({
    klijent_ime: beleska.klijent_ime || '',
    klijent_telefon: beleska.klijent_telefon || '',
    lokacija: beleska.lokacija || '',
    opis_zadatka: beleska.opis_zadatka || '',
    rok_datum: beleska.rok_datum || null
  });
  const [fali, setFali] = useState(false);
  const termin = p.rok_datum ? new Date(p.rok_datum) : null;

  const pRef = useRef(p); // govor stiže i između dva iscrtavanja
  const pocetno = useRef(p);

  const promeni = (deo: Partial<typeof p>) => {
    const n = { ...pRef.current, ...deo };
    pRef.current = n;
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
  // Svaka pauza ponovo čita sve izgovoreno, jer ime i vreme mogu da stignu u odvojenim rečenicama
  primac.current = (stavka, sve) => {
    if (stavka === sve) pocetno.current = pRef.current;
    promeni(dopuniTermin(pocetno.current, sve));
  };
  const naTermin = (d: Date | null) => promeni({ rok_datum: d ? d.toISOString() : null });
  const zaDana = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    d.setHours(termin?.getHours() ?? 9, termin?.getMinutes() ?? 0, 0, 0);
    return d;
  };
  const podsetnik = opisPodsetnika({ ...beleska, rok_datum: p.rok_datum });

  return (
    <View style={st.obrazac}>
      <Text style={st.uputstvo}>Dodirnite „Govori“, ili popunite polja. {PRIMER_TERMINA}</Text>
      <Polje naziv="Ime i prezime klijenta" placeholder="Na primer: Jovan Petrović" value={p.klijent_ime} onChangeText={klijent_ime => promeni({ klijent_ime })} />
      <PredloziKlijenata sve={sve} upit={p.klijent_ime} onIzaberi={k => promeni({ klijent_ime: k.ime, klijent_telefon: k.telefon || p.klijent_telefon, lokacija: k.adresa || p.lokacija })} />
      <View style={st.grupa}>
        <View style={st.red}>
          <BiracVremena naziv="Datum termina" vrsta="date" style={{ flexGrow: 3, flexBasis: 140 * podesavanja().velicina }} vrednost={termin} onPromena={naTermin} />
          <BiracVremena naziv="Vreme" vrsta="time" style={{ flexGrow: 2, flexBasis: 130 * podesavanja().velicina }} vrednost={termin} onPromena={naTermin} />
        </View>
        <View style={st.cipovi}>
          {DANI.map((d, i) => <Cip key={d} tekst={d} aktivan={termin?.toDateString() === zaDana(i).toDateString()} onPress={() => naTermin(zaDana(i))} />)}
        </View>
        {fali && !termin && <Text style={st.greska} accessibilityLiveRegion="polite">Izaberite dan i vreme termina, pa ponovo dodirnite „Pošalji potvrdu porukom“.</Text>}
      </View>
      {!!termin && <Dugme tekst={podsetnik ? `Podsetnik: ${podsetnik.tekst}` : 'Dodaj podsetnik'} vrsta="sporedno" onPress={onPodsetnik} />}
      <View style={st.grupa}>
        <Polje naziv="Telefon klijenta" value={p.klijent_telefon} onChangeText={klijent_telefon => promeni({ klijent_telefon })} keyboardType="phone-pad" placeholder="Na primer: 064 123 4567" />
        {!!p.klijent_telefon.trim() && <Dugme tekst="Pozovi" vrsta="sporedno" onPress={() => pozovi(p.klijent_telefon)} />}
      </View>
      <View style={st.grupa}>
        <Polje naziv="Adresa" value={p.lokacija} onChangeText={lokacija => promeni({ lokacija })} placeholder="Na primer: Karađorđeva 15, Smederevo" />
        {!!p.lokacija.trim() && <Dugme tekst="Prikaži na mapi" vrsta="sporedno" onPress={() => naMapi(p.lokacija)} />}
      </View>
      <Polje naziv="Šta treba uraditi" placeholder="Na primer: zamena bojlera, poneti merdevine" value={p.opis_zadatka} onChangeText={opis_zadatka => promeni({ opis_zadatka })} multiline />
      {fali && !termin && <Text style={st.greska}>Nedostaju dan i vreme termina.</Text>}
      <Dugme tekst="Pošalji potvrdu porukom" onPress={() => { setFali(!termin); if (termin) uzProbu('slanje', () => posaljiPoruku({ ...beleska, ...p })); }} />
    </View>
  );
}

const st = stilovi(() => ({
  obrazac: { gap: 22 },
  uputstvo: { fontSize: 15, lineHeight: 22, color: B.tekst, backgroundColor: B.akcenatSvetli, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  greska: { fontSize: 15, lineHeight: 21, color: B.opasno },
  grupa: { gap: 10 },
  red: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }
}));
