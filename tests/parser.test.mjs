import test from 'node:test';
import assert from 'node:assert/strict';
import { parsirajTekst } from '../src/services/parser.ts';
const rok = t => new Date(parsirajTekst(t, 'zakazano').rok_datum);
const zaDana = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toDateString(); };
test('sutra i prekosutra', () => { assert.equal(rok('sutra krečenje').toDateString(), zaDana(1)); assert.equal(rok('prekosutra krečenje').toDateString(), zaDana(2)); });
test('ponedeljak nije nedelja', () => { assert.equal(rok('u ponedeljak').getDay(), 1); assert.equal(rok('u nedelju').getDay(), 0); assert.equal(rok('u sredu').getDay(), 3); });
test('nabavka po redovima iz diktata', () => assert.deepEqual(parsirajTekst('2 hleba\nmleko', 'nabavka').stavke.map(s => s.opis), ['Hleba', 'Mleko']));
test('3 kile krompira', () => { const [s] = parsirajTekst('3 kile krompira', 'nabavka').stavke; assert.equal(s.opis, 'Krompira'); assert.equal(s.kolicina, '3 kg'); });
