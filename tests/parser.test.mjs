import test from 'node:test';
import assert from 'node:assert/strict';
import { parsirajTekst } from '../src/services/parser.ts';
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
