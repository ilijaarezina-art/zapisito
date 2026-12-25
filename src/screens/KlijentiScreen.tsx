import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { neplaceni } from '../services/dokumenti';
import { Klijent, klijenti, nadjiKlijente, uArhiviPosao } from '../services/klijenti';
import { LokalniPodsetnik, StorageService } from '../services/storage';
import { SyncService } from '../services/sync';
import { naMapi, pozovi } from '../services/veze';
import { Dugme, DugmeIkona } from '../ui/Dugmad';
import Ekran from '../ui/Ekran';
import { RedPosla } from '../ui/Klijent';
import Ikona from '../ui/Ikona';
import { B, stilovi } from '../ui/tema';

const dug = (k: Klijent) => neplaceni(k.beleske.filter(b => !uArhiviPosao(b)));
const koliko = (n: number, jedan: string, dva: string, pet: string) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? jedan : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? dva : pet}`;
const jePosao = (b: LokalniPodsetnik) => (b.tip_zabelezke || 'posao') === 'posao';
const vreme = (b: LokalniPodsetnik) => new Date(b.rok_datum || 0).getTime();

/** Spisak klijenata, a dodirom jedan klijent sa svim svojim poslovima i terminima. */
export default function KlijentiScreen({ klijent, upit: pocetni = '', onNazad, onKlijent, onBeleska, onNovo }: {
  /** Ključ otvorenog klijenta, ili prazno za spisak. */
  klijent?: string; upit?: string;
  onNazad: () => void; onKlijent: (kljuc: string, upit: string) => void;
  onBeleska: (b: LokalniPodsetnik) => void; onNovo: (vrsta: 'posao' | 'zakazano', k?: Klijent) => void;
}) {
  const [sve, setSve] = useState<LokalniPodsetnik[] | null>(null);
  const [upit, setUpit] = useState(pocetni);
  const ucitaj = useCallback(() => StorageService.getSviPodsetnici().then(setSve), []);
  useEffect(() => { ucitaj(); }, [ucitaj]);
  const svi = useMemo(() => klijenti(sve || []), [sve]);
  const naplati = async (b: LokalniPodsetnik) => {
    await StorageService.azurirajMetu(b.uuid_lokalni, { naplaceno: new Date().toISOString() });
    await ucitaj();
    SyncService.izvrsiSinhronizaciju();
  };

  const k = klijent ? svi.find(x => x.kljuc === klijent) : undefined;
  // Klijent kome je na poslu promenjen telefon ima nov ključ, pa se vraća na spisak
  if (!sve) return <Ekran naslov="Klijenti" onNazad={onNazad}><ActivityIndicator color={B.akcenat} /></Ekran>;

  if (k) {
    const sada = Date.now();
    const poslovi = k.beleske.filter(jePosao);
    const termini = k.beleske.filter(b => !jePosao(b));
    const buduci = termini.filter(b => vreme(b) >= sada).sort((a, b) => vreme(a) - vreme(b));
    const prosli = termini.filter(b => vreme(b) < sada).sort((a, b) => vreme(b) - vreme(a));
    const duguje = dug(k);
    const deo = (naslov: string, lista: LokalniPodsetnik[]) => lista.length > 0 && (
      <View>
        <Text style={st.podnaslov} accessibilityRole="header">{naslov}</Text>
        <View style={st.kartica}>{lista.map((b, i) => <RedPosla key={b.uuid_lokalni} b={b} prvi={!i} onOtvori={() => onBeleska(b)} onNaplaceno={() => naplati(b)} />)}</View>
      </View>
    );
    return (
      <Ekran naslov={k.ime} onNazad={onNazad}>
        <View style={{ gap: 12 }}>
          {!!k.telefon && (
            <View style={st.veza}>
              <Text style={st.podatak}>{k.telefon}</Text>
              <Dugme tekst="Pozovi" onPress={() => pozovi(k.telefon)} />
            </View>
          )}
          {!!k.adresa && (
            <View style={st.veza}>
              <Text style={st.podatak}>{k.adresa}</Text>
              <Dugme tekst="Navigacija" onPress={() => naMapi(k.adresa)} />
            </View>
          )}
          {!!k.pib && <Text style={st.pomoc}>PIB: {k.pib}{k.mb ? `, matični broj: ${k.mb}` : ''}</Text>}
          {!k.telefon && !k.adresa && <Text style={st.pomoc}>Telefon i adresa se vide ovde kad ih upišete na nekom poslu ili terminu ovog klijenta.</Text>}
        </View>
        <View style={st.dug}>
          <Text style={st.pomoc}>Duguje</Text>
          <Text style={st.iznos}>{duguje.zbir || 'Ništa'}</Text>
        </View>
        <View style={st.dugmad}>
          <Dugme tekst="Novi posao" vrsta="sporedno" onPress={() => onNovo('posao', k)} style={{ flexGrow: 1 }} />
          <Dugme tekst="Novi termin" vrsta="sporedno" onPress={() => onNovo('zakazano', k)} style={{ flexGrow: 1 }} />
        </View>
        {deo('Zakazani termini', buduci)}
        {deo('Poslovi', poslovi)}
        {deo('Raniji termini', prosli)}
      </Ekran>
    );
  }

  const nadjeni = nadjiKlijente(svi, upit);
  return (
    <Ekran naslov="Klijenti" onNazad={onNazad}>
      {svi.length === 0 ? (
        <View style={{ gap: 14 }}>
          <Text style={st.naziv}>Još nema klijenata</Text>
          <Text style={st.pomoc}>Klijenti se skupljaju sami. Čim na poslu ili terminu upišete ime klijenta, ovde vidite njegove poslove, termine i dugovanja.</Text>
          <View style={st.dugmad}>
            <Dugme tekst="Novi posao" onPress={() => onNovo('posao')} style={{ flexGrow: 1 }} />
            <Dugme tekst="Novi termin" vrsta="sporedno" onPress={() => onNovo('zakazano')} style={{ flexGrow: 1 }} />
          </View>
        </View>
      ) : (
        <View style={{ gap: 12 }}>
          <View style={st.pretraga}>
            <Ikona naziv="pretraga" velicina={20} boja={B.prigusen} />
            <TextInput style={st.unos} value={upit} onChangeText={setUpit} placeholder="Ime, telefon ili adresa" placeholderTextColor={B.prigusen} accessibilityLabel="Pretraži klijente" returnKeyType="search" />
            {!!upit && <DugmeIkona ikona="zatvori" naziv="Obriši pretragu" onPress={() => setUpit('')} />}
          </View>
          {!nadjeni.length && <Text style={st.pomoc}>Nema takvog klijenta. Probajte drugo ime ili broj.</Text>}
          {nadjeni.length > 0 && (
            <View style={st.kartica}>
              {nadjeni.map((x, i) => {
                const p = x.beleske.filter(jePosao).length, t = x.beleske.length - p, d = dug(x).zbir;
                const opis = [p && koliko(p, 'posao', 'posla', 'poslova'), t && koliko(t, 'termin', 'termina', 'termina')].filter(Boolean).join(', ');
                return (
                  <Pressable key={x.kljuc} accessibilityRole="button" accessibilityLabel={`${x.ime}, ${opis}${d ? `, duguje ${d}` : ''}`} onPress={() => onKlijent(x.kljuc, upit)}
                    style={({ pressed }) => [st.red, i > 0 && st.linija, pressed && { opacity: 0.6 }]}>
                    <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 150, minWidth: 0, gap: 2 }}>
                      <Text style={st.naziv} numberOfLines={2}>{x.ime}</Text>
                      <Text style={st.pomoc}>{opis}</Text>
                    </View>
                    {!!d && <Text style={st.duguje}>Duguje {d}</Text>}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}
    </Ekran>
  );
}

const st = stilovi(() => ({
  podnaslov: { fontSize: 18, fontWeight: '700', color: B.tekst, marginBottom: 10 },
  naziv: { fontSize: 17, lineHeight: 23, fontWeight: '600', color: B.tekst },
  pomoc: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  kartica: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 16, paddingHorizontal: 14 },
  red: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 2, minHeight: 64, paddingVertical: 10 },
  linija: { borderTopWidth: 1, borderTopColor: B.linija },
  duguje: { fontSize: 15, fontWeight: '600', color: B.tekst },
  veza: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  podatak: { flex: 1, minWidth: 0, fontSize: 17, lineHeight: 23, color: B.tekst },
  dug: { backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija, borderRadius: 16, padding: 14, gap: 2 },
  iznos: { fontSize: 24, lineHeight: 31, fontWeight: '700', color: B.tekst },
  dugmad: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pretraga: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50, borderRadius: 25, paddingLeft: 16, paddingRight: 4, backgroundColor: B.povrsina, borderWidth: 1, borderColor: B.linija },
  unos: { flex: 1, minWidth: 0, height: 48, fontSize: 16, color: B.tekst }
}));
