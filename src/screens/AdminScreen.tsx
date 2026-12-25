import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
  Modal,
  Platform,
  Share
} from 'react-native';
import { BESPLATNO, citajDatum, nazivProbe, pisiDatum, PROBE, Proba, posleIsteka, pretplataVazi, stanjePretplate } from '../services/pretplata';
import { usePodesavanja } from '../services/podesavanja';
import { KorisnikCache, StorageService } from '../services/storage';
import { DEFAULT_API_URL, SyncService } from '../services/sync';
import { Dugme } from '../ui/Dugmad';
import { Panel } from '../ui/Panel';
import PregledPretplate from '../ui/PregledPretplate';
import { B, stilovi, potvrdi } from '../ui/tema';

interface KorisnikAdminData {
  id: number;
  korisnicko_ime: string;
  ime: string | null;
  broj_telefona: string | null;
  token_active: number;
  token_expires_at: string | null;
  besplatni_unosi_iskorisceno: number;
  is_active: number;
  rola: string;
  email?: string | null;
  ukupno_podsetnika: number;
  /** Broj potrošenih proba po stavkama. */
  probe?: Partial<Record<Proba, number>>;
}

const MESECI = [
  'Januar', 'Februar', 'Mart', 'April', 'Maj', 'Jun',
  'Jul', 'Avgust', 'Septembar', 'Oktobar', 'Novembar', 'Decembar'
];
const DANI_NEDELJE = ['Po', 'Ut', 'Sr', 'Če', 'Pe', 'Su', 'Ne'];

export default function AdminScreen({ onNazad, onPravila, onGreske }: { onNazad: () => void; onPravila: () => void; onGreske: () => void }) {
  const [korisnici, setKorisnici] = useState<KorisnikAdminData[]>([]);
  const [ucitava, setUcitava] = useState(true);
  const [osvezava, setOsvezava] = useState(false);

  // Stanje za Kalendar Modal
  const [kalendarOtvoren, setKalendarOtvoren] = useState(false);
  const [izabraniKorisnik, setIzabraniKorisnik] = useState<KorisnikAdminData | null>(null);
  const [prikazanaGodina, setPrikazanaGodina] = useState(new Date().getFullYear());
  const [prikazaniMesec, setPrikazaniMesec] = useState(new Date().getMonth());
  const [izabraniDatum, setIzabraniDatum] = useState<Date>(new Date());
  const [saljeZahtev, setSaljeZahtev] = useState(false);
  const [privremena, setPrivremena] = useState<{ ime: string; lozinka: string } | null>(null);
  const [zaBrisanje, setZaBrisanje] = useState<KorisnikAdminData | null>(null);
  const [potvrdaImena, setPotvrdaImena] = useState('');
  const [brise, setBrise] = useState(false);
  const [kopirano, setKopirano] = useState(false);
  const pravila = usePodesavanja().probe;
  const [objasnjenje, setObjasnjenje] = useState(false);
  const [korisnik, setKorisnik] = useState<KorisnikCache | null>(null);

  const ucitajKorisnike = async () => {
    try {
      const ulogovan = await StorageService.getKorisnik();
      if (!ulogovan || !ulogovan.token) return;

      const isPhp = DEFAULT_API_URL.includes('.php');
      const url = isPhp ? `${DEFAULT_API_URL}?action=admin_users` : `${DEFAULT_API_URL}/admin/korisnici`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${ulogovan.token}` }
      });
      const data = await res.json();
      if (res.ok && data.korisnici) {
        setKorisnici(data.korisnici);
      } else {
        Alert.alert('Greška', data.poruka || data.message || 'Nije moguće učitati korisnike.');
      }
    } catch (err: any) {
      Alert.alert('Greška u mreži', 'Proverite konekciju sa serverom.');
    } finally {
      setUcitava(false);
      setOsvezava(false);
    }
  };

  useEffect(() => {
    StorageService.getKorisnik().then(setKorisnik);
    ucitajKorisnike();
  }, []);

  const otvoriKalendarZaKorisnika = (korisnik: KorisnikAdminData) => {
    setIzabraniKorisnik(korisnik);
    // Istekla pretplata kreće od danas, da se datum iz prošlosti ne sačuva slučajno
    const pocetniDatum = pretplataVazi(korisnik) ? citajDatum(korisnik.token_expires_at)! : new Date();
    setIzabraniDatum(pocetniDatum);
    setPrikazanaGodina(pocetniDatum.getFullYear());
    setPrikazaniMesec(pocetniDatum.getMonth());
    setKalendarOtvoren(true);
  };

  const promeniMesec = (smer: number) => {
    let noviM = prikazaniMesec + smer;
    let novaG = prikazanaGodina;
    if (noviM > 11) {
      noviM = 0;
      novaG += 1;
    } else if (noviM < 0) {
      noviM = 11;
      novaG -= 1;
    }
    setPrikazaniMesec(noviM);
    setPrikazanaGodina(novaG);
  };

  const postaviBrziDatum = (tip: '15' | '20' | 'kraj' | '30dana') => {
    const d = new Date();
    if (tip === '15') {
      // 15. u tekućem ili sledećem mesecu
      if (d.getDate() >= 15) {
        d.setMonth(d.getMonth() + 1);
      }
      d.setDate(15);
    } else if (tip === '20') {
      if (d.getDate() >= 20) {
        d.setMonth(d.getMonth() + 1);
      }
      d.setDate(20);
    } else if (tip === 'kraj') {
      // Poslednji dan u tekućem mesecu
      d.setMonth(d.getMonth() + 1, 0);
    } else if (tip === '30dana') {
      d.setDate(d.getDate() + 30);
    }
    setIzabraniDatum(d);
    setPrikazanaGodina(d.getFullYear());
    setPrikazaniMesec(d.getMonth());
  };

  const sacuvajIzabraniDatum = async () => {
    if (!izabraniKorisnik) return;
    setSaljeZahtev(true);
    try {
      const ulogovan = await StorageService.getKorisnik();
      if (!ulogovan?.token) return;

      const godina = izabraniDatum.getFullYear();
      const mesec = String(izabraniDatum.getMonth() + 1).padStart(2, '0');
      const dan = String(izabraniDatum.getDate()).padStart(2, '0');
      const formatiranDatum = `${godina}-${mesec}-${dan} 23:59:59`;

      const isPhp = DEFAULT_API_URL.includes('.php');
      const url = isPhp ? `${DEFAULT_API_URL}?action=admin_extend` : `${DEFAULT_API_URL}/admin/dodeli-pretplatu`;

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ulogovan.token}`
        },
        body: JSON.stringify({
          korisnik_id: izabraniKorisnik.id,
          tacan_datum: formatiranDatum
        })
      });
      const data = await res.json();
      if (res.ok) {
        Alert.alert(prekida ? 'Pretplata je prekinuta' : 'Pretplata je sačuvana', prekida ? `${izabraniKorisnik.korisnicko_ime} sada ima besplatan nalog.` : `${izabraniKorisnik.korisnicko_ime} ima pretplatu do ${dan}.${mesec}.${godina}.`);
        setKalendarOtvoren(false);
        ucitajKorisnike();
      } else {
        Alert.alert('Greška', data.poruka || data.message || 'Nije uspelo čuvanje.');
      }
    } catch (err: any) {
      Alert.alert('Greška', 'Došlo je do greške u komunikaciji sa serverom.');
    } finally {
      setSaljeZahtev(false);
    }
  };

  // Generisanje matrice dana za kalendar
  const generisiDaneZaMesec = () => {
    const prviDanUMesecu = new Date(prikazanaGodina, prikazaniMesec, 1).getDay();
    // Prebaci da nedelja bude 7 (ponedeljak = 1, nedelja = 7)
    const pomeraj = prviDanUMesecu === 0 ? 6 : prviDanUMesecu - 1;
    const brojDanaUMesecu = new Date(prikazanaGodina, prikazaniMesec + 1, 0).getDate();

    const dani: (number | null)[] = [];
    for (let i = 0; i < pomeraj; i++) {
      dani.push(null);
    }
    for (let i = 1; i <= brojDanaUMesecu; i++) {
      dani.push(i);
    }
    return dani;
  };

  const promeniStatusNaloga = async (korisnikId: number, trenutniStatus: number) => {
    try {
      const ulogovan = await StorageService.getKorisnik();
      if (!ulogovan?.token) return;

      const noviStatus = trenutniStatus === 1 ? 0 : 1;
      const isPhp = DEFAULT_API_URL.includes('.php');
      const url = isPhp ? `${DEFAULT_API_URL}?action=admin_toggle_status` : `${DEFAULT_API_URL}/admin/promeni-status`;

      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ulogovan.token}`
        },
        body: JSON.stringify({ korisnik_id: korisnikId, is_active: noviStatus })
      });
      const data = await res.json();
      if (res.ok) {
        ucitajKorisnike();
      } else {
        Alert.alert('Greška', data.poruka || data.message);
      }
    } catch (err) {
      Alert.alert('Greška', 'Nije uspela promena statusa.');
    }
  };

  const vratiProbe = async (k: KorisnikAdminData) => {
    if (!(await potvrdi('Vratiti sve probe?', `${k.korisnicko_ime} će ponovo imati pun broj proba za svaku stavku.`, 'Vrati probe'))) return;
    const r = await SyncService.pozovi('admin_vrati_probe', korisnik?.token || '', { korisnik_id: k.id });
    if (r.ok) ucitajKorisnike();
    else Alert.alert('Probe nisu vraćene', r.poruka);
  };

  const napraviLozinku = async (k: KorisnikAdminData) => {
    if (!(await potvrdi('Napraviti privremenu lozinku?', `Dosadašnja lozinka korisnika ${k.korisnicko_ime} prestaje da važi i biće odjavljen na svim uređajima. Prvo proverite da se zaista javio vlasnik naloga.`, 'Napravi lozinku'))) return;
    const r = await SyncService.pozovi('admin_nova_lozinka', korisnik?.token || '', { korisnik_id: k.id });
    if (r.ok && r.podaci?.privremena_lozinka) { setKopirano(false); setPrivremena({ ime: k.korisnicko_ime, lozinka: r.podaci.privremena_lozinka }); }
    else Alert.alert('Lozinka nije napravljena', r.poruka || 'Pokušajte ponovo.');
  };
  const imePotvrdjeno = !!zaBrisanje && potvrdaImena.trim().toLowerCase() === zaBrisanje.korisnicko_ime.toLowerCase();
  const obrisiNalog = async () => {
    if (!zaBrisanje || !imePotvrdjeno || brise) return;
    setBrise(true);
    const r = await SyncService.pozovi('admin_obrisi_nalog', korisnik?.token || '', { korisnik_id: zaBrisanje.id, korisnicko_ime: zaBrisanje.korisnicko_ime });
    setBrise(false);
    if (!r.ok) return Alert.alert('Nalog nije obrisan', r.poruka);
    setZaBrisanje(null);
    ucitajKorisnike();
    Alert.alert('Nalog je obrisan', `Nalog ${zaBrisanje.korisnicko_ime} i njegovi podaci su obrisani sa servera.`);
  };
  const prosledi = async () => {
    const poruka = `ZapišiTo: korisničko ime je ${privremena!.ime}, a privremena lozinka ${privremena!.lozinka}. Posle prijave izaberite svoju lozinku.`;
    try {
      if (Platform.OS === 'web') { await navigator.clipboard.writeText(poruka); setKopirano(true); }
      else await Share.share({ message: poruka });
    } catch (e) { Alert.alert('Nije uspelo', 'Prepišite lozinku sa ekrana.'); }
  };

  const krajIzabranog = new Date(izabraniDatum.getFullYear(), izabraniDatum.getMonth(), izabraniDatum.getDate(), 23, 59, 59);
  const prekida = krajIzabranog < new Date();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.btnNazad} onPress={onNazad}>
          <Text style={styles.btnNazadTekst}>← Nazad na aplikaciju</Text>
        </TouchableOpacity>
        <Text style={styles.naslov}>Administracija</Text>
        <Text style={styles.podnaslov}>Korisnici i njihove pretplate</Text>
      </View>

      {ucitava ? (
        <ActivityIndicator size="large" color={B.akcenat} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={korisnici}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={
            <RefreshControl
              refreshing={osvezava}
              onRefresh={() => {
                setOsvezava(true);
                ucitajKorisnike();
              }}
              tintColor={B.akcenat}
            />
          }
          ListHeaderComponent={
            <View style={{ marginBottom: 18, gap: 10 }}>
              <TouchableOpacity accessibilityRole="button" style={styles.btnObjasnjenje} onPress={onPravila}>
                <Text style={styles.btnObjasnjenjeTekst}>Podesi šta je besplatno, a šta se naplaćuje</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" style={styles.btnObjasnjenje} onPress={onGreske}>
                <Text style={styles.btnObjasnjenjeTekst}>Greške u aplikaciji</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded: objasnjenje }} style={styles.btnObjasnjenje} onPress={() => setObjasnjenje(x => !x)}>
                <Text style={styles.btnObjasnjenjeTekst}>{objasnjenje ? 'Sakrij objašnjenje' : 'Šta korisnik dobija uz pretplatu'}</Text>
              </TouchableOpacity>
              {objasnjenje && <PregledPretplate />}
            </View>
          }
          contentContainerStyle={{ padding: 16, width: '100%', maxWidth: 760, alignSelf: 'center' }}
          renderItem={({ item }) => {
            const stanje = stanjePretplate(item);
            const jeBlokiran = Number(item.is_active) === 0;
            const potrosene = PROBE.filter(k => pravila[k] > 0 && item.probe?.[k]);

            return (
              <View style={[styles.userCard, jeBlokiran && styles.userCardBlokiran]}>
                <View style={styles.userHeader}>
                  <View>
                    <Text style={styles.userName}>
                      {item.ime ? `${item.ime} (${item.korisnicko_ime})` : item.korisnicko_ime}
                    </Text>
                    <Text style={styles.userRole}>Rola: {item.rola.toUpperCase()}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    {jeBlokiran && (
                      <View style={[styles.statusBadge, { backgroundColor: '#7F1D1D', borderColor: B.opasno, borderWidth: 1 }]}>
                        <Text style={styles.statusBadgeTekst}>Blokiran</Text>
                      </View>
                    )}
                    <View
                      style={[
                        styles.statusBadge,
                        { backgroundColor: stanje.vrsta === 'aktivna' ? '#065F46' : stanje.vrsta === 'istekla' ? '#92400E' : '#3F3F46' }
                      ]}
                    >
                      <Text style={styles.statusBadgeTekst}>
                        {stanje.naziv}
                      </Text>
                    </View>
                  </View>
                </View>

                {!!item.email && <Text style={[styles.infoTekst, { marginTop: 8 }]}>Mejl: <Text style={{ color: B.tekst }}>{item.email}</Text></Text>}
                <View style={styles.infoRow}>
                  <Text style={styles.infoTekst}>
                    Beležaka na serveru: <Text style={{ color: B.tekst }}>{item.ukupno_podsetnika}</Text>
                  </Text>
                </View>

                {stanje.vrsta !== 'aktivna' && potrosene.length > 0 && (
                  <View style={{ marginTop: 10, gap: 4 }}>
                    <Text style={styles.infoTekst}>Potrošene probe</Text>
                    {potrosene.map(k => (
                      <View key={k} style={{ flexDirection: 'row', gap: 12 }}>
                        <Text style={[styles.infoTekst, { flex: 1, minWidth: 0, color: B.tekst }]}>{nazivProbe(k)}</Text>
                        <Text style={[styles.infoTekst, { color: B.tekst, fontWeight: '700' }]}>{Math.min(item.probe![k]!, pravila[k])} od {pravila[k]}</Text>
                      </View>
                    ))}
                    <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Vrati probe: ${item.korisnicko_ime}`} style={[styles.btnObjasnjenje, { marginTop: 6 }]} onPress={() => vratiProbe(item)}>
                      <Text style={styles.btnObjasnjenjeTekst}>Vrati sve probe</Text>
                    </TouchableOpacity>
                  </View>
                )}

                <View style={styles.datumRow}>
                  <Text style={styles.datumLabel}>
                    {stanje.opis} {stanje.vrsta === 'aktivna' ? 'Sve mogućnosti su otključane.' : pravila.server === BESPLATNO ? 'Beleške se čuvaju i na serveru.' : 'Nove beleške ostaju samo na uređaju korisnika.'}
                  </Text>
                </View>

                {item.id !== 1 && item.id !== korisnik?.id && (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Privremena lozinka: ${item.korisnicko_ime}`} style={[styles.btnObjasnjenje, { marginTop: 14 }]} onPress={() => napraviLozinku(item)}>
                    <Text style={styles.btnObjasnjenjeTekst}>Privremena lozinka</Text>
                  </TouchableOpacity>
                )}

                <View style={styles.akcijeRow}>
                  {/* Taster za otvaranje kalendara */}
                  <TouchableOpacity
                    style={styles.btnKalendar}
                    onPress={() => otvoriKalendarZaKorisnika(item)}
                  >
                    <Text style={styles.btnKalendarTekst}>{stanje.vrsta === 'aktivna' ? 'Promeni pretplatu' : 'Aktiviraj pretplatu'}</Text>
                  </TouchableOpacity>

                  {item.id !== 1 && (
                    <TouchableOpacity
                      style={[
                        styles.btnBlokiraj,
                        { backgroundColor: jeBlokiran ? '#2563EB' : '#DC2626' }
                      ]}
                      onPress={() => promeniStatusNaloga(item.id, item.is_active)}
                    >
                      <Text style={styles.btnBlokirajTekst}>
                        {jeBlokiran ? 'Odblokiraj' : 'Blokiraj'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {item.rola !== 'admin' && (
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Obriši nalog: ${item.korisnicko_ime}`} style={[styles.btnObjasnjenje, { marginTop: 10 }]} onPress={() => { setPotvrdaImena(''); setZaBrisanje(item); }}>
                    <Text style={[styles.btnObjasnjenjeTekst, { color: B.opasno }]}>Obriši nalog</Text>
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}

      {privremena && (
        <Panel naslov="Privremena lozinka" onZatvori={() => setPrivremena(null)}>
          <View style={{ gap: 12, paddingVertical: 4 }}>
            <Text style={styles.lozinkaOpis}>Korisnik: {privremena.ime}</Text>
            <Text selectable accessibilityLabel={`Lozinka: ${privremena.lozinka.split('').join(' ')}`} style={styles.lozinka}>{privremena.lozinka}</Text>
            <Text style={styles.lozinkaOpis}>Prikazuje se samo sada, zato je odmah prosledite. Posle prijave aplikacija traži od korisnika da izabere svoju.</Text>
            <Dugme tekst={Platform.OS !== 'web' ? 'Pošalji korisniku' : kopirano ? 'Kopirano' : 'Kopiraj poruku za korisnika'} onPress={prosledi} />
            <Dugme tekst="Zatvori" vrsta="sporedno" onPress={() => setPrivremena(null)} />
          </View>
        </Panel>
      )}

      {zaBrisanje && (
        <Panel naslov="Obriši nalog" onZatvori={() => setZaBrisanje(null)}>
          <View style={{ gap: 12, paddingVertical: 4 }}>
            <Text style={styles.lozinkaOpis}>Korisnik: {zaBrisanje.korisnicko_ime}{zaBrisanje.email ? `\nMejl: ${zaBrisanje.email}` : ''}{`\nBeležaka na serveru: ${zaBrisanje.ukupno_podsetnika}`}</Text>
            <Text style={styles.lozinkaOpis}>Nalog, pretplata i sve beleške na serveru se brišu zauvek. Beleške na uređaju korisnika ostaju. Prvo proverite da je zahtev stigao sa mejla ovog naloga.</Text>
            <Text style={styles.lozinkaOpis}>Za potvrdu upišite korisničko ime: {zaBrisanje.korisnicko_ime}</Text>
            <TextInput style={styles.unos} value={potvrdaImena} onChangeText={setPotvrdaImena} autoCapitalize="none" autoCorrect={false} placeholder="Korisničko ime" placeholderTextColor={B.prigusen} accessibilityLabel="Korisničko ime za potvrdu" />
            <Dugme tekst={brise ? 'Briše se…' : 'Obriši zauvek'} vrsta="opasno" onemoguceno={!imePotvrdjeno || brise} onPress={obrisiNalog} />
            <Dugme tekst="Odustani" vrsta="sporedno" onPress={() => setZaBrisanje(null)} />
          </View>
        </Panel>
      )}

      {/* MODAL: MODERAN KALENDAR ZA ODABIR DATUMA */}
      {kalendarOtvoren && (
        <ScrollView style={[StyleSheet.absoluteFill, { zIndex: 9999, backgroundColor: B.zastor }]} contentContainerStyle={styles.modalOverlay} keyboardShouldPersistTaps="handled">
            <View style={styles.kalendarKontejner}>
              {/* Naslov modala */}
              <View style={styles.kalendarHeader}>
                <View>
                  <Text style={styles.kalendarNaslov}>Pretplata</Text>
                  <Text style={styles.kalendarKorisnik}>
                    Korisnik: <Text style={{ color: B.akcenat, fontWeight: 'bold' }}>{izabraniKorisnik?.korisnicko_ime}</Text>
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setKalendarOtvoren(false)}>
                  <Text style={styles.modalZatvori}>✕</Text>
                </TouchableOpacity>
              </View>

            {/* Brzi izbor (15., 20., kraj meseca, +30 dana) */}
            <Text style={styles.brziNaslov}>Brzi skok na datum:</Text>
            <View style={styles.brziDugmadRow}>
              <TouchableOpacity style={styles.btnBrzi} onPress={() => postaviBrziDatum('15')}>
                <Text style={styles.btnBrziTekst}>Do 15-og</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnBrzi} onPress={() => postaviBrziDatum('20')}>
                <Text style={styles.btnBrziTekst}>Do 20-og</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnBrzi} onPress={() => postaviBrziDatum('kraj')}>
                <Text style={styles.btnBrziTekst}>Kraj meseca</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.btnBrzi} onPress={() => postaviBrziDatum('30dana')}>
                <Text style={styles.btnBrziTekst}>+30 Dana</Text>
              </TouchableOpacity>
            </View>

            {/* Mesec & Godina navigator */}
            <View style={styles.mesecNavigator}>
              <TouchableOpacity style={styles.navStrelica} onPress={() => promeniMesec(-1)}>
                <Text style={styles.navStrelicaTekst}>◀</Text>
              </TouchableOpacity>
              <Text style={styles.mesecGodinaTekst}>
                {MESECI[prikazaniMesec]} {prikazanaGodina}.
              </Text>
              <TouchableOpacity style={styles.navStrelica} onPress={() => promeniMesec(1)}>
                <Text style={styles.navStrelicaTekst}>▶</Text>
              </TouchableOpacity>
            </View>

            {/* Dani u nedelji */}
            <View style={styles.daniNedeljeRow}>
              {DANI_NEDELJE.map((dan, idx) => (
                <Text key={idx} style={styles.danNedeljeTekst}>{dan}</Text>
              ))}
            </View>

            {/* Matrica dana */}
            <View style={styles.matricaDana}>
              {generisiDaneZaMesec().map((dan, idx) => {
                if (dan === null) {
                  return <View key={idx} style={styles.praznaCelija} />;
                }

                const jeIzabran =
                  izabraniDatum.getDate() === dan &&
                  izabraniDatum.getMonth() === prikazaniMesec &&
                  izabraniDatum.getFullYear() === prikazanaGodina;

                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.danCelija, jeIzabran && styles.danCelijaIzabrana]}
                    onPress={() => {
                      const novi = new Date(prikazanaGodina, prikazaniMesec, dan);
                      setIzabraniDatum(novi);
                    }}
                  >
                    <Text style={[styles.danTekst, jeIzabran && styles.danTekstIzabran]}>
                      {dan}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Prikaz izabranog datuma */}
            <View style={styles.izabranPrikazBox}>
              <Text style={styles.izabranPrikazLabel}>{prekida ? 'Datum je prošao, pretplata se prekida:' : 'Pretplata će važiti do:'}</Text>
              <Text style={styles.izabranPrikazDatum}>
                {pisiDatum(izabraniDatum)} do ponoći
              </Text>
            </View>

            <Text style={styles.objasnjenje}>
              {prekida ? posleIsteka(pravila) : 'Korisnik dobija sve mogućnosti bez ograničenja. Promenu vidi pri sledećem povezivanju sa serverom.'}
            </Text>

            {/* Dugme za potvrdu */}
            <TouchableOpacity
              style={styles.btnPotvrdiDatum}
              onPress={sacuvajIzabraniDatum}
              disabled={saljeZahtev}
            >
              {saljeZahtev ? (
                <ActivityIndicator color={B.naAkcentu} />
              ) : (
                <Text style={styles.btnPotvrdiDatumTekst}>{prekida ? 'Prekini pretplatu' : 'Sačuvaj pretplatu'}</Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = stilovi(() => ({
  container: { flex: 1, backgroundColor: B.podloga },
  header: { padding: 18, borderBottomWidth: 1, borderColor: B.linija, backgroundColor: B.povrsina, width: '100%', maxWidth: 760, alignSelf: 'center' },
  btnNazad: { marginBottom: 10 },
  btnNazadTekst: { color: B.akcenat, fontSize: 14, fontWeight: '600' },
  naslov: { fontSize: 22, fontWeight: '800', color: B.akcenat },
  podnaslov: { fontSize: 13, color: B.prigusen, marginTop: 2 },
  userCard: {
    backgroundColor: B.povrsina,
    padding: 16,
    borderRadius: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: B.linija,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2
  },
  userCardBlokiran: {
    borderColor: B.opasno,
    borderWidth: 1.5,
    backgroundColor: B.opasnoSvetli
  },
  userHeader: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between', alignItems: 'flex-start' },
  userName: { fontSize: 17, fontWeight: '700', color: B.tekst },
  userRole: { fontSize: 12, color: B.prigusen, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  statusBadgeTekst: { fontSize: 11, fontWeight: '800', color: '#FFFFFF' },
  infoRow: { marginTop: 10, flexDirection: 'row', justifyContent: 'space-between' },
  infoTekst: { fontSize: 13, color: B.prigusen },
  datumRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 6 },
  datumLabel: { fontSize: 12, color: B.prigusen },
  datumVrednost: { fontSize: 14, color: B.akcenat, fontWeight: '800' },
  akcijeRow: { flexDirection: 'row', marginTop: 14, gap: 10 },
  btnKalendar: {
    flex: 2,
    backgroundColor: B.akcenat,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center'
  },
  btnKalendarTekst: { color: B.naAkcentu, fontWeight: '800', fontSize: 13 },
  btnBlokiraj: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center'
  },
  btnBlokirajTekst: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },

  // Stilovi za Kalendar Modal
  objasnjenje: { fontSize: 14, lineHeight: 20, color: B.prigusen, marginTop: 12 },
  lozinka: { fontSize: 32, lineHeight: 42, fontWeight: '700', letterSpacing: 4, textAlign: 'center', color: B.tekst, backgroundColor: B.akcenatSvetli, borderRadius: 12, paddingVertical: 12, fontFamily: 'monospace' },
  unos: { minHeight: 48, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 16, color: B.tekst },
  lozinkaOpis: { fontSize: 15, lineHeight: 22, color: B.tekst },
  btnObjasnjenje: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 12, borderWidth: 1, borderColor: B.linija, backgroundColor: B.povrsina },
  btnObjasnjenjeTekst: { fontSize: 15, fontWeight: '600', color: B.tekst },
  modalOverlay: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  kalendarKontejner: { backgroundColor: B.povrsina, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: B.linija, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 6 },
  kalendarHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
  kalendarNaslov: { color: B.tekst, fontSize: 18, fontWeight: '800' },
  kalendarKorisnik: { color: B.prigusen, fontSize: 13, marginTop: 2 },
  modalZatvori: { color: B.prigusen, fontSize: 22, fontWeight: 'bold' },
  brziNaslov: { color: B.prigusen, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6 },
  brziDugmadRow: { flexDirection: 'row', gap: 6, marginBottom: 16 },
  btnBrzi: { flex: 1, backgroundColor: B.akcenatSvetli, paddingVertical: 7, borderRadius: 8, alignItems: 'center', borderWidth: 1, borderColor: B.linija },
  btnBrziTekst: { color: B.akcenat, fontSize: 11, fontWeight: '700' },
  mesecNavigator: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  navStrelica: { backgroundColor: B.podloga, width: 34, height: 34, borderRadius: 8, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: B.linija },
  navStrelicaTekst: { color: B.akcenat, fontSize: 14, fontWeight: 'bold' },
  mesecGodinaTekst: { color: B.tekst, fontSize: 16, fontWeight: '800' },
  daniNedeljeRow: { flexDirection: 'row', width: 280, alignSelf: 'center', marginBottom: 6 },
  danNedeljeTekst: { color: B.prigusen, fontSize: 12, fontWeight: '700', width: 40, textAlign: 'center' },
  matricaDana: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', width: 280, alignSelf: 'center' },
  praznaCelija: { width: 36, height: 36, margin: 2 },
  danCelija: { width: 36, height: 36, margin: 2, borderRadius: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: B.podloga, borderWidth: 1, borderColor: B.linija },
  danCelijaIzabrana: { backgroundColor: B.akcenat, borderColor: B.akcenat },
  danTekst: { color: B.tekst, fontSize: 13, fontWeight: '600' },
  danTekstIzabran: { color: B.naAkcentu, fontWeight: '900' },
  izabranPrikazBox: { backgroundColor: B.akcenatSvetli, padding: 12, borderRadius: 10, marginTop: 16, alignItems: 'center', borderWidth: 1, borderColor: B.linija },
  izabranPrikazLabel: { color: B.akcenat, fontSize: 11, fontWeight: '600' },
  izabranPrikazDatum: { color: B.akcenat, fontSize: 15, fontWeight: '900', marginTop: 2 },
  btnPotvrdiDatum: { backgroundColor: B.akcenat, paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 14 },
  btnPotvrdiDatumTekst: { color: B.naAkcentu, fontSize: 15, fontWeight: '900', letterSpacing: 0.5 }
}));
