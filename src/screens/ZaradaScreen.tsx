import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { zarada } from '../services/klijenti';
import { LokalniPodsetnik, StorageService } from '../services/storage';
import { Cip } from '../ui/Dugmad';
import Ekran from '../ui/Ekran';
import { RedPosla } from '../ui/Klijent';
import { B, stilovi } from '../ui/tema';

const MESECI = ['Januar', 'Februar', 'Mart', 'April', 'Maj', 'Jun', 'Jul', 'Avgust', 'Septembar', 'Oktobar', 'Novembar', 'Decembar'];
const cifra = (n: number) => n.toLocaleString('sr-RS');
export interface IzborZarade { godina: number; valuta: 'RSD' | 'EUR'; mesec: number | null }

/** Naplaćeno i ono što se čeka, po mesecima. Dodir na mesec prikazuje njegove poslove. */
export default function ZaradaScreen({ izbor, onNazad, onBeleska }: { izbor?: IzborZarade; onNazad: () => void; onBeleska: (b: LokalniPodsetnik, izbor: IzborZarade) => void }) {
  const [sve, setSve] = useState<LokalniPodsetnik[] | null>(null);
  const [i, setI] = useState<IzborZarade>(izbor || { godina: new Date().getFullYear(), valuta: 'RSD', mesec: null });
  useEffect(() => {
    StorageService.getSviPodsetnici().then(l => {
      // Ko naplaćuje samo u evrima odmah vidi evre
      const valute = zarada(l, i.godina, 'RSD').valute;
      if (!izbor && valute.length === 1) setI(x => ({ ...x, valuta: valute[0] }));
      setSve(l);
    });
  }, []);
  const z = useMemo(() => zarada(sve || [], i.godina, i.valuta), [sve, i.godina, i.valuta]);
  if (!sve) return <Ekran naslov="Zarada" onNazad={onNazad}><ActivityIndicator color={B.akcenat} /></Ekran>;
  const najvise = Math.max(1, ...z.meseci.flatMap(m => [m.naplaceno, m.ceka]));
  const traka = (naziv: string, n: number, boja: string) => n > 0 && (
    <View style={st.trakaRed}>
      <View style={st.trakaTekst}><Text style={st.pomoc}>{naziv}</Text><Text style={st.vrednost}>{cifra(n)}</Text></View>
      <View style={[st.traka, { backgroundColor: boja, width: `${Math.max(1, (n / najvise) * 100)}%` }]} />
    </View>
  );
  const zbir = (naziv: string, n: number, boja: string) => (
    <View style={st.zbir}>
      <View style={st.legenda}><View style={[st.znak, { backgroundColor: boja }]} /><Text style={st.pomoc}>{naziv}</Text></View>
      <Text style={st.iznos}>{cifra(n)} {i.valuta}</Text>
    </View>
  );
  return (
    <Ekran naslov="Zarada" onNazad={onNazad}>
      {(z.godine.length > 1 || z.valute.length > 1) && (
        <View style={{ gap: 10 }}>
          {z.godine.length > 1 && <View style={st.cipovi}>{z.godine.map(g => <Cip key={g} tekst={`${g}.`} aktivan={g === i.godina} onPress={() => setI({ ...i, godina: g, mesec: null })} />)}</View>}
          {z.valute.length > 1 && <View style={st.cipovi}>{z.valute.map(v => <Cip key={v} tekst={v === 'RSD' ? 'Dinari' : 'Evri'} aktivan={v === i.valuta} onPress={() => setI({ ...i, valuta: v, mesec: null })} />)}</View>}
        </View>
      )}
      <View style={{ gap: 10 }}>
        <View style={st.zbirovi}>{zbir(`Naplaćeno u ${i.godina}.`, z.naplaceno, B.naplaceno)}{zbir('Čeka naplatu', z.ceka, B.ceka)}</View>
        {z.ranije > 0 && <Text style={st.pomoc}>Iz ranijih godina se još čeka {cifra(z.ranije)} {i.valuta}.</Text>}
      </View>
      {z.meseci.length === 0 ? (
        <View style={{ gap: 8 }}>
          <Text style={st.naziv}>Za {i.godina}. još nema poslova sa cenom</Text>
          <Text style={st.pomoc}>Upišite cene na poslu. Kad klijent plati, dodirnite „Naplaćeno“ i iznos ulazi u zaradu tog meseca.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          <Text style={st.podnaslov} accessibilityRole="header">Po mesecima</Text>
          <View style={st.kartica}>
            {z.meseci.map((m, n) => {
              const otvoren = i.mesec === m.mesec;
              return (
                <View key={m.mesec} style={n > 0 && st.linija}>
                  <Pressable
                    accessibilityRole="button" accessibilityState={{ expanded: otvoren }} onPress={() => setI({ ...i, mesec: otvoren ? null : m.mesec })}
                    accessibilityLabel={`${MESECI[m.mesec]}: naplaćeno ${cifra(m.naplaceno)}, čeka ${cifra(m.ceka)} ${i.valuta}`}
                    style={({ pressed }) => [st.mesec, pressed && { opacity: 0.6 }]}
                  >
                    <View style={st.mesecVrh}><Text style={st.naziv}>{MESECI[m.mesec]}</Text><Text style={st.vise}>{otvoren ? 'Sakrij poslove' : `Poslovi (${m.poslovi.length})`}</Text></View>
                    {traka('Naplaćeno', m.naplaceno, B.naplaceno)}
                    {traka('Čeka naplatu', m.ceka, B.ceka)}
                  </Pressable>
                  {otvoren && <View style={st.poslovi}>{m.poslovi.map((b, x) => <RedPosla key={b.uuid_lokalni} b={b} prvi={!x} saKlijentom onOtvori={() => onBeleska(b, i)} />)}</View>}
                </View>
              );
            })}
          </View>
        </View>
      )}
      <Text style={st.pomoc}>Naplaćen posao se računa u mesecu kada ste ga označili kao naplaćen, a ostali u mesecu predračuna ili upisa. Iznosi su sa PDV-om ako je na poslu uključen. Poslovi iz arhive se računaju samo ako su naplaćeni.</Text>
    </Ekran>
  );
}

const st = stilovi(() => ({
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  zbirovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  zbir: { flexGrow: 1, flexBasis: 200, backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 16, padding: 14, gap: 4 },
  legenda: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  znak: { width: 12, height: 12, borderRadius: 3 },
  iznos: { fontSize: 24, lineHeight: 31, fontWeight: '700', color: B.tekst },
  podnaslov: { fontSize: 18, fontWeight: '700', color: B.tekst },
  naziv: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: B.tekst },
  pomoc: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  vise: { fontSize: 14, fontWeight: '600', color: B.akcenat },
  kartica: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 16, paddingHorizontal: 14 },
  linija: { borderTopWidth: 1, borderTopColor: B.linija },
  mesec: { paddingVertical: 14, gap: 10 },
  mesecVrh: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: 12 },
  trakaRed: { gap: 4 },
  trakaTekst: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  vrednost: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: B.tekst },
  traka: { height: 10, borderTopRightRadius: 4, borderBottomRightRadius: 4 },
  poslovi: { borderTopWidth: 1, borderTopColor: B.linija, paddingBottom: 6 }
}));
