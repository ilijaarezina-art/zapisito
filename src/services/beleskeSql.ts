import type { LokalniPodsetnik } from './storage';

/** Deo expo-sqlite baze koji koristimo (u testovima ga menja node:sqlite). */
export interface SqlBaza {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: any[]): Promise<unknown>;
  getAllAsync<T>(sql: string): Promise<T[]>;
  withTransactionAsync(rad: () => Promise<void>): Promise<void>;
}

const UPIS = 'INSERT OR REPLACE INTO beleske (uuid, vlasnik_id, kreirano, json) VALUES (?, ?, ?, ?)';
const red = (b: LokalniPodsetnik) => [b.uuid_lokalni, b.vlasnik_id ?? null, b.kreirano_na_uredjaju || '', JSON.stringify(b)];

/**
 * Pravi tabelu i jednom prenosi stare beleške. Prenos i oznaka da je završen su u istoj
 * transakciji: ako se aplikacija ugasi na pola, sledeći put kreće ispočetka.
 */
export async function pripremiBazu(db: SqlBaza, stareBeleske: () => Promise<LokalniPodsetnik[]>): Promise<void> {
  const [{ user_version }] = await db.getAllAsync<{ user_version: number }>('PRAGMA user_version');
  if (user_version >= 1) return;
  const stare = await stareBeleske();
  await db.withTransactionAsync(async () => {
    await db.execAsync(
      'CREATE TABLE IF NOT EXISTS beleske (uuid TEXT PRIMARY KEY NOT NULL, vlasnik_id INTEGER, kreirano TEXT NOT NULL, json TEXT NOT NULL)'
    );
    for (const b of stare) await db.runAsync(UPIS, red(b));
    await db.execAsync('PRAGMA user_version = 1');
  });
}

export async function sveIzBaze(db: SqlBaza): Promise<LokalniPodsetnik[]> {
  const redovi = await db.getAllAsync<{ json: string }>('SELECT json FROM beleske');
  return redovi.map(r => JSON.parse(r.json));
}

export async function upisiUBazu(db: SqlBaza, beleske: LokalniPodsetnik[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const b of beleske) await db.runAsync(UPIS, red(b));
  });
}

export async function obrisiIzBaze(db: SqlBaza, uuidovi: string[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const u of uuidovi) await db.runAsync('DELETE FROM beleske WHERE uuid = ?', [u]);
  });
}
