import { Linking } from 'react-native';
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
    redovi.push('specifikacija radova:', ...b.stavke.map(s => `- ${s.opis}: ${cifra(s.iznos)} ${s.valuta}`), `Ukupno: ${cifra(b.iznos)} ${b.valuta}`);
  } else {
    redovi.push(`zabeležen je posao: ${b.opis_zadatka}.`);
    if (b.iznos > 0) redovi.push(`Iznos: ${cifra(b.iznos)} ${b.valuta}.`);
  }
  redovi.push(`Rok: ${rok ? rok.toLocaleDateString('sr-RS') : 'uskoro'}.`);
  return redovi.join('\n');
}

/** WhatsApp poruka klijentu, a ako WhatsApp ne može da se otvori, SMS. */
export function posaljiPoruku(b: LokalniPodsetnik) {
  const poruka = encodeURIComponent(tekstPoruke(b));
  let broj = (b.klijent_telefon || '').replace(/[^\d]/g, '');
  if (broj.startsWith('0')) broj = '381' + broj.slice(1);
  Linking.openURL(`https://wa.me/${broj}?text=${poruka}`)
    .catch(() => Linking.openURL(`sms:${b.klijent_telefon || ''}?body=${poruka}`).catch(() => {}));
}
