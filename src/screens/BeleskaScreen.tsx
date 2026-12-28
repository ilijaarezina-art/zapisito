import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PrevlacivaLista from '../components/PrevlacivaLista';
import { podesavanja, usePodesavanja, Vrsta } from '../services/podesavanja';
import { postaviPodsetnik } from '../services/podsetnici';
import { opisPodsetnika, prepoznajPodsetnik, Podsetnik } from '../services/podsetnikLogika';
import type { Proba } from '../services/pretplata';
import { bezPraznihRedova, jeZapisnik, POLJA_ZAPISNIKA, poljeZapisnika, prazna, upisiPolje } from '../services/sabloni';
import { slika, spoji } from '../services/spajanje';
import { SyncService } from '../services/sync';
import { VoiceService } from '../services/voiceService';
import { novaStavka, sveOznake, tekstIzStavki, tipBeleske, uArhivi } from '../services/pregled';
import { Deljeno, LokalniPodsetnik, MetaBeleske, StavkaSpecifikacije, stavkeNabavke, StorageService } from '../services/storage';
import { Cip, DugmeIkona, DugmeSaNazivom } from '../ui/Dugmad';
import { DugmeGovora, useGovor } from '../ui/Govor';
import Fotografije from '../ui/Fotografije';
import Ikona from '../ui/Ikona';
import { opisDeljenja, PanelZajednicke } from '../ui/Zajednicka';
import { PanelAkcija, PanelBoja, PanelOznaka } from '../ui/Panel';
import PanelPodsetnik from '../ui/PanelPodsetnik';
import { useTraka } from '../ui/Traka';
import { akcijeDeljenja, potvrdiKorpu } from '../ui/akcijeBeleske';
import { potrosi, smeProbu, useProbe, uzProbu } from '../ui/probe';
import { kljucBoje } from '../ui/izgled';
import { B, boja, pauzaRecima, SIRINA_TEKSTA, stilovi } from '../ui/tema';

interface Props {
  /** null = nova, prazna beleška. */
  uuid: string | null;
  /** Mikrofon se uključuje čim se beleška otvori. */
  snimaj?: boolean;
  onNazad: () => void;
}

const CESTE_NAMIRNICE: [string, string][] = [
  ['Hleb', '1 kom'], ['Mleko', '1 l'], ['Jaja', '10 kom'], ['Kafa', '200 gr'], ['Šećer', '1 kg'], ['Ulje', '1 l'],
  ['Jabuke', '2 kg'], ['Banane', '1 kg'], ['Krompir', '3 kg'], ['Sir', '500 gr'], ['Meso', '1 kg'], ['Kisela voda', '1 paket']
];

type Stavka = StavkaSpecifikacije & { id: string };
/** Izgovoren tekst u redove: bez praznih, sa velikim početnim slovom. */
const uredi = (t: string) => t.split('\n').map(r => r.trim()).filter(Boolean).map(r => r.charAt(0).toUpperCase() + r.slice(1));
const saId = (s: StavkaSpecifikacije): Stavka => ({ ...s, id: s.id || novaStavka().id! });

export default function BeleskaScreen({ uuid, snimaj, onNazad }: Props) {
  const ivice = useSafeAreaInsets();
  const [ucitano, setUcitano] = useState(false);
  const [naslov, setNaslov] = useState('');
  const [stavke, setStavke] = useState<Stavka[]>([]);
  const [meta, setMeta] = useState<MetaBeleske>({});
  const [arhivirana, setArhivirana] = useState(false);
  const [nabavka, setNabavka] = useState(false);
  const [kreirana, setKreirana] = useState('');
  const [oznake, setOznake] = useState<string[]>([]);
  const [panel, setPanel] = useState<'boja' | 'oznake' | 'podeli' | 'jos' | 'podsetnik' | 'zajednicka' | null>(null);
  const [deljeno, setDeljeno] = useState<Deljeno | null>(null);
  const [prevlaci, setPrevlaci] = useState(false);
  const [zavrseneOtvorene, setZavrseneOtvorene] = useState(true);
  const [fokus, setFokus] = useState<string | null>(null);

  const uuidRef = useRef(uuid);
  const stanje = useRef({ naslov, stavke });
  const izmenjeno = useRef(false);
  const tajmer = useRef<any>(null);
  const { traka, pokazi, skloni } = useTraka();
  const { slusa, zavrsava, stanje: stanjeGovora, kreni, stani } = useGovor();
  const metaRef = useRef(meta);
  metaRef.current = meta;
  const zive = useRef<string[]>([]); // stavke koje se upravo diktiraju
  const skrol = useRef<ScrollView>(null);
  const vidljivo = useRef({ od: 0, visina: 0 });
  /** Dok se diktira u polje zapisnika, stranica prati red koji se upisuje. */
  const pratiDno = (dno: number) => {
    const { od, visina } = vidljivo.current;
    if (visina && dno > od + visina) skrol.current?.scrollTo({ y: dno - visina + 16, animated: true });
  };
  const [izabrano, setIzabrano] = useState<string | null>(null);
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
      setDeljeno(b?.deljeno || null);
      setArhivirana(b ? uArhivi(b) : false);
      setKreirana(b?.kreirano_na_uredjaju || '');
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
    const pune = s.filter(x => x.opis.trim()).map(x => ({ ...x, opis: bezPraznihRedova(x.opis) }));
    await StorageService.azurirajPodsetnik(uuidRef.current, { naslov: n.trim(), stavke: pune, sirovi_tekst: tekstIzStavki(pune) });
    return uuidRef.current;
  }, []);

  // Upisi idu jedan za drugim, da nova beleška ne bi nastala dvaput
  const lanac = useRef<Promise<any>>(Promise.resolve());
  const upisuje = useRef(0);
  const sacuvaj = useCallback(() => {
    upisuje.current++;
    return (lanac.current = lanac.current.then(upisi, upisi).finally(() => { upisuje.current--; })) as Promise<string | null>;
  }, [upisi]);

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

  // ---------------- Zajednička lista: tuđe izmene stižu dok je otvorena ----------------
  const slusaRef = useRef<string | null>(null);
  slusaRef.current = slusa;
  const prevlaciRef = useRef(prevlaci);
  prevlaciRef.current = prevlaci;
  const zajednicka = !!deljeno;
  useEffect(() => {
    const id = uuidRef.current;
    if (!zajednicka || !id) return;
    let ziv = true, pita = false;
    let zapamceno: LokalniPodsetnik | null = null; // ono što je na ekranu bilo u času kad je počeo upis
    const prekini = StorageService.uzivo(id, {
      sacuvaj,
      slobodan: () => {
        if (izmenjeno.current || upisuje.current || slusaRef.current || zive.current.length || prevlaciRef.current) return false;
        zapamceno = saEkrana();
        return true;
      },
      postavi: b => {
        if (!ziv) return;
        if (!b) {
          ziv = false;
          izmenjeno.current = false;
          clearTimeout(tajmer.current);
          Alert.alert('Lista više nije zajednička', 'Osoba koja ju je delila obrisala je listu, prekinula deljenje ili vas uklonila sa nje.');
          return onNazad();
        }
        // Nešto je ukucano baš dok je upis trajao: spaja se, kao i izmene sa dva uređaja
        const novo = izmenjeno.current && zapamceno ? { ...b, ...spoji(slika(zapamceno), slika({ ...saEkrana(), meta: b.meta }), slika(b)).spojena } : b;
        const stavkeNove = (novo.stavke || []).map(saId);
        const prazne = stanje.current.stavke.filter(s => !s.opis.trim() && !stavkeNove.some(x => x.id === s.id));
        const sve = [...stavkeNove, ...prazne];
        const noviNaslov = (novo.naslov || '') === stanje.current.naslov.trim() ? stanje.current.naslov : novo.naslov || '';
        stanje.current = { naslov: noviNaslov, stavke: sve.length ? sve : [saId(novaStavka())] };
        setNaslov(noviNaslov);
        setStavke(stanje.current.stavke);
        setMeta(b.meta || {});
        setDeljeno(b.deljeno || null);
      }
    });
    const saEkrana = (): LokalniPodsetnik => ({ tip_zabelezke: nabavka ? 'nabavka' : 'beleska', meta: metaRef.current, je_zavrseno: false, naslov: stanje.current.naslov.trim(), stavke: stanje.current.stavke.filter(x => x.opis.trim()) } as LokalniPodsetnik);
    // Kratko pitanje na nekoliko sekundi, a cela sinhronizacija samo kad ima nečeg novog
    const proveri = async () => {
      if (pita || !ziv || AppState.currentState !== 'active') return;
      pita = true;
      try {
        const [b, k] = await Promise.all([StorageService.getPodsetnik(id), StorageService.getKorisnik()]);
        if (!b || !k) return;
        const novo = !b.is_synced || (await SyncService.pozovi('lista', k.token, { radnja: 'stanje', uuid_lokalni: id }).then(r => r.ok && typeof r.podaci?.verzija === 'number' && r.podaci.verzija !== b.verzija));
        if (novo && ziv) await SyncService.izvrsiSinhronizaciju();
      } finally { pita = false; }
    };
    proveri();
    const t = setInterval(proveri, 4000);
    return () => { ziv = false; clearInterval(t); prekini(); };
  }, [zajednicka, nabavka, sacuvaj]);

  const nazad = useCallback(async () => {
    await VoiceService.zaustavi(); // i poslednje izgovorene reči ulaze u belešku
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
    const pocetna = ostaleStavke.find(s => !s.opis.trim());
    if (pocetna) {
      setFokus(pocetna.id);
      return pokazi(nabavka ? 'Prvo upišite šta kupujete u praznom redu, pa dodajte sledeću stavku.' : 'Prvo upišite tekst u praznom redu, pa dodajte sledeću stavku.');
    }
    const nova = saId(novaStavka());
    promeni({ stavke: [...stanje.current.stavke, nova] });
    setFokus(nova.id);
  };
  const zakaci = () => {
    const u = !meta.zakacena;
    promeniMetu({ zakacena: u });
    pokazi(u ? 'Beleška će stajati na vrhu početnog ekrana.' : 'Beleška više nije zakačena na vrh.');
  };
  // Ostaje se u belešci: skok na početni ekran je izgledao kao da je beleška nestala
  const arhiviraj = (u: boolean) => {
    promeniMetu({ arhivirana: u });
    if (u) pokazi('Beleška je sklonjena u arhivu. Naći ćete je na početnom ekranu, u meniju, pod „Arhiva“.', 'Poništi', () => arhiviraj(false));
    else pokazi('Beleška je ponovo na početnom ekranu.');
  };

  // ---------------- Zapisnik: govor ide u izabrano polje ----------------
  const izmeniPolje = (id: string, polje: string, vrednost: string) =>
    promeni({ stavke: stanje.current.stavke.map(s => (s.id === id ? { ...s, opis: upisiPolje(polje, vrednost) } : s)) });
  /** Svaki red polja je posebna stavka. Enter otvara novu, a brisanje u praznoj je uklanja. */
  const izmeniRed = (id: string, polje: string, redovi: string[], i: number, t: string) => {
    izmeniPolje(id, polje, redovi.map((r, k) => (k === i ? t : r)).join('\n'));
    const novih = t.split('\n').length - 1;
    if (novih) setFokus(`${id}_${i + novih}`);
  };
  const ukloniRed = (id: string, polje: string, redovi: string[], i: number, nazadNaPrethodni = false) => {
    izmeniPolje(id, polje, redovi.filter((_r, k) => k !== i).join('\n'));
    if (nazadNaPrethodni) setFokus(`${id}_${Math.max(0, i - 1)}`);
  };
  const podesiPodsetnik = async (p: Podsetnik | null, poruka = '') => {
    setMeta(x => ({ ...x, podsetnik: p }));
    await postaviPodsetnik(await osiguraj(), p);
    if (poruka) pokazi(poruka);
  };
  const otvoriPodsetnik = async () => { if (metaRef.current.podsetnik || (await smeProbu('podsetnici', uuidRef.current || undefined))) setPanel('podsetnik'); };
  const probe = useProbe();
  const potrosiGovor = async (t: string) => { if (t.trim()) potrosi(kljucGovora, await osiguraj()); };
  /** „Podseti me sutra u 10“ odmah postavlja podsetnik, a već postavljen se ne dira. */
  const podsetiAkoTreba = async (tekst: string) => {
    const p = prepoznajPodsetnik(tekst, new Date(), podesavanja());
    if (!p || metaRef.current.podsetnik) return;
    await uzProbu('podsetnici', () => podesiPodsetnik(p, `Podsetnik je postavljen: ${opisPodsetnika({ meta: { podsetnik: p } } as LokalniPodsetnik)?.tekst}.`), await osiguraj());
  };
  const govori = async (id: string) => {
    if (slusa) await stani();
    if (slusa === id) return;
    const p = poljeZapisnika(stanje.current.stavke.find(s => s.id === id)?.opis || '');
    if (!p || !(await smeProbu(kljucGovora, uuidRef.current || undefined))) return;
    Keyboard.dismiss();
    skloni();
    setIzabrano(id);
    await kreni(id, {
      pocetniTekst: p.vrednost.trim() ? p.vrednost.trim() + '\n' : '',
      onPromena: s => izmeniPolje(id, p.naziv, s.tekst),
      onKraj: t => { izmeniPolje(id, p.naziv, uredi(t).join('\n')); potrosiGovor(t); podsetiAkoTreba(t); }
    }, pokazi);
  };

  // ---------------- Beleška, lista i nabavka: svaka pauza je nova stavka ----------------
  const govoriStavke = async () => {
    if (slusa) return void stani();
    if (!(await smeProbu(kljucGovora, uuidRef.current || undefined))) return;
    Keyboard.dismiss();
    skloni();
    zive.current = [];
    const upisane = () => stanje.current.stavke.filter(s => s.opis.trim() && !zive.current.includes(s.id));
    await kreni('stavke', {
      onPromena: s => {
        const redovi = s.tekst.split('\n');
        const novRed = redovi.length > zive.current.length;
        while (zive.current.length < redovi.length) zive.current.push(novaStavka().id!);
        promeni({ stavke: [...upisane(), ...redovi.map((opis, i) => ({ ...novaStavka(opis), id: zive.current[i] }))] });
        if (novRed) setTimeout(() => skrol.current?.scrollToEnd({ animated: true }), 50);
      },
      onKraj: t => {
        const nove = nabavka ? stavkeNabavke(t) : uredi(t).map(r => novaStavka(r));
        const sve = [...upisane(), ...nove.map(saId)];
        zive.current = [];
        promeni({ stavke: sve.length ? sve : [saId(novaStavka())] });
        potrosiGovor(t);
        podsetiAkoTreba(t);
      }
    }, pokazi);
  };

  const kucice = nabavka || !!meta.kucice;
  const { zavrseneNaKraj } = usePodesavanja();
  const zapisnik = !nabavka && jeZapisnik(stavke);
  const delovi = zapisnik ? stavke.filter(s => poljeZapisnika(s.opis)) : [];
  const ostaleStavke = zapisnik ? stavke.filter(s => !poljeZapisnika(s.opis)) : stavke;
  const otvorene = kucice && zavrseneNaKraj ? ostaleStavke.filter(s => !s.kupljeno) : ostaleStavke;
  const zavrsene = kucice && zavrseneNaKraj ? ostaleStavke.filter(s => s.kupljeno) : [];
  const nemaTeksta = !ostaleStavke.some(s => s.opis.trim());
  const kljucGovora: Proba = nabavka ? 'nabavka' : zapisnik ? 'zapisnik' : kucice ? 'lista' : 'beleska';
  const vrsta = nabavka ? 'Nabavka' : zapisnik ? 'Zapisnik' : kucice ? 'Lista' : 'Beleška';
  const uputstvo = zapisnik ? 'Dodirnite „Govori“ pored polja koje popunjavate, ili kucajte u njega. Sve se čuva samo.'
    : !nemaTeksta ? ''
    : nabavka ? 'Dodirnite „Govori“ i recite šta kupujete, na primer: dva hleba, mleko 1 litar. Možete i da kucate. U prodavnici dodirnite kućicu kad nešto uzmete.'
    : kucice ? 'Dodirnite „Govori“ i recite prvu stavku, napravite pauzu, pa sledeću. Možete i da kucate. Kad nešto završite, dodirnite kućicu ispred.'
    : 'Dodirnite „Govori“ i pričajte, ili kucajte. Recite i: podseti me sutra u 10.';
  useEffect(() => { if (ucitano && snimaj) govoriStavke(); }, [ucitano]);
  const c = boja(kljucBoje(meta.boja, kljucGovora as Vrsta));
  const podsetnik = opisPodsetnika({ meta } as LokalniPodsetnik);

  const procitajDeljeno = () => { StorageService.getPodsetnik(uuidRef.current!).then(b => { if (b) { setDeljeno(b.deljeno || null); setMeta(b.meta || {}); } }); };
  const deljiva = nabavka || (kucice && !zapisnik) || !!deljeno;
  const deljenje = akcijeDeljenja(nabavka ? 'nabavka' : 'beleska', async () => { const id = await sacuvaj(); return id ? StorageService.getPodsetnik(id) : null; });

  const red = (s: Stavka) => {
    const uzivo = slusa === 'stavke' && zive.current.includes(s.id);
    return (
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
        value={s.opis} onChangeText={t => izmeniOpis(s.id, t)} editable={!uzivo} multiline scrollEnabled={false}
        onKeyPress={e => { if (e.nativeEvent.key === 'Backspace' && !s.opis) obrisi(s.id, true); }}
        placeholder={uzivo ? '' : nabavka ? 'Šta kupujete' : kucice ? 'Upišite stavku' : 'Upišite tekst'} placeholderTextColor={B.nagovestaj} accessibilityLabel="Tekst stavke"
      />
      {nabavka && !uzivo && (
        <TextInput
          style={st.kolicina} value={String(s.kolicina ?? '')} accessibilityLabel={`Količina: ${s.opis}`}
          placeholder="Količina" placeholderTextColor={B.nagovestaj}
          onChangeText={kolicina => promeni({ stavke: stanje.current.stavke.map(x => (x.id === s.id ? { ...x, kolicina } : x)) })}
        />
      )}
      {!uzivo && <DugmeIkona ikona="zatvori" naziv={`Ukloni: ${s.opis || 'prazna stavka'}`} boja={B.prigusen} onPress={() => obrisi(s.id)} />}
    </View>
    );
  };

  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top, backgroundColor: c.podloga }]}>
      <View style={st.vrh}>
        <DugmeSaNazivom ikona="nazad" naziv="Nazad" onPress={nazad} />
        <View style={{ flex: 1 }} />
        <DugmeSaNazivom ikona="zvono" naziv="Podsetnik" aktivno={!!meta.podsetnik} onPress={otvoriPodsetnik} />
        <DugmeSaNazivom ikona="zakaci" naziv="Na vrh" opis={meta.zakacena ? 'Otkači sa vrha' : 'Zakači na vrh'} aktivno={!!meta.zakacena} onPress={zakaci} />
        <DugmeSaNazivom ikona="arhiva" naziv={arhivirana ? 'Vrati' : 'Arhiviraj'} opis={arhivirana ? 'Vrati iz arhive' : 'Arhiviraj'} aktivno={arhivirana} onPress={() => arhiviraj(!arhivirana)} />
        <DugmeSaNazivom ikona="jos" naziv="Još" opis="Još opcija" onPress={() => setPanel('jos')} />
      </View>

      {!ucitano ? <ActivityIndicator color={B.akcenat} style={{ flex: 1 }} /> : (
        <ScrollView
          ref={skrol} scrollEventThrottle={32}
          onLayout={e => { vidljivo.current.visina = e.nativeEvent.layout.height; }} onScroll={e => { vidljivo.current.od = e.nativeEvent.contentOffset.y; }}
          style={{ flex: 1 }} scrollEnabled={!prevlaci} contentContainerStyle={st.sadrzaj} keyboardShouldPersistTaps="handled">
          <Text style={st.vrsta} accessibilityRole="header">{vrsta}</Text>
          {!!deljeno && (
            <Pressable accessibilityRole="button" onPress={() => setPanel('zajednicka')} style={({ pressed }) => [st.deljeno, pressed && { opacity: 0.6 }]}>
              <Ikona naziv="ljudi" velicina={20} boja={B.akcenat} />
              <Text style={st.deljenoTekst}>{opisDeljenja(deljeno)}</Text>
            </Pressable>
          )}
          {!!uputstvo && <Text style={st.uputstvo}>{uputstvo}</Text>}
          <Text style={st.nazivPolja}>Naslov</Text>
          <TextInput
            style={st.naslov} value={naslov} onChangeText={t => promeni({ naslov: t.replace(/\n/g, ' ') })} multiline scrollEnabled={false}
            placeholder="Upišite naslov" placeholderTextColor={B.nagovestaj} accessibilityLabel="Naslov"
          />
          <Fotografije
            slike={meta.slike || []} uuid={uuidRef.current} oznaka={osiguraj}
            onDodaj={async nove => { await StorageService.dodajSlike(await osiguraj(), nove); setMeta(x => ({ ...x, slike: [...(x.slike || []), ...nove] })); }}
            onUkloni={async id => { await StorageService.ukloniSliku(await osiguraj(), id); setMeta(x => ({ ...x, slike: (x.slike || []).filter(s => s.id !== id) })); }}
          />
          {delovi.map(s => {
            const { naziv, vrednost } = poljeZapisnika(s.opis)!;
            const ovde = slusa === s.id;
            const redovi = vrednost.split('\n');
            return (
              <View key={s.id} style={st.deo} onLayout={e => { const { y, height } = e.nativeEvent.layout; if (ovde) pratiDno(y + height); }}>
                <View style={st.deoVrh}>
                  <Text style={st.deoNaziv}>{naziv}</Text>
                  {ovde ? <Text style={st.upisSe}>Ovde se upisuje</Text> : (
                    <Pressable
                      accessibilityRole="button" accessibilityLabel={`Govori: ${naziv}`} onPress={() => govori(s.id)}
                      style={({ pressed }) => [st.govori, pressed && { opacity: 0.6 }]}
                    >
                      <Ikona naziv="mikrofon" velicina={18} boja={B.akcenat} />
                      <Text style={st.govoriTekst}>Govori</Text>
                    </Pressable>
                  )}
                </View>
                <View style={[st.deoUnos, (ovde || izabrano === s.id) && { borderColor: B.akcenat }]}>
                  {redovi.map((r, i) => (
                    <View key={i} style={[st.deoRed, i > 0 && st.deoRedSledeci]}>
                      <TextInput
                        ref={x => { polja.current[`${s.id}_${i}`] = x; }}
                        style={st.deoTekst} value={r} editable={!ovde} multiline scrollEnabled={false}
                        onFocus={() => setIzabrano(s.id)} onChangeText={t => izmeniRed(s.id, naziv, redovi, i, t)}
                        onKeyPress={e => { if (e.nativeEvent.key === 'Backspace' && !r && redovi.length > 1) { e.preventDefault?.(); ukloniRed(s.id, naziv, redovi, i, true); } }}
                        placeholder={i > 0 ? 'Nova stavka' : ovde ? stanjeGovora : POLJA_ZAPISNIKA.find(p => p.naziv === naziv)!.primer}
                        placeholderTextColor={B.nagovestaj} accessibilityLabel={i > 0 ? `${naziv}, stavka ${i + 1}` : naziv}
                      />
                      {redovi.length > 1 && !ovde && <DugmeIkona ikona="zatvori" naziv={`Ukloni: ${r || 'prazna stavka'}`} boja={B.prigusen} onPress={() => ukloniRed(s.id, naziv, redovi, i)} />}
                    </View>
                  ))}
                </View>
                {!ovde && !!redovi[redovi.length - 1].trim() && (
                  <Pressable
                    accessibilityRole="button" accessibilityLabel={`Dodaj stavku: ${naziv}`} style={({ pressed }) => [st.dodajURed, pressed && { opacity: 0.6 }]}
                    onPress={() => { setIzabrano(s.id); izmeniRed(s.id, naziv, redovi, redovi.length - 1, redovi[redovi.length - 1] + '\n'); }}
                  >
                    <Text style={st.dodajTekst}>Dodaj stavku</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
          {nabavka ? <View style={st.kolone}><Text style={[st.nazivPolja, { flex: 1 }]}>Šta kupujete</Text><Text style={st.nazivPolja}>Količina</Text></View>
            : (!zapisnik || ostaleStavke.length > 0) && <Text style={st.nazivPolja}>{zapisnik ? 'Ostalo' : kucice ? 'Stavke' : 'Tekst'}</Text>}
          <PrevlacivaLista
            stavke={otvorene} kljuc={s => s.id} naziv={s => s.opis} red={red} onPrevlaci={setPrevlaci}
            onRedosled={nove => promeni({ stavke: [...delovi, ...nove, ...zavrsene] })}
          />
          <Pressable accessibilityRole="button" onPress={dodaj} style={({ pressed }) => [st.dodaj, pressed && { opacity: 0.6 }]}>
            <Ikona naziv="plus" boja={B.prigusen} velicina={20} />
            <Text style={st.dodajTekst}>{zapisnik ? 'Dodaj još nešto' : 'Dodaj stavku'}</Text>
          </Pressable>

          {nabavka && <Text style={st.nazivPolja}>Često kupujete, dodirnite da dodate</Text>}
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
            <Pressable accessibilityRole="button" accessibilityLabel={`Podsetnik: ${podsetnik.tekst}`} hitSlop={8} onPress={otvoriPodsetnik} style={[st.oznaka, st.podsetnik]}>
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
        {traka}
        {!!slusa && <Text style={st.slusam} accessibilityLiveRegion="polite">{stanjeGovora.startsWith('Slušam') ? `Slušam. Pauza od ${pauzaRecima()} počinje novu stavku.` : stanjeGovora}</Text>}
        {!slusa && !!probe.opis(kljucGovora, uuidRef.current) && <Text style={st.probe}>{probe.opis(kljucGovora, uuidRef.current)}</Text>}
        <View style={st.dnoRed}>
          <View style={{ flexDirection: 'row' }}>
            <DugmeSaNazivom ikona="boja" naziv="Boja" onPress={() => setPanel('boja')} />
            <DugmeSaNazivom ikona="oznaka" naziv="Oznake" onPress={() => setPanel('oznake')} />
            <DugmeSaNazivom ikona="podeli" naziv="Podeli" onPress={() => setPanel('podeli')} />
          </View>
          {(!zapisnik || !!slusa) && <DugmeGovora slusa={!!slusa} zavrsava={zavrsava} onPress={govoriStavke} />}
        </View>
      </View>

      {panel === 'podsetnik' && (
        <PanelPodsetnik
          podsetnik={meta.podsetnik} onZatvori={() => setPanel(null)}
          onSacuvaj={async p => { p ? uzProbu('podsetnici', () => podesiPodsetnik(p), await osiguraj()) : podesiPodsetnik(null); }}
        />
      )}
      {panel === 'boja' && <PanelBoja izabrana={kljucBoje(meta.boja, kljucGovora as Vrsta)} onIzaberi={k => promeniMetu({ boja: k })} onZatvori={() => setPanel(null)} />}
      {panel === 'oznake' && <PanelOznaka sve={oznake} izabrane={meta.oznake || []} onPromena={o => promeniMetu({ oznake: o })} onZatvori={() => setPanel(null)} />}
      {panel === 'podeli' && (
        <PanelAkcija
          naslov="Pošalji ili sačuvaj" onZatvori={() => setPanel(null)}
          akcije={[
            ...(deljiva ? [{ naziv: 'Zajednička lista', opis: deljeno ? 'Ko je na listi i poziv za nove' : 'Dopunjavajte je zajedno, svako sa svog telefona', proba: 'zajednicke' as const, ikona: 'ljudi' as const, onPress: async () => { await osiguraj(); setPanel('zajednicka'); } }] : []),
            ...deljenje
          ]}
        />
      )}
      {panel === 'zajednicka' && uuidRef.current && (
        <PanelZajednicke
          uuid={uuidRef.current} naslov={naslov} onNapustena={onNazad}
          onPromena={procitajDeljeno} onZatvori={() => { setPanel(null); procitajDeljeno(); }}
        />
      )}
      {panel === 'jos' && (
        <PanelAkcija
          naslov={naslov || 'Beleška'} onZatvori={() => setPanel(null)}
          akcije={[
            ...(nabavka ? [] : [{ naziv: kucice ? 'Sakrij kućice' : 'Prikaži kućice', ikona: 'kvaka' as const, onPress: () => promeniMetu({ kucice: !kucice }) }]),
            ...(zavrsene.length ? [{ naziv: 'Skini sve kvačice', ikona: 'vrati' as const, onPress: () => promeni({ stavke: stanje.current.stavke.map(s => ({ ...s, kupljeno: false })) }) }] : []),
            { naziv: 'Premesti u korpu', ikona: 'korpa', opasno: true, onPress: async () => { if (!(await potvrdiKorpu({ deljeno }))) return; await promeniMetu({ obrisana: new Date().toISOString() }); onNazad(); } }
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
  vrsta: { fontSize: 15, fontWeight: '700', color: B.akcenat, paddingHorizontal: 12, marginBottom: 8 },
  deljeno: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 12, marginBottom: 4 },
  deljenoTekst: { flexShrink: 1, fontSize: 15, lineHeight: 21, fontWeight: '600', color: B.akcenat },
  slusam: { fontSize: 15, fontWeight: '600', color: B.tekst, textAlign: 'center', paddingBottom: 8 },
  uputstvo: { fontSize: 15, lineHeight: 22, color: B.tekst, backgroundColor: B.akcenatSvetli, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, marginHorizontal: 8, marginBottom: 12 },
  nazivPolja: { fontSize: 14, fontWeight: '600', color: B.prigusen, paddingHorizontal: 12, marginTop: 4 },
  kolone: { flexDirection: 'row', paddingRight: 44 },
  deo: { gap: 6, paddingHorizontal: 8, marginBottom: 14 },
  deoVrh: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingLeft: 4 },
  deoNaziv: { flexShrink: 1, fontSize: 17, fontWeight: '700', color: B.tekst },
  govori: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: B.akcenatSvetli },
  // Ista visina kao dugme, da se polje ne pomeri kad govor počne
  upisSe: { minHeight: 44, lineHeight: 44, fontSize: 15, fontWeight: '600', color: B.akcenat },
  govoriTekst: { fontSize: 15, fontWeight: '700', color: B.akcenat },
  deoUnos: { width: '100%', minHeight: 52, borderWidth: 2, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingLeft: 12, justifyContent: 'center' },
  deoRed: { flexDirection: 'row', alignItems: 'center' },
  deoRedSledeci: { borderTopWidth: 1, borderTopColor: B.linija },
  deoTekst: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 12, fontSize: 17, lineHeight: 24, color: B.tekst, textAlignVertical: 'top', ...bezOkvira },
  dodajURed: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  stavka: { flexDirection: 'row', alignItems: 'flex-start', borderBottomWidth: 1, borderBottomColor: B.linija },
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
  probe: { fontSize: 14, lineHeight: 19, color: B.prigusen, textAlign: 'center', paddingBottom: 8 },
  dnoRed: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8, alignItems: 'center', width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center' }
}));
