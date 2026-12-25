import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import React, { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import type { OpcijeDiktata } from '../services/diktat';
import { nemaGovora, VoiceService } from '../services/voiceService';
import Ikona from './Ikona';
import { B, stilovi } from './tema';

/** Unos glasom na ekranu beleške, posla i termina. `slusa` je polje koje se trenutno popunjava. */
export function useGovor() {
  const [slusa, setSlusa] = useState<string | null>(null);
  const [cujeSe, setCujeSe] = useState(false); // mikrofon je stvarno otvoren
  const [zavrsava, setZavrsava] = useState(false); // čekaju se poslednje reči

  useEffect(() => () => VoiceService.prekini(), []);
  useEffect(() => {
    if (!slusa) return;
    // Kad se ekran ugasi, telefon oduzme mikrofon usred rečenice
    const budan = activateKeepAwakeAsync('govor').catch(() => {});
    return () => { budan.then(() => deactivateKeepAwake('govor')).catch(() => {}); };
  }, [slusa]);

  const kreni = async (polje: string, o: OpcijeDiktata, naGresku: (poruka: string) => void) => {
    if (!(await VoiceService.isAvailable())) return naGresku(nemaGovora());
    const gotovo = () => setSlusa(x => (x === polje ? null : x));
    setCujeSe(false);
    setZavrsava(false);
    setSlusa(polje);
    await VoiceService.diktiraj({
      ...o,
      onPocetak: () => setCujeSe(true),
      onKraj: t => { gotovo(); o.onKraj?.(t); },
      onGreska: (_kod, poruka) => { gotovo(); naGresku(poruka); }
    });
  };
  const stani = async () => {
    setZavrsava(true);
    await VoiceService.zaustavi();
    setZavrsava(false);
  };
  return { slusa, zavrsava, stanje: zavrsava ? 'Upisujem poslednje reči...' : cujeSe ? 'Slušam, govorite...' : 'Sačekajte, uključujem mikrofon...', kreni, stani };
}

/** Jedino dugme za unos glasom, isto na svim ekranima. */
export function DugmeGovora({ slusa, zavrsava, onPress }: { slusa: boolean; zavrsava: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" disabled={zavrsava} onPress={onPress} style={({ pressed }) => [st.dugme, slusa && { backgroundColor: B.snimanje }, (pressed || zavrsava) && { opacity: 0.8 }]}>
      <Ikona naziv={slusa ? 'pauza' : 'mikrofon'} boja={slusa ? '#FFFFFF' : B.naAkcentu} />
      <Text style={[st.tekst, slusa && { color: '#FFFFFF' }]} numberOfLines={1}>{zavrsava ? 'Upisujem...' : slusa ? 'Zaustavi' : 'Govori'}</Text>
    </Pressable>
  );
}

const st = stilovi(() => ({
  dugme: { flexGrow: 1, maxWidth: 360, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 56, borderRadius: 28, paddingHorizontal: 22, backgroundColor: B.akcenat },
  tekst: { flexShrink: 1, fontSize: 17, fontWeight: '700', color: B.naAkcentu }
}));
