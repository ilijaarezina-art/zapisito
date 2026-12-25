import React, { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { zaNaplatu } from '../services/dokumenti';
import { Klijent, klijenti, mesecPosla, nadjiKlijente, uArhiviPosao } from '../services/klijenti';
import type { LokalniPodsetnik } from '../services/storage';
import { naslovBeleske } from './Danas';
import { Cip, Dugme } from './Dugmad';
import { B, stilovi } from './tema';

/** Dok se kuca ime, nudi klijente koji su već upisani na nekom poslu ili terminu. */
export function PredloziKlijenata({ sve, upit, onIzaberi }: { sve: LokalniPodsetnik[]; upit: string; onIzaberi: (k: Klijent) => void }) {
  const svi = useMemo(() => klijenti(sve), [sve]);
  const u = upit.trim();
  const nadjeni = u.length < 2 ? [] : nadjiKlijente(svi, u);
  if (!nadjeni.length || nadjeni.some(k => k.ime.toLowerCase() === u.toLowerCase())) return null;
  return (
    <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
      <Text style={st.opis}>Već upisani klijenti, dodirnite da popunite podatke</Text>
      <View style={st.cipovi}>{nadjeni.slice(0, 3).map(k => <Cip key={k.kljuc} tekst={k.telefon && k.telefon !== k.ime ? `${k.ime}, ${k.telefon}` : k.ime} onPress={() => onIzaberi(k)} />)}</View>
    </View>
  );
}

const cifra = (n: number) => n.toLocaleString('sr-RS');
const dan = (v: string | Date) => { const d = new Date(v); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`; };

/** Posao ili termin u spisku klijenta i zarade. */
export function RedPosla({ b, prvi, saKlijentom, onOtvori, onNaplaceno }: {
  b: LokalniPodsetnik; prvi: boolean; saKlijentom?: boolean; onOtvori: () => void; onNaplaceno?: () => void;
}) {
  const termin = b.tip_zabelezke === 'zakazano';
  const iznos = zaNaplatu(b);
  const ceka = !termin && iznos > 0 && !b.meta?.naplaceno && !uArhiviPosao(b);
  const rok = b.rok_datum ? new Date(b.rok_datum) : null;
  const opis = termin
    ? [rok ? `${dan(rok)} u ${rok.getHours()}:${String(rok.getMinutes()).padStart(2, '0')}` : 'Bez vremena', b.lokacija]
    : [iznos > 0 && `${cifra(iznos)} ${b.valuta}`, b.meta?.naplaceno ? `naplaćeno ${dan(b.meta.naplaceno)}` : ceka ? 'čeka naplatu' : iznos > 0 ? 'u arhivi' : 'bez cene', !b.meta?.naplaceno && dan(mesecPosla(b))];
  const naslov = termin ? (b.opis_zadatka || '').split('\n')[0] || 'Termin' : naslovBeleske(b);
  const tekst = [saKlijentom && b.klijent_ime !== naslov && b.klijent_ime, ...opis].filter(Boolean).join(', ');
  return (
    <View style={[st.red, !prvi && st.linija]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Otvori: ${naslov}, ${tekst}`} onPress={onOtvori} style={({ pressed }) => [st.sredina, pressed && { opacity: 0.6 }]}>
        <Text style={st.naziv} numberOfLines={2}>{naslov}</Text>
        <Text style={st.opis}>{tekst}</Text>
      </Pressable>
      {ceka && onNaplaceno && <Dugme tekst="Naplaćeno" vrsta="sporedno" onPress={onNaplaceno} />}
    </View>
  );
}

const st = stilovi(() => ({
  cipovi: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  red: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, minHeight: 56, paddingVertical: 8 },
  linija: { borderTopWidth: 1, borderTopColor: B.linija },
  sredina: { flexGrow: 1, flexShrink: 1, flexBasis: 180, minWidth: 0, gap: 2, minHeight: 44, justifyContent: 'center' },
  naziv: { fontSize: 16, lineHeight: 21, fontWeight: '600', color: B.tekst },
  opis: { fontSize: 14, lineHeight: 20, color: B.prigusen }
}));
