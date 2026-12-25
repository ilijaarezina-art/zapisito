import React, { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Podesavanja, promeniPodesavanja, usePodesavanja } from '../services/podesavanja';
import { KorisnikCache, StorageService } from '../services/storage';
import { dodajNaPocetniEkran, useMozeDodati } from '../services/brzoSnimanje';
import { obrisiNeposlate } from '../services/greske';
import { promeniVreme, usePin } from '../services/pin';
import { ZAKLJUCAJ_POSLE } from '../services/pinLogika';
import BiracVremena from '../ui/BiracVremena';
import { Cip, Dugme, DugmeIkona } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import { PanelPina } from '../ui/Pin';
import Verzija from '../ui/Verzija';
import { B, jeTamna, POZADINE, SIRINA_TEKSTA, stilovi } from '../ui/tema';

const uDatum = (minuta: number) => new Date(new Date().setHours(0, minuta, 0, 0));

export default function PodesavanjaScreen({ korisnik, onNazad, onNalog, onPravila, onUpoznavanje }: { korisnik: KorisnikCache | null; onNazad: () => void; onNalog: () => void; onPravila: () => void; onUpoznavanje: () => void }) {
  const ivice = useSafeAreaInsets();
  const p = usePodesavanja();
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

  const prekidac = (naziv: string, ukljucen: boolean, onPress: () => void) => (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: ukljucen }} style={st.prekidac} onPress={onPress}>
      <Text style={[st.oznaka, { flex: 1 }]}>{naziv}</Text>
      <View style={[st.staza, ukljucen && { backgroundColor: B.akcenat, borderColor: B.akcenat }]}>
        <View style={[st.dugmence, ukljucen && { backgroundColor: B.naAkcentu, transform: [{ translateX: 20 }] }]} />
      </View>
    </Pressable>
  );
  const naWebu = Platform.OS === 'web';
  const mozeDodati = useMozeDodati();
  const [rucno, setRucno] = useState(false);
  const { pin, zakljucano } = usePin();
  const [radnjaPina, setRadnjaPina] = useState<'novi' | 'promeni' | 'iskljuci' | null>(null);
  const [porukaPina, setPorukaPina] = useState('');
  const otvoriPin = (r: 'novi' | 'promeni' | 'iskljuci') => { setPorukaPina(''); setRadnjaPina(r); };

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
          {prekidac('„Danas“ na vrhu početnog ekrana: termini, podsetnici i naplata', p.danas, () => promeniPodesavanja({ danas: !p.danas }))}
          {prekidac('Štiklirane stavke idu na kraj liste', p.zavrseneNaKraj, () => promeniPodesavanja({ zavrseneNaKraj: !p.zavrseneNaKraj }))}
        </View>

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Unos glasom</Text>
          {izbor('pauza', 'Nova stavka počinje posle pauze od', [[2, '2 sekunde'], [3, '3 sekunde'], [5, '5 sekundi']])}
        </View>

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Brzo snimanje</Text>
          <Text style={st.tekst}>
            {naWebu
              ? 'Dodajte ZapišiTo na početni ekran, da se otvara kao aplikacija. Kad zadržite prst na ikonici, na Androidu možete odmah da snimite belešku, listu ili nabavku.'
              : 'Dugme na početnom ekranu telefona otvara novu belešku i odmah sluša. Isto dobijate kad zadržite prst na ikonici aplikacije.'}
          </Text>
          {mozeDodati && !rucno && <Dugme tekst={naWebu ? 'Dodaj na početni ekran' : 'Dodaj dugme „Snimi belešku“'} vrsta="sporedno" onPress={async () => { if (!(await dodajNaPocetniEkran())) setRucno(true); }} />}
          {(!mozeDodati || rucno) && (
            <Text style={st.tekst} accessibilityLiveRegion="polite">
              {naWebu
                ? 'Otvorite meni pregledača i izaberite „Dodaj na početni ekran“ ili „Instaliraj“. Na iPhone-u je to pod dugmetom za deljenje.'
                : 'Zadržite prst na praznom delu početnog ekrana telefona, izaberite „Vidžeti“, pa ZapišiTo.'}
            </Text>
          )}
        </View>

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Zaključavanje</Text>
          <Text style={st.tekst}>Uz PIN niko ko uzme vaš {naWebu ? 'računar' : 'telefon'} ne može da otvori ZapišiTo i vidi beleške i podatke o klijentima. Naslov podsetnika se i dalje vidi u obaveštenju.</Text>
          {prekidac('Traži PIN pri otvaranju', !!pin, () => otvoriPin(pin ? 'iskljuci' : 'novi'))}
          {!!porukaPina && <Text style={st.tekst} accessibilityLiveRegion="polite">{porukaPina}</Text>}
          {!!pin && (
            <>
              <View style={st.polje}>
                <Text style={st.oznaka}>Ponovo traži PIN kad se vratite u aplikaciju</Text>
                <View style={st.cipovi}>
                  {ZAKLJUCAJ_POSLE.map(s => <Cip key={s} tekst={!s ? 'Odmah' : s === 60 ? 'Posle 1 minuta' : `Posle ${s / 60} minuta`} aktivan={pin.posle === s} onPress={() => promeniVreme(s)} />)}
                </View>
              </View>
              <Dugme tekst="Promeni PIN" vrsta="sporedno" onPress={() => otvoriPin('promeni')} />
            </>
          )}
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
            <Text style={st.tekst}>Za svaku mogućnost određujete da li je besplatna, koliko proba ima ili je samo uz pretplatu.</Text>
            <Dugme tekst="Šta je besplatno, a šta se naplaćuje" vrsta="sporedno" onPress={onPravila} />
          </View>
        )}

        <View style={st.blok}>
          <Text style={st.podnaslov} accessibilityRole="header">Greške u aplikaciji</Text>
          {prekidac('Šalji izveštaj kad aplikacija naiđe na grešku', p.izvestaji, () => { promeniPodesavanja({ izvestaji: !p.izvestaji }); if (p.izvestaji) obrisiNeposlate(); })}
          <Text style={st.tekst}>Izveštaj nema vaš nalog ni tekst beležaka. Pomaže nam da grešku brže ispravimo.</Text>
        </View>

        <View style={st.blok}>
          <Dugme tekst="Nalog i pretplata" vrsta="sporedno" onPress={onNalog} />
          <Dugme tekst="Kako se koristi ZapišiTo" vrsta="sporedno" onPress={onUpoznavanje} />
          <Dugme tekst="Politika privatnosti" vrsta="sporedno" onPress={() => Linking.openURL('https://bookmymusic.rs/zapisito/privatnost.html')} />
          <Verzija />
        </View>
      </ScrollView>
      {radnjaPina && !zakljucano && <PanelPina radnja={radnjaPina} onOdustani={() => setRadnjaPina(null)} onGotovo={p => { setRadnjaPina(null); setPorukaPina(p); }} />}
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
