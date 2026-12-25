import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Image, Text, View } from 'react-native';
import { izaberiLogo } from '../services/datoteke';
import { Firma, proveriMb, proveriPib, proveriRacun, srediRacun, VAZENJE } from '../services/firma';
import { StorageService } from '../services/storage';
import { SyncService } from '../services/sync';
import { Cip, Dugme } from '../ui/Dugmad';
import Ekran from '../ui/Ekran';
import { B, stilovi } from '../ui/tema';
import { Polje } from './ObrazacScreen';

/** Podaci izdavaoca. Upisuju se jednom i čuvaju sami. */
export default function FirmaScreen({ onNazad }: { onNazad: () => void }) {
  const [f, setF] = useState<Firma | null>(null);
  const [greske, setGreske] = useState<Partial<Record<keyof Firma, string>>>({});
  const [bira, setBira] = useState(false);
  const ceka = useRef<Firma | null>(null);
  const tajmer = useRef<any>(null);

  const upisi = () => {
    clearTimeout(tajmer.current);
    const x = ceka.current;
    ceka.current = null;
    if (x) StorageService.sacuvajFirmu(x).catch(() => Alert.alert('Nije sačuvano', 'Na uređaju nema dovoljno mesta. Oslobodite prostor ili izaberite manji logo.'));
  };
  useEffect(() => {
    StorageService.getFirma().then(x => { setF(x); proveri(x); });
    const a = AppState.addEventListener('change', s => { if (s !== 'active') upisi(); });
    return () => { a.remove(); upisi(); SyncService.izvrsiSinhronizaciju(); };
  }, []);
  const proveri = (x: Firma) => setGreske({ pib: proveriPib(x.pib), mb: proveriMb(x.mb), racun: proveriRacun(x.racun) });
  const promeni = (deo: Partial<Firma>) => {
    const novo = { ...(ceka.current || f!), ...deo };
    ceka.current = novo;
    setF(novo);
    for (const k of Object.keys(deo) as (keyof Firma)[]) if (greske[k]) setGreske(g => ({ ...g, [k]: '' }));
    clearTimeout(tajmer.current);
    tajmer.current = setTimeout(upisi, 400);
  };
  const logo = async () => {
    setBira(true);
    try {
      const t = await izaberiLogo();
      if (t) promeni({ logo: t });
    } catch (e: any) {
      Alert.alert('Logo nije dodat', e?.message || 'Pokušajte ponovo.');
    } finally {
      setBira(false);
    }
  };
  if (!f) return <Ekran naslov="Podaci firme" onNazad={onNazad}><ActivityIndicator color={B.akcenat} /></Ekran>;

  const polje = (k: 'naziv' | 'adresa' | 'mesto' | 'pib' | 'mb' | 'racun' | 'banka' | 'telefon' | 'email' | 'sajt' | 'potpisnik' | 'placanje', naziv: string, primer: string, jos: object = {}) => (
    <Polje
      naziv={naziv} placeholder={`Na primer: ${primer}`} value={f[k]} maxLength={300} onChangeText={t => promeni({ [k]: t })} greska={greske[k] || undefined}
      onBlur={() => { const x = ceka.current || f; const r = k === 'racun' && srediRacun(x.racun); if (r && r !== x.racun) promeni({ racun: r }); proveri(r ? { ...x, racun: r } : x); }} {...jos}
    />
  );
  return (
    <Ekran naslov="Podaci firme" onNazad={onNazad}>
      <Text style={st.uputstvo}>Ovi podaci stoje u zaglavlju svakog predračuna. Upišite ih jednom, čuvaju se sami. Ono što ostavite prazno neće se videti na predračunu.</Text>

      <View style={st.deo}>
        <Text style={st.podnaslov} accessibilityRole="header">Logo</Text>
        {!!f.logo && <View style={st.okvirLogoa}><Image source={{ uri: f.logo }} style={st.logo} resizeMode="contain" accessibilityLabel="Logo firme" /></View>}
        {!f.logo && <Text style={st.pomoc}>Najbolje izgleda PNG ili JPG na beloj pozadini. Predračun može i bez logoa.</Text>}
        <View style={st.cipovi}>
          <Dugme tekst={bira ? 'Učitava se...' : f.logo ? 'Promeni logo' : 'Dodaj logo'} vrsta="sporedno" onemoguceno={bira} onPress={logo} />
          {!!f.logo && <Dugme tekst="Ukloni logo" vrsta="opasno" onPress={() => promeni({ logo: '' })} />}
        </View>
      </View>

      <View style={st.deo}>
        <Text style={st.podnaslov} accessibilityRole="header">Osnovni podaci</Text>
        {polje('naziv', 'Naziv firme ili radnje', 'Petrović gradnja PR', { autoComplete: 'organization' })}
        {polje('adresa', 'Ulica i broj', 'Karađorđeva 15', { autoComplete: 'street-address' })}
        {polje('mesto', 'Mesto', 'Smederevo')}
        {polje('pib', 'PIB, 9 cifara', '123456789', { keyboardType: 'number-pad' })}
        {polje('mb', 'Matični broj, 8 cifara', '12345678', { keyboardType: 'number-pad' })}
        <View style={{ gap: 8 }}>
          <Text style={st.oznaka}>Da li ste u sistemu PDV-a?</Text>
          <View style={st.cipovi}>
            <Cip tekst="Da, jesam" aktivan={f.pdv} onPress={() => promeni({ pdv: true })} />
            <Cip tekst="Ne, nisam" aktivan={!f.pdv} onPress={() => promeni({ pdv: false })} />
          </View>
          <Text style={st.pomoc}>{f.pdv ? 'Na novom poslu je PDV odmah uključen.' : 'Na novom poslu je PDV isključen, a na predračunu piše da niste u sistemu PDV-a.'}</Text>
        </View>
      </View>

      <View style={st.deo}>
        <Text style={st.podnaslov} accessibilityRole="header">Uplata</Text>
        {polje('racun', 'Tekući račun firme', '160-0000000012345-67')}
        {polje('banka', 'Banka', 'Banca Intesa')}
      </View>

      <View style={st.deo}>
        <Text style={st.podnaslov} accessibilityRole="header">Kontakt</Text>
        {polje('telefon', 'Telefon', '064 123 4567', { keyboardType: 'phone-pad' })}
        {polje('email', 'Mejl', 'firma@gmail.com', { keyboardType: 'email-address', autoCapitalize: 'none' })}
        {polje('sajt', 'Sajt', 'www.firma.rs', { autoCapitalize: 'none' })}
      </View>

      <View style={st.deo}>
        <Text style={st.podnaslov} accessibilityRole="header">Na svakom novom predračunu</Text>
        <View style={{ gap: 8 }}>
          <Text style={st.oznaka}>Koliko dana važi</Text>
          <View style={st.cipovi}>{VAZENJE.map(n => <Cip key={n} tekst={`${n} dana`} aktivan={f.vazi === n} onPress={() => promeni({ vazi: n })} />)}</View>
        </View>
        {polje('placanje', 'Kako se plaća', 'avans 50%, ostatak po završetku')}
        {polje('potpisnik', 'Ko potpisuje', 'Marko Petrović')}
      </View>
      <Dugme tekst="Gotovo" onPress={onNazad} />
    </Ekran>
  );
}

const st = stilovi(() => ({
  uputstvo: { fontSize: 15, lineHeight: 22, color: B.tekst, backgroundColor: B.akcenatSvetli, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14 },
  deo: { gap: 14 },
  podnaslov: { fontSize: 18, fontWeight: '700', color: B.tekst },
  pomoc: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst },
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  // Papir je beo i u tamnoj temi, pa se logo gleda na beloj
  okvirLogoa: { alignSelf: 'flex-start', backgroundColor: B.papir, borderWidth: 1, borderColor: B.linija, borderRadius: 12, padding: 12 },
  logo: { width: 220, height: 90 }
}));
