import React from 'react';
import { ScrollView, Text } from 'react-native';
import { zabelezi } from '../services/greske';
import { podesavanja } from '../services/podesavanja';
import { VoiceService } from '../services/voiceService';
import { Dugme } from './Dugmad';
import { B, stilovi } from './tema';

/** Kad ekran pukne, korisnik vidi šta se desilo i kako da nastavi, umesto praznog ekrana. */
export default class Zastita extends React.Component<{ children: React.ReactNode }, { pukao: boolean; pokusaj: number }> {
  state = { pukao: false, pokusaj: 0 };
  static getDerivedStateFromError() { return { pukao: true }; }
  componentDidCatch(e: unknown) {
    VoiceService.prekini();
    zabelezi(e);
  }
  render() {
    if (!this.state.pukao) return <React.Fragment key={this.state.pokusaj}>{this.props.children}</React.Fragment>;
    return (
      <ScrollView style={{ flex: 1, backgroundColor: B.podloga }} contentContainerStyle={st.sadrzaj}>
        <Text style={st.naslov} accessibilityRole="header" accessibilityLiveRegion="assertive">Nešto nije u redu</Text>
        <Text style={st.tekst}>Aplikacija je naišla na grešku. Beleške koje su sačuvane ostaju na ovom uređaju.</Text>
        <Dugme tekst="Pokušaj ponovo" onPress={() => this.setState(s => ({ pukao: false, pokusaj: s.pokusaj + 1 }))} />
        {this.state.pokusaj > 0 && <Text style={st.tekst}>Ako se ovo ponavlja, zatvorite aplikaciju i otvorite je ponovo, ili pišite na network@smederevoonline.rs.</Text>}
        {podesavanja().izvestaji && <Text style={st.tekst}>Izveštaj o grešci šaljemo sebi da bismo je ispravili. U njemu nema teksta vaših beležaka.</Text>}
      </ScrollView>
    );
  }
}

const st = stilovi(() => ({
  sadrzaj: { flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: 480, alignSelf: 'center', padding: 24, gap: 18 },
  naslov: { fontSize: 24, fontWeight: '700', color: B.tekst },
  tekst: { fontSize: 16, lineHeight: 24, color: B.prigusen }
}));
