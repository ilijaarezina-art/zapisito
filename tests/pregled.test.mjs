import test from 'node:test';
import assert from 'node:assert/strict';
import { izdvoji, premesti, stavkeIzTeksta, sveOznake, uKolone, zaTrajnoBrisanje, citajTermin, citajBroj } from '../src/services/pregled.ts';
const b = (u, x = {}) => ({ uuid_lokalni: u, naslov: u, tip_zabelezke: 'beleska', ...x });
const ids = l => l.map(x => x.uuid_lokalni).join();
const sve = [b('a', { meta: { zakacena: true, oznake: ['Kuća'] } }), b('b', { stavke: [{ opis: 'Čelična šipka' }] }), b('c', { meta: { arhivirana: true } }),
  b('d', { meta: { obrisana: '2026-01-01', arhivirana: true, oznake: ['Stara'] } }), b('e', { je_zavrseno: true, tip_zabelezke: undefined }), b('f', { je_zavrseno: true, meta: { arhivirana: false } })];
test('svaka beleska je na tacno jednom mestu', () => {
  const p = izdvoji(sve, { prikaz: 'beleske' });
  assert.equal(ids(p.zakacene), 'a'); assert.equal(ids(p.ostale), 'b,f');
  assert.equal(ids(izdvoji(sve, { prikaz: 'arhiva' }).ostale), 'c,e'); assert.equal(ids(izdvoji(sve, { prikaz: 'korpa' }).ostale), 'd');
});
test('pretraga bez kvacica i po vise reci', () => {
  assert.equal(ids(izdvoji(sve, { prikaz: 'beleske', pretraga: 'sipka celicna' }).ostale), 'b');
  assert.equal(ids(izdvoji(sve, { prikaz: 'beleske', pretraga: 'kuca' }).zakacene), 'a');
});
test('oznake bez korpe', () => assert.deepEqual(sveOznake(sve), ['Kuća']));
test('korpa se prazni tek posle 30 dana', () => {
  const t = new Date('2026-01-31T00:00:00Z').getTime();
  assert.deepEqual(zaTrajnoBrisanje(sve, t), []); assert.deepEqual(zaTrajnoBrisanje(sve, t + 1000), ['d']);
  assert.deepEqual(zaTrajnoBrisanje([b('x', { meta: { obrisana: 'glupost' } })]), []);
});
test('kolone sadrze sve', () => assert.equal(uKolone(sve, 2).flat().length, 6));
test('tekst u stavke i premestanje', () => {
  assert.deepEqual(stavkeIzTeksta('hleb\n\n mleko ').map(s => s.opis), ['Hleb', 'Mleko']);
  assert.deepEqual(premesti([1, 2, 3, 4], 0, 2), [2, 3, 1, 4]); assert.deepEqual(premesti([1, 2, 3], 2, 0), [3, 1, 2]);
});

test('ručno unet termin i broj', () => {
  const t = citajTermin('5.3.2027', '10:30');
  assert.deepEqual([t.getDate(), t.getMonth(), t.getHours(), t.getMinutes()], [5, 2, 10, 30]);
  assert.equal(citajTermin('05.03.2027.', '').getHours(), 9);
  assert.equal(citajTermin('31.02.2027.', '10'), null);
  assert.equal(citajTermin('5.3.2027', '25:00'), null);
  assert.equal(citajTermin('sutra', '10'), null);
  assert.deepEqual(['2,5', '1.200', '2.5', '1.200,50', '', 7].map(citajBroj), [2.5, 1200, 2.5, 1200.5, 0, 7]);
});
