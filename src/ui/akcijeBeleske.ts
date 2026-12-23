import { Alert } from 'react-native';
import { podeliPdf } from '../services/datoteke';
import { podeliTekst, posaljiPoruku } from '../services/deljenje';
import { htmlBeleske, nazivFajla } from '../services/dokumenti';
import { osnovaOd, prazna } from '../services/sabloni';
import { LokalniPodsetnik, StorageService, TipBeleske } from '../services/storage';
import type { Akcija } from './Panel';

/** Deljenje, izvoz i šablon su isti u svakom meniju. `daj` vraća poslednje sačuvano stanje. */
export function akcijeDeljenja(tip: TipBeleske, daj: () => Promise<LokalniPodsetnik | null>): Akcija[] {
  const uz = (radi: (b: LokalniPodsetnik) => unknown) => async () => {
    try {
      const b = await daj();
      if (!b || prazna(b)) Alert.alert('Beleška je prazna', 'Prvo upišite ili izgovorite nešto.');
      else await radi(b);
    } catch (e: any) {
      Alert.alert('Nije uspelo', e?.message || 'Pokušajte ponovo.');
    }
  };
  return [
    { naziv: 'Podeli tekst', ikona: 'podeli', onPress: uz(podeliTekst) },
    ...(tip === 'posao' ? [] : [{ naziv: 'Napravi PDF', ikona: 'dokument' as const, onPress: uz(b => podeliPdf(htmlBeleske(b), nazivFajla(b, 'pdf'))) }]),
    ...(tip === 'beleska' ? [] : [{ naziv: 'Pošalji na WhatsApp', ikona: 'poruka' as const, onPress: uz(posaljiPoruku) }]),
    {
      naziv: 'Sačuvaj kao šablon', ikona: 'sablon', onPress: uz(async b => {
        const o = osnovaOd(b);
        await StorageService.napraviOd({ ...o, naslov: b.naslov || b.stavke?.find(s => s.opis.trim())?.opis || 'Šablon', meta: { ...o.meta, sablon: true } });
        Alert.alert('Šablon je sačuvan', 'Naći ćete ga na početnom ekranu, na dugmetu sa olovkom.');
      })
    }
  ];
}
