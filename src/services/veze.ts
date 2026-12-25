import { Linking, Platform } from 'react-native';

export const pozovi = (telefon: string) => { Linking.openURL(`tel:${telefon.replace(/[^\d+]/g, '')}`).catch(() => {}); };

/** Na telefonu otvara aplikaciju za mape koju korisnik ima, a u pregledaču OpenStreetMap. */
export const naMapi = (adresa: string) => {
  const q = encodeURIComponent(adresa.trim());
  Linking.openURL(Platform.OS === 'android' ? `geo:0,0?q=${q}` : `https://www.openstreetmap.org/search?query=${q}`).catch(() => {});
};
