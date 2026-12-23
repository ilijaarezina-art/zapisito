import { Alert } from 'react-native';
import { podeliPdf } from './datoteke';
import { htmlPredracuna, nazivFajla } from './dokumenti';
import { KorisnikCache, LokalniPodsetnik, StorageService } from './storage';

export const PdfService = {
  async generisiIDeliPdf(posao: LokalniPodsetnik, korisnik: KorisnikCache | null): Promise<void> {
    if (!korisnik || !(await StorageService.imaPretplatu())) {
      Alert.alert(
        'Predračun u PDF-u je deo pretplate',
        'Posao je sačuvan i možete da ga podelite kao tekst. Šta je besplatno, a šta uz pretplatu, piše u meniju, pod „Nalog i pretplata“.'
      );
      return;
    }
    await podeliPdf(htmlPredracuna(posao, korisnik.ime || korisnik.korisnicko_ime), nazivFajla(posao, 'pdf'));
  }
};
