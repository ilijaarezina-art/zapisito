import { Alert, Platform, Share } from 'react-native';
import { StorageService } from './storage';
import { SyncService } from './sync';

export interface StanjeListe {
  deli_se: boolean; uloga: 'vlasnik' | 'clan'; vlasnik: string;
  kod: string | null; kod_istice: string | null;
  clanovi: { id: number; ime: string; ja: boolean }[];
}
type Radnja = 'info' | 'podeli' | 'ukloni' | 'prekini' | 'napusti';

export const citkoKod = (k: string) => `${k.slice(0, 4)} ${k.slice(4)}`;
export const LINK = 'https://bookmymusic.rs/zapisito/';

/** Kod iz adrese koju je korisnik dobio u pozivu. */
export function kodIzAdrese(): string {
  if (Platform.OS !== 'web') return '';
  const kod = window.location.search.match(/[?&]lista=([A-Za-z0-9]{8})(?:&|$)/)?.[1] || '';
  // Osvežavanje stranice ne sme ponovo da otvori poziv
  if (kod) window.history.replaceState(window.history.state, '', window.location.pathname);
  return kod.toUpperCase();
}

async function pozovi(telo: object): Promise<any> {
  const k = await StorageService.getKorisnik();
  if (!k) throw new Error('Prijavite se na nalog, pa pokušajte ponovo.');
  const r = await SyncService.pozovi('lista', k.token, telo);
  if (!r.ok) throw new Error(r.poruka);
  if (r.podaci?.status !== 'success') throw new Error('Zajedničke liste još nisu dostupne na serveru. Pokušajte kasnije.');
  return r.podaci;
}

export const listaRadnja = (uuid: string, radnja: Radnja, jos: object = {}): Promise<StanjeListe> => pozovi({ uuid_lokalni: uuid, radnja, ...jos });

/** Uključuje deljenje. Lista prvo mora da bude na serveru, da bi drugi imali šta da otvore. */
export async function podeliListu(uuid: string): Promise<StanjeListe> {
  if (!(await StorageService.getPodsetnik(uuid))?.meta?.deljena) await StorageService.azurirajMetu(uuid, { deljena: true });
  const r = await SyncService.izvrsiSinhronizaciju();
  // Sinhronizacija koja je već trajala možda je krenula pre ove izmene
  if (!(await StorageService.getPodsetnik(uuid))?.server_id) await SyncService.izvrsiSinhronizaciju();
  if (!(await StorageService.getPodsetnik(uuid))?.server_id) throw new Error(r.uspeh ? 'Lista još nije stigla na server. Pokušajte ponovo za koji trenutak.' : r.poruka);
  const s = await listaRadnja(uuid, 'podeli');
  await SyncService.izvrsiSinhronizaciju();
  return s;
}

export async function prekiniListu(uuid: string): Promise<void> {
  await listaRadnja(uuid, 'prekini');
  await StorageService.azurirajMetu(uuid, { deljena: false });
  await SyncService.izvrsiSinhronizaciju();
}

/** Vraća oznaku liste kojoj se korisnik pridružio. */
export async function pridruziSe(kod: string): Promise<string> {
  const { uuid_lokalni } = await pozovi({ radnja: 'pridruzi', kod });
  for (let i = 0; i < 2 && !(await StorageService.getPodsetnik(uuid_lokalni)); i++) await SyncService.izvrsiSinhronizaciju();
  if (!(await StorageService.getPodsetnik(uuid_lokalni))) throw new Error('Pridružili ste se, ali lista još nije stigla. Proverite internet, pojaviće se na početnom ekranu.');
  return uuid_lokalni;
}

export async function posaljiPoziv(naslov: string, kod: string): Promise<void> {
  const message = `Pozivam vas na zajedničku listu${naslov.trim() ? ` „${naslov.trim()}“` : ''} u aplikaciji ZapišiTo. Kod važi 7 dana.\n\nKod: ${citkoKod(kod)}\n\nNa računaru ili u pregledaču otvorite:\n${LINK}?lista=${kod}\n\nU aplikaciji na telefonu dodirnite „Novo“, pa „Pridruži se zajedničkoj listi“, i upišite kod.`;
  if (Platform.OS !== 'web') return void (await Share.share({ message }, { dialogTitle: 'Pošalji poziv' }));
  if (navigator.share) try { return await navigator.share({ text: message }); } catch (e: any) { if (e?.name === 'AbortError') return; }
  await navigator.clipboard.writeText(message);
  Alert.alert('Poziv je kopiran', 'Nalepite ga u poruku ili mejl.');
}
