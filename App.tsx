import React, { useState, useEffect } from 'react';
import { View, ActivityIndicator, BackHandler, StatusBar, StyleSheet } from 'react-native';
import { StorageService, KorisnikCache } from './src/services/storage';
import { SyncService } from './src/services/sync';
import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';
import AdminScreen from './src/screens/AdminScreen';

export default function App() {
  const [korisnik, setKorisnik] = useState<KorisnikCache | null>(null);
  const [ucitava, setUcitava] = useState(true);
  const [prikaziAdmin, setPrikaziAdmin] = useState(false);
  const [prikaziPrijavu, setPrikaziPrijavu] = useState(false);

  useEffect(() => {
    // Provera da li već imamo ulogovanog korisnika u kešu telefona (radi offline)
    StorageService.getKorisnik().then(sacuvan => {
      if (sacuvan) {
        setKorisnik(sacuvan);
      }
      setUcitava(false);
    });
  }, []);

  // Android dugme "nazad" vraća na beleške umesto da zatvori aplikaciju
  useEffect(() => {
    if (!prikaziAdmin && !prikaziPrijavu) return;
    const p = BackHandler.addEventListener('hardwareBackPress', () => {
      setPrikaziAdmin(false);
      setPrikaziPrijavu(false);
      return true;
    });
    return () => p.remove();
  }, [prikaziAdmin, prikaziPrijavu]);

  const rukujOdjavom = async () => {
    const token = korisnik?.token;
    await StorageService.odjavi();
    if (token) SyncService.odjaviSaServera(token);
    setKorisnik(null);
    setPrikaziAdmin(false);
  };

  if (ucitava) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#10B981" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      {prikaziPrijavu ? (
        <AuthScreen
          onUspesanLogin={k => {
            setKorisnik(k);
            setPrikaziPrijavu(false);
          }}
          onNazad={() => setPrikaziPrijavu(false)}
        />
      ) : prikaziAdmin ? (
        <AdminScreen onNazad={() => setPrikaziAdmin(false)} />
      ) : (
        <HomeScreen
          key={korisnik?.id ?? 'bez-naloga'}
          korisnik={korisnik}
          onOtvoriPrijavu={() => setPrikaziPrijavu(true)}
          onOdjava={rukujOdjavom}
          onOtvoriAdmin={() => setPrikaziAdmin(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  loadingContainer: { flex: 1, backgroundColor: '#F8FAFC', justifyContent: 'center', alignItems: 'center' }
});
