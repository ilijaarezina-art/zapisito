import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { idemPoSliku, vratioSeSaSlikom } from './pinPauza';
import { NAJVECA_SLIKA, novaOznaka, Slicica, velicina } from './slikeLogika';

/** Telefon: slike su fajlovi u prostoru aplikacije, koji druge aplikacije ne vide. */
const folder = () => new Directory(Paths.document, 'slike');
function fajl(id: string) {
  const d = folder();
  if (!d.exists) d.create({ intermediates: true, idempotent: true });
  return new File(d, `${id}.jpg`);
}

export async function uriSlike(id: string): Promise<string | null> { const f = fajl(id); return f.exists ? f.uri : null; }
export async function base64Slike(id: string): Promise<string | null> { const f = fajl(id); return f.exists ? (await f.base64()).replace(/\s/g, '') : null; }
export async function upisiSliku(id: string, base64: string): Promise<void> {
  // Prvo u privremeni fajl, da prekid usred upisa ne ostavi pola slike
  const t = new File(Paths.cache, `${id}.deo`);
  t.create({ overwrite: true });
  t.write(base64, { encoding: 'base64' });
  const f = fajl(id);
  if (f.exists) f.delete();
  await t.move(f);
}
export async function sveSlike(): Promise<string[]> {
  const d = folder();
  return d.exists ? d.list().filter((x): x is File => x instanceof File && x.name.endsWith('.jpg')).map(x => x.name.slice(0, -4)) : [];
}
export async function obrisiSlike(ids: string[]): Promise<void> {
  for (const id of ids) try { const f = fajl(id); if (f.exists) f.delete(); } catch (e) { /* biće obrisana sledeći put */ }
}

export const imaKameru = () => true;

/** Smanjuje sliku i pravi novi JPG, pa podaci o mestu i vremenu snimanja ne ostaju u njoj. */
async function smanji(uri: string): Promise<Slicica> {
  const cela = await ImageManipulator.manipulate(uri).renderAsync();
  const { s, v } = velicina(cela.width, cela.height);
  const mala = s < cela.width ? await ImageManipulator.manipulate(cela).resize({ width: s, height: v }).renderAsync() : cela;
  for (const compress of [0.75, 0.5, 0.3]) {
    const nova = new File((await mala.saveAsync({ format: SaveFormat.JPEG, compress })).uri);
    if (nova.size > NAJVECA_SLIKA) { nova.delete(); continue; }
    const id = novaOznaka();
    await nova.move(fajl(id));
    return { id, s, v };
  }
  throw new Error();
}

async function preuzmi(izabrane: ImagePicker.ImagePickerAsset[], najvise: number): Promise<Slicica[]> {
  const nove: Slicica[] = [];
  for (const a of izabrane.slice(0, najvise)) {
    try { nove.push(await smanji(a.uri)); } catch (e) { /* poruka ispod */ }
    // Privremena kopija u punoj veličini, sa podacima o mestu, ne ostaje
    try { const f = new File(a.uri); if (a.uri.includes('/cache/') && f.exists) f.delete(); } catch (e) { /* sistem je briše sam */ }
  }
  if (izabrane.length && !nove.length) throw new Error('Ova slika ne može da se otvori ili nema dovoljno mesta na telefonu. Izaberite drugu.');
  return nove;
}

const CEKA = 'zapisito_slika_za_v1';
/** Slabiji telefon ume da ugasi aplikaciju dok je kamera otvorena. Slika se tada preuzima pri sledećem pokretanju. */
export async function vratiPrekinutu(): Promise<{ uuid: string; slike: Slicica[] } | null> {
  const uuid = await AsyncStorage.getItem(CEKA);
  if (!uuid) return null;
  await AsyncStorage.removeItem(CEKA);
  const r = await ImagePicker.getPendingResultAsync();
  return r && 'assets' in r && r.assets?.length ? { uuid, slike: await preuzmi(r.assets, 1) } : null;
}

/** Prazan spisak znači da je korisnik odustao. */
export async function izaberiSlike(kamera: boolean, najvise: number, uuid: string): Promise<Slicica[]> {
  const o: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], exif: false, quality: 1 };
  if (kamera) {
    if (Platform.OS === 'android' && Number(Platform.Version) < 29) throw new Error('Na ovom telefonu slikajte aplikacijom za kameru, pa ovde izaberite „Izaberi iz galerije“.');
    const d = await ImagePicker.requestCameraPermissionsAsync();
    if (!d.granted) throw new Error('Kamera nije dozvoljena. Dozvolite je u podešavanjima telefona, pod Aplikacije, ZapišiTo, Dozvole. Možete i da izaberete sliku iz galerije.');
  }
  idemPoSliku();
  await AsyncStorage.setItem(CEKA, uuid);
  try {
    const r = kamera ? await ImagePicker.launchCameraAsync(o)
      : await ImagePicker.launchImageLibraryAsync({ ...o, allowsMultipleSelection: najvise > 1, selectionLimit: najvise });
    return r.canceled ? [] : await preuzmi(r.assets, najvise);
  } finally {
    await AsyncStorage.removeItem(CEKA);
    // Povratak u aplikaciju se javlja trenutak posle rezultata
    setTimeout(vratioSeSaSlikom, 1500);
  }
}

export async function podeliSliku(id: string): Promise<void> {
  const uri = await uriSlike(id);
  if (!uri) throw new Error('Fotografija još nije stigla na ovaj uređaj.');
  // Deli se kopija sa razumljivim nazivom
  const f = new File(Paths.cache, 'ZapisiTo fotografija.jpg');
  if (f.exists) f.delete();
  await new File(uri).copy(f);
  await Sharing.shareAsync(f.uri, { mimeType: 'image/jpeg', dialogTitle: 'Pošalji fotografiju' });
}
