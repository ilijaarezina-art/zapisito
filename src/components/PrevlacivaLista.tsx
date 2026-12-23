import React, { useRef, useState } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View } from 'react-native';
import { premesti } from '../services/pregled';
import Ikona from '../ui/Ikona';
import { B } from '../ui/tema';

interface Props<T> {
  stavke: T[];
  kljuc: (s: T) => string;
  naziv: (s: T) => string;
  red: (s: T, i: number) => React.ReactNode;
  onRedosled: (nove: T[]) => void;
  /** Dok traje prevlačenje, stranica ne sme da se pomera. */
  onPrevlaci: (da: boolean) => void;
}

/** Lista čiji se redovi premeštaju ručkom sa leve strane. Radi isto na Androidu i na webu. */
export default function PrevlacivaLista<T>({ stavke, kljuc, naziv, red, onRedosled, onPrevlaci }: Props<T>) {
  const visine = useRef<Record<string, number>>({});
  const pomak = useRef(new Animated.Value(0)).current;
  const [vuce, setVuce] = useState<{ kljuc: string; cilj: number } | null>(null);
  const najnovije = useRef({ stavke, onRedosled, onPrevlaci });
  najnovije.current = { stavke, onRedosled, onPrevlaci };
  const vuceRef = useRef(vuce);
  const odgovori = useRef<Record<string, any>>({});

  const postavi = (v: typeof vuce) => { vuceRef.current = v; setVuce(v); };
  const visina = (s: T) => visine.current[kljuc(s)] || 48;

  /** Red menja mesto kad mu sredina pređe sredinu susednog. */
  const ciljZa = (sa: number, dy: number): number => {
    const l = najnovije.current.stavke;
    let cilj = sa;
    let predjeno = 0;
    if (dy > 0) {
      while (cilj < l.length - 1 && dy > predjeno + visina(l[cilj + 1]) / 2) predjeno += visina(l[++cilj]);
    } else {
      while (cilj > 0 && -dy > predjeno + visina(l[cilj - 1]) / 2) predjeno += visina(l[--cilj]);
    }
    return cilj;
  };

  const zavrsi = (primeni: boolean) => {
    const v = vuceRef.current;
    postavi(null);
    pomak.setValue(0);
    najnovije.current.onPrevlaci(false);
    if (!v || !primeni) return;
    const l = najnovije.current.stavke;
    const sa = l.findIndex(s => kljuc(s) === v.kljuc);
    if (sa >= 0 && sa !== v.cilj) najnovije.current.onRedosled(premesti(l, sa, v.cilj));
  };

  const odgovorZa = (k: string) => {
    odgovori.current[k] ??= PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        pomak.setValue(0);
        postavi({ kljuc: k, cilj: najnovije.current.stavke.findIndex(s => kljuc(s) === k) });
        najnovije.current.onPrevlaci(true);
      },
      onPanResponderMove: (_e, g) => {
        pomak.setValue(g.dy);
        const sa = najnovije.current.stavke.findIndex(s => kljuc(s) === k);
        const cilj = ciljZa(sa, g.dy);
        if (vuceRef.current && vuceRef.current.cilj !== cilj) postavi({ kljuc: k, cilj });
      },
      onPanResponderRelease: () => zavrsi(true),
      onPanResponderTerminate: () => zavrsi(false)
    });
    return odgovori.current[k].panHandlers;
  };

  const pomeri = (i: number, za: number) => {
    const na = i + za;
    if (na >= 0 && na < stavke.length) onRedosled(premesti(stavke, i, na));
  };

  const sa = vuce ? stavke.findIndex(s => kljuc(s) === vuce.kljuc) : -1;
  return (
    <View>
      {stavke.map((s, i) => {
        const k = kljuc(s);
        const ovaj = vuce?.kljuc === k;
        let mesto = 0;
        if (vuce && !ovaj) {
          if (i > sa && i <= vuce.cilj) mesto = -visina(stavke[sa]);
          if (i < sa && i >= vuce.cilj) mesto = visina(stavke[sa]);
        }
        return (
          <Animated.View
            key={k}
            onLayout={e => { visine.current[k] = e.nativeEvent.layout.height; }}
            style={[st.red, ovaj && st.podignut, { transform: [{ translateY: ovaj ? pomak : mesto }] }]}
          >
            <View
              {...odgovorZa(k)}
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`Premesti: ${naziv(s) || 'prazna stavka'}`}
              accessibilityActions={[{ name: 'decrement', label: 'Gore' }, { name: 'increment', label: 'Dole' }]}
              onAccessibilityAction={e => pomeri(i, e.nativeEvent.actionName === 'increment' ? 1 : -1)}
              {...(Platform.OS === 'web' ? {
                tabIndex: 0,
                onKeyDown: (e: any) => {
                  const za = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
                  if (za) { e.preventDefault(); pomeri(i, za); }
                }
              } as any : {})}
              style={st.rucka}
            >
              <Ikona naziv="rucka" velicina={20} boja={B.prigusen} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>{red(s, i)}</View>
          </Animated.View>
        );
      })}
    </View>
  );
}

const st = StyleSheet.create({
  red: { flexDirection: 'row', alignItems: 'flex-start' },
  podignut: { zIndex: 10, elevation: 4, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.92)' },
  rucka: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center', ...Platform.select({ web: { cursor: 'grab', touchAction: 'none', userSelect: 'none' } as any, default: {} }) }
});
