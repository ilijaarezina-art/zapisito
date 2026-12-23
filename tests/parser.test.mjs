import test from 'node:test';
import assert from 'node:assert/strict';
import { dopuniTermin, parsirajTekst } from '../src/services/parser.ts';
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
