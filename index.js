import { registerRootComponent } from 'expo';
import { Alert, Platform, LogBox } from 'react-native';
import App from './App';
import { pratiGreske } from './src/services/greske';

pratiGreske();

// Utišavanje internih react-native-web deprecation upozorenja na Web pregledaču
if (Platform.OS === 'web') {
  // react-native-web ne prikazuje Alert, pa su poruke o greškama na webu bile nevidljive
  Alert.alert = (naslov, poruka) => window.alert([naslov, poruka].filter(Boolean).join('\n\n'));

  LogBox.ignoreLogs([
    'props.pointerEvents is deprecated',
    'shadow* style props are deprecated'
  ]);

  const filterDeprecated = (originalFn) => {
    return (...args) => {
      if (typeof args[0] === 'string') {
        if (
          args[0].includes('pointerEvents is deprecated') ||
          args[0].includes('shadow* style props are deprecated')
        ) {
          return;
        }
      }
      originalFn(...args);
    };
  };

  console.warn = filterDeprecated(console.warn);
  console.error = filterDeprecated(console.error);
}

registerRootComponent(App);
