import React, { useState, useEffect } from 'react';
import {
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Linking,
  KeyboardAvoidingView,
  Platform,
  ScrollView
} from 'react-native';
import { StorageService, KorisnikCache, LicencaCache } from '../services/storage';
import { DEFAULT_API_URL } from '../services/sync';
import { B, stilovi } from '../ui/tema';

const PODRSKA = 'network@smederevoonline.rs';

interface AuthScreenProps {
  onUspesanLogin: (korisnik: KorisnikCache) => void;
  onNazad: () => void;
}

export default function AuthScreen({ onUspesanLogin, onNazad }: AuthScreenProps) {
  const [jeRegistracija, setJeRegistracija] = useState(false);
  const [zaboravljena, setZaboravljena] = useState(false);
  const [korisnickoIme, setKorisnickoIme] = useState('');
  const [lozinka, setLozinka] = useState('');
  const [prikaziLozinku, setPrikaziLozinku] = useState(false);
  const [ime, setIme] = useState('');
  const [email, setEmail] = useState('');
  const [brojTelefona, setBrojTelefona] = useState('');
  const [ucitava, setUcitava] = useState(false);
  const [serverUrl, setServerUrl] = useState(DEFAULT_API_URL);
  const [statusPoruka, setStatusPoruka] = useState<{ tip: 'uspeh' | 'greska'; tekst: string } | null>(null);

  const izvrsiAkciju = async () => {
    if (!korisnickoIme.trim() || !lozinka.trim()) {
      Alert.alert('Greška', 'Korisničko ime i lozinka su obavezni.');
      return;
    }

    if (jeRegistracija) {
      if (lozinka.trim().length < 6) {
        Alert.alert('Greška', 'Lozinka mora imati najmanje 6 karaktera.');
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setStatusPoruka({ tip: 'greska', tekst: email.trim() ? 'Mejl adresa nije ispravna. Upišite je kao petar@gmail.com.' : 'Upišite mejl adresu. Obavezna je za nalog.' });
        return;
      }

      // Provera formata Broja telefona: mora počinjati sa 06 ili +38106
      if (brojTelefona.trim()) {
        const ciscen = brojTelefona.trim().replace(/[\s\-\/]/g, '');
        const telRegex = /^(\+3810?6|06)\d{6,8}$/;
        if (!telRegex.test(ciscen)) {
          Alert.alert(
            'Neispravan broj telefona',
            'Broj telefona mora počinjati sa 06 ili +38106 i sadržati 9 do 13 cifara (npr. 0641234567 ili +3810641234567).'
          );
          return;
        }
      }
    }

    setUcitava(true);
    setStatusPoruka(null);
    try {
      const isPhp = serverUrl.includes('.php');
      const endpoint = isPhp
        ? `${serverUrl}?action=${jeRegistracija ? 'register' : 'login'}`
        : `${serverUrl}/auth/${jeRegistracija ? 'register' : 'login'}`;
      const body = jeRegistracija
        ? {
            korisnicko_ime: korisnickoIme.trim(),
            lozinka: lozinka.trim(),
            ime: ime.trim() || null,
            email: email.trim(),
            broj_telefona: brojTelefona.trim() || null
          }
        : {
            korisnicko_ime: korisnickoIme.trim(),
            lozinka: lozinka.trim()
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();

      if (!res.ok) {
        const poruka = data.message || data.poruka || 'Došlo je do greške.';
        setStatusPoruka({ tip: 'greska', tekst: poruka });
        if (Platform.OS !== 'web') Alert.alert('Greška', poruka);
        setUcitava(false);
        return;
      }

      if (jeRegistracija) {
        const uspehTekst = 'Čestitamo! Registracija je uspešna. Sada se možete prijaviti.';
        setStatusPoruka({ tip: 'uspeh', tekst: uspehTekst });
        if (Platform.OS !== 'web') Alert.alert('Čestitamo!', uspehTekst);
        setJeRegistracija(false);
      } else {
        // Uspešan login
        const korisnikData: KorisnikCache = {
          id: data.korisnik.id,
          role_id: data.korisnik.role_id,
          role: data.korisnik.role,
          korisnicko_ime: data.korisnik.korisnicko_ime,
          ime: data.korisnik.ime,
          token: data.token,
          privremena_lozinka: !!data.korisnik.privremena_lozinka
        };

        const licencaData: LicencaCache = {
          token_active: data.korisnik.token_active,
          token_expires_at: data.korisnik.token_expires_at,
          besplatni_unosi_iskorisceno: data.korisnik.besplatni_unosi_iskorisceno,
          poslednja_sinhronizacija: data.korisnik.server_vreme || new Date().toISOString()
        };

        await StorageService.prijavi(korisnikData, licencaData);
        onUspesanLogin(korisnikData);
      }
    } catch (err: any) {
      const errTekst = 'Nije moguće kontaktirati server. Proverite vezu sa serverom.';
      setStatusPoruka({ tip: 'greska', tekst: errTekst });
      if (Platform.OS !== 'web') Alert.alert('Greška u povezivanju', errTekst);
    } finally {
      setUcitava(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerBox}>
          <Text style={styles.logo}>ZapišiTo</Text>
          <Text style={styles.podnaslov}>
            Nalog je besplatan. Uz njega dobijate i besplatne probe, koje ostaju iste i kad promenite telefon.
          </Text>
          <Text style={styles.badgeOffline}>Beleške rade i bez naloga</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {jeRegistracija ? 'Nova registracija' : 'Prijava na nalog'}
          </Text>

          {statusPoruka && (
            <View
              style={[
                styles.statusBanner,
                statusPoruka.tip === 'uspeh' ? styles.statusUspeh : styles.statusGreska
              ]}
            >
              <Text
                style={[
                  styles.statusTekst,
                  statusPoruka.tip === 'uspeh' ? styles.statusTekstUspeh : styles.statusTekstGreska
                ]}
              >
                {statusPoruka.tekst}
              </Text>
            </View>
          )}

          <Text style={styles.label}>Korisničko ime *</Text>
          <TextInput
            style={styles.input}
            placeholder="npr. majstor_milan"
            placeholderTextColor={B.nagovestaj}
            autoCapitalize="none"
            value={korisnickoIme}
            onChangeText={setKorisnickoIme}
          />

          <Text style={styles.label}>Lozinka *</Text>
          <View style={styles.lozinkaKontejner}>
            <TextInput
              style={styles.lozinkaInput}
              placeholder="Vaša lozinka"
              placeholderTextColor={B.nagovestaj}
              secureTextEntry={!prikaziLozinku}
              value={lozinka}
              onChangeText={setLozinka}
            />
            <TouchableOpacity
              style={styles.btnOko}
              onPress={() => setPrikaziLozinku(!prikaziLozinku)}
            >
              <Text style={styles.btnOkoTekst}>{prikaziLozinku ? 'Sakrij' : 'Prikaži'}</Text>
            </TouchableOpacity>
          </View>

          {jeRegistracija && (
            <>
              <Text style={styles.label}>Mejl adresa *</Text>
              <TextInput
                style={styles.input}
                placeholder="npr. petar@gmail.com"
                placeholderTextColor={B.nagovestaj}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                maxLength={150}
                accessibilityLabel="Mejl adresa, obavezno"
                value={email}
                onChangeText={setEmail}
              />
              <Text style={styles.pomoc}>Jedan mejl važi za jedan nalog.</Text>

              <Text style={styles.label}>Ime i prezime (nije obavezno)</Text>
              <TextInput
                style={styles.input}
                placeholder="Vaše ime"
                placeholderTextColor={B.nagovestaj}
                value={ime}
                onChangeText={setIme}
              />

              <Text style={styles.label}>Broj telefona (nije obavezno)</Text>
              <TextInput
                style={styles.input}
                placeholder="npr. 0641234567 ili +3810641234567"
                placeholderTextColor={B.nagovestaj}
                keyboardType="phone-pad"
                value={brojTelefona}
                onChangeText={setBrojTelefona}
              />
            </>
          )}

          <TouchableOpacity
            style={styles.btnPrimarno}
            onPress={izvrsiAkciju}
            disabled={ucitava}
          >
            {ucitava ? (
              <ActivityIndicator color={B.naAkcentu} />
            ) : (
              <Text style={styles.btnPrimarnoTekst}>
                {jeRegistracija ? 'Registruj se' : 'Prijavi se'}
              </Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnPrebaci}
            onPress={() => { setStatusPoruka(null); setJeRegistracija(!jeRegistracija); }}
          >
            <Text style={styles.btnPrebaciTekst}>
              {jeRegistracija
                ? 'Već imate nalog? Prijavite se'
                : 'Nemate nalog? Registrujte se'}
            </Text>
          </TouchableOpacity>

          {!jeRegistracija && (
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: zaboravljena }} style={styles.btnPrebaci} onPress={() => setZaboravljena(!zaboravljena)}>
              <Text style={styles.btnPrebaciTekst}>Zaboravili ste lozinku?</Text>
            </TouchableOpacity>
          )}
          {!jeRegistracija && zaboravljena && (
            <Text style={[styles.pomoc, { marginTop: 4, textAlign: 'center' }]}>
              Pišite na <Text accessibilityRole="link" style={{ color: B.akcenat, fontWeight: '700' }} onPress={() => Linking.openURL(`mailto:${PODRSKA}?subject=${encodeURIComponent('ZapišiTo: zaboravljena lozinka')}`)}>{PODRSKA}</Text> sa mejla kojim ste se registrovali i navedite korisničko ime. Dobićete privremenu lozinku.
            </Text>
          )}

          <TouchableOpacity style={styles.btnPrebaci} onPress={onNazad}>
            <Text style={styles.btnPrebaciTekst}>Nastavi bez naloga</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = stilovi(() => ({
  container: { flex: 1, backgroundColor: B.podloga },
  scroll: { padding: 24, justifyContent: 'center', minHeight: '100%' },
  headerBox: { alignItems: 'center', marginBottom: 24, maxWidth: 440, width: '100%', alignSelf: 'center' },
  logo: { fontSize: 36, fontWeight: '900', color: B.akcenat, letterSpacing: 1 },
  pomoc: { fontSize: 14, lineHeight: 19, color: B.prigusen, marginTop: -8, marginBottom: 16 },
  podnaslov: { fontSize: 15, color: B.prigusen, marginTop: 6, textAlign: 'center' },
  badgeOffline: {
    backgroundColor: B.akcenatSvetli,
    color: B.akcenat,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: B.linija,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10
  },
  card: {
    backgroundColor: B.povrsina,
    padding: 24,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: B.linija,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center'
  },
  cardTitle: { fontSize: 20, fontWeight: '800', color: B.tekst, marginBottom: 16 },
  statusBanner: {
    padding: 12,
    borderRadius: 8,
    marginBottom: 16
  },
  statusUspeh: {
    backgroundColor: B.akcenatSvetli,
    borderWidth: 1,
    borderColor: B.akcenat
  },
  statusGreska: {
    backgroundColor: B.opasnoSvetli,
    borderWidth: 1,
    borderColor: B.opasno
  },
  statusTekst: {
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center'
  },
  statusTekstUspeh: {
    color: B.akcenat
  },
  statusTekstGreska: {
    color: B.opasno
  },
  label: { fontSize: 13, color: B.tekst, marginBottom: 6, fontWeight: '600' },
  input: {
    backgroundColor: B.podloga,
    color: B.tekst,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    fontSize: 15,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: B.linija
  },
  lozinkaKontejner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: B.podloga,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: B.linija,
    marginBottom: 14
  },
  lozinkaInput: {
    flex: 1,
    color: B.tekst,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15
  },
  btnOko: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    justifyContent: 'center',
    alignItems: 'center'
  },
  btnOkoTekst: {
    fontSize: 14,
    fontWeight: '600',
    color: B.akcenat
  },
  btnPrimarno: {
    backgroundColor: B.akcenat,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8
  },
  btnPrimarnoTekst: { color: B.naAkcentu, fontSize: 16, fontWeight: '800' },
  btnPrebaci: { marginTop: 16, alignItems: 'center' },
  btnPrebaciTekst: { color: B.akcenat, fontSize: 13, fontWeight: '600' }
}));
