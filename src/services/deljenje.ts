import { Alert, Linking, Platform, Share } from 'react-native';
import { tekstBeleske, zaNaplatu } from './dokumenti';
import type { LokalniPodsetnik } from './storage';

const cifra = (n: number) => n.toLocaleString('sr-RS');

function tekstPoruke(b: LokalniPodsetnik): string {
  const rok = b.rok_datum ? new Date(b.rok_datum) : null;
  if (b.tip_zabelezke === 'nabavka') {
    return [b.naslov || 'Lista za nabavku', ...(b.stavke || []).map(s => `${s.kupljeno ? '[x]' : '[ ]'} ${s.opis}${s.kolicina ? ` (${s.kolicina})` : ''}`)].join('\n');
  }
  const pozdrav = `Pozdrav${b.klijent_ime ? ' ' + b.klijent_ime : ''},`;
  if (b.tip_zabelezke === 'zakazano') {
    const kada = rok ? rok.toLocaleString('sr-RS', { dateStyle: 'short', timeStyle: 'short' }) : 'u dogovorenom terminu';
    return `${pozdrav} potvrđujem termin${b.lokacija ? ` na adresi ${b.lokacija}` : ''} (${kada}): ${b.opis_zadatka || 'dogovoreni posao'}. Vidimo se!`;
  }
  const redovi = [pozdrav];
  if (b.stavke?.length) {
    redovi.push('specifikacija radova:', ...b.stavke.map(s => `- ${s.opis}: ${cifra(s.iznos)} ${s.valuta}`), `Ukupno${b.obracunaj_pdv ? ' sa PDV-om' : ''}: ${cifra(zaNaplatu(b))} ${b.valuta}`);
  } else {
    redovi.push(`zabeležen je posao: ${b.opis_zadatka}.`);
    if (b.iznos > 0) redovi.push(`Iznos: ${cifra(zaNaplatu(b))} ${b.valuta}.`);
  }
  redovi.push(`Rok: ${rok ? rok.toLocaleDateString('sr-RS') : 'uskoro'}.`);
  return redovi.join('\n');
}

/** Sistemski meni za slanje. Na računaru bez tog menija tekst se kopira. Vraća false ako je korisnik odustao. */
export async function podeliTekst(b: LokalniPodsetnik): Promise<boolean> {
  const message = tekstBeleske(b);
  const title = b.naslov || 'Beleška';
  if (Platform.OS !== 'web') return (await Share.share({ message, title }, { dialogTitle: title })).action !== Share.dismissedAction;
  if (navigator.share) {
    try { await navigator.share({ title, text: message }); return true; } catch (e: any) {
      if (e?.name === 'AbortError') return false; // korisnik je odustao
    }
  }
  await navigator.clipboard.writeText(message);
  Alert.alert('Tekst je kopiran', 'Nalepite ga gde želite.');
  return true;
}

/** WhatsApp poruka klijentu, a ako WhatsApp ne može da se otvori, SMS. */
export function posaljiPoruku(b: LokalniPodsetnik) {
  const poruka = encodeURIComponent(tekstPoruke(b));
  let broj = (b.klijent_telefon || '').replace(/[^\d]/g, '');
  if (broj.startsWith('0')) broj = '381' + broj.slice(1);
  Linking.openURL(`https://wa.me/${broj}?text=${poruka}`)
    .catch(() => Linking.openURL(`sms:${b.klijent_telefon || ''}?body=${poruka}`).catch(() => {}));
}
