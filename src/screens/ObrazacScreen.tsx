import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, KeyboardAvoidingView, ScrollView, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PosaoObrazac from '../components/PosaoObrazac';
import TerminObrazac from '../components/TerminObrazac';
import { postaviPodsetnik, uskladiPodsetnike } from '../services/podsetnici';
import { prazna } from '../services/sabloni';
import { tipBeleske } from '../services/pregled';
import { KorisnikCache, LokalniPodsetnik, StorageService } from '../services/storage';
import { DugmeSaNazivom } from '../ui/Dugmad';
import { PanelAkcija } from '../ui/Panel';
import PanelPodsetnik from '../ui/PanelPodsetnik';
import { akcijeDeljenja, potvrdiKorpu } from '../ui/akcijeBeleske';
import { B, SIRINA_TEKSTA, stilovi } from '../ui/tema';

export interface ObrazacProps {
  beleska: LokalniPodsetnik;
  korisnik: KorisnikCache | null;
  /** Izmena se upisuje sama, kratko posle kucanja. */
  onIzmena: (izmena: Partial<LokalniPodsetnik>) => void;
  onPodsetnik: () => void;
  /** Pregled onoga što uključuje pretplata. */
  onPretplata: () => void;
}

/** Ekran za posao i termin. Sve se čuva samo, kao i u beleškama. */
export default function ObrazacScreen({ uuid, korisnik, onNazad, onPretplata }: { uuid: string; korisnik: KorisnikCache | null; onNazad: () => void; onPretplata: () => void }) {
  const ivice = useSafeAreaInsets();
  const [beleska, setBeleska] = useState<LokalniPodsetnik | null>(null);
  const [panel, setPanel] = useState<'jos' | 'podeli' | 'podsetnik' | null>(null);
  const [rok, setRok] = useState<string | null>(null);
  const ceka = useRef<Partial<LokalniPodsetnik> | null>(null);
  const tajmer = useRef<any>(null);
  const lanac = useRef<Promise<any>>(Promise.resolve());

  const upisi = useCallback(() => {
    clearTimeout(tajmer.current);
    const izmena = ceka.current;
    ceka.current = null;
    if (izmena) lanac.current = lanac.current.then(async () => {
      await StorageService.azurirajPodsetnik(uuid, izmena);
      if ('rok_datum' in izmena) uskladiPodsetnike(); // podsetnik prati termin
    });
    return lanac.current;
  }, [uuid]);

  const onIzmena = useCallback((izmena: Partial<LokalniPodsetnik>) => {
    if ('rok_datum' in izmena) setRok(izmena.rok_datum || null);
    ceka.current = { ...ceka.current, ...izmena };
    clearTimeout(tajmer.current);
    tajmer.current = setTimeout(upisi, 400);
  }, [upisi]);

  useEffect(() => { StorageService.getPodsetnik(uuid).then(b => { if (!b) return onNazad(); setBeleska(b); setRok(b.rok_datum); }); }, [uuid]);
  useEffect(() => {
    const zatvori = StorageService.otvori(uuid);
    const a = AppState.addEventListener('change', s => { if (s !== 'active') upisi(); });
    return () => { a.remove(); upisi().finally(zatvori); };
  }, [upisi]);

  const nazad = useCallback(async () => {
    await upisi();
    // Otvoren šablon u koji ništa nije upisano ne ostaje među beleškama
    const b = await StorageService.getPodsetnik(uuid);
    if (b && prazna(b)) await StorageService.obrisiPodsetnik(uuid);
    onNazad();
  }, [upisi, onNazad]);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { nazad(); return true; });
    return () => h.remove();
  }, [nazad]);

  const termin = beleska && tipBeleske(beleska) === 'zakazano';
  const deljenje = beleska ? akcijeDeljenja(tipBeleske(beleska), async () => { await upisi(); return StorageService.getPodsetnik(uuid); }) : [];
  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeSaNazivom ikona="nazad" naziv="Nazad" onPress={nazad} />
        <Text style={st.naslov} accessibilityRole="header">{beleska ? (termin ? 'Termin' : 'Posao') : ''}</Text>
        <View style={{ flex: 1 }} />
        <DugmeSaNazivom ikona="zvono" naziv="Podsetnik" aktivno={!!beleska?.meta?.podsetnik} onPress={() => setPanel('podsetnik')} />
        <DugmeSaNazivom ikona="podeli" naziv="Podeli" onPress={() => setPanel('podeli')} />
        <DugmeSaNazivom ikona="jos" naziv="Još" opis="Još opcija" onPress={() => setPanel('jos')} />
      </View>
      {!beleska ? <ActivityIndicator color={B.akcenat} style={{ flex: 1 }} /> : (
        <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 + ivice.bottom }]} keyboardShouldPersistTaps="handled">
          {termin
            ? <TerminObrazac onPretplata={onPretplata} beleska={beleska} korisnik={korisnik} onIzmena={onIzmena} onPodsetnik={() => setPanel('podsetnik')} />
            : <PosaoObrazac onPretplata={onPretplata} beleska={beleska} korisnik={korisnik} onIzmena={onIzmena} onPodsetnik={() => setPanel('podsetnik')} />}
        </ScrollView>
      )}
      {panel === 'podsetnik' && beleska && (
        <PanelPodsetnik
          podsetnik={beleska.meta?.podsetnik} termin={termin && rok ? new Date(rok) : null} onZatvori={() => setPanel(null)}
          onSacuvaj={async p => {
            setBeleska({ ...beleska, meta: { ...beleska.meta, podsetnik: p } });
            await upisi();
            await postaviPodsetnik(uuid, p);
          }}
        />
      )}
      {panel === 'podeli' && beleska && <PanelAkcija naslov="Podeli ili sačuvaj" akcije={deljenje} onZatvori={() => setPanel(null)} />}
      {panel === 'jos' && beleska && (
        <PanelAkcija
          naslov={termin ? 'Termin' : 'Posao'} onZatvori={() => setPanel(null)}
          akcije={[
            ...deljenje,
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
  oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst },
  unos: { width: '100%', minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 16, color: B.tekst },
  vise: { minHeight: 110, paddingVertical: 12, lineHeight: 23, textAlignVertical: 'top' },
  greska: { fontSize: 14, color: B.opasno }
}));
