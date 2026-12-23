import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Obavestenja } from '../services/obavestenja';
import { opisVremena, Podsetnik, Ponavljanje, PONAVLJANJA } from '../services/podsetnikLogika';
import BiracVremena from './BiracVremena';
import { Cip, Dugme } from './Dugmad';
import { Panel } from './Panel';
import { B } from './tema';

const PRE = [
  { pre: 0, naziv: 'U vreme termina' }, { pre: 30, naziv: 'Pola sata ranije' },
  { pre: 60, naziv: 'Sat ranije' }, { pre: 1440, naziv: 'Dan ranije' }
];

function brzi(sada: Date): { naziv: string; kada: Date }[] {
  const d = (dana: number, sat: number) => new Date(sada.getFullYear(), sada.getMonth(), sada.getDate() + dana, sat);
  const doPonedeljka = ((8 - sada.getDay()) % 7) || 7;
  return [
    ...(sada.getHours() < 20 ? [{ naziv: 'Večeras u 20', kada: d(0, 20) }] : []),
    { naziv: 'Sutra u 9', kada: d(1, 9) },
    ...(doPonedeljka > 1 ? [{ naziv: 'U ponedeljak u 9', kada: d(doPonedeljka, 9) }] : [])
  ];
}

export default function PanelPodsetnik({ podsetnik, termin, onSacuvaj, onZatvori }: {
  podsetnik?: Podsetnik | null;
  /** Kod termina podsetnik može da prati njegovo vreme. */
  termin?: Date | null;
  onSacuvaj: (p: Podsetnik | null) => void;
  onZatvori: () => void;
}) {
  const [sada] = useState(() => new Date());
  const [pre, setPre] = useState<number | null>(podsetnik?.pre ?? (!podsetnik && termin ? 60 : null));
  const [kada, setKada] = useState<Date | null>(() => (podsetnik?.kada ? new Date(podsetnik.kada) : brzi(sada)[0].kada));
  const [ponavljanje, setPonavljanje] = useState<Ponavljanje>(podsetnik?.ponavljanje || 'ne');
  const [greska, setGreska] = useState('');

  const poTerminu = !!termin && pre != null;
  const vreme = poTerminu ? new Date(termin!.getTime() - pre! * 60000) : kada;
  const izaberi = (d: Date | null) => { setPre(null); setKada(d); setGreska(''); };

  const sacuvaj = () => {
    if (!vreme) return setGreska('Izaberite datum.');
    if (vreme <= new Date() && (poTerminu || ponavljanje === 'ne')) return setGreska('To vreme je već prošlo.');
    onSacuvaj(poTerminu ? { pre: pre!, ponavljanje: 'ne' } : { kada: kada!.toISOString(), ponavljanje });
    onZatvori();
  };

  return (
    <Panel naslov="Podsetnik" onZatvori={onZatvori}>
      <View style={st.sve}>
        <View style={st.cipovi}>
          {termin
            ? PRE.map(p => <Cip key={p.pre} tekst={p.naziv} aktivan={pre === p.pre} onPress={() => { setPre(p.pre); setGreska(''); }} />)
            : brzi(sada).map(b => <Cip key={b.naziv} tekst={b.naziv} aktivan={kada?.getTime() === b.kada.getTime()} onPress={() => izaberi(b.kada)} />)}
        </View>
        <View style={st.red}>
          <BiracVremena naziv="Datum" vrsta="date" vrednost={vreme} onPromena={izaberi} style={{ flex: 3, minWidth: 0 }} />
          <BiracVremena naziv="Vreme" vrsta="time" vrednost={vreme} onPromena={izaberi} style={{ flex: 2, minWidth: 0 }} />
        </View>
        {!poTerminu && (
          <View style={st.cipovi}>
            {PONAVLJANJA.map(p => <Cip key={p.kljuc} tekst={p.naziv} aktivan={ponavljanje === p.kljuc} onPress={() => { setPonavljanje(p.kljuc); setGreska(''); }} />)}
          </View>
        )}
        {!!greska && <Text style={st.greska} accessibilityLiveRegion="polite">{greska}</Text>}
        {!greska && !!vreme && <Text style={st.tekst}>Podsetnik stiže {opisVremena(vreme, sada)}.</Text>}
        {Obavestenja.samoDokJeOtvoreno && <Text style={st.tekst}>U pregledaču stiže samo dok je ZapišiTo otvoren.</Text>}
        <Dugme tekst="Sačuvaj podsetnik" onPress={sacuvaj} />
        {!!podsetnik && <Dugme tekst="Ukloni podsetnik" vrsta="opasno" onPress={() => { onSacuvaj(null); onZatvori(); }} />}
      </View>
    </Panel>
  );
}

const st = StyleSheet.create({
  sve: { gap: 16, paddingVertical: 8 },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  red: { flexDirection: 'row', gap: 12 },
  tekst: { fontSize: 15, lineHeight: 21, color: B.prigusen },
  greska: { fontSize: 15, color: B.opasno }
});
