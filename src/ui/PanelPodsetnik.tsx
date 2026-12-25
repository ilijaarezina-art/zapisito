import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Obavestenja } from '../services/obavestenja';
import { podesavanja } from '../services/podesavanja';
import { opisVremena, Podsetnik, Ponavljanje, PONAVLJANJA } from '../services/podsetnikLogika';
import BiracVremena from './BiracVremena';
import { Cip, Dugme } from './Dugmad';
import { Panel } from './Panel';
import { useProbe } from './probe';
import { B, stilovi } from './tema';

const PRE = [
  { pre: 0, naziv: 'U vreme termina' }, { pre: 30, naziv: 'Pola sata ranije' },
  { pre: 60, naziv: 'Sat ranije' }, { pre: 1440, naziv: 'Dan ranije' }
];

const sat = (m: number) => `${Math.floor(m / 60)}${m % 60 ? `:${String(m % 60).padStart(2, '0')}` : ''}`;

function brzi(sada: Date): { naziv: string; kada: Date }[] {
  const { jutro, vece } = podesavanja();
  const d = (dana: number, minuta: number) => new Date(sada.getFullYear(), sada.getMonth(), sada.getDate() + dana, 0, minuta);
  const doPonedeljka = ((8 - sada.getDay()) % 7) || 7;
  return [
    ...(sada < d(0, vece) ? [{ naziv: `Večeras u ${sat(vece)}`, kada: d(0, vece) }] : []),
    { naziv: `Sutra u ${sat(jutro)}`, kada: d(1, jutro) },
    ...(doPonedeljka > 1 ? [{ naziv: `U ponedeljak u ${sat(jutro)}`, kada: d(doPonedeljka, jutro) }] : [])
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
  const opis = useProbe().opis('podsetnici');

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
          <BiracVremena naziv="Datum" vrsta="date" vrednost={vreme} onPromena={izaberi} style={st.datum} />
          <BiracVremena naziv="Vreme" vrsta="time" vrednost={vreme} onPromena={izaberi} style={st.vreme} />
        </View>
        {!poTerminu && (
          <View style={st.cipovi}>
            {PONAVLJANJA.map(p => <Cip key={p.kljuc} tekst={p.naziv} aktivan={ponavljanje === p.kljuc} onPress={() => { setPonavljanje(p.kljuc); setGreska(''); }} />)}
          </View>
        )}
        {!!greska && <Text style={st.greska} accessibilityLiveRegion="polite">{greska}</Text>}
        {!greska && !!vreme && <Text style={st.tekst}>Podsetnik stiže {opisVremena(vreme, sada)}.</Text>}
        {Obavestenja.samoDokJeOtvoreno && <Text style={st.tekst}>U pregledaču stiže samo dok je ZapišiTo otvoren.</Text>}
        {!podsetnik && !!opis && <Text style={st.tekst}>{opis}</Text>}
        <Dugme tekst="Sačuvaj podsetnik" onPress={sacuvaj} />
        {!!podsetnik && <Dugme tekst="Ukloni podsetnik" vrsta="opasno" onPress={() => { onSacuvaj(null); onZatvori(); }} />}
      </View>
    </Panel>
  );
}

const st = stilovi(() => ({
  sve: { gap: 16, paddingVertical: 8 },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  red: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  // Kod najvećeg teksta vreme prelazi u novi red umesto da se seče
  datum: { flexGrow: 3, flexBasis: 140 * podesavanja().velicina },
  vreme: { flexGrow: 2, flexBasis: 130 * podesavanja().velicina },
  tekst: { fontSize: 15, lineHeight: 21, color: B.prigusen },
  greska: { fontSize: 15, color: B.opasno }
}));
