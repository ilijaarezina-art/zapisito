import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PrevlacivaLista from '../components/PrevlacivaLista';
import { usePodesavanja } from '../services/podesavanja';
import { postaviPodsetnik } from '../services/podsetnici';
import { opisPodsetnika } from '../services/podsetnikLogika';
import { prazna } from '../services/sabloni';
import { novaStavka, sveOznake, tekstIzStavki, tipBeleske, uArhivi } from '../services/pregled';
import { LokalniPodsetnik, MetaBeleske, StavkaSpecifikacije, StorageService } from '../services/storage';
import { Cip, DugmeIkona, DugmeSaNazivom } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import { PanelAkcija, PanelBoja, PanelOznaka } from '../ui/Panel';
import PanelPodsetnik from '../ui/PanelPodsetnik';
import { akcijeDeljenja } from '../ui/akcijeBeleske';
import { B, boja, SIRINA_TEKSTA, stilovi } from '../ui/tema';

interface Props {
  /** null = nova, prazna beleška. */
  uuid: string | null;
  onNazad: () => void;
  onDopuni: (uuid: string) => void;
}

const CESTE_NAMIRNICE: [string, string][] = [
  ['Hleb', '1 kom'], ['Mleko', '1 l'], ['Jaja', '10 kom'], ['Kafa', '200 gr'], ['Šećer', '1 kg'], ['Ulje', '1 l'],
  ['Jabuke', '2 kg'], ['Banane', '1 kg'], ['Krompir', '3 kg'], ['Sir', '500 gr'], ['Meso', '1 kg'], ['Kisela voda', '1 paket']
];

type Stavka = StavkaSpecifikacije & { id: string };
const saId = (s: StavkaSpecifikacije): Stavka => ({ ...s, id: s.id || novaStavka().id! });

export default function BeleskaScreen({ uuid, onNazad, onDopuni }: Props) {
  const ivice = useSafeAreaInsets();
  const [ucitano, setUcitano] = useState(false);
  const [naslov, setNaslov] = useState('');
  const [stavke, setStavke] = useState<Stavka[]>([]);
  const [meta, setMeta] = useState<MetaBeleske>({});
  const [arhivirana, setArhivirana] = useState(false);
  const [nabavka, setNabavka] = useState(false);
  const [kreirana, setKreirana] = useState('');
  const [oznake, setOznake] = useState<string[]>([]);
  const [panel, setPanel] = useState<'boja' | 'oznake' | 'podeli' | 'jos' | 'podsetnik' | null>(null);
  const [prevlaci, setPrevlaci] = useState(false);
  const [zavrseneOtvorene, setZavrseneOtvorene] = useState(true);
  const [fokus, setFokus] = useState<string | null>(null);

  const uuidRef = useRef(uuid);
  const stanje = useRef({ naslov, stavke });
  const izmenjeno = useRef(false);
  const tajmer = useRef<any>(null);
  const polja = useRef<Record<string, TextInput | null>>({});

  useEffect(() => {
    (async () => {
      setOznake(sveOznake(await StorageService.getSviPodsetnici()));
      const b = uuid ? await StorageService.getPodsetnik(uuid) : null;
      if (uuid && !b) return onNazad();
      const pocetne = (b?.stavke?.length ? b.stavke : [novaStavka()]).map(saId);
      stanje.current = { naslov: b?.naslov || '', stavke: pocetne };
      setNaslov(stanje.current.naslov);
      setStavke(pocetne);
      setNabavka(!!b && tipBeleske(b) === 'nabavka');
      setMeta(b?.meta || {});
      setArhivirana(b ? uArhivi(b) : false);
      setKreirana(b?.kreirano_na_uredjaju || '');
      if (!b) setFokus(pocetne[0].id);
      setUcitano(true);
    })();
  }, []);

  /** Beleška se upisuje sama; nova tek kad u njoj nešto postoji. */
  const upisi = useCallback(async (): Promise<string | null> => {
    clearTimeout(tajmer.current);
    if (!izmenjeno.current) return uuidRef.current;
    izmenjeno.current = false;
    const { naslov: n, stavke: s } = stanje.current;
    if (!uuidRef.current) {
      if (!n.trim() && !s.some(x => x.opis.trim())) return null;
      uuidRef.current = (await StorageService.napraviBelesku('')).uuid_lokalni;
    }
    const pune = s.filter(x => x.opis.trim());
    await StorageService.azurirajPodsetnik(uuidRef.current, { naslov: n.trim(), stavke: pune, sirovi_tekst: tekstIzStavki(pune) });
    return uuidRef.current;
  }, []);

  // Upisi idu jedan za drugim, da nova beleška ne bi nastala dvaput
  const lanac = useRef<Promise<any>>(Promise.resolve());
  const sacuvaj = useCallback(() => (lanac.current = lanac.current.then(upisi, upisi)) as Promise<string | null>, [upisi]);

  const promeni = (izmena: Partial<{ naslov: string; stavke: Stavka[] }>) => {
    stanje.current = { ...stanje.current, ...izmena };
    if (izmena.naslov !== undefined) setNaslov(izmena.naslov);
    if (izmena.stavke) setStavke(izmena.stavke);
    izmenjeno.current = true;
    clearTimeout(tajmer.current);
    tajmer.current = setTimeout(sacuvaj, 400);
  };

  useEffect(() => {
    const zatvori = uuid ? StorageService.otvori(uuid) : () => {};
    const a = AppState.addEventListener('change', s => { if (s !== 'active') sacuvaj(); });
    return () => { a.remove(); sacuvaj().finally(zatvori); };
  }, [sacuvaj]);

  const nazad = useCallback(async () => {
    const id = await sacuvaj();
    // Beleška iz koje je sve obrisano ne ostaje kao prazna kartica
    const b = id ? await StorageService.getPodsetnik(id) : null;
    if (b && prazna(b)) await StorageService.obrisiPodsetnik(b.uuid_lokalni);
    onNazad();
  }, [sacuvaj, onNazad]);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { nazad(); return true; });
    return () => h.remove();
  }, [nazad]);

  useEffect(() => {
    if (!fokus) return;
    const t = setTimeout(() => { polja.current[fokus]?.focus(); setFokus(null); }, 30);
    return () => clearTimeout(t);
  }, [fokus, stavke]);

  /** Upisuje belešku i vraća njenu oznaku, i kad je beleška još prazna. */
  const osiguraj = async (): Promise<string> => {
    izmenjeno.current = true;
    return (await sacuvaj()) || (uuidRef.current = (await StorageService.napraviBelesku('')).uuid_lokalni);
  };
  const promeniMetu = async (m: Partial<MetaBeleske>) => {
    setMeta(x => ({ ...x, ...m }));
    if (m.arhivirana !== undefined) setArhivirana(m.arhivirana);
    const id = await osiguraj();
    await StorageService.azurirajMetu(id, m);
  };

  const izmeniOpis = (id: string, opis: string) => {
    const l = stanje.current.stavke;
    const i = l.findIndex(s => s.id === id);
    if (i < 0) return;
    // Enter ili nalepljen tekst u više redova pravi nove stavke
    const [prvi, ...ostali] = opis.split(/\r?\n/);
    const nove = ostali.map(o => saId(novaStavka(o)));
    promeni({ stavke: [...l.slice(0, i), { ...l[i], opis: prvi }, ...nove, ...l.slice(i + 1)] });
    if (nove.length) setFokus(nove[nove.length - 1].id);
  };
  const obrisi = (id: string, nazadNaPrethodnu = false) => {
    const l = stanje.current.stavke;
    const otvorene = zavrseneNaKraj ? l.filter(s => !s.kupljeno) : l;
    const pre = otvorene[otvorene.findIndex(s => s.id === id) - 1];
    if (nazadNaPrethodnu && !pre) return;
    promeni({ stavke: l.filter(s => s.id !== id) });
    if (nazadNaPrethodnu) setFokus(pre.id);
  };
  const stikliraj = (id: string) => promeni({ stavke: stanje.current.stavke.map(s => (s.id === id ? { ...s, kupljeno: !s.kupljeno } : s)) });
  const dodaj = () => {
    const nova = saId(novaStavka());
    promeni({ stavke: [...stanje.current.stavke, nova] });
    setFokus(nova.id);
  };
  const dopuni = async () => onDopuni(await osiguraj());

  const kucice = nabavka || !!meta.kucice;
  const { zavrseneNaKraj } = usePodesavanja();
  const otvorene = kucice && zavrseneNaKraj ? stavke.filter(s => !s.kupljeno) : stavke;
  const zavrsene = kucice && zavrseneNaKraj ? stavke.filter(s => s.kupljeno) : [];
  const c = boja(meta.boja);
  const podsetnik = opisPodsetnika({ meta } as LokalniPodsetnik);

  const deljenje = akcijeDeljenja(nabavka ? 'nabavka' : 'beleska', async () => { const id = await sacuvaj(); return id ? StorageService.getPodsetnik(id) : null; });

  const red = (s: Stavka) => (
    <View style={st.stavka}>
      {kucice && (
        <Pressable
          accessibilityRole="checkbox" accessibilityState={{ checked: !!s.kupljeno }} accessibilityLabel={s.opis || 'Prazna stavka'}
          onPress={() => stikliraj(s.id)} style={st.kucicaDodir}
        >
          <View style={[st.kucica, s.kupljeno && st.kucicaIma]}>{s.kupljeno && <Ikona naziv="kvaka" velicina={16} boja={B.naAkcentu} />}</View>
        </Pressable>
      )}
      <TextInput
        ref={r => { polja.current[s.id] = r; }}
        style={[st.stavkaUnos, s.kupljeno && kucice && st.precrtano]}
        value={s.opis} onChangeText={t => izmeniOpis(s.id, t)} multiline scrollEnabled={false}
        onKeyPress={e => { if (e.nativeEvent.key === 'Backspace' && !s.opis) obrisi(s.id, true); }}
        placeholder="Stavka" placeholderTextColor={B.prigusen} accessibilityLabel="Tekst stavke"
      />
      {nabavka && (
        <TextInput
          style={st.kolicina} value={String(s.kolicina ?? '')} accessibilityLabel={`Količina: ${s.opis}`}
          placeholder="Količina" placeholderTextColor={B.nagovestaj}
          onChangeText={kolicina => promeni({ stavke: stanje.current.stavke.map(x => (x.id === s.id ? { ...x, kolicina } : x)) })}
        />
      )}
      <DugmeIkona ikona="zatvori" naziv={`Ukloni: ${s.opis || 'prazna stavka'}`} boja={B.prigusen} onPress={() => obrisi(s.id)} />
    </View>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top, backgroundColor: c.podloga }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={nazad} />
        <View style={{ flex: 1 }} />
        <DugmeIkona ikona="zvono" naziv="Podsetnik" aktivno={!!meta.podsetnik} onPress={() => setPanel('podsetnik')} />
        <DugmeIkona ikona="zakaci" naziv={meta.zakacena ? 'Otkači sa vrha' : 'Zakači na vrh'} aktivno={!!meta.zakacena} onPress={() => promeniMetu({ zakacena: !meta.zakacena })} />
        <DugmeIkona ikona="arhiva" naziv={arhivirana ? 'Vrati iz arhive' : 'Arhiviraj'} aktivno={arhivirana} onPress={async () => { await promeniMetu({ arhivirana: !arhivirana }); if (!arhivirana) onNazad(); }} />
        <DugmeIkona ikona="jos" naziv="Još opcija" onPress={() => setPanel('jos')} />
      </View>

      {!ucitano ? <ActivityIndicator color={B.akcenat} style={{ flex: 1 }} /> : (
        <ScrollView style={{ flex: 1 }} scrollEnabled={!prevlaci} contentContainerStyle={st.sadrzaj} keyboardShouldPersistTaps="handled">
          <TextInput
            style={st.naslov} value={naslov} onChangeText={t => promeni({ naslov: t.replace(/\n/g, ' ') })} multiline scrollEnabled={false}
            placeholder="Naslov" placeholderTextColor={B.nagovestaj} accessibilityLabel="Naslov"
          />
          <PrevlacivaLista
            stavke={otvorene} kljuc={s => s.id} naziv={s => s.opis} red={red} onPrevlaci={setPrevlaci}
            onRedosled={nove => promeni({ stavke: [...nove, ...zavrsene] })}
          />
          <Pressable accessibilityRole="button" onPress={dodaj} style={({ pressed }) => [st.dodaj, pressed && { opacity: 0.6 }]}>
            <Ikona naziv="plus" boja={B.prigusen} velicina={20} />
            <Text style={st.dodajTekst}>Dodaj stavku</Text>
          </Pressable>

          {nabavka && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.ceste} contentContainerStyle={st.cesteRed} keyboardShouldPersistTaps="handled">
              {CESTE_NAMIRNICE.filter(([o]) => !stavke.some(s => s.opis.toLowerCase() === o.toLowerCase())).map(([o, kolicina]) => (
                <Cip key={o} tekst={o} onPress={() => promeni({ stavke: [...stanje.current.stavke.filter(s => s.opis.trim()), { ...saId(novaStavka(o)), kolicina }] })} />
              ))}
            </ScrollView>
          )}

          {zavrsene.length > 0 && (
            <View style={[st.zavrsene, { borderTopColor: c.linija }]}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: zavrseneOtvorene }} onPress={() => setZavrseneOtvorene(x => !x)} style={st.zavrseneNaslov}>
                <Text style={st.dodajTekst}>Završeno: {zavrsene.length}</Text>
                <Text style={st.link}>{zavrseneOtvorene ? 'Sakrij' : 'Prikaži'}</Text>
              </Pressable>
              {zavrseneOtvorene && zavrsene.map(s => <View key={s.id} style={{ paddingLeft: 36 }}>{red(s)}</View>)}
            </View>
          )}

          {!!podsetnik && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Podsetnik: ${podsetnik.tekst}`} hitSlop={8} onPress={() => setPanel('podsetnik')} style={[st.oznaka, st.podsetnik]}>
              <Ikona naziv="zvono" velicina={16} boja={B.prigusen} />
              <Text style={[st.oznakaTekst, podsetnik.prosao && { textDecorationLine: 'line-through' }]}>{podsetnik.tekst}</Text>
            </Pressable>
          )}
          {!!meta.oznake?.length && (
            <View style={st.oznake}>
              {meta.oznake.map(o => (
                <Pressable key={o} accessibilityRole="button" accessibilityLabel={`Oznaka ${o}`} hitSlop={8} onPress={() => setPanel('oznake')} style={st.oznaka}>
                  <Text style={st.oznakaTekst}>{o}</Text>
                </Pressable>
              ))}
            </View>
          )}
          {!!kreirana && <Text style={st.datum}>{new Date(kreirana).toLocaleString('sr-Latn-RS', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</Text>}
        </ScrollView>
      )}

      <View style={[st.dno, { paddingBottom: 10 + ivice.bottom, borderTopColor: c.linija }]}>
        <View style={st.dnoRed}>
          <View style={{ flexDirection: 'row' }}>
            <DugmeSaNazivom ikona="boja" naziv="Boja" onPress={() => setPanel('boja')} />
            <DugmeSaNazivom ikona="oznaka" naziv="Oznake" onPress={() => setPanel('oznake')} />
            <DugmeSaNazivom ikona="podeli" naziv="Podeli" onPress={() => setPanel('podeli')} />
          </View>
          <Pressable accessibilityRole="button" onPress={dopuni} style={({ pressed }) => [st.dopuni, pressed && { opacity: 0.8 }]}>
            <Ikona naziv="mikrofon" boja={B.naAkcentu} />
            <Text style={st.dopuniTekst}>Dopuni glasom</Text>
          </Pressable>
        </View>
      </View>

      {panel === 'podsetnik' && (
        <PanelPodsetnik
          podsetnik={meta.podsetnik} onZatvori={() => setPanel(null)}
          onSacuvaj={async p => { setMeta(x => ({ ...x, podsetnik: p })); await postaviPodsetnik(await osiguraj(), p); }}
        />
      )}
      {panel === 'boja' && <PanelBoja izabrana={meta.boja} onIzaberi={k => promeniMetu({ boja: k })} onZatvori={() => setPanel(null)} />}
      {panel === 'oznake' && <PanelOznaka sve={oznake} izabrane={meta.oznake || []} onPromena={o => promeniMetu({ oznake: o })} onZatvori={() => setPanel(null)} />}
      {panel === 'podeli' && <PanelAkcija naslov="Podeli ili sačuvaj" akcije={deljenje} onZatvori={() => setPanel(null)} />}
      {panel === 'jos' && (
        <PanelAkcija
          naslov={naslov || 'Beleška'} onZatvori={() => setPanel(null)}
          akcije={[
            ...(nabavka ? [] : [{ naziv: kucice ? 'Sakrij kućice' : 'Prikaži kućice', ikona: 'kvaka' as const, onPress: () => promeniMetu({ kucice: !kucice }) }]),
            ...deljenje,
            ...(zavrsene.length ? [{ naziv: 'Skini sve kvačice', ikona: 'vrati' as const, onPress: () => promeni({ stavke: stanje.current.stavke.map(s => ({ ...s, kupljeno: false })) }) }] : []),
            { naziv: 'Premesti u korpu', ikona: 'korpa', opasno: true, onPress: async () => { await promeniMetu({ obrisana: new Date().toISOString() }); onNazad(); } }
          ]}
        />
      )}
    </KeyboardAvoidingView>
  );
}

// Polje raste sa tekstom; na webu to radi field-sizing
const bezOkvira = Platform.select({ web: { outlineStyle: 'none', fieldSizing: 'content', resize: 'none' } as any, default: {} });

const st = stilovi(() => ({
  ekran: { flex: 1 },
  vrh: { flexDirection: 'row', alignItems: 'center', padding: 8, gap: 2 },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 8, paddingBottom: 32 },
  naslov: { fontSize: 26, lineHeight: 33, fontWeight: '700', color: B.tekst, paddingHorizontal: 12, paddingVertical: 8, marginBottom: 6, ...bezOkvira },
  stavka: { flexDirection: 'row', alignItems: 'flex-start' },
  kucicaDodir: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  kucica: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: B.prigusen, alignItems: 'center', justifyContent: 'center' },
  kucicaIma: { backgroundColor: B.akcenat, borderColor: B.akcenat },
  stavkaUnos: { flex: 1, minWidth: 0, minHeight: 44, fontSize: 17, lineHeight: 24, color: B.tekst, paddingVertical: 10, paddingHorizontal: 4, ...bezOkvira },
  kolicina: { width: 84, height: 44, fontSize: 15, color: B.prigusen, textAlign: 'right', paddingHorizontal: 4 },
  ceste: { flexGrow: 0, marginHorizontal: -8 },
  cesteRed: { gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  precrtano: { textDecorationLine: 'line-through', color: B.prigusen },
  dodaj: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingLeft: 8 },
  dodajTekst: { fontSize: 16, color: B.prigusen },
  zavrsene: { borderTopWidth: 1, marginTop: 8, paddingTop: 4 },
  zavrseneNaslov: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 44, paddingHorizontal: 12 },
  link: { fontSize: 15, fontWeight: '600', color: B.akcenat },
  oznake: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 12, marginTop: 20 },
  oznaka: { backgroundColor: B.oznaka, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 },
  podsetnik: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginLeft: 12, marginTop: 20, minHeight: 36 },
  oznakaTekst: { fontSize: 14, fontWeight: '600', color: B.prigusen },
  datum: { fontSize: 13, color: B.prigusen, paddingHorizontal: 12, marginTop: 16 },
  dno: { borderTopWidth: 1, paddingTop: 10, paddingHorizontal: 12 },
  dnoRed: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'center', width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center' },
  dopuni: { flexGrow: 1, maxWidth: 360, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, borderRadius: 26, paddingHorizontal: 22, backgroundColor: B.akcenat },
  dopuniTekst: { fontSize: 16, fontWeight: '700', color: B.naAkcentu }
}));
