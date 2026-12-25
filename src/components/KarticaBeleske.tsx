import React from 'react';
import { Pressable, Text, View } from 'react-native';
import type { LokalniPodsetnik } from '../services/storage';
import { usePodesavanja } from '../services/podesavanja';
import { zaNaplatu } from '../services/dokumenti';
import { kategorija, poljeZapisnika } from '../services/sabloni';
import { opisPodsetnika } from '../services/podsetnikLogika';
import { NAJVISE_STAVKI_NA_KARTICI, tipBeleske } from '../services/pregled';
import { DugmeIkona } from '../ui/Dugmad';
import { Fotografija } from '../ui/Fotografije';
import { opisDeljenja } from '../ui/Zajednicka';
import Ikona from '../ui/Ikona';
import { bojaBeleske, IZGLED } from '../ui/izgled';
import { B, nazivTipa, stilovi } from '../ui/tema';

function podatakTipa(b: LokalniPodsetnik): string {
  const tip = tipBeleske(b);
  if (tip === 'beleska') return '';
  const delovi = [nazivTipa(tip)];
  if (tip === 'posao' && b.iznos > 0) delovi.push(`${zaNaplatu(b).toLocaleString('sr-RS')} ${b.valuta}`);
  if (tip === 'posao' && b.meta?.naplaceno) delovi.push('naplaćeno');
  if (tip === 'zakazano' && b.rok_datum) {
    delovi.push(new Date(b.rok_datum).toLocaleString('sr-Latn-RS', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }));
  }
  if (tip === 'nabavka' && b.stavke?.length) delovi.push(`${b.stavke.filter(s => s.kupljeno).length} od ${b.stavke.length} kupljeno`);
  return delovi.join(', ');
}

function KarticaBeleske({ beleska: b, onOtvori, onMeni }: {
  beleska: LokalniPodsetnik; onOtvori: (b: LokalniPodsetnik) => void; onMeni: (b: LokalniPodsetnik) => void;
}) {
  const { zavrseneNaKraj } = usePodesavanja(); // kartica je memo, pa sama prati i temu
  const c = bojaBeleske(b);
  const vrsta = IZGLED[kategorija(b)];
  const tip = tipBeleske(b);
  const stavke = (b.stavke || []).filter(s => s.opis.trim() && poljeZapisnika(s.opis)?.vrednost.trim() !== '');
  // Prvo ono što je ostalo da se uradi
  const poredjane = !zavrseneNaKraj ? stavke : [...stavke.filter(s => !s.kupljeno), ...stavke.filter(s => s.kupljeno)];
  const kucice = tip === 'nabavka' || (tip === 'beleska' && b.meta?.kucice);
  const podatak = podatakTipa(b);
  const podsetnik = opisPodsetnika(b);
  const naslov = b.naslov || (tip === 'zakazano' || tip === 'posao' ? b.klijent_ime : '');
  const slike = b.meta?.slike || [];
  const deljeno = opisDeljenja(b.deljeno);
  const opis = naslov || stavke[0]?.opis || b.opis_zadatka || (slike.length ? 'Fotografija' : 'Prazna beleška');

  return (
    <View style={[st.kartica, { backgroundColor: c.podloga, borderColor: c.linija }]}>
      <Pressable
        onPress={() => onOtvori(b)} onLongPress={() => onMeni(b)}
        accessibilityRole="button" accessibilityLabel={`Otvori: ${opis}, ${vrsta.naziv}`}
        style={({ pressed }) => [st.sadrzaj, pressed && { opacity: 0.6 }]}
      >
        {slike.length > 0 && <Fotografija id={slike[0].id} style={st.slika} />}
        {slike.length > 1 && <Text style={st.podatak}>Fotografija: {slike.length}</Text>}
        {!!naslov && <Text style={st.naslov} numberOfLines={3}>{naslov}</Text>}
        {!!podatak && <Text style={st.podatak}>{podatak}</Text>}
        {poredjane.slice(0, NAJVISE_STAVKI_NA_KARTICI).map((s, i) => (
          <View key={s.id || i} style={st.stavka}>
            {kucice && (
              <View style={[st.kucica, s.kupljeno && st.kucicaIma]}>{s.kupljeno && <Ikona naziv="kvaka" velicina={11} boja={B.naAkcentu} />}</View>
            )}
            <Text style={[st.stavkaTekst, s.kupljeno && st.precrtano]} numberOfLines={4}>{s.opis}{tip === 'nabavka' && s.kolicina ? `, ${s.kolicina}` : ''}</Text>
          </View>
        ))}
        {stavke.length > NAJVISE_STAVKI_NA_KARTICI && <Text style={st.podatak}>još {stavke.length - NAJVISE_STAVKI_NA_KARTICI}</Text>}
        {!stavke.length && !!b.opis_zadatka && <Text style={st.stavkaTekst} numberOfLines={5}>{b.opis_zadatka}</Text>}
        {!b.naslov && !stavke.length && !b.opis_zadatka && !podatak && !slike.length && <Text style={st.podatak}>Prazna beleška</Text>}
        {!!deljeno && (
          <View style={st.podsetnik}>
            <Ikona naziv="ljudi" velicina={14} boja={B.prigusen} />
            <Text style={[st.podatak, { flexShrink: 1 }]}>{deljeno}</Text>
          </View>
        )}
        {!!podsetnik && (
          <View style={st.podsetnik}>
            <Ikona naziv="zvono" velicina={14} boja={B.prigusen} />
            <Text style={[st.podatak, { flexShrink: 1 }, podsetnik.prosao && { textDecorationLine: 'line-through' }]}>{podsetnik.tekst}</Text>
          </View>
        )}
      </Pressable>
      <View style={st.dno}>
        <Ikona naziv={vrsta.ikona} velicina={18} boja={B.prigusen} />
        <View style={st.oznake}>
          {b.meta?.oznake?.map(o => <Text key={o} style={st.oznaka} numberOfLines={1}>{o}</Text>)}
        </View>
        <DugmeIkona ikona="jos" naziv={`Još opcija: ${opis}`} boja={B.prigusen} onPress={() => onMeni(b)} />
      </View>
    </View>
  );
}
export default React.memo(KarticaBeleske);

const st = stilovi(() => ({
  kartica: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  sadrzaj: { paddingTop: 14, paddingHorizontal: 14, gap: 6 },
  slika: { width: '100%', height: 130, borderRadius: 10 },
  naslov: { fontSize: 16, lineHeight: 21, fontWeight: '700', color: B.tekst },
  podatak: { fontSize: 13, lineHeight: 18, color: B.prigusen },
  stavka: { flexDirection: 'row', gap: 8 },
  stavkaTekst: { flex: 1, fontSize: 15, lineHeight: 20, color: B.tekst },
  precrtano: { textDecorationLine: 'line-through', color: B.prigusen },
  kucica: { width: 16, height: 16, marginTop: 2, borderRadius: 4, borderWidth: 1.5, borderColor: B.prigusen, alignItems: 'center', justifyContent: 'center' },
  kucicaIma: { backgroundColor: B.akcenat, borderColor: B.akcenat },
  podsetnik: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  dno: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 14, minHeight: 44 },
  oznake: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingVertical: 8 },
  oznaka: { fontSize: 12, fontWeight: '600', color: B.prigusen, backgroundColor: B.oznaka, borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2, maxWidth: '100%' }
}));
