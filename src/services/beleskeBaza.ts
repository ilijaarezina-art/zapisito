import AsyncStorage from '@react-native-async-storage/async-storage';
import type { LokalniPodsetnik } from './storage';

const KLJUC = 'zapisito_beleske_v2';

async function procitaj(stare: () => Promise<LokalniPodsetnik[]>): Promise<LokalniPodsetnik[]> {
  const raw = await AsyncStorage.getItem(KLJUC);
  return raw === null ? stare() : JSON.parse(raw);
}

/** Web: memorija pretraživača (SQLite za web je u Expo-u još eksperimentalan). */
export const BeleskeBaza = {
  sve: procitaj,
  async upisi(beleske: LokalniPodsetnik[], stare: () => Promise<LokalniPodsetnik[]>) {
    const mapa = new Map((await procitaj(stare)).map(b => [b.uuid_lokalni, b]));
    beleske.forEach(b => mapa.set(b.uuid_lokalni, b));
    await AsyncStorage.setItem(KLJUC, JSON.stringify([...mapa.values()]));
  },
  async obrisi(uuidovi: string[], stare: () => Promise<LokalniPodsetnik[]>) {
    const ostale = (await procitaj(stare)).filter(b => !uuidovi.includes(b.uuid_lokalni));
    await AsyncStorage.setItem(KLJUC, JSON.stringify(ostale));
  }
};
