import { Alert } from 'react-native';
import { podeliPdf } from '../services/datoteke';
import { base64Slike } from '../services/slike';
import { podeliTekst, posaljiPoruku } from '../services/deljenje';
import { htmlBeleske, nazivFajla } from '../services/dokumenti';
import { osnovaOd, prazna } from '../services/sabloni';
import { LokalniPodsetnik, StorageService, TipBeleske } from '../services/storage';
import { DANA_U_KORPI } from '../services/pregled';
import type { Akcija } from './Panel';
import { smeProbu, uzProbu } from './probe';
import { potvrdi } from './tema';

/** Šta brisanje znači za ostale na zajedničkoj listi. */
const upozorenjeDeljenja = (b?: Pick<LokalniPodsetnik, 'deljeno'> | null) =>
  b?.deljeno?.uloga === 'vlasnik' && b.deljeno.clanova ? 'Ovo je zajednička lista. Ostali je vide dok je u korpi, a kad se obriše zauvek nestaje i njima. ' : '';

/** Sa ekrana beleške korpa vraća na početni ekran, pa se prvo kaže gde beleška ide. */
export const potvrdiKorpu = (b?: Pick<LokalniPodsetnik, 'deljeno'> | null) => potvrdi('Premestiti u korpu?', `${upozorenjeDeljenja(b)}Naći ćete je na početnom ekranu, u meniju, pod „Korpa“, još ${DANA_U_KORPI} dana.`, 'Premesti');

async function slikeZaPdf(b: LokalniPodsetnik): Promise<string[]> {
  const sve = await Promise.all((b.meta?.slike || []).map(s => base64Slike(s.id).catch(() => null)));
  return sve.filter((s): s is string => !!s);
}

/** Slanje, PDF i šablon su isti u svakom meniju. `daj` vraća poslednje sačuvano stanje. */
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
    { naziv: 'Pošalji kao tekst', opis: 'Viber, SMS, mejl ili druga aplikacija', proba: 'slanje', ikona: 'podeli', onPress: uz(b => uzProbu('slanje', () => podeliTekst(b))) },
    ...(tip === 'posao' ? [] : [{ naziv: 'Napravi PDF', opis: 'Za štampu ili slanje', proba: 'pdf' as const, ikona: 'dokument' as const, onPress: uz(b => uzProbu('pdf', async () => podeliPdf(htmlBeleske(b, await slikeZaPdf(b)), nazivFajla(b, 'pdf')))) }]),
    ...(tip === 'beleska' ? [] : [{ naziv: 'Pošalji na WhatsApp', proba: 'slanje' as const, ikona: 'poruka' as const, onPress: uz(b => uzProbu('slanje', () => posaljiPoruku(b))) }]),
    {
      naziv: 'Sačuvaj kao šablon', opis: 'Isti raspored za sledeći put', proba: 'sabloni', ikona: 'sablon', onPress: uz(async b => {
        if (!(await smeProbu('sabloni'))) return; // probu troši tek beleška iz šablona
        const o = osnovaOd(b);
        await StorageService.napraviOd({ ...o, naslov: b.naslov || b.stavke?.find(s => s.opis.trim())?.opis || 'Šablon', meta: { ...o.meta, sablon: true } });
        Alert.alert('Šablon je sačuvan', 'Naći ćete ga na početnom ekranu, pod „Novo“.');
      })
    }
  ];
}
