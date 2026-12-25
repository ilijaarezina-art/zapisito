import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { ispravanLogo, LOGO_SIRINA, LOGO_VISINA, LOS_LOGO } from './firma';

const MIME = { txt: 'text/plain', json: 'application/json', pdf: 'application/pdf' };

async function podeliFajl(f: File, vrsta: keyof typeof MIME) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Deljenje nije dostupno na ovom telefonu.');
  await Sharing.shareAsync(f.uri, { mimeType: MIME[vrsta], dialogTitle: f.name });
}

/** Android otvara izbor: Drive, poruka, mejl ili čuvanje u fajlovima. */
export async function sacuvajFajl(naziv: string, sadrzaj: string, vrsta: 'txt' | 'json'): Promise<void> {
  const f = new File(Paths.cache, naziv);
  f.create({ overwrite: true });
  f.write(sadrzaj);
  await podeliFajl(f, vrsta);
}

/** A4; bez ovoga telefon pravi američki format papira. */
export async function podeliPdf(html: string, naziv: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
  const f = new File(Paths.cache, naziv);
  if (f.exists) f.delete();
  await new File(uri).move(f);
  await podeliFajl(f, 'pdf');
}

/** Logo se smanjuje na veličinu koja je dovoljna za štampu. Vraća sliku upisanu u tekst, ili null ako je izbor otkazan. */
export async function izaberiLogo(): Promise<string | null> {
  const r = await File.pickFileAsync({ mimeTypes: ['image/*'] });
  if (r.canceled) return null;
  // Izabrani fajl može da bude u oblaku, pa se obrađuje kopija na telefonu
  const kopija = new File(Paths.cache, 'logo');
  try {
    kopija.create({ overwrite: true });
    kopija.write(new Uint8Array(await r.result.arrayBuffer()));
    const cela = await ImageManipulator.manipulate(kopija.uri).renderAsync();
    const x = Math.min(1, LOGO_SIRINA / cela.width, LOGO_VISINA / cela.height);
    const mala = x < 1 ? await ImageManipulator.manipulate(cela).resize({ width: Math.max(1, Math.round(cela.width * x)), height: Math.max(1, Math.round(cela.height * x)) }).renderAsync() : cela;
    for (const [format, vrsta] of [[SaveFormat.PNG, 'png'], [SaveFormat.JPEG, 'jpeg']] as const) {
      const s = await mala.saveAsync({ base64: true, format, compress: format === SaveFormat.PNG ? 1 : 0.85 });
      const t = `data:image/${vrsta};base64,${(s.base64 || '').replace(/\s/g, '')}`;
      if (ispravanLogo(t)) return t;
    }
  } catch (e) { /* poruka ispod govori šta da se uradi */ } finally {
    if (kopija.exists) kopija.delete();
  }
  throw new Error(LOS_LOGO);
}

/** Vraća sadržaj izabranog fajla, ili null ako je izbor otkazan. */
export async function izaberiFajl(): Promise<string | null> {
  const r = await File.pickFileAsync();
  return r.canceled ? null : r.result.text();
}
