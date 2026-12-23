import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { parsirajTekst } from '../services/parser';
import { PdfService } from '../services/pdfService';
import { podesavanja } from '../services/podesavanja';
import { smeSnimanje, snimanjeZakljucano, trosiProbu } from '../services/pretplata';
import { citajBroj, novaStavka } from '../services/pregled';
import { LokalniPodsetnik, StavkaSpecifikacije, StorageService } from '../services/storage';
import { VoiceService } from '../services/voiceService';
import { ObrazacProps, Polje } from '../screens/ObrazacScreen';
import { Cip, Dugme, DugmeIkona } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import PanelPretplate from '../ui/PanelPretplate';
import { B, potvrdi, stilovi } from '../ui/tema';

const KATALOG = [
  { opis: 'Keramičke pločice', jed_mere: 'm²', jed_cena: 2500 },
  { opis: 'Lepak za keramiku', jed_mere: 'kg', jed_cena: 95 },
  { opis: 'Fug masa', jed_mere: 'kg', jed_cena: 350 },
  { opis: 'Glet masa', jed_mere: 'kg', jed_cena: 65 },
  { opis: 'Poludisperzija bela', jed_mere: 'kg', jed_cena: 180 },
  { opis: 'Podloga / prajmer', jed_mere: 'lit', jed_cena: 450 },
  { opis: 'Gips karton ploča', jed_mere: 'm²', jed_cena: 420 },
  { opis: 'Lepljenje keramike (rad)', jed_mere: 'm²', jed_cena: 1800 },
  { opis: 'Krečenje zidova (rad)', jed_mere: 'm²', jed_cena: 250 },
  { opis: 'Gletovanje zidova (rad)', jed_mere: 'm²', jed_cena: 350 },
  { opis: 'Rušenje i odvoz šuta (rad)', jed_mere: 'paušal', jed_cena: 12000 }
];

const NAPOMENE =
  '• Cene su informativne i zavise od proizvođača, regiona i trenutka nabavke.\n• Količine uključuju rezervu od 5-10% za sečenje i lom.\n• Materijal mora imati atest i deklaraciju u skladu sa standardima.';

type Stavka = StavkaSpecifikacije & { id: string };
const stavka = (s: Partial<StavkaSpecifikacije>): Stavka => ({
  ...novaStavka(), jed_mere: 'kom', kolicina: 1, jed_cena: 0, ...s, id: s.id || novaStavka().id!
});

function pocetneStavke(b: LokalniPodsetnik): Stavka[] {
  if (b.stavke?.length) {
    return b.stavke.map(s => stavka({
      ...s,
      jed_mere: s.jed_mere || 'kom',
      kolicina: s.kolicina || 1,
      jed_cena: s.jed_cena || s.iznos || 0,
      iznos: s.iznos || citajBroj(s.kolicina || 1) * (s.jed_cena || 0)
    }));
  }
  const tekst = b.sirovi_tekst || b.opis_zadatka || '';
  return tekst.trim() ? (parsirajTekst(tekst, 'posao').stavke || []).map(stavka) : [];
}

const cifra = (n: number) => n.toLocaleString('sr-RS');

export default function PosaoObrazac({ beleska, korisnik, onIzmena, onPretplata }: ObrazacProps) {
  const [o, setO] = useState(() => ({
    naslov: beleska.naslov || beleska.opis_zadatka || '',
    valuta: beleska.valuta || ('RSD' as const),
    pdv: beleska.obracunaj_pdv !== false,
    napomene: beleska.napomene || NAPOMENE,
    stavke: ((x: Stavka[]) => (x.length ? x : [stavka({})]))(pocetneStavke(beleska)) // prazna stavka pokazuje šta se upisuje
  }));
  const [slusa, setSlusa] = useState(false);
  const [cuje, setCuje] = useState('');
  const [cujeSe, setCujeSe] = useState(false); // mikrofon je stvarno otvoren
  const [praviPdf, setPraviPdf] = useState(false);
  // Uvek najnovije stanje: govor stiže i dok se pravi PDF
  const oRef = useRef(o);

  const upisana = (s: Stavka) => !!s.opis.trim() || !!citajBroj(s.jed_cena);
  const zaCuvanje = (x: typeof o): Partial<LokalniPodsetnik> => {
    const iznos = x.stavke.reduce((z, s) => z + (Number(s.iznos) || 0), 0);
    const pdv_iznos = x.pdv ? Math.round(iznos * 0.2) : 0;
    return {
      naslov: x.naslov.trim(), valuta: x.valuta, napomene: x.napomene.trim(),
      stavke: x.stavke.filter(upisana).map((s, i) => ({ ...s, br: i + 1, valuta: x.valuta })),
      iznos, obracunaj_pdv: x.pdv, pdv_procenat: 20, pdv_iznos, ukupno_sa_pdv: iznos + pdv_iznos
    };
  };
  const promeni = (deo: Partial<typeof o>) => {
    oRef.current = { ...oRef.current, ...deo };
    setO(oRef.current);
    onIzmena(zaCuvanje(oRef.current));
  };
  const zbir = zaCuvanje(o);

  const izmeni = (id: string, deo: Partial<StavkaSpecifikacije>) => promeni({
    stavke: oRef.current.stavke.map(s => {
      if (s.id !== id) return s;
      const n = { ...s, ...deo };
      if ('kolicina' in deo || 'jed_cena' in deo) n.iznos = Math.round(citajBroj(n.kolicina) * citajBroj(n.jed_cena));
      return n;
    })
  });
  const dodaj = (nove: Partial<StavkaSpecifikacije>[]) => promeni({ stavke: [...oRef.current.stavke.filter(upisana), ...nove.map(s => stavka({ ...s, id: undefined }))] });
  // Prva stvar koja nedostaje, sa uputstvom šta uraditi
  const [greska, setGreska] = useState<{ gde: string; tekst: string } | null>(null);
  const poljaNaziva = useRef<Record<string, TextInput | null>>({});
  const upozori = (gde: string, tekst: string) => { setGreska({ gde, tekst }); poljaNaziva.current[gde]?.focus(); };
  const novaPrazna = () => {
    const bez = oRef.current.stavke.find(s => !s.opis.trim());
    if (bez) return upozori(bez.id, 'Prvo ovde upišite naziv materijala ili rada, pa dodajte sledeću stavku.');
    setGreska(null);
    dodaj([{}]);
    const id = oRef.current.stavke[oRef.current.stavke.length - 1].id;
    setTimeout(() => poljaNaziva.current[id]?.focus(), 50);
  };

  const [zakljucano, setZakljucano] = useState(false);
  const diktiraj = async () => {
    if (slusa) { await VoiceService.zaustavi(); return; }
    const ima = await StorageService.imaPretplatu();
    if (!smeSnimanje('posao', ima, await StorageService.getProbe(), podesavanja().brojProba, beleska.uuid_lokalni)) return setZakljucano(true);
    setCujeSe(false);
    setSlusa(true);
    setCuje('');
    await VoiceService.diktiraj({
      onPocetak: () => setCujeSe(true),
      onPromena: s => { if (s.tekucaStavka) setCuje(s.tekucaStavka); },
      onStavka: t => {
        if (trosiProbu('posao', ima)) StorageService.iskoristiProbu(beleska.uuid_lokalni); // jedan posao troši najviše jednu
        const prepoznate = parsirajTekst(t, 'posao').stavke;
        // Ako cena ili količina nisu prepoznate, izgovoreno se upisuje kako jeste
        dodaj(prepoznate?.length ? prepoznate : [{ opis: t.charAt(0).toUpperCase() + t.slice(1) }]);
        setCuje('');
      },
      onGreska: (_k, poruka) => { setSlusa(false); setCuje(''); Alert.alert('Mikrofon', poruka); },
      onKraj: () => { setSlusa(false); setCuje(''); }
    });
  };
  useEffect(() => () => VoiceService.prekini(), []);

  const [pretplata, setPretplata] = useState<boolean | null>(null);
  const [ponuda, setPonuda] = useState(false);
  useEffect(() => { StorageService.imaPretplatu().then(ima => setPretplata(ima && !!korisnik)); }, [korisnik]);

  const pdf = async () => {
    if (!(korisnik && (await StorageService.imaPretplatu()))) return setPonuda(true);
    const { naslov, stavke } = oRef.current;
    if (!naslov.trim()) return upozori('naslov', 'Upišite naziv posla. On stoji na vrhu predračuna.');
    if (!stavke.some(upisana)) return upozori(stavke[0]?.id || 'stavke', 'Upišite bar jedan materijal ili rad, pa napravite predračun.');
    const bezNaziva = stavke.find(s => upisana(s) && !s.opis.trim());
    if (bezNaziva) return upozori(bezNaziva.id, 'Ova stavka ima cenu, ali nema naziv. Upišite naziv.');
    const bezCene = stavke.find(s => s.opis.trim() && !citajBroj(s.jed_cena));
    if (bezCene && !(await potvrdi('Stavka nema cenu', `„${bezCene.opis.trim()}“ nema upisanu cenu. Napraviti predračun bez nje?`, 'Napravi'))) return;
    setGreska(null);
    setPraviPdf(true);
    try {
      await VoiceService.zaustavi(); // poslednje izgovorene reči ulaze u dokument
      await PdfService.generisiIDeliPdf({ ...beleska, ...zaCuvanje(oRef.current) }, korisnik);
    } catch (e: any) {
      Alert.alert('PDF nije napravljen', e?.message || 'Pokušajte ponovo.');
    } finally {
      setPraviPdf(false);
    }
  };

  const malo = (s: Stavka, naziv: string, natpis: string, primer: string, polje: 'kolicina' | 'jed_mere' | 'jed_cena', flex: number) => (
    <View style={{ flex, minWidth: 0, gap: 4 }}>
      <Text style={st.nazivPolja}>{natpis}</Text>
      <TextInput
        style={st.malo} value={polje === 'jed_cena' && !s.jed_cena ? '' : String(s[polje] ?? '')} onChangeText={t => izmeni(s.id, { [polje]: t } as any)}
        keyboardType={polje === 'jed_mere' ? 'default' : 'decimal-pad'} accessibilityLabel={`${naziv}: ${s.opis}`} selectTextOnFocus
        placeholder={primer} placeholderTextColor={B.nagovestaj}
      />
    </View>
  );

  return (
    <View style={{ gap: 22 }}>
      <Polje naziv="Naziv posla" greska={greska?.gde === 'naslov' ? greska.tekst : undefined} unosRef={r => { poljaNaziva.current.naslov = r; }} value={o.naslov} onChangeText={naslov => { if (greska) setGreska(null); promeni({ naslov }); }} placeholder="Na primer: Kupatilo, Petrović" />

      <View style={{ gap: 10 }}>
        <Text style={st.podnaslov} accessibilityRole="header">Materijal i radovi</Text>
        <Text style={st.pomoc}>Za svaki materijal ili rad upišite naziv, količinu, meru i cenu. Iznos se računa sam.</Text>
        {greska?.gde === 'stavke' && <Text style={st.greska} accessibilityLiveRegion="polite">{greska.tekst}</Text>}
        {o.stavke.map((s, i) => (
          <View key={s.id} style={st.stavka}>
            <View style={[st.red, { justifyContent: 'space-between' }]}>
              <Text style={[st.nazivPolja, { flex: 1 }]}>{o.stavke.length > 1 ? `${i + 1}. ` : ''}Naziv materijala ili rada</Text>
              <DugmeIkona ikona="zatvori" naziv={`Ukloni: ${s.opis || 'prazna stavka'}`} boja={B.prigusen} onPress={() => promeni({ stavke: oRef.current.stavke.filter(x => x.id !== s.id) })} />
            </View>
            <TextInput
              ref={r => { poljaNaziva.current[s.id] = r; }}
              style={[st.opis, greska?.gde === s.id && { borderColor: B.opasno }]} value={s.opis} onChangeText={opis => { if (greska) setGreska(null); izmeni(s.id, { opis }); }}
              placeholder="Na primer: lepak za pločice" multiline scrollEnabled={false} placeholderTextColor={B.nagovestaj} accessibilityLabel="Naziv materijala ili rada"
            />
            {greska?.gde === s.id && <Text style={st.greska} accessibilityLiveRegion="polite">{greska.tekst}</Text>}
            <View style={st.brojevi}>
              {malo(s, 'Količina', 'Količina', '1', 'kolicina', 3)}
              {malo(s, 'Mera', 'Mera', 'kom, m²', 'jed_mere', 3)}
              {malo(s, 'Cena', `Cena za 1 ${s.jed_mere || 'kom'}`, `u ${o.valuta}`, 'jed_cena', 4)}
            </View>
            <View style={st.zbirRed}><Text style={st.pomoc}>Iznos</Text><Text style={st.iznos}>{cifra(Number(s.iznos) || 0)} {o.valuta}</Text></View>
          </View>
        ))}
        {slusa && <Text style={st.cuje} accessibilityLiveRegion="polite">{cuje || (cujeSe ? 'Slušam. Recite na primer: lepak 1200 kg po 95 dinara.' : 'Sačekajte, uključujem mikrofon...')}</Text>}
        <View style={st.dugmad}>
          <Dugme tekst="Dodaj stavku" vrsta="sporedno" onPress={novaPrazna} style={{ flexGrow: 1 }} />
          <Dugme tekst={slusa ? 'Zaustavi' : 'Diktiraj stavke'} onPress={diktiraj} style={{ flexGrow: 1, ...(slusa ? { backgroundColor: B.snimanje } : {}) }} />
        </View>
        <Text style={st.pomoc}>Često korišćeno, dodirnite da dodate</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.katalog} contentContainerStyle={st.katalogRed} keyboardShouldPersistTaps="handled">
          {KATALOG.map(k => <Cip key={k.opis} tekst={k.opis} onPress={() => dodaj([{ ...k, kolicina: 1, iznos: k.jed_cena }])} />)}
        </ScrollView>
      </View>

      <View style={st.zbir}>
        <View style={st.zbirRed}><Text style={st.zbirTekst}>Bez PDV-a</Text><Text style={st.zbirTekst}>{cifra(zbir.iznos!)} {o.valuta}</Text></View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: o.pdv }} onPress={() => promeni({ pdv: !o.pdv })} style={[st.zbirRed, { minHeight: 44 }]}>
          <View style={st.red}>
            <View style={[st.kucica, o.pdv && st.kucicaIma]}>{o.pdv && <Ikona naziv="kvaka" velicina={16} boja={B.naAkcentu} />}</View>
            <Text style={st.zbirTekst}>PDV 20%</Text>
          </View>
          <Text style={st.zbirTekst}>{cifra(zbir.pdv_iznos!)} {o.valuta}</Text>
        </Pressable>
        <View style={st.zbirRed}><Text style={st.ukupno}>Ukupno</Text><Text style={st.ukupno}>{cifra(zbir.ukupno_sa_pdv!)} {o.valuta}</Text></View>
      </View>

      <Polje naziv="Napomene za klijenta" value={o.napomene} onChangeText={napomene => promeni({ napomene })} multiline />
      <Dugme tekst={praviPdf ? 'Pravi se PDF...' : 'Napravi predračun u PDF-u'} onemoguceno={praviPdf} onPress={pdf} />
      {pretplata === false && <Text style={st.uzPretplatu}>Predračun u PDF-u je deo pretplate.</Text>}
      {zakljucano && <PanelPretplate {...snimanjeZakljucano(podesavanja().brojProba)} onVise={onPretplata} onZatvori={() => setZakljucano(false)} />}
      {ponuda && (
        <PanelPretplate
          naslov="Predračun u PDF-u je deo pretplate"
          tekst="Klijentu šaljete uredan predračun sa stavkama, PDV-om i ukupnim iznosom. Posao je već sačuvan, a kao tekst ga delite besplatno."
          onVise={onPretplata} onZatvori={() => setPonuda(false)}
        />
      )}
    </View>
  );
}

const st = stilovi(() => ({
  podnaslov: { fontSize: 18, fontWeight: '700', color: B.tekst },
  stavka: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 14, padding: 12, gap: 8 },
  red: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  opis: { width: '100%', minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 10, backgroundColor: B.podloga, paddingHorizontal: 12, fontSize: 17, fontWeight: '600', color: B.tekst, paddingVertical: 11, ...Platform.select({ web: { fieldSizing: 'content', resize: 'none' } as any, default: {} }) },
  brojevi: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  pomoc: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  greska: { fontSize: 15, lineHeight: 21, color: B.opasno },
  uzPretplatu: { fontSize: 14, color: B.prigusen, textAlign: 'center', marginTop: -12 },
  nazivPolja: { fontSize: 14, fontWeight: '600', color: B.tekst },
  malo: { width: '100%', height: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 10, backgroundColor: B.podloga, paddingHorizontal: 10, fontSize: 16, color: B.tekst },
  iznos: { fontSize: 17, fontWeight: '700', color: B.tekst, textAlign: 'right' },
  cuje: { fontSize: 18, lineHeight: 26, color: B.tekst },
  dugmad: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  katalog: { flexGrow: 0, marginHorizontal: -16 },
  katalogRed: { gap: 8, paddingHorizontal: 16, paddingVertical: 4 },
  zbir: { borderTopWidth: 1, borderTopColor: B.linija, paddingTop: 14, gap: 6 },
  zbirRed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  zbirTekst: { fontSize: 16, color: B.prigusen },
  ukupno: { fontSize: 22, fontWeight: '700', color: B.tekst },
  kucica: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: B.prigusen, alignItems: 'center', justifyContent: 'center' },
  kucicaIma: { backgroundColor: B.akcenat, borderColor: B.akcenat }
}));
