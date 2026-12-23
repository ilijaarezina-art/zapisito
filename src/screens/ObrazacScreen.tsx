import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PosaoObrazac from '../components/PosaoObrazac';
import TerminObrazac from '../components/TerminObrazac';
import { tipBeleske } from '../services/pregled';
import { KorisnikCache, LokalniPodsetnik, StorageService } from '../services/storage';
import { DugmeIkona } from '../ui/Dugmad';
import { B, SIRINA_TEKSTA } from '../ui/tema';

export interface ObrazacProps {
  beleska: LokalniPodsetnik;
  korisnik: KorisnikCache | null;
  /** Izmena se upisuje sama, kratko posle kucanja. */
  onIzmena: (izmena: Partial<LokalniPodsetnik>) => void;
}

/** Ekran za posao i termin. Sve se čuva samo, kao i u beleškama. */
export default function ObrazacScreen({ uuid, korisnik, onNazad }: { uuid: string; korisnik: KorisnikCache | null; onNazad: () => void }) {
  const ivice = useSafeAreaInsets();
  const [beleska, setBeleska] = useState<LokalniPodsetnik | null>(null);
  const ceka = useRef<Partial<LokalniPodsetnik> | null>(null);
  const tajmer = useRef<any>(null);
  const lanac = useRef<Promise<any>>(Promise.resolve());

  const upisi = useCallback(() => {
    clearTimeout(tajmer.current);
    const izmena = ceka.current;
    ceka.current = null;
    if (izmena) lanac.current = lanac.current.then(() => StorageService.azurirajPodsetnik(uuid, izmena));
    return lanac.current;
  }, [uuid]);

  const onIzmena = useCallback((izmena: Partial<LokalniPodsetnik>) => {
    ceka.current = { ...ceka.current, ...izmena };
    clearTimeout(tajmer.current);
    tajmer.current = setTimeout(upisi, 400);
  }, [upisi]);

  useEffect(() => { StorageService.getPodsetnik(uuid).then(b => (b ? setBeleska(b) : onNazad())); }, [uuid]);
  useEffect(() => {
    const a = AppState.addEventListener('change', s => { if (s !== 'active') upisi(); });
    return () => { a.remove(); upisi(); };
  }, [upisi]);

  const nazad = useCallback(async () => { await upisi(); onNazad(); }, [upisi, onNazad]);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { nazad(); return true; });
    return () => h.remove();
  }, [nazad]);

  const termin = beleska && tipBeleske(beleska) === 'zakazano';
  return (
    <KeyboardAvoidingView behavior="padding" style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={nazad} />
        <Text style={st.naslov} accessibilityRole="header">{beleska ? (termin ? 'Termin' : 'Posao') : ''}</Text>
      </View>
      {!beleska ? <ActivityIndicator color={B.akcenat} style={{ flex: 1 }} /> : (
        <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 + ivice.bottom }]} keyboardShouldPersistTaps="handled">
          {termin
            ? <TerminObrazac beleska={beleska} korisnik={korisnik} onIzmena={onIzmena} />
            : <PosaoObrazac beleska={beleska} korisnik={korisnik} onIzmena={onIzmena} />}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

/** Polje sa nazivom iznad, zajedničko za obrasce. */
export function Polje({ naziv, greska, style, ...p }: TextInputProps & { naziv: string; greska?: string }) {
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={st.oznaka}>{naziv}</Text>
      <TextInput
        accessibilityLabel={naziv} placeholderTextColor="rgba(20,33,28,0.55)" {...p}
        style={[st.unos, p.multiline && st.vise, !!greska && { borderColor: B.opasno }]}
      />
      {!!greska && <Text style={st.greska} accessibilityLiveRegion="polite">{greska}</Text>}
    </View>
  );
}

const st = StyleSheet.create({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 8 },
  oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst },
  unos: { width: '100%', minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 16, color: B.tekst },
  vise: { minHeight: 110, paddingVertical: 12, lineHeight: 23, textAlignVertical: 'top' },
  greska: { fontSize: 14, color: B.opasno }
});
