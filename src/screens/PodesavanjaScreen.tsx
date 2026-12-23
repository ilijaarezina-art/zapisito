import React, { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Podesavanja, promeniPodesavanja, usePodesavanja } from '../services/podesavanja';
import { opisProba, ostaloProba } from '../services/pretplata';
import { KorisnikCache, StorageService } from '../services/storage';
import BiracVremena from '../ui/BiracVremena';
import BrojProba from '../ui/BrojProba';
import { Cip, Dugme, DugmeIkona } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import Verzija from '../ui/Verzija';
import { B, jeTamna, POZADINE, SIRINA_TEKSTA, stilovi, VRSTE } from '../ui/tema';

const uDatum = (minuta: number) => new Date(new Date().setHours(0, minuta, 0, 0));

export default function PodesavanjaScreen({ korisnik, onNazad, onNalog }: { korisnik: KorisnikCache | null; onNazad: () => void; onNalog: () => void }) {
  const ivice = useSafeAreaInsets();
  const p = usePodesavanja();
  const [probe, setProbe] = useState<string[] | null>(null); // null uz pretplatu
  useEffect(() => {
    Promise.all([StorageService.imaPretplatu(), StorageService.getProbe()]).then(([ima, x]) => setProbe(ima ? null : x));
  }, []);

  function izbor<K extends keyof Podesavanja>(kljuc: K, naziv: string, opcije: [Podesavanja[K], string][]) {
    return (
      <View style={st.polje}>
        <Text style={st.oznaka}>{naziv}</Text>
        <View style={st.cipovi}>
          {opcije.map(([v, n]) => <Cip key={String(v)} tekst={n} aktivan={p[kljuc] === v} onPress={() => promeniPodesavanja({ [kljuc]: v } as Partial<Podesavanja>)} />)}
        </View>
      </View>
    );
  }

  const pozadine = (vrsta: 'svetla' | 'tamna', naziv: string) => (
    <View style={st.polje}>
      <Text style={st.oznaka}>{naziv}</Text>
      <View style={st.pozadine}>
        {POZADINE[vrsta].map(x => {
          const izabrana = p[vrsta] === x.kljuc;
          const vazi = izabrana && jeTamna() === (vrsta === 'tamna');
          const podloga = x.boje.podloga || (vrsta === 'tamna' ? '#0F1513' : '#F3F6F4');
          return (
            <Pressable
              key={x.kljuc} accessibilityRole="button" accessibilityLabel={`${naziv}: ${x.naziv}`} accessibilityState={{ selected: vazi }}
              // Izbor tamne pozadine uključuje i tamnu temu, osim kad tema prati telefon
              onPress={() => promeniPodesavanja({ [vrsta]: x.kljuc, ...(p.tema === 'sistem' ? {} : { tema: vrsta }) })}
              style={({ pressed }) => [st.pozadina, pressed && { opacity: 0.6 }]}
            >
              <View style={[st.uzorak, { backgroundColor: podloga }, izabrana && { borderColor: vazi ? B.akcenat : B.prigusen, borderWidth: vazi ? 3 : 2 }]}>
                {vazi && <Ikona naziv="kvaka" boja={vrsta === 'tamna' ? '#FFFFFF' : '#14211C'} />}
              </View>
              <Text style={st.uzorakNaziv}>{x.naziv}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  const vreme = (kljuc: 'jutro' | 'vece', naziv: string) => (
    <BiracVremena
      naziv={naziv} vrsta="time" vrednost={uDatum(p[kljuc])} style={{ flex: 1, minWidth: 0 }}
      onPromena={d => { if (d) promeniPodesavanja({ [kljuc]: d.getHours() * 60 + d.getMinutes() }); }}
    />
  );

  return (
    <View style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={onNazad} />
        <Text style={st.naslov} accessibilityRole="header">Podešavanja</Text>
      </View>
      <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 + ivice.bottom }]}>
        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Izgled</Text>
          {izbor('tema', 'Tema', [['sistem', 'Kao na uređaju'], ['svetla', 'Svetla'], ['tamna', 'Tamna']])}
          {pozadine('svetla', 'Svetla pozadina')}
          {pozadine('tamna', 'Tamna pozadina')}
          {izbor('velicina', 'Veličina teksta', [[1, 'Obična'], [1.15, 'Veća'], [1.3, 'Najveća']])}
        </View>

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Beleške</Text>
          {izbor('raspored', 'Prikaz', [['kartice', 'Kartice'], ['lista', 'Lista']])}
          {izbor('grupisanje', 'Početni ekran', [['kategorije', 'Po kategorijama'], ['zajedno', 'Sve zajedno']])}
          {izbor('redosled', 'Redosled', [['pravljenje', 'Najnovije prvo'], ['izmena', 'Poslednje menjane'], ['naziv', 'Po nazivu']])}
          <Pressable
            accessibilityRole="switch" accessibilityState={{ checked: p.zavrseneNaKraj }} style={st.prekidac}
            onPress={() => promeniPodesavanja({ zavrseneNaKraj: !p.zavrseneNaKraj })}
          >
            <Text style={[st.oznaka, { flex: 1 }]}>Štiklirane stavke idu na kraj liste</Text>
            <View style={[st.staza, p.zavrseneNaKraj && { backgroundColor: B.akcenat, borderColor: B.akcenat }]}>
              <View style={[st.dugmence, p.zavrseneNaKraj && { backgroundColor: B.naAkcentu, transform: [{ translateX: 20 }] }]} />
            </View>
          </Pressable>
        </View>

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Snimanje</Text>
          {izbor('pauza', 'Nova stavka počinje posle pauze od', [[2, '2 sekunde'], [3, '3 sekunde'], [5, '5 sekundi']])}
          {izbor('tipSnimanja', 'Snimanje počinje kao', VRSTE.map(t => [t.vrsta, t.naziv]))}
          {probe && <Text style={st.tekst}>{opisProba(ostaloProba(probe, p.brojProba), p.brojProba)}{ostaloProba(probe, p.brojProba) ? '' : ' Dok nemate pretplatu, snimanje počinje kao beleška.'}</Text>}
        </View>

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Podsetnici</Text>
          <Text style={st.tekst}>Vreme koje se nudi za podsetnik i koje važi kad kažete samo „sutra ujutru“ ili „večeras“.</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {vreme('jutro', 'Ujutru')}
            {vreme('vece', 'Uveče')}
          </View>
        </View>

        {korisnik?.role_id === 1 && (
          <View style={st.blok}>
            <Text style={st.podnaslov} accessibilityRole="header">Za sve korisnike (super admin)</Text>
            <BrojProba korisnik={korisnik} />
          </View>
        )}

        <View style={st.blok}>
          <Dugme tekst="Nalog i pretplata" vrsta="sporedno" onPress={onNalog} />
          <Dugme tekst="Politika privatnosti" vrsta="sporedno" onPress={() => Linking.openURL('https://bookmymusic.rs/zapisito/privatnost.html')} />
          <Verzija />
        </View>
      </ScrollView>
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, gap: 36, paddingTop: 8 },
  blok: { gap: 18 },
  podnaslov: { fontSize: 18, fontWeight: '700', color: B.tekst },
  polje: { gap: 10 },
  oznaka: { fontSize: 15, fontWeight: '600', color: B.tekst },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pozadine: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 4, rowGap: 12 },
  pozadina: { alignItems: 'center', gap: 6, minWidth: 66 },
  uzorak: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: B.linija, alignItems: 'center', justifyContent: 'center' },
  uzorakNaziv: { fontSize: 13, color: B.prigusen },
  prekidac: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 48 },
  staza: { width: 52, height: 32, borderRadius: 16, borderWidth: 2, borderColor: B.prigusen, backgroundColor: B.povrsina, justifyContent: 'center', paddingHorizontal: 4 },
  dugmence: { width: 20, height: 20, borderRadius: 10, backgroundColor: B.prigusen }
}));
