import test from 'node:test';
import assert from 'node:assert/strict';
import { dopuniPosao, dopuniTermin, parsirajTekst, reciUBrojeve } from '../src/services/parser.ts';
const rok = t => new Date(parsirajTekst(t, 'zakazano').rok_datum);
const zaDana = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toDateString(); };
test('sutra i prekosutra', () => { assert.equal(rok('sutra krečenje').toDateString(), zaDana(1)); assert.equal(rok('prekosutra krečenje').toDateString(), zaDana(2)); });
test('ponedeljak nije nedelja', () => { assert.equal(rok('u ponedeljak').getDay(), 1); assert.equal(rok('u nedelju').getDay(), 0); assert.equal(rok('u sredu').getDay(), 3); });
test('nabavka po redovima iz diktata', () => assert.deepEqual(parsirajTekst('2 hleba\nmleko', 'nabavka').stavke.map(s => s.opis), ['Hleba', 'Mleko']));
test('3 kile krompira', () => { const [s] = parsirajTekst('3 kile krompira', 'nabavka').stavke; assert.equal(s.opis, 'Krompira'); assert.equal(s.kolicina, '3 kg'); });
const posao = t => parsirajTekst(t, 'posao').stavke.map(s => [s.opis, s.kolicina, s.jed_mere, s.jed_cena, s.iznos, s.valuta]);
test('cena kako se izgovara', () => {
  assert.deepEqual(posao('lepak 1200 kg po 95 dinara'), [['Lepak', 1200, 'kg', 95, 114000, 'RSD']]);
  assert.deepEqual(posao('lepak 1.200 kg po 95 dinara'), [['Lepak', 1200, 'kg', 95, 114000, 'RSD']]);
  assert.deepEqual(posao('pesak 2,5 kg po 100 dinara'), [['Pesak', 2.5, 'kg', 100, 250, 'RSD']]);
  assert.deepEqual(posao('odvoz šuta 12 hiljada dinara'), [['Odvoz šuta', 1, 'kom', 12000, 12000, 'RSD']]);
  assert.deepEqual(posao('krečenje 300 evra'), [['Krečenje', 1, 'kom', 300, 300, 'EUR']]);
});
test('nabavka: decimale i cena', () => {
  const s = parsirajTekst('jabuke 2,5 kg, kafa 350 dinara', 'nabavka').stavke;
  assert.deepEqual(s.map(x => [x.opis, x.kolicina, x.iznos]), [['Jabuke', '2.5 kg', 0], ['Kafa', '1 kom', 350]]);
});
test('minuti termina', () => { const d = rok('sutra u 10:30'); assert.deepEqual([d.getHours(), d.getMinutes()], [10, 30]); assert.equal(rok('sutra u 10').getMinutes(), 0); });
test('termin: klijent i ostatak', () => {
  for (const [t, ime, opis, mesto = ''] of [
    ['Marko sutra u 10', 'Marko', ''],
    ['marko petrović prekosutra u 9 sati', 'Marko Petrović', ''],
    ['Marko servis bojlera sutra u 5 popodne', 'Marko', 'Servis bojlera'],
    ['Popravka česme sutra u 10', '', 'Popravka česme'],
    ['Sutra u 9 Marko donosi ploče', 'Marko', 'Donosi ploče'],
    ['kod Marka Petrovića u petak u 17 servis bojlera', 'Marka Petrovića', 'Servis bojlera'],
    ['Zakaži Nikolu u ponedeljak u 8 krečenje', 'Nikolu', 'Krečenje'],
    ['Marko sledeći petak u 10', 'Marko', 'Sledeći petak'],
    ['Jelena 064 123 4567 sutra u 14 na adresi Knez Mihailova 12, zamena brave', 'Jelena', 'Na adresi Knez Mihailova 12, zamena brave', 'Knez Mihailova 12'],
    ['Ana sutra u 9 popravka slavine u kupatilu', 'Ana', 'Popravka slavine u kupatilu']
  ]) {
    const r = parsirajTekst(t, 'zakazano');
    assert.deepEqual([r.klijent_ime, r.opis_zadatka, r.lokacija], [ime, opis, mesto], t);
  }
  assert.equal(rok('Marko sutra u 5 popodne').getHours(), 17);
  assert.equal(rok('Petar u subotu ujutro').getHours(), 9);
});
test('termin se dopunjava glasom', () => {
  const p = { klijent_ime: '', klijent_telefon: '', lokacija: '', opis_zadatka: '', rok_datum: null };
  const prvo = dopuniTermin(p, 'Jovan Petrović, 064 123 4567, sutra u 10, krečenje');
  assert.equal(prvo.klijent_ime, 'Jovan Petrović'); assert.equal(prvo.klijent_telefon, '0641234567');
  assert.equal(new Date(prvo.rok_datum).getHours(), 10); assert.equal(prvo.opis_zadatka, 'Krečenje');
  const jos = dopuniTermin({ ...p, ...prvo }, 'poneti merdevine');
  assert.deepEqual(jos, { opis_zadatka: 'Krečenje\nPoneti merdevine' });
  assert.deepEqual(Object.keys(dopuniTermin({ ...p, ...prvo }, 'Jovan sutra u 11')), ['rok_datum']);
});
test('brojevi izgovoreni recima', () => {
  for (const [a, b] of [['dvadeset pet', '25'], ['dvadeset i pet', '25'], ['hiljadu dvesta trideset četiri', '1234'], ['dve hiljade i petsto', '2500'], ['2,5 hiljade', '2500'], ['dve i po hiljade', '2500'],
    ['hiljadu i po', '1500'], ['dva i po metra', '2,5 metra'], ['kilo i po', '1,5 kilo'], ['pola kile', '0,5 kile'], ['kilo jabuka', '1 kilo jabuka'], ['sto petnaest', '115'], ['dva tri', '2 3'], ['milion i po', '1500000'],
    ['kuhinjski sto', 'kuhinjski sto'], ['po sto dinara', 'po 100 dinara'], ['sto grama', '100 grama'], ['pet, šest', '5, 6'], ['petak', 'petak'], ['prvi red\ndrugi', 'prvi red\ndrugi']]) assert.equal(reciUBrojeve(a), b, a);
});
const nabavka = t => parsirajTekst(t, 'nabavka').stavke.map(s => `${s.opis} ${s.kolicina}`);
test('nabavka: brojevi recima i vise artikala bez pauze', () => {
  assert.deepEqual(nabavka('dva hleba mleko jedan litar'), ['Hleba 2 kom', 'Mleko 1 l']);
  assert.deepEqual(nabavka('pola kile mesa'), ['Mesa 0.5 kg']); assert.deepEqual(nabavka('hleb 2 mleka'), ['Hleb 1 kom', 'Mleka 2 kom']);
  assert.deepEqual(nabavka('2 kg mlevenog mesa 3 kg krompira'), ['Mlevenog mesa 2 kg', 'Krompira 3 kg']);
  assert.deepEqual(nabavka('dva hleba mleko jedan litar pola kile mesa'), ['Hleba 2 kom', 'Mleko 1 l', 'Mesa 0.5 kg']);
  assert.deepEqual(nabavka('mleko 1 litar 2 hleba kafa 200 grama'), ['Mleko 1 l', 'Hleba 2 kom', 'Kafa 200 gr']);
  assert.deepEqual(nabavka('mleko 2,8% 1 litar'), ['Mleko 2,8% 1 l']);
});
test('posao: nijedna rec se ne gubi, a cena posle pauze ide uz stavku', () => {
  assert.deepEqual(posao('krečenje dvesta kvadrata po trista dinara'), [['Krečenje', 200, 'm²', 300, 60000, 'RSD']]);
  assert.deepEqual(posao('lepak 10 džakova po 850 fugomal 5 kg po 400').map(x => x[0]), ['Lepak', 'Fugomal']);
  assert.deepEqual(posao('200 kvadrata gletovanja po 350'), [['Gletovanja', 200, 'm²', 350, 70000, 'RSD']]);
  assert.deepEqual(posao('cev 110 3 metra po 200'), [['Cev 110', 3, 'm', 200, 600, 'RSD']]);
  assert.deepEqual(posao('malterisanje i gletovanje 50 kvadrata po 300').map(x => x[0]), ['Malterisanje i gletovanje']);
  let l = []; for (const t of ['lepak', '20 kilograma', 'po devedeset pet dinara', 'demontaža stare keramike']) l = dopuniPosao(l, t).stavke;
  assert.deepEqual(l.map(s => [s.opis, s.kolicina, s.jed_mere, s.jed_cena, s.iznos]), [['Lepak', 20, 'kg', 95, 1900], ['Demontaža stare keramike', 1, 'kom', 0, 0]]);
  assert.equal(dopuniPosao([], 'rad sto evra').valuta, 'EUR'); assert.equal(dopuniPosao([], 'rad 100').valuta, undefined);
});
test('termin: vreme i datum kako se govore', () => {
  const v = t => { const d = rok(t); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`; };
  for (const [t, x] of [['sutra u deset', '10:00'], ['sutra u pola 5 popodne', '16:30'], ['sutra u petnaest do 5', '16:45'], ['sutra u 14 i 30', '14:30'], ['sutra u 9 i po', '9:30'], ['sutra u 5', '17:00'], ['sutra u 5 ujutru', '5:00'],
    ['sutra u podne', '12:00'], ['sutra u 8 i 15', '8:15'], ['sutra krečenje', '9:00'], ['večeras u 8', '20:00'], ['sutra oko 11 sati', '11:00']]) assert.equal(v(t), x, t);
  for (const t of ['15. januara u 14', 'petnaestog januara u 14', '15.1. u 14 sati']) { const d = rok(t); assert.deepEqual([d.getDate(), d.getMonth(), d.getHours()], [15, 0, 14], t); assert.ok(d > new Date(Date.now() - 864e5)); }
  const sada = new Date(), utorak = rok('sledeće nedelje u utorak u 11'); assert.equal(utorak.getDay(), 2);
  const ponedeljak = new Date(sada); ponedeljak.setHours(0, 0, 0, 0); ponedeljak.setDate(sada.getDate() + ((8 - sada.getDay()) % 7 || 7)); assert.ok(utorak > ponedeljak && utorak - ponedeljak < 7 * 864e5);
  assert.equal(rok('za 3 dana u 10').toDateString(), zaDana(3)); assert.equal(rok('za nedelju dana').toDateString(), zaDana(7));
  assert.equal(parsirajTekst('renoviranje u 2 kupatila', 'zakazano').rok_datum, null);
  const p = { klijent_ime: 'Ana', klijent_telefon: '', lokacija: '', opis_zadatka: '', rok_datum: new Date(2027, 2, 5, 13, 30).toISOString() };
  const samoVreme = new Date(dopuniTermin(p, 'u 11 sati').rok_datum); assert.deepEqual([samoVreme.getDate(), samoVreme.getHours(), samoVreme.getMinutes()], [5, 11, 0]);
  const samoDan = new Date(dopuniTermin(p, 'prekosutra').rok_datum); assert.deepEqual([samoDan.toDateString(), samoDan.getHours(), samoDan.getMinutes()], [zaDana(2), 13, 30]);
});
