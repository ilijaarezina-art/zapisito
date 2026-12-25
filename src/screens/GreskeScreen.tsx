import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { KorisnikCache } from '../services/storage';
import { SyncService } from '../services/sync';
import { Dugme, DugmeIkona } from '../ui/Dugmad';
import { B, potvrdi, SIRINA_TEKSTA, stilovi } from '../ui/tema';

interface Greska { otisak: string; verzija: string; platforma: string; uredjaj: string; ekran: string; poruka: string; stek: string; puta: number; prva: string; poslednja: string; }

const EKRANI: Record<string, string> = {
  pokretanje: 'Pokretanje aplikacije', pocetna: 'Početni ekran', beleska: 'Beleška', obrazac: 'Posao ili termin', nalog: 'Nalog i pretplata',
  podesavanja: 'Podešavanja', prijava: 'Prijava', admin: 'Administracija', pravila: 'Besplatno i pretplata', greske: 'Greške u aplikaciji'
};
const datum = (t: string) => t.replace(/^(\d+)-(\d+)-(\d+) (\d+:\d+).*/, (_s, g, m, d, v) => `${+d}. ${+m}. ${g}. u ${v}`);
const zaProgramera = (g: Greska) => [
  `ZapišiTo ${g.verzija} (${g.platforma}), ${g.uredjaj}`, `Ekran: ${EKRANI[g.ekran] || g.ekran}`, `Puta: ${g.puta}, poslednji put ${datum(g.poslednja)}`, g.poruka, g.stek
].filter(Boolean).join('\n');

/** Samo za super admina: greške koje su aplikacije same prijavile. */
export default function GreskeScreen({ korisnik, onNazad }: { korisnik: KorisnikCache; onNazad: () => void }) {
  const ivice = useSafeAreaInsets();
  const [lista, setLista] = useState<Greska[] | null>(null);
  const [poruka, setPoruka] = useState('');
  const [otvorena, setOtvorena] = useState<string | null>(null);

  const ucitaj = async () => {
    setPoruka('');
    const r = await SyncService.pozovi('admin_greske', korisnik.token, {});
    if (r.ok && Array.isArray(r.podaci?.greske)) setLista(r.podaci.greske);
    else { setLista(x => x || []); setPoruka(r.poruka || 'Spisak nije učitan. Pokušajte ponovo.'); }
  };
  useEffect(() => { ucitaj(); }, []);
  useEffect(() => {
    const h = BackHandler.addEventListener('hardwareBackPress', () => { onNazad(); return true; });
    return () => h.remove();
  }, [onNazad]);

  const posalji = async (g: Greska) => {
    try {
      if (Platform.OS === 'web') { await navigator.clipboard.writeText(zaProgramera(g)); setPoruka('Podaci o grešci su kopirani.'); }
      else await Share.share({ message: zaProgramera(g) });
    } catch (e) { setPoruka('Slanje nije uspelo. Pokušajte ponovo.'); }
  };
  const resena = async (g: Greska) => {
    if (!(await potvrdi('Ukloniti grešku sa spiska?', 'Ako se ponovo desi, vratiće se na spisak.', 'Ukloni'))) return;
    const r = await SyncService.pozovi('admin_ukloni_gresku', korisnik.token, { otisak: g.otisak });
    if (r.ok) setLista(l => (l || []).filter(x => x.otisak !== g.otisak));
    setPoruka(r.ok ? 'Greška je uklonjena sa spiska.' : r.poruka);
  };

  return (
    <View style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={onNazad} />
        <Text style={st.naslov} accessibilityRole="header">Greške u aplikaciji</Text>
      </View>
      <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 + ivice.bottom }]}>
        <Text style={st.tekst}>Ovde same stižu greške sa telefona i iz pregledača, bez naloga i bez teksta beležaka. Dodirnite grešku za detalje, pa je prosledite programeru.</Text>
        {!!poruka && <Text style={st.poruka} accessibilityLiveRegion="polite">{poruka}</Text>}
        {!lista ? <ActivityIndicator color={B.akcenat} /> : !lista.length ? (!poruka && <Text style={st.prazno}>Nema prijavljenih grešaka.</Text>) : lista.map(g => (
          <View key={g.otisak} style={st.kartica}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: otvorena === g.otisak }} onPress={() => setOtvorena(x => (x === g.otisak ? null : g.otisak))} style={{ gap: 4 }}>
              <Text style={st.mesto}>{EKRANI[g.ekran] || g.ekran}</Text>
              <Text style={st.opis} numberOfLines={otvorena === g.otisak ? undefined : 2}>{g.poruka}</Text>
              <Text style={st.podatak}>Broj ponavljanja: {g.puta}. Poslednji put {datum(g.poslednja)}</Text>
              <Text style={st.podatak}>Verzija {g.verzija}, {g.uredjaj}</Text>
            </Pressable>
            {otvorena === g.otisak && (
              <View style={{ gap: 10 }}>
                {!!g.stek && <Text selectable style={st.stek}>{g.stek}</Text>}
                <Dugme tekst={Platform.OS === 'web' ? 'Kopiraj za programera' : 'Pošalji programeru'} onPress={() => posalji(g)} />
                <Dugme tekst="Rešeno, ukloni sa spiska" vrsta="sporedno" onPress={() => resena(g)} />
              </View>
            )}
          </View>
        ))}
        {!!lista && <Dugme tekst="Osveži spisak" vrsta="sporedno" onPress={ucitaj} />}
      </ScrollView>
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, gap: 14, paddingTop: 8 },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen },
  poruka: { fontSize: 15, lineHeight: 22, fontWeight: '600', color: B.tekst },
  prazno: { fontSize: 16, lineHeight: 24, color: B.tekst, paddingVertical: 24, textAlign: 'center' },
  kartica: { backgroundColor: B.povrsina, borderRadius: 14, borderWidth: 1, borderColor: B.linija, padding: 14, gap: 12 },
  mesto: { fontSize: 16, fontWeight: '700', color: B.tekst },
  opis: { fontSize: 15, lineHeight: 21, color: B.tekst },
  podatak: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  stek: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace', color: B.tekst, backgroundColor: B.podloga, borderRadius: 8, padding: 10 }
}));
