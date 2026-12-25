import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { izaberiFajl, sacuvajFajl } from '../services/datoteke';
import { base64Slike, sveSlike, upisiSliku } from '../services/slike';
import { NAJVECA_KOPIJA } from '../services/slikeLogika';
import { firmaIzKopije, slikeIzKopije, izvozTeksta, napraviKopiju, procitajKopiju } from '../services/dokumenti';
import { usePodesavanja } from '../services/podesavanja';
import { uskladiPodsetnike } from '../services/podsetnici';
import { uKorpi } from '../services/pregled';
import { BESPLATNO, pretplataVazi, stanjePretplate } from '../services/pretplata';
import { KorisnikCache, LicencaCache, StorageService } from '../services/storage';
import { SyncService } from '../services/sync';
import { Dugme, DugmeIkona } from '../ui/Dugmad';
import PregledPretplate from '../ui/PregledPretplate';
import { uzProbu } from '../ui/probe';
import { B, potvrdi, SIRINA_TEKSTA, stilovi } from '../ui/tema';

export default function NalogScreen({ korisnik, onNazad, onPrijava, onAdmin, onOdjava, onPromena }: {
  korisnik: KorisnikCache | null;
  onNazad: () => void; onPrijava: () => void; onAdmin: () => void; onOdjava: (nalogObrisan?: boolean) => void;
  onPromena: (k: KorisnikCache) => void;
}) {
  const ivice = useSafeAreaInsets();
  const [licenca, setLicenca] = useState<LicencaCache | null>(null);
  const [radi, setRadi] = useState(false);
  const [poruka, setPoruka] = useState('');
  const [ime, setIme] = useState(korisnik?.ime || '');
  const [email, setEmail] = useState('');
  const [telefon, setTelefon] = useState('');
  const [lozinka, setLozinka] = useState('');
  const [vidljiva, setVidljiva] = useState(false);

  useEffect(() => { StorageService.getLicenca().then(setLicenca); }, []);

  const sacuvajNaServer = async () => {
    setRadi(true);
    const r = await SyncService.izvrsiSinhronizaciju();
    setLicenca(await StorageService.getLicenca());
    setPoruka(r.poruka);
    setRadi(false);
  };

  const uz = (radi: () => Promise<unknown>) => async () => {
    try { await radi(); } catch (e: any) { Alert.alert('Nije uspelo', e?.message || 'Pokušajte ponovo.'); }
  };
  const dan = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const izveziTekst = uz(() => uzProbu('kopija', async () => {
    const sve = (await StorageService.getSviPodsetnici()).filter(b => !uKorpi(b) && !b.meta?.sablon);
    if (!sve.length) { Alert.alert('Nema beležaka', 'Prvo zapišite nešto.'); return false; }
    await sacuvajFajl(`ZapisiTo ${dan()}.txt`, izvozTeksta(sve), 'txt');
  }));
  const napravi = uz(() => uzProbu('kopija', async () => {
    const sve = await StorageService.getSviPodsetnici();
    const firma = await StorageService.getFirma();
    if (!sve.length && !firma.naziv) { Alert.alert('Nema beležaka', 'Prvo zapišite nešto.'); return false; }
    const slike: Record<string, string> = {};
    let velicina = 0, izostale = 0;
    for (const { id } of sve.filter(b => b.deljeno?.uloga !== 'clan').flatMap(b => b.meta?.slike || [])) {
      const t = slike[id] ? null : await base64Slike(id);
      if (!t) continue;
      if (velicina + t.length > NAJVECA_KOPIJA) { izostale++; continue; }
      slike[id] = t;
      velicina += t.length;
    }
    await sacuvajFajl(`ZapisiTo kopija ${dan()}.json`, napraviKopiju(sve, firma, slike), 'json');
    if (izostale) Alert.alert('Kopija je napravljena', `Fotografija koje nisu stale u nju: ${izostale}. Beleške su sve tu.`);
  }));
  const vrati = uz(async () => {
    const sadrzaj = await izaberiFajl();
    if (sadrzaj == null) return;
    const kopija = procitajKopiju(sadrzaj);
    // Prvo slike, da beleška ne bude bez njih ako se vraćanje prekine
    const ima = new Set(await sveSlike());
    for (const [id, t] of slikeIzKopije(sadrzaj)) if (!ima.has(id)) await upisiSliku(id, t);
    const novih = await StorageService.vratiIzKopije(kopija);
    StorageService.ocistiSlike();
    // Kao i beleške: ono što je već upisano na uređaju kopija ne menja
    const firma = firmaIzKopije(sadrzaj);
    const saFirmom = !!firma && !(await StorageService.getFirma()).naziv;
    if (saFirmom) await StorageService.sacuvajFirmu(firma);
    await uskladiPodsetnike();
    Alert.alert('Kopija je učitana', `${saFirmom ? 'Vraćeni su podaci firme. ' : ''}Vraćeno beležaka: ${novih}. Već postoji na uređaju: ${kopija.length - novih}.`);
  });

  const sacuvajProfil = async () => {
    if (!korisnik) return;
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return Alert.alert('Neispravna mejl adresa', 'Upišite je kao petar@gmail.com.');
    if (telefon.trim() && !/^(\+3810?6|06)\d{6,8}$/.test(telefon.replace(/[\s\-\/]/g, ''))) return Alert.alert('Neispravan broj telefona', 'Broj treba da počinje sa 06 ili +3816.');
    if (!korisnik.privremena_lozinka && lozinka.trim() && lozinka.trim().length < 6) return Alert.alert('Prekratka lozinka', 'Nova lozinka mora da ima najmanje 6 znakova.');
    setRadi(true);
    const r = await SyncService.pozovi('update_profile', korisnik.token, {
      ime: ime.trim(),
      // Prazna polja se ne šalju, da ne obrišu ono što je već na nalogu
      ...(email.trim() ? { email: email.trim() } : {}),
      ...(telefon.trim() ? { broj_telefona: telefon.trim() } : {}),
      ...(lozinka.trim() && !korisnik.privremena_lozinka ? { nova_lozinka: lozinka.trim() } : {})
    });
    setRadi(false);
    if (!r.ok) return Alert.alert('Nije sačuvano', r.poruka);
    const novi = { ...korisnik, ime: ime.trim() || null };
    await StorageService.sacuvajKorisnika(novi);
    onPromena(novi);
    if (!korisnik.privremena_lozinka) setLozinka('');
    Alert.alert('Sačuvano', 'Podaci naloga su izmenjeni.');
  };

  const sacuvajLozinku = async () => {
    if (!korisnik) return;
    if (lozinka.trim().length < 6) return Alert.alert('Prekratka lozinka', 'Nova lozinka mora da ima najmanje 6 znakova.');
    setRadi(true);
    const r = await SyncService.pozovi('update_profile', korisnik.token, { nova_lozinka: lozinka.trim() });
    setRadi(false);
    if (!r.ok) return Alert.alert('Lozinka nije promenjena', r.poruka);
    const novi = { ...korisnik, privremena_lozinka: false };
    await StorageService.sacuvajKorisnika(novi);
    onPromena(novi);
    setLozinka('');
    Alert.alert('Lozinka je promenjena', 'Od sada se prijavljujete novom lozinkom.');
  };

  const obrisiNalog = async () => {
    if (!korisnik) return;
    if (!(await potvrdi('Obrisati nalog?', 'Beleške i fotografije na serveru i pretplata se trajno brišu, a liste koje delite nestaju i ostalima. Beleške na ovom uređaju ostaju.', 'Obriši nalog'))) return;
    const r = await SyncService.pozovi('delete_account', korisnik.token, {});
    if (!r.ok) return Alert.alert('Nalog nije obrisan', r.poruka);
    await StorageService.odvojOdNaloga(korisnik.id);
    await StorageService.obrisiProbe(korisnik.id);
    onOdjava(true);
  };

  const vazi = pretplataVazi(licenca);
  const { probe } = usePodesavanja();
  const naServeru = vazi || probe.server === BESPLATNO;
  const stanje = stanjePretplate(licenca);
  const polje = (naziv: string, v: string, set: (x: string) => void, jos: object = {}) => (
    <View style={st.polje}>
      <Text style={st.oznaka}>{naziv}</Text>
      <TextInput style={st.unos} value={v} onChangeText={set} accessibilityLabel={naziv} placeholderTextColor={B.prigusen} {...jos} />
    </View>
  );

  return (
    <View style={[st.ekran, { paddingTop: ivice.top }]}>
      <View style={st.vrh}>
        <DugmeIkona ikona="nazad" naziv="Nazad" onPress={onNazad} />
        <Text style={st.naslov} accessibilityRole="header">Nalog i pretplata</Text>
      </View>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[st.sadrzaj, { paddingBottom: 32 + ivice.bottom }]} keyboardShouldPersistTaps="handled">
          {korisnik?.privremena_lozinka && (
            <View style={[st.blok, st.vazno]}>
              <Text style={st.podnaslov}>Promenite privremenu lozinku</Text>
              <Text style={st.tekst}>Prijavili ste se lozinkom koju vam je dao administrator. Izaberite svoju, od najmanje 6 znakova.</Text>
              {polje('Nova lozinka', lozinka, setLozinka, { secureTextEntry: !vidljiva, autoCapitalize: 'none', autoCorrect: false })}
              <Dugme tekst={vidljiva ? 'Sakrij lozinku' : 'Prikaži lozinku'} vrsta="sporedno" onPress={() => setVidljiva(!vidljiva)} />
              <Dugme tekst="Sačuvaj lozinku" onemoguceno={radi || !lozinka.trim()} onPress={sacuvajLozinku} />
            </View>
          )}
          <View style={st.blok}>
            <Text style={st.podnaslov}>{!korisnik ? 'Koristite besplatnu verziju' : stanje.naziv}</Text>
            <Text style={st.tekst}>
              {!korisnik
                ? 'Beleške se čuvaju na ovom uređaju, bez ograničenja i bez naloga.' + (naServeru ? ' Sa besplatnim nalogom se čuvaju i na serveru.' : ' Besplatan nalog vam treba za probe i za pretplatu.')
                : naServeru
                  ? `${stanje.opis} Beleške se čuvaju na ovom uređaju i na serveru.`
                  : `${stanje.opis} Nove beleške se čuvaju samo na ovom uređaju, bez ograničenja broja.`}
            </Text>
            {!!poruka && <Text style={st.tekst} accessibilityLiveRegion="polite">{poruka}</Text>}
            {korisnik
              ? <Dugme tekst={naServeru ? (radi ? 'Čuva se...' : 'Sačuvaj na server sada') : (radi ? 'Proverava se...' : 'Proveri pretplatu')} onemoguceno={radi} vrsta="sporedno" onPress={sacuvajNaServer} />
              : <Dugme tekst="Prijava ili registracija" onPress={onPrijava} />}
          </View>

          <View style={st.blok}>
            <Text style={st.podnaslov}>Šta je besplatno, a šta uz pretplatu</Text>
            <PregledPretplate licno />
          </View>

          <View style={st.blok}>
            <Text style={st.podnaslov}>Izvoz i rezervna kopija</Text>
            <Text style={st.tekst}>Kopija sadrži sve beleške sa bojama, oznakama, podsetnicima i fotografijama, i podatke firme. U njoj nema lista koje drugi dele sa vama. Sačuvajte je van telefona, na primer na Drive-u ili u mejlu.</Text>
            <Dugme tekst="Napravi rezervnu kopiju" vrsta="sporedno" onPress={napravi} />
            <Dugme tekst="Vrati beleške iz kopije" vrsta="sporedno" onPress={vrati} />
            <Dugme tekst="Izvezi sve kao tekst" vrsta="sporedno" onPress={izveziTekst} />
          </View>

          {korisnik && (
            <>
              <View style={st.blok}>
                <Text style={st.podnaslov}>{korisnik.korisnicko_ime}</Text>
                {polje('Ime i prezime', ime, setIme)}
                {polje('Novi mejl', email, setEmail, { keyboardType: 'email-address', autoCapitalize: 'none', placeholder: 'Prazno ostaje nepromenjeno' })}
                {polje('Novi broj telefona', telefon, setTelefon, { keyboardType: 'phone-pad', placeholder: 'Prazno ostaje nepromenjeno' })}
                {!korisnik.privremena_lozinka && polje('Nova lozinka', lozinka, setLozinka, { secureTextEntry: true, autoCapitalize: 'none', placeholder: 'Prazno ostaje nepromenjeno' })}
                <Dugme tekst="Sačuvaj izmene" onemoguceno={radi} onPress={sacuvajProfil} />
              </View>
              <View style={st.blok}>
                {korisnik.role_id === 1 && <Dugme tekst="Administracija" vrsta="sporedno" onPress={onAdmin} />}
                <Dugme tekst="Odjavi se" vrsta="sporedno" onPress={() => onOdjava()} />
                {korisnik.id !== 1 && <Dugme tekst="Obriši nalog" vrsta="opasno" onPress={obrisiNalog} />}
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = stilovi(() => ({
  ekran: { flex: 1, backgroundColor: B.podloga },
  vrh: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  naslov: { fontSize: 20, fontWeight: '700', color: B.tekst },
  sadrzaj: { width: '100%', maxWidth: SIRINA_TEKSTA, alignSelf: 'center', paddingHorizontal: 16, gap: 28, paddingTop: 8 },
  blok: { gap: 12 },
  vazno: { backgroundColor: B.akcenatSvetli, borderRadius: 14, padding: 14 },
  podnaslov: { fontSize: 18, fontWeight: '700', color: B.tekst },
  tekst: { fontSize: 15, lineHeight: 22, color: B.prigusen },
  polje: { gap: 6 },
  oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst },
  unos: { minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 16, color: B.tekst }
}));
