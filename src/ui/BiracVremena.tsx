import React from 'react';
import { Text, View, ViewStyle } from 'react-native';
import { podesavanja } from '../services/podesavanja';
import { B, stilovi } from './tema';

export interface BiracProps {
  naziv: string;
  vrsta: 'date' | 'time';
  vrednost: Date | null;
  /** Vraća datum u kome je zamenjen samo dan, odnosno samo sat. */
  onPromena: (d: Date | null) => void;
  style?: ViewStyle;
}

const dve = (n: number) => String(n).padStart(2, '0');

/** Web: birač koji već postoji u pregledaču. */
export default function BiracVremena({ naziv, vrsta, vrednost: v, onPromena, style }: BiracProps) {
  const value = !v ? '' : vrsta === 'date'
    ? `${String(v.getFullYear()).padStart(4, '0')}-${dve(v.getMonth() + 1)}-${dve(v.getDate())}`
    : `${dve(v.getHours())}:${dve(v.getMinutes())}`;
  const promeni = (t: string) => {
    if (!t) return vrsta === 'date' ? onPromena(null) : undefined;
    const d = v ? new Date(v) : new Date(new Date().setHours(9, 0, 0, 0));
    const [a, b, c] = t.split(/[-:]/).map(Number);
    if (vrsta === 'date') d.setFullYear(a, b - 1, c); else d.setHours(a, b, 0, 0);
    onPromena(d);
  };
  return (
    <View style={[{ gap: 6 }, style]}>
      <Text style={st.oznaka}>{naziv}</Text>
      {React.createElement('input', {
        type: vrsta, value, 'aria-label': naziv, onChange: (e: any) => promeni(e.target.value),
        style: {
          boxSizing: 'border-box', width: '100%', minWidth: 0, height: 48, border: `1px solid ${B.linija}`, borderRadius: 12,
          background: B.povrsina, padding: '0 12px', fontSize: Math.round(16 * podesavanja().velicina), fontFamily: "system-ui, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif", color: B.tekst
        }
      })}
    </View>
  );
}

const st = stilovi(() => ({ oznaka: { fontSize: 14, fontWeight: '600', color: B.tekst } }));
