import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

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

/** Vraća sadržaj izabranog fajla, ili null ako je izbor otkazan. */
export async function izaberiFajl(): Promise<string | null> {
  const r = await File.pickFileAsync();
  return r.canceled ? null : r.result.text();
}
