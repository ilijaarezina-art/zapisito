import { Alert } from 'react-native';
import { Obavestenja } from './obavestenja';
import type { Podsetnik } from './podsetnikLogika';
import { StorageService } from './storage';

let red: Promise<unknown> = Promise.resolve();

/** Obaveštenja uvek nastaju iz beležaka, pa važe i izmene koje su stigle sa drugog uređaja. */
export function uskladiPodsetnike(): Promise<void> {
  const rad = red.then(async () => Obavestenja.uskladi(await StorageService.getSviPodsetnici()));
  red = rad.catch(e => console.warn('Podsetnici nisu usklađeni:', e?.message));
  return red as Promise<void>;
}

export async function postaviPodsetnik(uuid: string, p: Podsetnik | null): Promise<void> {
  await StorageService.azurirajMetu(uuid, { podsetnik: p });
  if (p && !(await Obavestenja.trazi().catch(() => false))) {
    Alert.alert('Obaveštenja su isključena', 'Podsetnik je sačuvan, ali telefon ga neće prikazati dok u podešavanjima telefona ne dozvolite obaveštenja za ZapišiTo.');
  }
  await uskladiPodsetnike();
}
