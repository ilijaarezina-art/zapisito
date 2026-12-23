import { podesavanja, promeniPodesavanja } from './podesavanja';
import { NAJVISE_PROBA } from './pretplata';
import { StorageService } from './storage';

export const DEFAULT_API_URL = 'https://bookmymusic.rs/zapisito/api.php';

export interface RezultatSinhronizacije {
  uspeh: boolean;
  poruka: string;
  /** Token je istekao ili je iz stare verzije: korisnik treba ponovo da se prijavi. */
  potrebnaPrijava?: boolean;
  /** Koliko beležaka je ostalo u dve verzije, jer je isto mesto menjano na dva uređaja. */
  kopija?: number;
}

function posalji(akcija: string, token: string, telo: object) {
  return fetch(`${DEFAULT_API_URL}?action=${akcija}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(telo)
  });
}

let osvezeno = 0;
let uToku: Promise<RezultatSinhronizacije> | null = null;

export const SyncService = {
  /** Podešavanja koja važe za sve korisnike. Radi i bez naloga; bez interneta ostaje poslednje poznato. */
  async osveziPodesavanja(odmah = false): Promise<void> {
    if (!odmah && Date.now() - osvezeno < 5 * 60000) return;
    osvezeno = Date.now();
    try {
      const r = await fetch(`${DEFAULT_API_URL}?action=podesavanja`);
      const broj = (await r.json())?.podesavanja?.probnih_snimanja;
      if (r.ok && Number.isInteger(broj) && broj >= 0 && broj <= NAJVISE_PROBA && broj !== podesavanja().brojProba) promeniPodesavanja({ brojProba: broj });
    } catch (e) { osvezeno = 0; }
  },

  /** Ako sinhronizacija već traje, vraća nju umesto da pokrene drugu. */
  izvrsiSinhronizaciju(): Promise<RezultatSinhronizacije> {
    if (!uToku) uToku = sinhronizuj().finally(() => { uToku = null; });
    return uToku;
  },

  async pozovi(akcija: string, token: string, telo: object): Promise<{ ok: boolean; poruka: string }> {
    try {
      const r = await posalji(akcija, token, telo);
      const d = await r.json().catch(() => ({}));
      return { ok: r.ok, poruka: d.message || (r.ok ? '' : 'Server nije prihvatio zahtev.') };
    } catch (e) {
      return { ok: false, poruka: 'Nema veze sa serverom. Pokušajte ponovo.' };
    }
  },

  async odjaviSaServera(token: string): Promise<void> {
    try { await posalji('logout', token, {}); } catch (e) { /* bez interneta: token sam ističe */ }
  }
};

async function sinhronizuj(krug = 1, ranijihKopija = 0): Promise<RezultatSinhronizacije> {
  try {
    const korisnik = await StorageService.getKorisnik();
    if (!korisnik?.token) {
      return { uspeh: false, poruka: 'Beleške su sačuvane na ovom uređaju. Za rezervnu kopiju se prijavite.' };
    }

    const imaoPretplatu = await StorageService.imaPretplatu();
    const potvrdjena = [];
    for (const b of await StorageService.getBrisanja(korisnik.id)) {
      const r = await posalji('delete_podsetnik', korisnik.token, { uuid_lokalni: b.uuid, verzija: b.verzija });
      if (!r.ok) break;
      const d = await r.json().catch(() => ({}));
      // Na drugom uređaju je u međuvremenu menjana: ostaje i vraća se ovamo
      if (d.zadrzano) await StorageService.potvrdiBrisanje(b.uuid);
      else potvrdjena.push(b);
    }

    const unosi = await StorageService.getZaSlanje(korisnik.id);
    const poslato = new Map(unosi.map(b => [b.uuid_lokalni, b]));
    const odgovor = await posalji('sync', korisnik.token, {
      verzija_api: 3,
      lokalni_unosi: unosi.map(({ osnova, izKopije, izmenjeno, ...b }) => b)
    });
    const podaci = await odgovor.json().catch(() => ({}));
    if (!odgovor.ok) {
      return {
        uspeh: false,
        poruka: podaci.message || 'Greška u komunikaciji sa serverom.',
        potrebnaPrijava: odgovor.status === 401
      };
    }

    // Korisnik se možda odjavio ili promenio nalog dok je odgovor putovao
    const i_dalje = await StorageService.getKorisnik();
    if (i_dalje?.id !== korisnik.id) return { uspeh: false, poruka: 'Nalog je promenjen.' };

    const ishod = await StorageService.primeniSinhronizaciju(podaci, poslato, potvrdjena, korisnik.id);
    for (const b of potvrdjena) await StorageService.potvrdiBrisanje(b.uuid);

    if (podaci.licenca) {
      await StorageService.sacuvajLicencu({
        token_active: podaci.licenca.token_active,
        token_expires_at: podaci.licenca.token_expires_at,
        besplatni_unosi_iskorisceno: podaci.licenca.besplatni_unosi_iskorisceno,
        poslednja_sinhronizacija: podaci.licenca.server_vreme || new Date().toISOString()
      });
    }
    if (podaci.potrebna_prijava) {
      return { uspeh: false, poruka: 'Prijavite se ponovo da bi se beleške čuvale na serveru.', potrebnaPrijava: true };
    }
    const imaPretplatu = await StorageService.imaPretplatu();
    // Pretplata je upravo aktivirana: pošalji odmah i beleške koje su dosad bile samo na telefonu
    // Isto važi i za tek spojene beleške, da ih drugi uređaj dobije bez čekanja
    const kopija = ranijihKopija + ishod.kopija;
    if (krug < 3 && ((imaPretplatu && !imaoPretplatu) || ishod.spojeno)) return sinhronizuj(krug + 1, kopija);
    const preostalo = (await StorageService.getZaSlanje(korisnik.id)).length;
    return {
      uspeh: true,
      kopija,
      poruka: imaPretplatu
        ? preostalo
          ? `Još ${preostalo} beleški čeka slanje na server. Sačuvane su na ovom uređaju.`
          : 'Sve beleške su sačuvane i na serveru.'
        : 'Beleške su sačuvane na ovom uređaju. Čuvanje novih na serveru je deo pretplate.'
    };
  } catch (e) {
    return { uspeh: false, poruka: 'Nema veze sa serverom. Beleške su sačuvane na ovom uređaju.' };
  }
}
