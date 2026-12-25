import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ikona, { NazivIkone } from './Ikona';
import { Dugme } from './Dugmad';
import { useProbe } from './probe';
import { B, boje, stilovi } from './tema';
import type { Proba } from '../services/pretplata';

/** Panel koji izlazi sa dna ekrana. Dugme "nazad" ga zatvara. */
export function Panel({ naslov, onZatvori, children }: { naslov: string; onZatvori: () => void; children: React.ReactNode }) {
  const ivice = useSafeAreaInsets();
  return (
    <Modal transparent animationType="fade" onRequestClose={onZatvori} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={st.sloj}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onZatvori} accessibilityLabel="Zatvori" />
        <View style={[st.panel, { paddingBottom: 12 + ivice.bottom }]}>
          <Text style={st.naslov} accessibilityRole="header">{naslov}</Text>
          <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface Akcija { naziv: string; /** Šta radi, ako naziv nije dovoljan. */ opis?: string; /** Broji se kao proba, pa piše koliko je ostalo. */ proba?: Proba; ikona: NazivIkone; opasno?: boolean; onPress: () => void; }

export function PanelAkcija({ naslov, akcije, onZatvori }: { naslov: string; akcije: Akcija[]; onZatvori: () => void }) {
  const probe = useProbe();
  return (
    <Panel naslov={naslov} onZatvori={onZatvori}>
      {akcije.map((a, i) => (
        <Pressable
          key={a.naziv}
          accessibilityRole="button"
          onPress={() => { onZatvori(); a.onPress(); }}
          style={({ pressed }) => [st.akcija, pressed && { backgroundColor: B.podloga }]}
        >
          <Ikona naziv={a.ikona} boja={a.opasno ? B.opasno : B.prigusen} />
          <View style={{ flex: 1, minWidth: 0, paddingVertical: 6 }}>
            <Text style={[st.akcijaTekst, a.opasno && { color: B.opasno }]}>{a.naziv}</Text>
            {!!a.opis && <Text style={st.akcijaOpis}>{a.opis}</Text>}
            {!!a.proba && akcije.findIndex(x => x.proba === a.proba) === i && !!probe.opis(a.proba) && <Text style={st.akcijaProba}>{probe.opis(a.proba)}</Text>}
          </View>
        </Pressable>
      ))}
    </Panel>
  );
}

export function PanelBoja({ izabrana, onIzaberi, onZatvori }: { izabrana?: string; onIzaberi: (k: string) => void; onZatvori: () => void }) {
  return (
    <Panel naslov="Boja beleške" onZatvori={onZatvori}>
      <View style={st.boje}>
        {boje().map(b => {
          const aktivna = (izabrana || 'bela') === b.kljuc;
          return (
            <Pressable
              key={b.kljuc}
              accessibilityRole="button"
              accessibilityLabel={b.naziv}
              accessibilityState={{ selected: aktivna }}
              onPress={() => { onIzaberi(b.kljuc); onZatvori(); }}
              style={[st.boja, { backgroundColor: b.podloga, borderColor: aktivna ? B.akcenat : b.linija, borderWidth: aktivna ? 3 : 1 }]}
            >
              {aktivna && <Ikona naziv="kvaka" boja={B.akcenat} />}
            </Pressable>
          );
        })}
      </View>
    </Panel>
  );
}

export function PanelOznaka({ sve, izabrane, onPromena, onZatvori }: {
  sve: string[]; izabrane: string[]; onPromena: (o: string[]) => void; onZatvori: () => void;
}) {
  const [nova, setNova] = useState('');
  const ponuda = [...new Set([...sve, ...izabrane])];
  const dodaj = () => {
    const o = nova.trim();
    setNova('');
    if (!o) return;
    // Ista oznaka drugačije napisana se ne duplira
    const postojeca = ponuda.find(x => x.toLowerCase() === o.toLowerCase()) || o;
    if (!izabrane.includes(postojeca)) onPromena([...izabrane, postojeca]);
  };
  return (
    <Panel naslov="Oznake" onZatvori={onZatvori}>
      <View style={st.novaOznaka}>
        <TextInput
          style={st.unos} value={nova} onChangeText={setNova} onSubmitEditing={dodaj} maxLength={30}
          placeholder="Nova oznaka, na primer Kuća" placeholderTextColor={B.prigusen} accessibilityLabel="Nova oznaka"
        />
        <Dugme tekst="Dodaj" onPress={dodaj} vrsta="sporedno" />
      </View>
      {ponuda.map(o => {
        const ima = izabrane.includes(o);
        return (
          <Pressable
            key={o} style={st.akcija} accessibilityRole="checkbox" accessibilityState={{ checked: ima }}
            onPress={() => onPromena(ima ? izabrane.filter(x => x !== o) : [...izabrane, o])}
          >
            <View style={[st.kucica, ima && st.kucicaIma]}>{ima && <Ikona naziv="kvaka" velicina={16} boja={B.naAkcentu} />}</View>
            <Text style={st.akcijaTekst}>{o}</Text>
          </Pressable>
        );
      })}
      <Dugme tekst="Gotovo" onPress={() => { dodaj(); onZatvori(); }} style={{ marginTop: 12 }} />
    </Panel>
  );
}

const st = stilovi(() => ({
  sloj: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: B.zastor },
  panel: { width: '100%', maxWidth: 520, maxHeight: '80%', backgroundColor: B.povrsina, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 20, paddingHorizontal: 20 },
  naslov: { fontSize: 18, fontWeight: '700', color: B.tekst, marginBottom: 8 },
  akcija: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, borderRadius: 10, paddingHorizontal: 4 },
  akcijaTekst: { fontSize: 16, color: B.tekst, flexShrink: 1 },
  akcijaOpis: { fontSize: 14, lineHeight: 19, color: B.prigusen },
  akcijaProba: { fontSize: 14, lineHeight: 19, fontWeight: '600', color: B.akcenat },
  boje: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingVertical: 12 },
  boja: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  novaOznaka: { flexDirection: 'row', gap: 8, marginVertical: 8 },
  unos: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: B.tekst },
  kucica: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: B.prigusen, alignItems: 'center', justifyContent: 'center' },
  kucicaIma: { backgroundColor: B.akcenat, borderColor: B.akcenat }
}));
