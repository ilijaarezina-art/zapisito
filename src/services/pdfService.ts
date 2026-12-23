import { Alert } from 'react-native';
import { podeliPdf } from './datoteke';
import { htmlPredracuna, nazivFajla } from './dokumenti';
import { KorisnikCache, LokalniPodsetnik, StorageService } from './storage';

export const PdfService = {
  async generisiIDeliPdf(posao: LokalniPodsetnik, korisnik: KorisnikCache | null): Promise<void> {
    if (!korisnik || !(await StorageService.imaPretplatu())) {
      Alert.alert(
        'Poslovni PDF je deo pretplate',
        'Beleške su besplatne i neograničene. Za predračune u PDF-u i čuvanje na serveru potrebni su nalog i aktivna pretplata.'
      );
      return;
    }
    await podeliPdf(htmlPredracuna(posao, korisnik.ime || korisnik.korisnicko_ime), nazivFajla(posao, 'pdf'));
  }
};
