import * as SQLite from 'expo-sqlite';
import type { LokalniPodsetnik } from './storage';
import { obrisiIzBaze, pripremiBazu, sveIzBaze, upisiUBazu } from './beleskeSql';

let otvorena: Promise<SQLite.SQLiteDatabase> | null = null;

function baza(stare: () => Promise<LokalniPodsetnik[]>) {
  if (!otvorena) {
    otvorena = (async () => {
      const db = await SQLite.openDatabaseAsync('zapisito.db');
      await db.execAsync('PRAGMA journal_mode = WAL');
      await pripremiBazu(db as any, stare);
      return db;
    })();
    // Neuspeh ne sme da ostane zapamćen, sledeći pokušaj otvara bazu ponovo
    otvorena.catch(() => { otvorena = null; });
  }
  return otvorena;
}

/** Android i iOS: SQLite baza, svaka beleška je poseban red. */
export const BeleskeBaza = {
  sve: async (stare: () => Promise<LokalniPodsetnik[]>) => sveIzBaze((await baza(stare)) as any),
  upisi: async (b: LokalniPodsetnik[], stare: () => Promise<LokalniPodsetnik[]>) => upisiUBazu((await baza(stare)) as any, b),
  obrisi: async (u: string[], stare: () => Promise<LokalniPodsetnik[]>) => obrisiIzBaze((await baza(stare)) as any, u)
};
