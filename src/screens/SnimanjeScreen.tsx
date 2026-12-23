import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import VoiceWaveform from '../components/VoiceWaveform';
import { parsirajTekst } from '../services/parser';
import { podesavanja, usePodesavanja, VrstaSnimanja } from '../services/podesavanja';
import { opisProba, ostaloProba, smeSnimanje, snimanjeZakljucano, trosiProbu } from '../services/pretplata';
import { postaviPodsetnik } from '../services/podsetnici';
import { prepoznajPodsetnik } from '../services/podsetnikLogika';
import { zapisnikIzTeksta } from '../services/sabloni';
import { Nacrt, StorageService, TipBeleske } from '../services/storage';
import { nemaGovora, VoiceService } from '../services/voiceService';
import { Cip, Dugme, DugmeSaNazivom } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import PanelPretplate from '../ui/PanelPretplate';
import { B, pauzaRecima, potvrdi, SIRINA_TEKSTA, stilovi, VRSTE } from '../ui/tema';

interface Props {
  /** Nedovršen unos koji se nastavlja, ili dopuna postojeće beleške. */
  nacrt: Nacrt | null;
  onGotovo: (uuid: string, tip: TipBeleske) => void;
  onOdustani: () => void;
  /** Pregled onoga što uključuje pretplata. Snimljeni tekst čeka kao nacrt. */
  onPretplata: () => void;
}

export default function SnimanjeScreen({ nacrt, onGotovo, onOdustani, onPretplata }: Props) {
  const ivice = useSafeAreaInsets();
  const dopunaZa = nacrt?.dopunaZa;
  const vracen = !!nacrt?.tekst.trim();
  const [tekst, setTekst] = useState(nacrt?.tekst || '');
  const [vrsta, setVrsta] = useState<VrstaSnimanja>(nacrt ? nacrt.vrsta || nacrt.tip : podesavanja().tipSnimanja);
  const { tip, opis } = VRSTE.find(v => v.vrsta === vrsta)!;
  const [snima, setSnima] = useState(false);
  const [ispravka, setIspravka] = useState(false);
  const [sekunde, setSekunde] = useState(0);
  const [poruka, setPoruka] = useState(vracen ? 'Vraćen je unos koji niste završili.' : '');
  const [cuva, setCuva] = useState(false);
  // null dok se ne učita
  const [prava, setPrava] = useState<{ pretplata: boolean; probe: string[] } | null>(null);
  const [ponuda, setPonuda] = useState(false);
  const { brojProba } = usePodesavanja();
  const tekstRef = useRef(tekst);
  const skrol = useRef<ScrollView>(null);
  const gotovoRef = useRef(false);

  const postavi = (t: string) => { tekstRef.current = t; setTekst(t); };

  useEffect(() => {
    Promise.all([StorageService.imaPretplatu(), StorageService.getProbe()]).then(([pretplata, probe]) => {
      setPrava({ pretplata, probe });
      // Vraćen unos sme da se završi, a novo snimanje zaključane vrste počinje kao beleška
      if (!vracen && !dopunaZa && !smeSnimanje(tip, pretplata, probe, podesavanja().brojProba)) {
        setVrsta('beleska');
        setPoruka(`${opisProba(0, podesavanja().brojProba)} Ovo se snima kao beleška.`);
      }
    });
  }, []);
  const zakljucan = (t: TipBeleske) => !!prava && !(vracen && t === nacrt?.tip) && !smeSnimanje(t, prava.pretplata, prava.probe, brojProba);
  const naPretplatu = async () => {
    await VoiceService.zaustavi(); // i poslednje izgovorene reči ulaze u nacrt
    if (tekstRef.current.trim()) await StorageService.sacuvajNacrt({ tekst: tekstRef.current, tip, vrsta, dopunaZa });
    onPretplata();
  };

  const [cujeSe, setCujeSe] = useState(false); // mikrofon je stvarno otvoren
  const pokreni = async () => {
    const dosad = tekstRef.current.trim();
    setIspravka(false);
    setPoruka('');
    setCujeSe(false);
    setSnima(true);
    await VoiceService.diktiraj({
      pocetniTekst: dosad ? dosad + '\n' : '',
      onPocetak: () => setCujeSe(true),
      onPromena: s => postavi(s.tekst),
      onGreska: (_kod, p) => { setSnima(false); setPoruka(p); },
      onKraj: () => setSnima(false)
    });
  };

  useEffect(() => {
    let ziv = true;
    VoiceService.isAvailable().then(ima => {
      if (!ziv) return;
      if (!ima) {
        setPoruka(nemaGovora());
        setIspravka(true);
      } else if (!vracen) pokreni();
    });
    return () => { ziv = false; VoiceService.prekini(); };
  }, []);

  useEffect(() => {
    if (!snima) return;
    const t = setInterval(() => setSekunde(s => s + 1), 1000);
    // Ekran se ne gasi dok se priča. Pregledač to može da odbije, snimanje ide dalje.
    const budan = activateKeepAwakeAsync('snimanje').catch(() => {});
    return () => {
      clearInterval(t);
      budan.then(() => deactivateKeepAwake('snimanje')).catch(() => {});
    };
  }, [snima]);

  // Izgovoreno je na telefonu i ako se aplikacija ugasi usred rečenice
  useEffect(() => {
    if (!tekst.trim()) return;
    const t = setTimeout(() => { if (!gotovoRef.current) StorageService.sacuvajNacrt({ tekst, tip, vrsta, dopunaZa }); }, 300);
    return () => clearTimeout(t);
  }, [tekst, vrsta]);

  const zavrsi = async () => {
    if (cuva) return;
    setCuva(true);
    try {
      await VoiceService.zaustavi(); // sačekaj poslednje reči
      const t = tekstRef.current.trim();
      if (!t) {
        setPoruka(ispravka ? 'Još ništa nije upisano. Dodirnite belo polje i ukucajte tekst.' : 'Još ništa nije zapisano. Dodirnite „Govori“ i recite šta treba da zapišem, ili dodirnite „Kucaj“.');
        return;
      }
      let uuid = dopunaZa || '';
      let konacniTip = tip;
      // Ako je beleška u međuvremenu obrisana, tekst postaje nova beleška
      if (!dopunaZa || !(await StorageService.dopuniBelesku(dopunaZa, t))) {
        if (dopunaZa) konacniTip = 'beleska';
        if (konacniTip === 'beleska' && !dopunaZa && vrsta === 'zapisnik') uuid = (await StorageService.napraviOd(zapisnikIzTeksta(t, new Date()))).uuid_lokalni;
        else if (konacniTip === 'beleska') {
          uuid = (await StorageService.napraviBelesku(t)).uuid_lokalni;
          if (vrsta === 'lista') await StorageService.azurirajMetu(uuid, { kucice: true });
        }
        else uuid = (await StorageService.sacuvajPodsetnik({ ...parsirajTekst(t, konacniTip), sirovi_tekst: t, je_zavrseno: false })).uuid_lokalni;
      }
      gotovoRef.current = true;
      await StorageService.obrisiNacrt();
      if (!dopunaZa && trosiProbu(konacniTip, await StorageService.imaPretplatu())) await StorageService.iskoristiProbu(uuid);
      // "Podseti me sutra u 10" odmah postavlja podsetnik, a već postavljen se ne dira
      const podsetnik = prepoznajPodsetnik(t, new Date(), podesavanja());
      if (podsetnik && !(await StorageService.getPodsetnik(uuid))?.meta?.podsetnik) await postaviPodsetnik(uuid, podsetnik);
      onGotovo(uuid, konacniTip);
    } catch (e: any) {
      setPoruka('Nije sačuvano: ' + (e?.message || 'nepoznata greška') + '. Tekst je i dalje ovde.');
    } finally {
      setCuva(false);
    }
  };

  const odustani = async () => {
    if (tekstRef.current.trim() && !(await potvrdi('Odbaciti snimljeno?', 'Tekst sa ovog ekrana biće obrisan.', 'Odbaci'))) return;
    gotovoRef.current = true;
    VoiceService.prekini();
    await StorageService.obrisiNacrt();
    onOdustani();
  };
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { odustani(); return true; });
    return () => h.remove();
  }, []);

  const ispravi = async () => {
    if (snima) await VoiceService.zaustavi();
    setIspravka(true);
  };

  const redovi = tekst.split('\n');
  const vreme = `${Math.floor(sekunde / 60)}:${String(sekunde % 60).padStart(2, '0')}`;

  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeSaNazivom ikona="zatvori" naziv="Odustani" onPress={odustani} />
        <View style={st.stanje} accessibilityLiveRegion="polite">
          <View style={[st.tacka, snima && { backgroundColor: B.snimanje }]} />
          <Text style={st.stanjeTekst}>{snima ? (cujeSe ? 'Slušam' : 'Sačekajte...') : 'Pauzirano'}</Text>
          <Text style={st.vreme}>{vreme}</Text>
        </View>
        <DugmeSaNazivom ikona="olovka" naziv="Kucaj" opis="Ukucaj ili ispravi tekst" onPress={ispravi} aktivno={ispravka} />
      </View>

      {!dopunaZa && (
        <View style={st.vrste}>
          <Text style={st.pitanje} accessibilityRole="header">Šta snimate?</Text>
          <View style={st.vrsteRed}>
            {VRSTE.map(v => <Cip key={v.vrsta} tekst={zakljucan(v.tip) ? `${v.naziv}, uz pretplatu` : v.naziv} aktivan={vrsta === v.vrsta} onPress={() => (zakljucan(v.tip) ? setPonuda(true) : setVrsta(v.vrsta))} />)}
          </View>
        </View>
      )}

      {!dopunaZa && prava && trosiProbu(tip, prava.pretplata) && <Text style={st.proba}>{opisProba(ostaloProba(prava.probe, brojProba), brojProba)}</Text>}
      {!!poruka && <Text style={st.poruka} accessibilityLiveRegion="polite">{poruka}</Text>}

      {ispravka ? (
        <TextInput
          style={st.ispravka} value={tekst} onChangeText={postavi} multiline autoFocus textAlignVertical="top"
          placeholder={dopunaZa ? 'Svaki red je jedna stavka' : opis} placeholderTextColor={B.prigusen} accessibilityLabel="Tekst beleške"
        />
      ) : (
        <ScrollView
          ref={skrol} style={{ flex: 1 }} contentContainerStyle={st.sadrzaj}
          onContentSizeChange={() => skrol.current?.scrollToEnd({ animated: true })}
        >
          {!tekst.trim() ? (
            <Text style={st.uvod}>{dopunaZa ? 'Recite šta treba da dodam u belešku.' : `${opis}${opis.endsWith('.') ? '' : '.'}${vrsta === 'beleska' ? ` Pauza od ${pauzaRecima()} započinje novu stavku.` : ''}`}</Text>
          ) : redovi.map((r, i) => {
            const tekuci = i === redovi.length - 1;
            if (!r.trim() && !tekuci) return null;
            return (
              <View key={i} style={st.red}>
                <View style={[st.crta, tekuci && snima && { backgroundColor: B.akcenat }]} />
                <Text style={[st.redTekst, tekuci && st.redTekuci]}>{r || (snima ? 'Sledeća stavka...' : '')}</Text>
              </View>
            );
          })}
        </ScrollView>
      )}

      <View style={[st.dno, { paddingBottom: 16 + ivice.bottom }]}>
        {!ispravka && <View style={{ opacity: snima ? 1 : 0.35 }}><VoiceWaveform aktivan={snima} boja={snima ? B.snimanje : B.prigusen} /></View>}
        <View style={st.komande}>
          <Pressable
            accessibilityRole="button" accessibilityLabel="Nova stavka" onPress={() => (snima ? VoiceService.novaStavka() : setPoruka(ispravka ? 'Za novu stavku pređite u novi red.' : 'Prvo dodirnite „Govori“. Dok govorite, ovo dugme započinje novu stavku.'))}
            style={({ pressed }) => [st.sporedno, (pressed || !snima) && { opacity: 0.4 }]}
          >
            <Ikona naziv="novired" />
            <Text style={st.sporednoTekst}>Nova stavka</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button" accessibilityLabel={snima ? 'Pauziraj snimanje' : 'Nastavi snimanje'}
            onPress={() => (snima ? VoiceService.zaustavi() : pokreni())}
            style={({ pressed }) => [st.glavno, !snima && { backgroundColor: B.akcenat }, pressed && { opacity: 0.8 }]}
          >
            <Ikona naziv={snima ? 'pauza' : 'mikrofon'} boja={snima ? '#FFFFFF' : B.naAkcentu} velicina={30} />
            <Text style={[st.glavnoTekst, { color: snima ? '#FFFFFF' : B.naAkcentu }]}>{snima ? 'Pauza' : 'Govori'}</Text>
          </Pressable>
          <View style={st.strana}>
            <Dugme tekst={cuva ? 'Čuva se' : 'Gotovo'} onPress={zavrsi} onemoguceno={cuva} style={{ paddingHorizontal: 14 }} />
          </View>
        </View>
      </View>
      {ponuda && <PanelPretplate {...snimanjeZakljucano(brojProba)} onVise={naPretplatu} onZatvori={() => setPonuda(false)} />}
    </KeyboardAvoidingView>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.povrsina },
  vrh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 8 },
  stanje: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tacka: { width: 10, height: 10, borderRadius: 5, backgroundColor: B.prigusen },
  stanjeTekst: { fontSize: 16, fontWeight: '600', color: B.tekst },
  vreme: { fontSize: 16, color: B.prigusen, fontVariant: ['tabular-nums'] },
  vrste: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  pitanje: { fontSize: 15, fontWeight: '700', color: B.tekst, textAlign: 'center' },
  vrsteRed: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  proba: { fontSize: 14, lineHeight: 20, color: B.prigusen, textAlign: 'center', paddingHorizontal: 16, paddingTop: 4 },
  poruka: { fontSize: 15, lineHeight: 21, color: B.tekst, backgroundColor: B.upozorenje, borderRadius: 12, padding: 12, marginHorizontal: 16, marginTop: 8, maxWidth: SIRINA_TEKSTA, alignSelf: 'center' },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', padding: 20, paddingTop: 24, gap: 14 },
  uvod: { fontSize: 24, lineHeight: 33, color: B.prigusen },
  red: { flexDirection: 'row', gap: 14 },
  crta: { width: 3, borderRadius: 2, backgroundColor: B.linija },
  redTekst: { flex: 1, fontSize: 18, lineHeight: 26, color: B.prigusen },
  redTekuci: { fontSize: 24, lineHeight: 33, fontWeight: '600', color: B.tekst },
  ispravka: { flex: 1, width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', padding: 20, fontSize: 18, lineHeight: 27, color: B.tekst, ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }) },
  dno: { borderTopWidth: 1, borderTopColor: B.linija, paddingTop: 12, paddingHorizontal: 16, gap: 8 },
  komande: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 440, alignSelf: 'center' },
  sporedno: { width: 104, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 4 },
  sporednoTekst: { fontSize: 13, fontWeight: '600', color: B.tekst },
  glavno: { width: 84, height: 84, borderRadius: 42, gap: 2, backgroundColor: B.snimanje, alignItems: 'center', justifyContent: 'center' },
  glavnoTekst: { fontSize: 13, fontWeight: '700' },
  strana: { width: 104 }
}));
