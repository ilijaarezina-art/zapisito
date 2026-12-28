import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PosaoObrazac from '../components/PosaoObrazac';
import TerminObrazac from '../components/TerminObrazac';
import type { Firma } from '../services/firma';
import { podesavanja } from '../services/podesavanja';
import { postaviPodsetnik, uskladiPodsetnike } from '../services/podsetnici';
import { Podsetnik, prepoznajPodsetnik } from '../services/podsetnikLogika';
import type { Proba } from '../services/pretplata';
import { prazna } from '../services/sabloni';
import { tipBeleske } from '../services/pregled';
import { KorisnikCache, LokalniPodsetnik, StorageService } from '../services/storage';
import { VoiceService } from '../services/voiceService';
import { DugmeSaNazivom } from '../ui/Dugmad';
import Fotografije from '../ui/Fotografije';
import { DugmeGovora, useGovor } from '../ui/Govor';
import { PanelAkcija } from '../ui/Panel';
import PanelPodsetnik from '../ui/PanelPodsetnik';
import { potrosi, smeProbu, useProbe, uzProbu } from '../ui/probe';
import { useTraka } from '../ui/Traka';
import { akcijeDeljenja, potvrdiKorpu } from '../ui/akcijeBeleske';
import { B, SIRINA_TEKSTA, stilovi } from '../ui/tema';

/** Prima izgovoreno: poslednju stavku, i sve otkad je dodirnuto „Govori“. */
export type PrimacGovora = (stavka: string, sve: string) => void;

export interface ObrazacProps {
  /** Obrazac ovde ostavlja funkciju koja popunjava njegova polja. */
  primac: React.MutableRefObject<PrimacGovora | null>;
  beleska: LokalniPodsetnik;
  korisnik: KorisnikCache | null;
  /** Izmena se upisuje sama, kratko posle kucanja. */
  onIzmena: (izmena: Partial<LokalniPodsetnik>) => void;
  onPodsetnik: () => void;
  /** Podaci izdavaoca za predračun. */
  firma: Firma;
  onFirma: () => void;
  /** Sve beleške, za već upisane klijente i sledeći broj predračuna. */
  sve: LokalniPodsetnik[];
  /** Tek napravljen, još ništa nije upisano. */
  nov: boolean;
}

export const PRIMER_POSLA = 'Recite na primer: lepak 1200 kg po 95 dinara.';
export const PRIMER_TERMINA = 'Recite na primer: Jovan Petrović, 064 123 4567, sutra u 10, krečenje.';

/** Kod dužeg govora se vidi kraj, a ne početak: po njemu se zna da upis i dalje radi. */
const poslednjeReci = (t: string) => (t.length > 110 ? `... ${t.slice(t.indexOf(' ', t.length - 110) + 1)}` : t);

/** Ekran za posao i termin. Sve se čuva samo, kao i u beleškama. */
export default function ObrazacScreen({ uuid, nov = false, korisnik, onNazad, onFirma }: {
  uuid: string; /** Upravo napravljen za izabranog klijenta. */ nov?: boolean;
  korisnik: KorisnikCache | null; onNazad: () => void; onFirma: () => void;
}) {
  const ivice = useSafeAreaInsets();
  const [beleska, setBeleska] = useState<LokalniPodsetnik | null>(null);
  const [panel, setPanel] = useState<'jos' | 'podeli' | 'podsetnik' | null>(null);
  const [rok, setRok] = useState<string | null>(null);
  const [okolo, setOkolo] = useState<{ firma: Firma; sve: LokalniPodsetnik[] } | null>(null);
  const ceka = useRef<Partial<LokalniPodsetnik> | null>(null);
  const tajmer = useRef<any>(null);
  const lanac = useRef<Promise<any>>(Promise.resolve());

  const upisi = useCallback(() => {
    clearTimeout(tajmer.current);
    const izmena = ceka.current;
    ceka.current = null;
    if (izmena) lanac.current = lanac.current.then(async () => {
      const { meta, ...polja } = izmena;
      await StorageService.azurirajPodsetnik(uuid, polja);
      if (meta) await StorageService.azurirajMetu(uuid, meta); // podsetnik i naplata se menjaju posebno
      if ('rok_datum' in izmena) uskladiPodsetnike(); // podsetnik prati termin
    });
    return lanac.current;
  }, [uuid]);

  const onIzmena = useCallback((izmena: Partial<LokalniPodsetnik>) => {
    if ('rok_datum' in izmena) setRok(izmena.rok_datum || null);
    StorageService.zadrzi(uuid);
    const meta = ceka.current?.meta || izmena.meta ? { ...ceka.current?.meta, ...izmena.meta } : undefined;
    ceka.current = { ...ceka.current, ...izmena, ...(meta && { meta }) };
    clearTimeout(tajmer.current);
    tajmer.current = setTimeout(upisi, 400);
  }, [upisi]);

  useEffect(() => {
    Promise.all([StorageService.getPodsetnik(uuid), StorageService.getFirma(), StorageService.getSviPodsetnici()]).then(([b, firma, sve]) => {
      if (!b) return onNazad();
      setOkolo({ firma, sve });
      setBeleska(b);
      setRok(b.rok_datum);
    });
  }, [uuid]);
  useEffect(() => {
    const zatvori = StorageService.otvori(uuid);
    const a = AppState.addEventListener('change', s => { if (s !== 'active') upisi(); });
    return () => { a.remove(); StorageService.sacekaj(upisi().finally(zatvori)); };
  }, [upisi]);

  // ---------------- Unos glasom ----------------
  const { slusa, zavrsava, stanje, kreni, stani } = useGovor();
  const { traka, pokazi, skloni } = useTraka();
  const probe = useProbe();
  const [cuje, setCuje] = useState('');
  const [upisano, setUpisano] = useState('');
  const postaviPodsetnikOvde = async (p: Podsetnik | null) => {
    setBeleska(b => b && { ...b, meta: { ...b.meta, podsetnik: p } });
    await upisi();
    await postaviPodsetnik(uuid, p);
  };
  const otvoriPodsetnik = async () => { if (beleska?.meta?.podsetnik || (await smeProbu('podsetnici', uuid))) setPanel('podsetnik'); };
  const primac = useRef<PrimacGovora | null>(null);
  const govori = async () => {
    if (slusa) return void stani();
    const tip = tipBeleske(beleska!);
    const proba: Proba = tip;
    if (!(await smeProbu(proba, uuid))) return;
    Keyboard.dismiss();
    skloni();
    setCuje('');
    setUpisano('');
    const izgovoreno: string[] = [];
    await kreni('obrazac', {
      onPromena: s => setCuje(tip === 'posao' ? s.tekucaStavka : poslednjeReci(s.tekst.split('\n').filter(Boolean).join(', '))),
      onStavka: t => {
        potrosi(proba, uuid); // jedan unos troši najviše jednu
        izgovoreno.push(t);
        if (tip === 'posao') setUpisano(`Upisano: ${t}. Recite sledeću stavku.`);
        primac.current?.(t, izgovoreno.join(', '));
      },
      onKraj: async t => {
        setCuje('');
        const p = prepoznajPodsetnik(t, new Date(), podesavanja());
        if (!p || (await StorageService.getPodsetnik(uuid))?.meta?.podsetnik) return;
        await uzProbu('podsetnici', async () => {
          await postaviPodsetnikOvde(p);
          pokazi('Podsetnik je postavljen.');
        }, uuid);
      }
    }, pokazi);
  };

  const nazad = useCallback(async () => {
    await VoiceService.zaustavi(); // i poslednje izgovorene reči ulaze u polja
    await upisi();
    // Otvoren šablon u koji ništa nije upisano ne ostaje među beleškama
    const b = await StorageService.getPodsetnik(uuid);
    if (b && prazna(b)) await StorageService.obrisiPodsetnik(uuid);
    onNazad();
  }, [upisi, onNazad]);
  const naFirmu = async () => { await VoiceService.zaustavi(); await upisi(); onFirma(); };
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { nazad(); return true; });
    return () => h.remove();
  }, [nazad]);

  const termin = beleska && tipBeleske(beleska) === 'zakazano';
  const opisProba = beleska ? probe.opis(tipBeleske(beleska), uuid) : '';
  const deljenje = beleska ? akcijeDeljenja(tipBeleske(beleska), async () => { await upisi(); return StorageService.getPodsetnik(uuid); }) : [];
  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeSaNazivom ikona="nazad" naziv="Nazad" onPress={nazad} />
        <Text style={st.naslov} accessibilityRole="header">{beleska ? (termin ? 'Termin' : 'Posao') : ''}</Text>
        <View style={{ flex: 1 }} />
        <DugmeSaNazivom ikona="zvono" naziv="Podsetnik" aktivno={!!beleska?.meta?.podsetnik} onPress={otvoriPodsetnik} />
        <DugmeSaNazivom ikona="podeli" naziv="Podeli" onPress={() => setPanel('podeli')} />
        <DugmeSaNazivom ikona="jos" naziv="Još" opis="Još opcija" onPress={() => setPanel('jos')} />
      </View>
      {!beleska || !okolo ? <ActivityIndicator color={B.akcenat} style={{ flex: 1 }} /> : (
        <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 }]} keyboardShouldPersistTaps="handled">
          <Fotografije
            slike={beleska.meta?.slike || []} uuid={uuid} oznaka={async () => { StorageService.zadrzi(uuid); await upisi(); return uuid; }}
            onDodaj={async nove => { await StorageService.dodajSlike(uuid, nove); setBeleska(b => b && { ...b, meta: { ...b.meta, slike: [...(b.meta?.slike || []), ...nove] } }); }}
            onUkloni={async id => { await StorageService.ukloniSliku(uuid, id); setBeleska(b => b && { ...b, meta: { ...b.meta, slike: (b.meta?.slike || []).filter(s => s.id !== id) } }); }}
          />
          {termin
            ? <TerminObrazac {...okolo} nov={nov || prazna(beleska)} onFirma={naFirmu} primac={primac} beleska={beleska} korisnik={korisnik} onIzmena={onIzmena} onPodsetnik={otvoriPodsetnik} />
            : <PosaoObrazac {...okolo} nov={nov || prazna(beleska)} onFirma={naFirmu} primac={primac} beleska={beleska} korisnik={korisnik} onIzmena={onIzmena} onPodsetnik={otvoriPodsetnik} />}
        </ScrollView>
      )}
      {!!beleska && (
        <View style={[st.dno, { paddingBottom: 10 + ivice.bottom }]}>
          {traka}
          {slusa
            ? <Text style={cuje ? st.cuje : st.pomoc} accessibilityLiveRegion="polite" numberOfLines={4}>{zavrsava ? stanje : cuje || upisano || stanje}</Text>
            : !!opisProba && <Text style={st.pomoc}>{opisProba}</Text>}
          <View style={st.dnoRed}><DugmeGovora slusa={!!slusa} zavrsava={zavrsava} onPress={govori} /></View>
        </View>
      )}
      {panel === 'podsetnik' && beleska && (
        <PanelPodsetnik
          podsetnik={beleska.meta?.podsetnik} termin={termin && rok ? new Date(rok) : null} onZatvori={() => setPanel(null)}
          onSacuvaj={p => { p ? uzProbu('podsetnici', () => postaviPodsetnikOvde(p), uuid) : postaviPodsetnikOvde(null); }}
        />
      )}
      {panel === 'podeli' && beleska && <PanelAkcija naslov="Pošalji ili sačuvaj" akcije={deljenje} onZatvori={() => setPanel(null)} />}
      {panel === 'jos' && beleska && (
        <PanelAkcija
          naslov={termin ? 'Termin' : 'Posao'} onZatvori={() => setPanel(null)}
          akcije={[
            ...(termin ? [] : [{
              naziv: beleska.meta?.naplaceno ? 'Vrati u „Za naplatu“' : 'Označi kao naplaćeno', ikona: 'kvaka' as const,
              onPress: async () => {
                const naplaceno = beleska.meta?.naplaceno ? null : new Date().toISOString();
                setBeleska(b => b && { ...b, meta: { ...b.meta, naplaceno } });
                await upisi();
                await StorageService.azurirajMetu(uuid, { naplaceno });
                pokazi(naplaceno ? 'Posao je naplaćen.' : 'Posao čeka naplatu.');
              }
            }]),
            { naziv: 'Premesti u korpu', ikona: 'korpa', opasno: true, onPress: async () => { if (!(await potvrdiKorpu())) return; await upisi(); await StorageService.azurirajMetu(uuid, { obrisana: new Date().toISOString() }); onNazad(); } }
          ]}
        />
      )}
    </KeyboardAvoidingView>
  );
}

/** Polje sa nazivom iznad, zajedničko za obrasce. */
export function Polje({ naziv, greska, unosRef, style, ...p }: TextInputProps & { naziv: string; greska?: string; unosRef?: (r: TextInput | null) => void }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={st.oznaka}>{naziv}</Text>
      <TextInput
        ref={unosRef} accessibilityLabel={naziv} placeholderTextColor={B.nagovestaj} {...p}
        style={[st.unos, p.multiline && st.vise, !!greska && { borderColor: B.opasno }]}
      />
      {!!greska && <Text style={st.greska} accessibilityLiveRegion="polite">{greska}</Text>}
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8 },
  dno: { borderTopWidth: 1, borderTopColor: B.linija, backgroundColor: B.podloga, paddingTop: 10, paddingHorizontal: 12, gap: 8 },
  dnoRed: { flexDirection: 'row', justifyContent: 'center' },
  cuje: { fontSize: 18, lineHeight: 25, color: B.tekst, textAlign: 'center' },
  pomoc: { fontSize: 14, lineHeight: 20, color: B.prigusen, textAlign: 'center' },
  oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst },
  unos: { width: '100%', minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 16, color: B.tekst },
  vise: { minHeight: 110, paddingVertical: 12, lineHeight: 23, textAlignVertical: 'top' },
  greska: { fontSize: 14, color: B.opasno }
}));
