import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, BackHandler, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import KarticaBeleske from '../components/KarticaBeleske';
import { promeniPodesavanja, usePodesavanja } from '../services/podesavanja';
import { postaviPodsetnik, uskladiPodsetnike } from '../services/podsetnici';
import { neplaceni } from '../services/dokumenti';
import { danasnje, sledeci } from '../services/podsetnikLogika';
import { kategorija, Osnova, poKategorijama, prazna } from '../services/sabloni';
import { DANA_U_KORPI, izdvoji, poredjaj, Prikaz, sveOznake, tipBeleske, uArhivi, uKolone, uKorpi, zaTrajnoBrisanje } from '../services/pregled';
import { LicencaCache, KorisnikCache, LokalniPodsetnik, StorageService, TipBeleske } from '../services/storage';
import { ponudaPretplate } from '../services/pretplata';
import { SyncService } from '../services/sync';
import { Danas, PanelNaplate } from '../ui/Danas';
import { kljucBoje } from '../ui/izgled';
import { Cip, Dugme, DugmeIkona } from '../ui/Dugmad';
import Ikona from '../ui/Ikona';
import { Akcija, PanelAkcija, PanelBoja, PanelOznaka } from '../ui/Panel';
import PanelPodsetnik from '../ui/PanelPodsetnik';
import PanelSablona from '../ui/PanelSablona';
import { akcijeDeljenja } from '../ui/akcijeBeleske';
import { smeProbu, uzProbu } from '../ui/probe';
import Verzija from '../ui/Verzija';
import { B, pauzaRecima, potvrdi, stilovi } from '../ui/tema';

interface Props {
  korisnik: KorisnikCache | null;
  /** Ekran je vidljiv (nije prekriven beleškom). */
  aktivan: boolean;
  onNova: () => void;
  onBeleska: (uuid: string, tip: TipBeleske) => void;
  onNalog: () => void;
  onPodesavanja: () => void;
  onPrijava: () => void;
  onAdmin: () => void;
  onKlijenti: () => void;
  onZarada: () => void;
  onFirma: () => void;
  onPridruzi: () => void;
}

/** Koliko beležaka kategorija prikazuje pre dugmeta „Prikaži sve“. */
const NAJVISE_U_KATEGORIJI = 4;
const NASLOVI: Record<Prikaz, string> = { beleske: 'Beleške', arhiva: 'Arhiva', korpa: 'Korpa' };

export default function PocetnaScreen(p: Props) {
  const { width } = useWindowDimensions();
  const ivice = useSafeAreaInsets();
  const [beleske, setBeleske] = useState<LokalniPodsetnik[] | null>(null);
  const [prikaz, setPrikaz] = useState<Prikaz>('beleske');
  const [pretraga, setPretraga] = useState('');
  const [prosirene, setProsirene] = useState<string[]>([]); // kategorije prikazane u celini
  const [oznaka, setOznaka] = useState<string | null>(null);
  const [samoPodsetnici, setSamoPodsetnici] = useState(false);
  const [panel, setPanel] = useState<{ vrsta: 'meni' | 'nova' | 'akcije' | 'boja' | 'oznake' | 'podsetnik' | 'naplata'; uuid?: string } | null>(null);
  const [ponisti, setPonisti] = useState<{ tekst: string; vrati: () => Promise<void> } | null>(null);
  const [potrebnaPrijava, setPotrebnaPrijava] = useState(false);

  // undefined dok se ne učita, da ponuda ne bljesne onome ko ima pretplatu
  const [licenca, setLicenca] = useState<LicencaCache | null | undefined>(undefined);

  const ucitaj = useCallback(async () => {
    setLicenca(await StorageService.getLicenca());
    setBeleske(await StorageService.getSviPodsetnici());
    uskladiPodsetnike();
  }, []);
  const sinhronizuj = useCallback(async () => {
    const r = await SyncService.izvrsiSinhronizaciju();
    setPotrebnaPrijava(!!r.potrebnaPrijava);
    if (r.uspeh) await ucitaj();
    if (r.kopija) Alert.alert('Sačuvane su obe verzije', 'Ista beleška je menjana na dva uređaja. Druga verzija je pored nje, sa oznakom „druga verzija“ u naslovu.');
  }, [ucitaj]);

  // Korpa se prazni sama, posle 30 dana
  useEffect(() => {
    (async () => {
      const sve = await StorageService.getSviPodsetnici();
      // Uz staru korpu odlaze i beleške otvorene iz šablona u koje ništa nije upisano.
      // Tek napravljena ostaje: možda je upravo otvorena iz vidžeta ili čeka povratak sa prijave.
      const stara = (b: LokalniPodsetnik) => !(Date.now() - Date.parse(b.kreirano_na_uredjaju) < 10 * 60000);
      const zaBrisanje = new Set([...zaTrajnoBrisanje(sve), ...sve.filter(b => prazna(b) && stara(b)).map(b => b.uuid_lokalni)]);
      for (const u of zaBrisanje) await StorageService.obrisiPodsetnik(u);
      ucitaj();
    })();
  }, [ucitaj]);

  useEffect(() => {
    if (!p.aktivan) return;
    ucitaj().then(sinhronizuj);
    // Posle dugmeta "nazad" u pregledaču beleška se upisuje tek dok se zatvara
    const jos = setTimeout(ucitaj, 600);
    const t = setInterval(sinhronizuj, 30000);
    const a = AppState.addEventListener('change', s => { if (s === 'active') sinhronizuj(); });
    return () => { clearTimeout(jos); clearInterval(t); a.remove(); };
  }, [p.aktivan, ucitaj, sinhronizuj]);

  const sveBeleske = () => { setOznaka(null); setSamoPodsetnici(false); };

  // Dugme "nazad": prvo pretraga, pa arhiva, tek onda izlaz iz aplikacije
  useEffect(() => {
    if (!p.aktivan) return;
    const h = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pretraga) setPretraga('');
      else if (oznaka || samoPodsetnici) sveBeleske();
      else if (prikaz !== 'beleske') setPrikaz('beleske');
      else return false;
      return true;
    });
    return () => h.remove();
  }, [p.aktivan, pretraga, oznaka, samoPodsetnici, prikaz]);

  const tajmer = useRef<any>(null);
  const ponudiPonistavanje = (tekst: string, vrati: () => Promise<void>) => {
    clearTimeout(tajmer.current);
    setPonisti({ tekst, vrati });
    tajmer.current = setTimeout(() => setPonisti(null), 6000);
  };
  useEffect(() => () => clearTimeout(tajmer.current), []);

  const { redosled, raspored, grupisanje, skupljene, ponudaSklonjena, probe: pravila, danas } = usePodesavanja();
  const sve = useMemo(() => poredjaj((beleske || []).filter(b => !b.meta?.sablon), redosled), [beleske, redosled]);
  const sabloni = useMemo(() => (beleske || []).filter(b => b.meta?.sablon), [beleske]);
  const { zakacene, ostale } = useMemo(() => {
    const r = izdvoji(sve, { prikaz, pretraga, oznaka, podsetnik: samoPodsetnici });
    if (!samoPodsetnici) return r;
    // Najbliži podsetnik je prvi, a prošli su na kraju
    const sada = new Date();
    const vreme = (b: LokalniPodsetnik) => sledeci(b, sada)?.getTime() ?? Infinity;
    return { zakacene: [], ostale: [...r.zakacene, ...r.ostale].sort((a, b) => { const x = vreme(a), y = vreme(b); return x === y ? 0 : x < y ? -1 : 1; }) };
  }, [sve, prikaz, pretraga, oznaka, samoPodsetnici]);
  const imaPodsetnika = useMemo(() => izdvoji(sve, { prikaz, podsetnik: true }), [sve, prikaz]);
  const prikaziPodsetnike = imaPodsetnika.zakacene.length + imaPodsetnika.ostale.length > 0;
  const oznake = useMemo(() => sveOznake(sve), [beleske]);
  // Oznaka po kojoj se filtrira možda više ne postoji
  useEffect(() => { if (oznaka && !oznake.includes(oznaka)) setOznaka(null); }, [oznake, oznaka]);
  useEffect(() => { if (samoPodsetnici && beleske && !prikaziPodsetnike) setSamoPodsetnici(false); }, [prikaziPodsetnike, samoPodsetnici]);

  // Vreme teče i dok je ekran otvoren: termin prođe, a posle ponoći je novi dan
  const [sada, setSada] = useState(() => new Date());
  useEffect(() => {
    if (!p.aktivan) return;
    const osvezi = () => setSada(new Date());
    osvezi();
    const t = setInterval(osvezi, 60000);
    const a = AppState.addEventListener('change', s => { if (s === 'active') osvezi(); });
    return () => { clearInterval(t); a.remove(); };
  }, [p.aktivan, beleske]);
  const { danasStavke, naplata } = useMemo(() => {
    const r = izdvoji(sve, { prikaz: 'beleske' });
    const l = [...r.zakacene, ...r.ostale];
    return { danasStavke: danasnje(l, sada), naplata: neplaceni(l) };
  }, [sve, sada]);

  const izabrana = panel?.uuid ? sve.find(b => b.uuid_lokalni === panel.uuid) : undefined;
  const [visinaDna, setVisinaDna] = useState(31 + ivice.bottom); // dugmad stoje iznad reda sa verzijom
  const zatvoriPanel = () => setPanel(null);
  const napravi = async (o: Osnova) => { const b = await StorageService.napraviOd(o); p.onBeleska(b.uuid_lokalni, tipBeleske(b)); };
  const izSablona = (o: Osnova, moj?: boolean) => (moj ? uzProbu('sabloni', () => napravi(o)) : napravi(o));

  const izmeni = async (b: LokalniPodsetnik, m: Parameters<typeof StorageService.azurirajMetu>[1]) => {
    await StorageService.azurirajMetu(b.uuid_lokalni, m);
    await ucitaj();
    sinhronizuj();
  };
  const uKorpu = async (b: LokalniPodsetnik) => {
    await izmeni(b, { obrisana: new Date().toISOString() });
    ponudiPonistavanje('Beleška je u korpi.', () => izmeni(b, { obrisana: null }));
  };
  const arhiviraj = async (b: LokalniPodsetnik, u: boolean) => {
    const zakacena = b.meta?.zakacena;
    await izmeni(b, { arhivirana: u, zakacena: u ? false : zakacena });
    ponudiPonistavanje(u ? 'Beleška je u arhivi.' : 'Beleška je vraćena iz arhive.', () => izmeni(b, { arhivirana: !u, zakacena }));
  };
  const naplati = async (b: LokalniPodsetnik, da: boolean) => {
    if (da && naplata.poslovi.length === 1) setPanel(null);
    const pre = b.meta?.naplaceno ?? null;
    await izmeni(b, { naplaceno: da ? new Date().toISOString() : null });
    ponudiPonistavanje(da ? 'Posao je naplaćen.' : 'Posao čeka naplatu.', () => izmeni(b, { naplaceno: pre }));
  };
  const obrisiZauvek = async (za: LokalniPodsetnik[], naslov: string) => {
    if (!(await potvrdi(naslov, za.some(b => b.deljeno?.uloga === 'vlasnik' && b.deljeno.clanova) ? 'Zajednička lista nestaje i svima sa kojima je delite. Ovo ne može da se vrati.' : za.some(b => b.deljeno?.uloga === 'clan') ? 'Sa zajedničke liste izlazite, a ostalima ona ostaje. Ovo ne može da se vrati.' : 'Ovo ne može da se vrati.', 'Obriši'))) return;
    for (const b of za) await StorageService.obrisiPodsetnik(b.uuid_lokalni);
    await ucitaj();
    sinhronizuj();
  };

  const akcijeZa = (b: LokalniPodsetnik): Akcija[] => {
    if (uKorpi(b)) {
      return [
        { naziv: 'Vrati belešku', ikona: 'vrati', onPress: () => izmeni(b, { obrisana: null }) },
        { naziv: 'Obriši zauvek', ikona: 'korpa', opasno: true, onPress: () => obrisiZauvek([b], 'Obrisati belešku zauvek?') }
      ];
    }
    const arhivirana = uArhivi(b);
    return [
      ...(arhivirana ? [] : [{
        naziv: b.meta?.zakacena ? 'Otkači sa vrha' : 'Zakači na vrh', ikona: 'zakaci' as const,
        onPress: () => izmeni(b, { zakacena: !b.meta?.zakacena })
      }]),
      ...(tipBeleske(b) === 'posao' && !arhivirana ? [{
        naziv: b.meta?.naplaceno ? 'Vrati u „Za naplatu“' : 'Označi kao naplaćeno', ikona: 'kvaka' as const,
        onPress: () => { naplati(b, !b.meta?.naplaceno); }
      }] : []),
      { naziv: 'Podsetnik', proba: 'podsetnici', ikona: 'zvono', onPress: async () => (b.meta?.podsetnik || (await smeProbu('podsetnici', b.uuid_lokalni))) && setPanel({ vrsta: 'podsetnik', uuid: b.uuid_lokalni }) },
      { naziv: 'Boja', ikona: 'boja', onPress: () => setPanel({ vrsta: 'boja', uuid: b.uuid_lokalni }) },
      { naziv: 'Oznake', ikona: 'oznaka', onPress: () => setPanel({ vrsta: 'oznake', uuid: b.uuid_lokalni }) },
      ...akcijeDeljenja(tipBeleske(b), async () => b).map(a => (a.ikona === 'sablon' ? { ...a, onPress: async () => { await a.onPress(); ucitaj(); } } : a)),
      { naziv: arhivirana ? 'Vrati iz arhive' : 'Arhiviraj', ikona: 'arhiva', onPress: () => arhiviraj(b, !arhivirana) },
      { naziv: 'Premesti u korpu', ikona: 'korpa', opasno: true, onPress: () => uKorpu(b) }
    ];
  };

  const otvori = useCallback((b: LokalniPodsetnik) => {
    if (uKorpi(b)) setPanel({ vrsta: 'akcije', uuid: b.uuid_lokalni });
    else p.onBeleska(b.uuid_lokalni, tipBeleske(b));
  }, [p.onBeleska]);
  const meni = useCallback((b: LokalniPodsetnik) => setPanel({ vrsta: 'akcije', uuid: b.uuid_lokalni }), []);

  const idiNa = (x: Prikaz) => { setPrikaz(x); sveBeleske(); setPretraga(''); };

  const sirina = Math.min(width, 1200) - 24;
  const brojKolona = raspored === 'lista' ? 1 : Math.max(width < 320 ? 1 : 2, Math.floor(sirina / 260));
  const mreza = (lista: LokalniPodsetnik[], kolona = brojKolona) => (
    <View style={[st.mreza, raspored === 'lista' && st.lista]}>
      {uKolone(lista, kolona).map((red, i) => (
        <View key={i} style={st.kolona}>
          {red.map(b => <KarticaBeleske key={b.uuid_lokalni} beleska={b} onOtvori={otvori} onMeni={meni} />)}
        </View>
      ))}
    </View>
  );

  const poGrupama = grupisanje === 'kategorije' && prikaz !== 'korpa' && !samoPodsetnici;
  const sakrivene = skupljene.split(',').filter(Boolean);
  const najvise = Math.max(NAJVISE_U_KATEGORIJI, brojKolona * 2);
  const kategorije = (lista: LokalniPodsetnik[]) => poKategorijama(lista).map(k => {
    // U pretrazi i filteru se vidi sve što je nađeno
    const sveVidi = !!(pretraga.trim() || oznaka);
    const skupljena = !sveVidi && sakrivene.includes(k.vrsta);
    const duga = !sveVidi && k.beleske.length > najvise;
    const skraceno = duga && !prosirene.includes(k.vrsta);
    const naslov = (
      <>
        <Text style={st.kategorijaNaslov}>{k.naziv}</Text>
        <Text style={st.kategorijaBroj}>{k.beleske.length}</Text>
      </>
    );
    return (
      <View key={k.vrsta} style={st.kategorija}>
        {sveVidi ? <View style={st.kategorijaVrh} accessibilityRole="header">{naslov}</View> : (
          <Pressable
            accessibilityRole="button" accessibilityLabel={`${k.naziv}, ${k.beleske.length}. ${skupljena ? 'Prikaži' : 'Sakrij'}`} accessibilityState={{ expanded: !skupljena }}
            onPress={() => promeniPodesavanja({ skupljene: (skupljena ? sakrivene.filter(x => x !== k.vrsta) : [...sakrivene, k.vrsta]).join(',') })}
            style={({ pressed }) => [st.kategorijaVrh, pressed && { opacity: 0.6 }]}
          >
            {naslov}
            <Text style={st.kategorijaDugme}>{skupljena ? 'Prikaži' : 'Sakrij'}</Text>
          </Pressable>
        )}
        {!skupljena && mreza(skraceno ? k.beleske.slice(0, najvise) : k.beleske, brojKolona === 2 && k.beleske.length === 1 ? 1 : brojKolona)}
        {!skupljena && duga && <Dugme tekst={skraceno ? `${k.naziv}: prikaži sve (${k.beleske.length})` : `${k.naziv}: prikaži manje`} vrsta="sporedno" onPress={() => setProsirene(l => (skraceno ? [...l, k.vrsta] : l.filter(x => x !== k.vrsta)))} style={{ marginTop: 10 }} />}
      </View>
    );
  });

  const prazno = beleske && !zakacene.length && !ostale.length;
  const ponuda = licenca === undefined || prikaz !== 'beleske' || pretraga || potrebnaPrijava ? null : ponudaPretplate(
    licenca, { beleski: sve.length, poslova: sve.filter(b => tipBeleske(b) === 'posao').length }, ponudaSklonjena, new Date(), pravila
  );
  const filtrirano = !!(pretraga.trim() || oznaka || samoPodsetnici);

  return (
    <View style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <View style={st.pretraga}>
          <DugmeIkona ikona={prikaz === 'beleske' ? 'meni' : 'nazad'} naziv={prikaz === 'beleske' ? 'Meni' : 'Nazad na beleške'} onPress={() => (prikaz === 'beleske' ? setPanel({ vrsta: 'meni' }) : idiNa('beleske'))} />
          <TextInput
            style={st.pretragaUnos} value={pretraga} onChangeText={setPretraga} returnKeyType="search"
            placeholder={prikaz === 'beleske' ? 'Pretraži beleške' : `Pretraži: ${NASLOVI[prikaz].toLowerCase()}`}
            placeholderTextColor={B.prigusen} accessibilityLabel="Pretraga"
          />
          {pretraga
            ? <DugmeIkona ikona="zatvori" naziv="Obriši pretragu" onPress={() => setPretraga('')} />
            : <DugmeIkona ikona="nalog" naziv={p.korisnik ? `Nalog: ${p.korisnik.korisnicko_ime}` : 'Nalog'} onPress={p.onNalog} />}
        </View>
      </View>

      <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 120 }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {potrebnaPrijava && (
          <View style={st.obavestenje}>
            <Text style={st.obavestenjeTekst}>Prijava je istekla. Beleške su na telefonu, ali se ne čuvaju na serveru.</Text>
            <Dugme tekst="Prijavi se" vrsta="sporedno" onPress={p.onPrijava} />
          </View>
        )}

        {prikaz !== 'korpa' && (oznake.length > 0 || prikaziPodsetnike) && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.cipovi} contentContainerStyle={st.cipoviRed} keyboardShouldPersistTaps="handled">
            <Cip tekst="Sve" aktivan={!oznaka && !samoPodsetnici} onPress={sveBeleske} />
            {prikaziPodsetnike && <Cip tekst="Podsetnici" aktivan={samoPodsetnici} onPress={() => setSamoPodsetnici(!samoPodsetnici)} />}
            {oznake.map(o => <Cip key={'o_' + o} tekst={o} aktivan={oznaka === o} onPress={() => setOznaka(oznaka === o ? null : o)} />)}
          </ScrollView>
        )}

        {prikaz !== 'beleske' && <Text style={st.naslov} accessibilityRole="header">{NASLOVI[prikaz]}</Text>}
        {prikaz === 'korpa' && !prazno && (
          <View style={st.korpaRed}>
            <Text style={st.pomoc}>Beleške se trajno brišu posle {DANA_U_KORPI} dana.</Text>
            <Dugme tekst="Isprazni korpu" vrsta="opasno" onPress={() => obrisiZauvek(sve.filter(uKorpi), 'Isprazniti korpu?')} />
          </View>
        )}

        {danas && prikaz === 'beleske' && !filtrirano && beleske && (
          <Danas stavke={danasStavke} naplata={naplata} sada={sada} onOtvori={otvori} onNaplata={() => setPanel({ vrsta: 'naplata' })} />
        )}

        {ponuda && (
          <View style={st.ponuda}>
            <Text style={st.ponudaNaslov}>{ponuda.naslov}</Text>
            <Text style={st.obavestenjeTekst}>{ponuda.tekst}</Text>
            <View style={st.ponudaDugmad}>
              <Dugme tekst="Saznaj više" onPress={p.onNalog} />
              <Dugme tekst="Ne sada" vrsta="sporedno" onPress={() => promeniPodesavanja({ ponudaSklonjena: Date.now() })} />
            </View>
          </View>
        )}

        {zakacene.length > 0 && <Text style={st.odeljak}>Zakačene</Text>}
        {zakacene.length > 0 && mreza(zakacene)}
        {zakacene.length > 0 && ostale.length > 0 && !poGrupama && <Text style={st.odeljak}>Ostale</Text>}
        {ostale.length > 0 && (poGrupama ? kategorije(ostale) : mreza(ostale))}

        {prazno && (
          <View style={st.prazno}>
            <Text style={st.praznoNaslov}>
              {filtrirano ? 'Nema takvih beležaka' : prikaz === 'beleske' ? 'Recite, a ZapišiTo piše' : prikaz === 'arhiva' ? 'Arhiva je prazna' : 'Korpa je prazna'}
            </Text>
            <Text style={st.pomoc}>
              {filtrirano ? 'Probajte drugu reč ili uklonite filter.'
                : prikaz === 'beleske' ? `Dodirnite „Novo“ i izaberite šta pravite, pa govorite ili kucajte. Svaka pauza od ${pauzaRecima()} započinje novu stavku.`
                : prikaz === 'arhiva' ? 'Ovde stoje beleške koje sklonite sa početnog ekrana.'
                : `Obrisane beleške ovde stoje ${DANA_U_KORPI} dana.`}
            </Text>
          </View>
        )}
      </ScrollView>

      <View style={[st.podnozje, { paddingBottom: 6 + ivice.bottom }]} onLayout={e => setVisinaDna(e.nativeEvent.layout.height)}>
        <Verzija />
      </View>

      {ponisti && (
        <View style={[st.ponisti, { bottom: 92 + visinaDna }]} accessibilityLiveRegion="polite">
          <Text style={st.ponistiTekst}>{ponisti.tekst}</Text>
          <Pressable accessibilityRole="button" style={st.ponistiDugme} onPress={() => { ponisti.vrati(); setPonisti(null); }}>
            <Text style={st.ponistiDugmeTekst}>Poništi</Text>
          </Pressable>
        </View>
      )}

      {prikaz === 'beleske' && (
        <View style={[st.dno, { bottom: 12 + visinaDna }]} pointerEvents="box-none">
          <Pressable accessibilityRole="button" onPress={() => setPanel({ vrsta: 'nova' })} style={({ pressed }) => [st.novoDugme, pressed && { opacity: 0.85 }]}>
            <Ikona naziv="plus" boja={B.naAkcentu} velicina={26} />
            <Text style={st.novoTekst}>Novo</Text>
          </Pressable>
        </View>
      )}


      {panel?.vrsta === 'meni' && (
        <PanelAkcija
          naslov="ZapišiTo" onZatvori={zatvoriPanel}
          akcije={[
            { naziv: 'Klijenti', opis: 'Poslovi, termini i dugovanja', ikona: 'ljudi', onPress: p.onKlijenti },
            { naziv: 'Zarada', opis: 'Naplaćeno i na čekanju, po mesecima', ikona: 'grafikon', onPress: p.onZarada },
            { naziv: 'Podaci firme', opis: 'Logo i zaglavlje predračuna', ikona: 'radnja', onPress: p.onFirma },
            { naziv: 'Arhiva', ikona: 'arhiva', onPress: () => idiNa('arhiva') },
            { naziv: 'Korpa', ikona: 'korpa', onPress: () => idiNa('korpa') },
            { naziv: 'Nalog i pretplata', ikona: 'nalog', onPress: p.onNalog },
            { naziv: 'Podešavanja', ikona: 'podesavanja', onPress: p.onPodesavanja },
            ...(p.korisnik?.role_id === 1 ? [{ naziv: 'Administracija', ikona: 'nalog' as const, onPress: p.onAdmin }] : [])
          ]}
        />
      )}
      {panel?.vrsta === 'nova' && (
        <PanelSablona
          moji={sabloni} onZatvori={zatvoriPanel} onPrazna={p.onNova}
          onIzaberi={izSablona}
          onObrisi={s => obrisiZauvek([s], 'Obrisati šablon?')}
          onPridruzi={p.onPridruzi}
        />
      )}
      {panel?.vrsta === 'podsetnik' && izabrana && (
        <PanelPodsetnik
          podsetnik={izabrana.meta?.podsetnik} termin={tipBeleske(izabrana) === 'zakazano' && izabrana.rok_datum ? new Date(izabrana.rok_datum) : null}
          onSacuvaj={async x => {
            const upisi = async () => { await postaviPodsetnik(izabrana.uuid_lokalni, x); await ucitaj(); sinhronizuj(); };
            await (x ? uzProbu('podsetnici', upisi, izabrana.uuid_lokalni) : upisi());
          }} onZatvori={zatvoriPanel}
        />
      )}
      {panel?.vrsta === 'naplata' && naplata.poslovi.length > 0 && (
        <PanelNaplate poslovi={naplata.poslovi} onOtvori={otvori} onNaplaceno={b => naplati(b, true)} onZarada={p.onZarada} onZatvori={zatvoriPanel} />
      )}
      {panel?.vrsta === 'akcije' && izabrana && (
        <PanelAkcija naslov={izabrana.naslov || izabrana.stavke?.[0]?.opis || 'Beleška'} akcije={akcijeZa(izabrana)} onZatvori={zatvoriPanel} />
      )}
      {panel?.vrsta === 'boja' && izabrana && (
        <PanelBoja izabrana={kljucBoje(izabrana.meta?.boja, kategorija(izabrana))} onIzaberi={k => izmeni(izabrana, { boja: k })} onZatvori={zatvoriPanel} />
      )}
      {panel?.vrsta === 'oznake' && izabrana && (
        <PanelOznaka sve={oznake} izabrane={izabrana.meta?.oznake || []} onPromena={o => izmeni(izabrana, { oznake: o })} onZatvori={zatvoriPanel} />
      )}
    </View>
  );
}

const senka = Platform.select({ web: { boxShadow: '0 4px 14px rgba(20,33,28,0.22)' } as any, default: { elevation: 6 } });

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8, alignItems: 'center' },
  pretraga: { width: '100%', maxWidth: 720, flexDirection: 'row', alignItems: 'center', height: 52, borderRadius: 26, paddingHorizontal: 4, backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija },
  pretragaUnos: { flex: 1, minWidth: 0, height: 48, fontSize: 16, color: B.tekst, paddingHorizontal: 4 },
  sadrzaj: { width: '100%', maxWidth: 1200, alignSelf: 'center', paddingHorizontal: 12 },
  cipovi: { flexGrow: 0, marginHorizontal: -12 },
  cipoviRed: { gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  naslov: { fontSize: 24, fontWeight: '700', color: B.tekst, marginTop: 8, marginBottom: 10 },
  odeljak: { fontSize: 14, fontWeight: '600', color: B.prigusen, marginTop: 14, marginBottom: 8, marginLeft: 4 },
  kategorija: { width: '100%', marginBottom: 14 },
  kategorijaVrh: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 48, paddingHorizontal: 4 },
  kategorijaNaslov: { fontSize: 19, fontWeight: '700', color: B.tekst },
  kategorijaBroj: { fontSize: 15, fontWeight: '600', color: B.prigusen, flex: 1 },
  kategorijaDugme: { fontSize: 15, fontWeight: '600', color: B.akcenat },
  pomoc: { fontSize: 15, lineHeight: 22, color: B.prigusen, flexShrink: 1 },
  korpaRed: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 },
  mreza: { flexDirection: 'row', gap: 10, marginTop: 4 },
  lista: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  kolona: { flex: 1, minWidth: 0, gap: 10 },
  prazno: { paddingTop: 72, paddingHorizontal: 20, maxWidth: 420, alignSelf: 'center', gap: 8 },
  praznoNaslov: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: B.tekst },
  obavestenje: { backgroundColor: B.upozorenje, borderRadius: 14, padding: 14, gap: 10, marginTop: 4 },
  ponuda: { backgroundColor: B.akcenatSvetli, borderRadius: 14, padding: 14, gap: 8, marginTop: 4, marginBottom: 10, width: '100%', maxWidth: 720, alignSelf: 'center' },
  ponudaNaslov: { fontSize: 17, lineHeight: 23, fontWeight: '700', color: B.tekst },
  ponudaDugmad: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  obavestenjeTekst: { fontSize: 15, lineHeight: 21, color: B.tekst },
  podnozje: { paddingTop: 6, paddingHorizontal: 12, backgroundColor: B.podloga, borderTopWidth: 1, borderTopColor: B.linija },
  dno: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  novoDugme: { height: 64, minWidth: 200, borderRadius: 32, paddingHorizontal: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: B.akcenat, ...senka },
  novoTekst: { color: B.naAkcentu, fontSize: 19, fontWeight: '700' },
  ponisti: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', backgroundColor: B.traka, borderRadius: 12, paddingLeft: 16 },
  ponistiTekst: { color: '#FFFFFF', fontSize: 15 },
  ponistiDugme: { minHeight: 48, paddingHorizontal: 16, justifyContent: 'center' },
  ponistiDugmeTekst: { color: '#7FE0B8', fontSize: 15, fontWeight: '700' }
}));
