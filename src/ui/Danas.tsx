import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { neplaceni, poslovaCeka, zaNaplatu } from '../services/dokumenti';
import { podesavanja } from '../services/podesavanja';
import type { Danasnje } from '../services/podsetnikLogika';
import { kategorija } from '../services/sabloni';
import type { LokalniPodsetnik } from '../services/storage';
import { Dugme } from './Dugmad';
import Ikona from './Ikona';
import { IZGLED } from './izgled';
import { Panel } from './Panel';
import { B, stilovi } from './tema';

const DANI = ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota'];
const NAJVISE = 4;
export const naslovBeleske = (b: LokalniPodsetnik) => b.naslov || b.klijent_ime || b.stavke?.find(s => s.opis.trim())?.opis || b.opis_zadatka || IZGLED[kategorija(b)].naziv;

/** Pregled dana na vrhu početnog ekrana. Kad nema ničega, ne zauzima mesto. */
export function Danas({ stavke, naplata, sada, onOtvori, onNaplata }: {
  stavke: Danasnje[]; naplata: ReturnType<typeof neplaceni>; sada: Date; onOtvori: (b: LokalniPodsetnik) => void; onNaplata: () => void;
}) {
  const [sve, setSve] = useState(false);
  if (!stavke.length && !naplata.poslovi.length) return null;
  const vidljive = sve ? stavke : stavke.slice(0, NAJVISE);
  return (
    <View style={st.okvir}>
      <View style={st.vrh} accessibilityRole="header">
        <Text style={st.naslov}>Danas</Text>
        <Text style={st.datum}>{DANI[sada.getDay()]}, {sada.getDate()}. {sada.getMonth() + 1}.</Text>
      </View>
      {vidljive.map((x, i) => {
        const vreme = `${x.kada.getHours()}:${String(x.kada.getMinutes()).padStart(2, '0')}`;
        const naziv = naslovBeleske(x.b);
        const opis = [x.vrsta === 'termin' ? 'Termin' : 'Podsetnik', x.vrsta === 'termin' && x.b.lokacija, x.prosao && 'prošlo'].filter(Boolean).join(', ');
        return (
          <Pressable
            key={x.b.uuid_lokalni} accessibilityRole="button" accessibilityLabel={`Danas u ${vreme}: ${naziv}, ${opis}`} onPress={() => onOtvori(x.b)}
            style={({ pressed }) => [st.red, i > 0 && st.linija, pressed && { opacity: 0.6 }]}
          >
            <Text style={[st.vreme, x.prosao && { color: B.prigusen }]}>{vreme}</Text>
            <View style={st.sredina}>
              <Text style={[st.naziv, x.prosao && { color: B.prigusen }]} numberOfLines={2}>{naziv}</Text>
              <Text style={st.opis} numberOfLines={1}>{opis}</Text>
            </View>
            <Ikona naziv={x.vrsta === 'podsetnik' ? 'zvono' : 'kalendar'} velicina={20} boja={B.prigusen} />
          </Pressable>
        );
      })}
      {stavke.length > NAJVISE && (
        <Pressable accessibilityRole="button" onPress={() => setSve(!sve)} style={({ pressed }) => [st.red, st.linija, pressed && { opacity: 0.6 }]}>
          <Text style={st.vise}>{sve ? 'Prikaži manje' : `Prikaži još ${stavke.length - NAJVISE}`}</Text>
        </Pressable>
      )}
      {naplata.poslovi.length > 0 && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Za naplatu: ${naplata.zbir}, ${poslovaCeka(naplata.poslovi.length)}`} onPress={onNaplata} style={({ pressed }) => [st.red, stavke.length > 0 && st.linija, pressed && { opacity: 0.6 }]}>
          <View style={st.sredina}>
            <Text style={st.naziv}>Za naplatu: {naplata.zbir}</Text>
            <Text style={st.opis}>{poslovaCeka(naplata.poslovi.length)}</Text>
          </View>
          <Text style={st.vise}>Pregled</Text>
        </Pressable>
      )}
    </View>
  );
}

export function PanelNaplate({ poslovi, onOtvori, onNaplaceno, onZarada, onZatvori }: {
  onZarada: () => void; poslovi: LokalniPodsetnik[]; onOtvori: (b: LokalniPodsetnik) => void; onNaplaceno: (b: LokalniPodsetnik) => void; onZatvori: () => void;
}) {
  return (
    <Panel naslov="Za naplatu" onZatvori={onZatvori}>
      <Text style={[st.opis, { marginBottom: 6 }]}>Kad klijent plati, dodirnite „Naplaćeno“. Posao ostaje među beleškama.</Text>
      {poslovi.map((b, i) => (
        <View key={b.uuid_lokalni} style={[st.red, { paddingHorizontal: 0 }, i > 0 && st.linija]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Otvori posao: ${naslovBeleske(b)}`} onPress={() => { onZatvori(); onOtvori(b); }} style={({ pressed }) => [st.sredina, pressed && { opacity: 0.6 }]}>
            <Text style={st.naziv} numberOfLines={2}>{naslovBeleske(b)}</Text>
            <Text style={st.opis}>{zaNaplatu(b).toLocaleString('sr-RS')} {b.valuta}</Text>
          </Pressable>
          <Dugme tekst="Naplaćeno" vrsta="sporedno" onPress={() => onNaplaceno(b)} />
        </View>
      ))}
      <Dugme tekst="Zarada po mesecima" vrsta="sporedno" onPress={() => { onZatvori(); onZarada(); }} style={{ marginTop: 10 }} />
    </Panel>
  );
}

const st = stilovi(() => ({
  okvir: { width: '100%', maxWidth: 720, alignSelf: 'center', backgroundColor: B.povrsina, borderRadius: 24, borderWidth: 1, borderColor: B.linija, paddingTop: 14, paddingBottom: 6, marginTop: 4, marginBottom: 14 },
  vrh: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10, paddingHorizontal: 16, paddingBottom: 4 },
  naslov: { fontSize: 19, fontWeight: '700', color: B.tekst },
  datum: { fontSize: 15, color: B.prigusen },
  red: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 8 },
  linija: { borderTopWidth: 1, borderTopColor: B.linija },
  vreme: { minWidth: 48 * podesavanja().velicina, fontSize: 17, fontWeight: '700', color: B.akcenat },
  sredina: { flex: 1, minWidth: 0, gap: 2 },
  naziv: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: B.tekst },
  opis: { fontSize: 14, lineHeight: 19, color: B.prigusen },
  vise: { fontSize: 15, fontWeight: '600', color: B.akcenat }
}));
