import * as Notifications from 'expo-notifications';
import { okidac } from './podsetnikLogika';
import type { LokalniPodsetnik } from './storage';
import { sadrzajObavestenja } from './obavestenjaTekst';

const KANAL = 'podsetnici';
const T = Notifications.SchedulableTriggerInputTypes;

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false })
});

// Na Androidu 13 pitanje za dozvolu ne izlazi dok kanal ne postoji
const kanal = () => Notifications.setNotificationChannelAsync(KANAL, { name: 'Podsetnici', importance: Notifications.AndroidImportance.HIGH });

export const Obavestenja = {
  samoDokJeOtvoreno: false,

  async trazi(): Promise<boolean> {
    await kanal();
    const d = await Notifications.getPermissionsAsync();
    return d.granted || (await Notifications.requestPermissionsAsync()).granted;
  },

  /** Zakazuje ono što nedostaje i skida ono što više ne važi. Bezbedno je zvati koliko god puta. */
  async uskladi(beleske: LokalniPodsetnik[]): Promise<void> {
    const sada = new Date();
    const treba = new Map<string, { b: LokalniPodsetnik; trigger: any; prvo: number; potpis: string }>();
    for (const b of beleske) {
      const o = okidac(b, sada);
      if (!o) continue;
      const { naslov, tekst } = sadrzajObavestenja(b);
      const dodaj = (nastavak: string, prvo: Date, trigger: object) => treba.set(`${b.uuid_lokalni}#${nastavak}`, {
        b, prvo: prvo.getTime(), trigger: { ...trigger, channelId: KANAL }, potpis: JSON.stringify([naslov, tekst, trigger])
      });
      if (o.vrsta === 'datum') {
        o.vremena.forEach(v => dodaj(String(v.getTime()), v, { type: T.DATE, date: v.getTime() }));
      } else {
        const sat = { hour: o.vreme.getHours(), minute: o.vreme.getMinutes() };
        dodaj(o.vrsta, o.vreme, o.vrsta === 'dan' ? { type: T.DAILY, ...sat }
          : o.vrsta === 'nedelja' ? { type: T.WEEKLY, weekday: o.vreme.getDay() + 1, ...sat }
          : { type: T.MONTHLY, day: o.vreme.getDate(), ...sat });
      }
    }
    // Android dozvoljava ograničen broj alarma, pa najbliži imaju prednost
    const izabrani = new Map([...treba].sort((x, y) => x[1].prvo - y[1].prvo).slice(0, 200));

    for (const z of await Notifications.getAllScheduledNotificationsAsync()) {
      if (izabrani.get(z.identifier)?.potpis === z.content.data?.potpis) izabrani.delete(z.identifier);
      else await Notifications.cancelScheduledNotificationAsync(z.identifier);
    }
    if (!izabrani.size) return;
    await kanal();
    for (const [identifier, { b, trigger, potpis }] of izabrani) {
      const { naslov, tekst } = sadrzajObavestenja(b);
      await Notifications.scheduleNotificationAsync({
        identifier, trigger, content: { title: naslov, body: tekst, sound: true, data: { uuid: b.uuid_lokalni, potpis } }
      });
    }
  },

  /** Dodir na obaveštenje, i kad je aplikacija bila ugašena. */
  naDodir(otvori: (uuid: string) => void): () => void {
    let poslednji = '';
    const obradi = (r: Notifications.NotificationResponse | null) => {
      const uuid = r?.notification.request.content.data?.uuid;
      const kljuc = r ? `${r.notification.request.identifier}@${r.notification.date}` : '';
      if (typeof uuid !== 'string' || kljuc === poslednji) return;
      poslednji = kljuc;
      Notifications.clearLastNotificationResponseAsync().catch(() => {});
      otvori(uuid);
    };
    Notifications.getLastNotificationResponseAsync().then(obradi).catch(() => {});
    const s = Notifications.addNotificationResponseReceivedListener(obradi);
    return () => s.remove();
  },

  /** Na telefonu obaveštenje prikazuje sistem. */
  naStigao(_f: (b: LokalniPodsetnik) => void): () => void { return () => {}; }
};
