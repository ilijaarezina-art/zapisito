import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Text, TextInput, View } from 'react-native';
import { pisiDatum } from '../services/pretplata';
import { Deljeno, StorageService } from '../services/storage';
import { citkoKod, listaRadnja, podeliListu, posaljiPoziv, prekiniListu, pridruziSe, StanjeListe } from '../services/zajednicke';
import { Dugme } from './Dugmad';
import { Panel } from './Panel';
import { smeProbu } from './probe';
import { B, potvrdi, stilovi } from './tema';

const osoba = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'osobom' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'osobe' : 'osoba'}`;
/** Kratko, za karticu i vrh liste. */
export const opisDeljenja = (d: Deljeno | null | undefined) =>
  !d ? '' : d.uloga === 'clan' ? `Zajednička lista, deli ${d.vlasnik || 'drugi korisnik'}` : d.clanova ? `Zajednička lista, sa još ${osoba(d.clanova)}` : 'Zajednička lista, čeka se da se neko pridruži';

/** Deljenje otvorene liste: poziv, ko je na njoj, i izlazak. */
export function PanelZajednicke({ uuid, naslov, onPromena, onZatvori, onNapustena }: { uuid: string; naslov: string; /** Deljenje je uključeno, pa ekran treba da prati izmene. */ onPromena: () => void; onZatvori: () => void; onNapustena: () => void }) {
  const [s, setS] = useState<StanjeListe | null>(null);
  const [greska, setGreska] = useState('');
  const [radi, setRadi] = useState(true);
  const uradi = async (f: () => Promise<StanjeListe | void>) => {
    setRadi(true);
    setGreska('');
    try { const novo = await f(); if (novo) setS(novo); } catch (e: any) { setGreska(e?.message || 'Pokušajte ponovo.'); }
    setRadi(false);
  };
  useEffect(() => { uradi(() => podaci(uuid)); }, [uuid]);
  // Ko deli odmah vidi kad se neko pridruži
  const deliSe = !!s?.deli_se;
  useEffect(() => {
    if (!deliSe) return;
    onPromena();
    const t = setInterval(() => { if (AppState.currentState === 'active') listaRadnja(uuid, 'info').then(setS).catch(() => {}); }, 5000);
    return () => clearInterval(t);
  }, [deliSe, uuid]);

  const ukljuci = async (novi = false) => {
    if (!(await smeProbu('zajednicke'))) return onZatvori();
    uradi(() => (novi ? listaRadnja(uuid, 'podeli', { novi_kod: true }) : podeliListu(uuid)));
  };
  const napusti = async () => {
    if (!(await potvrdi('Napustiti listu?', 'Lista nestaje sa vaših uređaja, a ostalima ostaje. Vratiti se možete samo novim pozivom.', 'Napusti'))) return;
    uradi(async () => { await listaRadnja(uuid, 'napusti'); onZatvori(); onNapustena(); });
  };
  const prekini = async () => {
    if (!(await potvrdi('Prekinuti deljenje?', 'Lista ostaje vama, a svima ostalima nestaje sa uređaja.', 'Prekini'))) return;
    uradi(async () => { await prekiniListu(uuid); onZatvori(); });
  };
  const clan = s?.uloga === 'clan';
  return (
    <Panel naslov="Zajednička lista" onZatvori={onZatvori}>
      <View style={st.sadrzaj}>
        {!s?.deli_se && <Text style={st.tekst}>Listu dopunjavate i štiklirate zajedno, svako sa svog telefona ili računara. Na primer nabavku sa ukućanima.</Text>}
        {!s && radi && <ActivityIndicator color={B.akcenat} />}
        {s?.deli_se && (
          <>
            {clan ? <Text style={st.tekst}>Listu sa vama deli {s.vlasnik}. Možete da dodajete, menjate i štiklirate stavke.</Text> : (
              <View style={st.kodOkvir}>
                {s.kod ? (
                  <>
                    <Text style={st.oznaka}>Kod za pridruživanje</Text>
                    <Text style={st.kod} selectable accessibilityLabel={`Kod: ${s.kod.split('').join(' ')}`}>{citkoKod(s.kod)}</Text>
                    <Text style={st.sitno}>Važi do {pisiDatum(new Date(s.kod_istice!))} Pošaljite ga samo onome koga želite na listi. Potreban mu je besplatan nalog.</Text>
                    <Dugme tekst="Pošalji poziv" onPress={() => uradi(() => posaljiPoziv(naslov, s.kod!))} />
                    <Dugme tekst="Napravi novi kod" vrsta="sporedno" onemoguceno={radi} onPress={() => ukljuci(true)} />
                  </>
                ) : (
                  <>
                    <Text style={st.tekst}>Stari kod više ne važi. Oni koji su na listi i dalje je vide.</Text>
                    <Dugme tekst="Napravi novi kod" onemoguceno={radi} onPress={() => ukljuci(true)} />
                  </>
                )}
              </View>
            )}
            <Text style={st.oznaka}>Na listi su</Text>
            <View style={st.osoba}><Text style={st.ime}>{s.vlasnik}{clan ? '' : ' (vi)'}</Text><Text style={st.sitno}>deli listu</Text></View>
            {s.clanovi.map(c => (
              <View key={c.id} style={st.osoba}>
                <Text style={st.ime}>{c.ime}{c.ja ? ' (vi)' : ''}</Text>
                {!clan && <Dugme tekst="Ukloni" vrsta="sporedno" onemoguceno={radi} onPress={async () => {
                  if (await potvrdi(`Ukloniti osobu ${c.ime}?`, 'Lista joj nestaje sa uređaja. Stari kod prestaje da važi, pa za nove pozive napravite novi.', 'Ukloni')) uradi(() => listaRadnja(uuid, 'ukloni', { korisnik_id: c.id }));
                }} />}
              </View>
            ))}
            <Text style={st.sitno}>Boju, oznake, podsetnik i arhivu svako bira za sebe, i drugi ih ne vide.</Text>
          </>
        )}
        {!!greska && <Text style={st.greska} accessibilityLiveRegion="assertive">{greska}</Text>}
        {(s ? !s.deli_se : !radi) && <Dugme tekst={radi ? 'Sačekajte...' : 'Podeli listu'} onemoguceno={radi} onPress={() => ukljuci()} />}
        {s?.deli_se && <Dugme tekst={clan ? 'Napusti listu' : 'Prekini deljenje'} vrsta="opasno" onemoguceno={radi} onPress={clan ? napusti : prekini} />}
      </View>
    </Panel>
  );
}

/** Lista koja još nije na serveru nije greška: samo se još ne deli. */
async function podaci(uuid: string): Promise<StanjeListe | void> {
  if ((await StorageService.getPodsetnik(uuid))?.deljeno) return listaRadnja(uuid, 'info');
}

/** Pridruživanje listi kodom iz poziva. */
export function PanelPridruzi({ kod: pocetni, prijavljen, onPrijava, onOtvori, onZatvori }: {
  kod: string; prijavljen: boolean; onPrijava: (kod: string) => void; onOtvori: (uuid: string) => void; onZatvori: () => void;
}) {
  const [kod, setKod] = useState(pocetni && citkoKod(pocetni));
  const [greska, setGreska] = useState('');
  const [radi, setRadi] = useState(false);
  const cist = kod.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const kreni = async () => {
    setRadi(true);
    setGreska('');
    try { const uuid = await pridruziSe(cist); onZatvori(); onOtvori(uuid); } catch (e: any) { setGreska(e?.message || 'Pokušajte ponovo.'); setRadi(false); }
  };
  return (
    <Panel naslov="Pridruži se zajedničkoj listi" onZatvori={onZatvori}>
      <View style={st.sadrzaj}>
        <Text style={st.tekst}>{prijavljen ? 'Upišite kod od 8 znakova koji ste dobili u pozivu. Lista će se pojaviti među vašim beleškama.' : 'Za zajedničku listu je potreban besplatan nalog, da se zna ko je na njoj. Pretplata vam ne treba.'}</Text>
        {prijavljen && (
          <View style={{ gap: 6 }}>
            <Text style={st.oznaka}>Kod iz poziva</Text>
            <TextInput
              style={st.unos} value={kod} onChangeText={t => { setKod(t.toUpperCase()); setGreska(''); }} placeholder="Na primer: ABCD EF23" placeholderTextColor={B.nagovestaj}
              accessibilityLabel="Kod iz poziva" autoCapitalize="characters" autoCorrect={false} maxLength={12} onSubmitEditing={() => { if (cist.length === 8 && !radi) kreni(); }}
            />
          </View>
        )}
        {!!greska && <Text style={st.greska} accessibilityLiveRegion="assertive">{greska}</Text>}
        {prijavljen
          ? <Dugme tekst={radi ? 'Sačekajte...' : 'Pridruži se'} onemoguceno={radi || cist.length !== 8} onPress={kreni} />
          : <Dugme tekst="Prijava ili registracija" onPress={() => onPrijava(cist)} />}
      </View>
    </Panel>
  );
}

const st = stilovi(() => ({
  sadrzaj: { gap: 14, paddingVertical: 6 },
  tekst: { fontSize: 16, lineHeight: 23, color: B.tekst },
  sitno: { fontSize: 14, lineHeight: 20, color: B.prigusen },
  oznaka: { fontSize: 15, fontWeight: '700', color: B.tekst },
  kodOkvir: { gap: 10, backgroundColor: B.akcenatSvetli, borderRadius: 16, padding: 14 },
  kod: { fontSize: 32, lineHeight: 40, fontWeight: '700', letterSpacing: 2, color: B.tekst, fontVariant: ['tabular-nums'] },
  osoba: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: B.linija, paddingBottom: 6 },
  ime: { flex: 1, minWidth: 0, fontSize: 16, color: B.tekst },
  greska: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: B.opasno },
  unos: { minHeight: 52, borderWidth: 1, borderColor: B.linija, borderRadius: 12, backgroundColor: B.povrsina, paddingHorizontal: 14, fontSize: 20, letterSpacing: 2, color: B.tekst }
}));
