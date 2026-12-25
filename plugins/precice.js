// Prečice na ikonici aplikacije moraju da budu upisane uz glavni ekran, a njega pravi Expo.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = config => withAndroidManifest(config, c => {
  const glavni = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
  const ime = 'android.app.shortcuts';
  glavni['meta-data'] = [
    ...(glavni['meta-data'] || []).filter(m => m.$['android:name'] !== ime),
    { $: { 'android:name': ime, 'android:resource': '@xml/brzo_precice' } }
  ];
  return c;
});
