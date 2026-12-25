import React, { useMemo, useRef, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { dopuniPosao, parsirajTekst } from '../services/parser';
import { podeliPdf } from '../services/datoteke';
import { htmlPredracuna, nazivFajla } from '../services/dokumenti';
import { Predracun, pozivNaBroj, proveriMb, proveriPib, sledeciBroj, VAZENJE, zauzetBroj } from '../services/firma';
import { citajBroj, novaStavka } from '../services/pregled';
import { LokalniPodsetnik, StavkaSpecifikacije, StorageService } from '../services/storage';
import { naMapi, pozovi } from '../services/veze';
import { VoiceService } from '../services/voiceService';
import { ObrazacProps, Polje, PRIMER_POSLA } from '../screens/ObrazacScreen';
import BiracVremena from '../ui/BiracVremena';
import { Cip, Dugme, DugmeIkona } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import { PredloziKlijenata } from '../ui/Klijent';
import { smeProbu, useProbe, uzProbu } from '../ui/probe';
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
  return tekst.trim() ? (parsirajTekst(tekst, 'posao').stavke || []).filter(s => s.jed_cena).map(stavka) : [];
}

const cifra = (n: number) => n.toLocaleString('sr-RS');

export default function PosaoObrazac({ beleska, korisnik, onIzmena, primac, firma, onFirma, sve, nov }: ObrazacProps) {
  const [o, setO] = useState(() => ({
    naslov: beleska.naslov || beleska.opis_zadatka || '',
    valuta: beleska.valuta || ('RSD' as const),
    pdv: beleska.obracunaj_pdv !== false && !(nov && firma.naziv && !firma.pdv),
    ime: beleska.klijent_ime || '', telefon: beleska.klijent_telefon || '', adresa: beleska.lokacija || '',
    kupac: beleska.meta?.kupac || { pib: '', mb: '' },
    rok: beleska.rok_datum || null,
    // Dok se predračun ne napravi, prazno znači: uzmi sledeći broj, današnji datum i uslove iz podataka firme
    predracun: (beleska.meta?.predracun || null) as Partial<Predracun> | null,
    napomene: beleska.napomene || NAPOMENE,
    stavke: ((x: Stavka[]) => (x.length ? x : [stavka({})]))(pocetneStavke(beleska)) // prazna stavka pokazuje šta se upisuje
  }));
  const [praviPdf, setPraviPdf] = useState(false);
  // Uvek najnovije stanje: govor stiže i dok se pravi PDF
  const oRef = useRef(o);

  const [jeFirma, setJeFirma] = useState(!!(o.kupac.pib || o.kupac.mb));
  const p = o.predracun;
  const datumIzdavanja = p?.datum || new Date().toISOString();
  const predlog = useMemo(() => sledeciBroj(sve.filter(b => b.uuid_lokalni !== beleska.uuid_lokalni), new Date(datumIzdavanja).getFullYear()), [sve, datumIzdavanja.slice(0, 4)]);

  const upisana = (s: Stavka) => !!s.opis.trim() || !!citajBroj(s.jed_cena);
  const zaCuvanje = (x: typeof o): Partial<LokalniPodsetnik> => {
    const iznos = x.stavke.reduce((z, s) => z + (Number(s.iznos) || 0), 0);
    const pdv_iznos = x.pdv ? Math.round(iznos * 0.2) : 0;
    return {
      naslov: x.naslov.trim(), valuta: x.valuta, napomene: x.napomene.trim(),
      klijent_ime: x.ime.trim(), klijent_telefon: x.telefon.trim() || null, lokacija: x.adresa.trim(),
      stavke: x.stavke.filter(upisana).map((s, i) => ({ ...s, br: i + 1, valuta: x.valuta })),
      iznos, obracunaj_pdv: x.pdv, pdv_procenat: 20, pdv_iznos, ukupno_sa_pdv: iznos + pdv_iznos
    };
  };
  const promeni = (deo: Partial<typeof o>) => {
    oRef.current = { ...oRef.current, ...deo };
    setO(oRef.current);
    onIzmena({
      ...zaCuvanje(oRef.current),
      ...('rok' in deo ? { rok_datum: oRef.current.rok } : {}),
      ...('kupac' in deo || 'predracun' in deo ? { meta: metaPosla() } : {})
    });
  };
  const metaPosla = () => {
    const { kupac, predracun: x } = oRef.current;
    return {
      kupac: kupac.pib.trim() || kupac.mb.trim() ? { pib: kupac.pib.trim(), mb: kupac.mb.trim() } : null,
      ...(x ? { predracun: { broj: (x.broj || '').trim(), datum: x.datum || '', vazi: x.vazi || firma.vazi, placanje: x.placanje ?? firma.placanje } } : {})
    };
  };
  const promeniPredracun = (deo: Partial<Predracun>) => { if (greska) setGreska(null); promeni({ predracun: { ...oRef.current.predracun, ...deo } }); };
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

  primac.current = t => {
    const imaCenu = oRef.current.stavke.some(s => citajBroj(s.jed_cena));
    const r = dopuniPosao(oRef.current.stavke.filter(upisana), t);
    // Prva cena određuje valutu posla, a mešanje valuta se ne sabira prećutno
    const druga = !!r.valuta && r.valuta !== o.valuta;
    promeni({ stavke: r.stavke.map(stavka), ...(druga && !imaCenu ? { valuta: r.valuta } : {}) });
    setGreska(druga && imaCenu ? { gde: 'stavke', tekst: `Izgovorili ste cenu u ${r.valuta === 'EUR' ? 'evrima' : 'dinarima'}, a ovaj posao je u ${r.valuta === 'EUR' ? 'dinarima' : 'evrima'}. Proverite poslednju cenu.` } : null);
  };

  const probe = useProbe();

  const pdf = async () => {
    if (!(await smeProbu('predracun', beleska.uuid_lokalni))) return;
    const { naslov, stavke } = oRef.current;
    if (!naslov.trim()) return upozori('naslov', 'Upišite naziv posla. On stoji na vrhu predračuna.');
    if (!stavke.some(upisana)) return upozori(stavke[0]?.id || 'stavke', 'Upišite bar jedan materijal ili rad, pa napravite predračun.');
    const bezNaziva = stavke.find(s => upisana(s) && !s.opis.trim());
    if (bezNaziva) return upozori(bezNaziva.id, 'Ova stavka ima cenu, ali nema naziv. Upišite naziv.');
    const bezCene = stavke.find(s => s.opis.trim() && !citajBroj(s.jed_cena));
    if (bezCene && !(await potvrdi('Stavka nema cenu', `„${bezCene.opis.trim()}“ nema upisanu cenu. Napraviti predračun bez nje?`, 'Napravi'))) return;
    if (!oRef.current.ime.trim() && !(await potvrdi('Klijent nije upisan', 'Na predračunu će mesto za kupca ostati prazno. Napraviti ga tako?', 'Napravi'))) return;
    const najnovije = await StorageService.getSviPodsetnici();
    const x = oRef.current.predracun;
    const datum = x?.datum || new Date().toISOString();
    const broj = (x?.broj || '').trim() || sledeciBroj(najnovije.filter(b => b.uuid_lokalni !== beleska.uuid_lokalni), new Date(datum).getFullYear());
    const drugi = zauzetBroj(najnovije, broj, beleska.uuid_lokalni);
    if (drugi && !(await potvrdi('Broj je već iskorišćen', `Predračun ${broj} već postoji za posao „${drugi.naslov || 'bez naziva'}“. Napraviti još jedan sa istim brojem?`, 'Napravi'))) return upozori('broj', 'Upišite drugi broj, ili obrišite ovaj da aplikacija sama uzme sledeći.');
    setGreska(null);
    setPraviPdf(true);
    try {
      await VoiceService.zaustavi(); // poslednje izgovorene reči ulaze u dokument
      // Od sada je broj njegov, i kad se PDF pravi ponovo
      promeni({ predracun: { ...oRef.current.predracun, broj, datum } });
      const posao = { ...beleska, ...zaCuvanje(oRef.current), rok_datum: oRef.current.rok, meta: { ...beleska.meta, ...metaPosla() } };
      await uzProbu('predracun', () => podeliPdf(htmlPredracuna(posao, firma, korisnik?.ime || korisnik?.korisnicko_ime || ''), nazivFajla({ ...posao, naslov: `Predračun ${pozivNaBroj(broj)} ${posao.naslov}` }, 'pdf')), beleska.uuid_lokalni);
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
      <Polje naziv="Naziv posla" greska={greska?.gde === 'naslov' ? greska.tekst : undefined} unosRef={r => { poljaNaziva.current.naslov = r; }} value={o.naslov} onChangeText={naslov => { if (greska) setGreska(null); promeni({ naslov }); }} placeholder="Na primer: Kupatilo" />

      <View style={{ gap: 12 }}>
        <Text style={st.podnaslov} accessibilityRole="header">Klijent</Text>
        <Polje naziv="Ime i prezime, ili naziv firme" value={o.ime} onChangeText={ime => promeni({ ime })} placeholder="Na primer: Jovan Petrović" />
        <PredloziKlijenata sve={sve} upit={o.ime} onIzaberi={k => {
          promeni({ ime: k.ime, telefon: k.telefon || o.telefon, adresa: k.adresa || o.adresa, ...(k.pib || k.mb ? { kupac: { pib: k.pib, mb: k.mb } } : {}) });
          if (k.pib || k.mb) setJeFirma(true);
        }} />
        <View style={st.saDugmetom}>
          <Polje naziv="Telefon" value={o.telefon} onChangeText={telefon => promeni({ telefon })} keyboardType="phone-pad" placeholder="Na primer: 064 123 4567" style={{ flex: 1 }} />
          {!!o.telefon.trim() && <Dugme tekst="Pozovi" vrsta="sporedno" onPress={() => pozovi(o.telefon)} />}
        </View>
        <View style={st.saDugmetom}>
          <Polje naziv="Adresa" value={o.adresa} onChangeText={adresa => promeni({ adresa })} placeholder="Na primer: Karađorđeva 15, Smederevo" style={{ flex: 1 }} />
          {!!o.adresa.trim() && <Dugme tekst="Na mapi" vrsta="sporedno" onPress={() => naMapi(o.adresa)} />}
        </View>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: jeFirma }} onPress={() => { setJeFirma(!jeFirma); if (jeFirma && (o.kupac.pib || o.kupac.mb)) promeni({ kupac: { pib: '', mb: '' } }); }} style={[st.red, { minHeight: 44 }]}>
          <View style={[st.kucica, jeFirma && st.kucicaIma]}>{jeFirma && <Ikona naziv="kvaka" velicina={16} boja={B.naAkcentu} />}</View>
          <Text style={st.zbirTekst}>Klijent je firma, upiši PIB</Text>
        </Pressable>
        {jeFirma && (
          <View style={st.dvaPolja}>
            <Polje naziv="PIB klijenta" value={o.kupac.pib} onChangeText={pib => promeni({ kupac: { ...o.kupac, pib } })} keyboardType="number-pad" placeholder="9 cifara" greska={o.kupac.pib.replace(/\D/g, '').length > 8 ? proveriPib(o.kupac.pib) : undefined} style={st.polaPolja} />
            <Polje naziv="Matični broj klijenta" value={o.kupac.mb} onChangeText={mb => promeni({ kupac: { ...o.kupac, mb } })} keyboardType="number-pad" placeholder="8 cifara" greska={o.kupac.mb.replace(/\D/g, '').length > 7 ? proveriMb(o.kupac.mb) : undefined} style={st.polaPolja} />
          </View>
        )}
      </View>

      <View style={{ gap: 10 }}>
        <Text style={st.podnaslov} accessibilityRole="header">Materijal i radovi</Text>
        <Text style={st.pomoc}>Dodirnite „Govori“, ili za svaki materijal i rad upišite naziv, količinu, meru i cenu. {PRIMER_POSLA} Iznos se računa sam.</Text>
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
        <View style={st.dugmad}>
          <Dugme tekst="Dodaj stavku" vrsta="sporedno" onPress={novaPrazna} style={{ flexGrow: 1 }} />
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
        {o.pdv && !!firma.naziv && !firma.pdv && <Text style={st.greska}>U podacima firme piše da niste u sistemu PDV-a. Isključite PDV na ovom poslu.</Text>}
        <View style={st.zbirRed}><Text style={st.ukupno}>Ukupno</Text><Text style={st.ukupno}>{cifra(zbir.ukupno_sa_pdv!)} {o.valuta}</Text></View>
      </View>

      <View style={{ gap: 14 }}>
        <Text style={st.podnaslov} accessibilityRole="header">Predračun</Text>
        <View style={st.stavka}>
          <Text style={st.nazivPolja}>Vaša firma u zaglavlju</Text>
          <View style={st.firma}>
            {!!firma.logo && <View style={st.okvirLogoa}><Image source={{ uri: firma.logo }} style={st.logo} resizeMode="contain" accessibilityLabel="Logo firme" /></View>}
            <Text style={[st.pomoc, { flexGrow: 1, flexShrink: 1, flexBasis: 160 }]}>{firma.naziv.trim() ? [firma.naziv, firma.mesto, firma.pib && `PIB ${firma.pib}`].filter(Boolean).join(', ') : 'Još nije upisana. Dodajte logo, adresu, PIB i tekući račun, samo jednom.'}</Text>
            <Dugme tekst={firma.naziv.trim() ? 'Izmeni' : 'Upiši podatke firme'} vrsta="sporedno" onPress={onFirma} />
          </View>
        </View>
        <View style={st.dvaPolja}>
          <Polje naziv="Broj predračuna" unosRef={r => { poljaNaziva.current.broj = r; }} greska={greska?.gde === 'broj' ? greska.tekst : undefined} value={p?.broj || ''} onChangeText={broj => promeniPredracun({ broj })} placeholder={`${predlog}, upisuje se sam`} style={st.polaPolja} />
          <BiracVremena naziv="Datum izdavanja" vrsta="date" vrednost={new Date(datumIzdavanja)} onPromena={d => promeniPredracun({ datum: d ? d.toISOString() : '' })} style={st.polaPolja} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={st.nazivPolja}>Koliko dana važi</Text>
          <View style={st.dugmad}>{VAZENJE.map(n => <Cip key={n} tekst={`${n} dana`} aktivan={(p?.vazi || firma.vazi) === n} onPress={() => promeniPredracun({ vazi: n })} />)}</View>
        </View>
        <View style={st.saDugmetom}>
          <BiracVremena naziv="Rok završetka posla, ako je dogovoren" vrsta="date" vrednost={o.rok ? new Date(o.rok) : null} onPromena={d => promeni({ rok: d ? d.toISOString() : null })} style={{ flex: 1, minWidth: 0 }} />
          {!!o.rok && <Dugme tekst="Ukloni" vrsta="sporedno" onPress={() => promeni({ rok: null })} />}
        </View>
        <Polje naziv="Kako se plaća" value={p?.placanje ?? firma.placanje} onChangeText={placanje => promeniPredracun({ placanje })} placeholder="Na primer: avans 50%, ostatak po završetku" />
      </View>

      <Polje naziv="Napomene za klijenta" value={o.napomene} onChangeText={napomene => promeni({ napomene })} multiline />
      <Dugme tekst={praviPdf ? 'Pravi se PDF...' : 'Napravi predračun u PDF-u'} onemoguceno={praviPdf} onPress={pdf} />
      {!!probe.opis('predracun', beleska.uuid_lokalni) && <Text style={st.nazivPolja}>{probe.opis('predracun', beleska.uuid_lokalni)}</Text>}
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
  nazivPolja: { fontSize: 14, fontWeight: '600', color: B.tekst },
  malo: { width: '100%', height: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 10, backgroundColor: B.podloga, paddingHorizontal: 10, fontSize: 16, color: B.tekst },
  iznos: { fontSize: 17, fontWeight: '700', color: B.tekst, textAlign: 'right' },
  saDugmetom: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  dvaPolja: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  polaPolja: { flexGrow: 1, flexBasis: 200, minWidth: 0 },
  firma: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  okvirLogoa: { backgroundColor: B.papir, borderRadius: 8, borderWidth: 1, borderColor: B.linija, padding: 6 },
  logo: { width: 96, height: 44 },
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
