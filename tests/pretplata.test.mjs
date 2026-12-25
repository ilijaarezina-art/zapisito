import test from 'node:test';
import assert from 'node:assert/strict';
import { MOGUCNOSTI, NAZIV_PROBE, opisProbe, ostaloProba, pocetneProbe, ponudaPretplate, pretplataVazi, PROBE, probaZaGovor, puta, smeUzProbu, stanjePretplate, zakljucano } from '../src/services/pretplata.ts';
const s = new Date(2026, 11, 23, 14);
const l = (token_expires_at, token_active = 1) => ({ token_expires_at, token_active });
test('stanje pretplate', () => {
  assert.equal(stanjePretplate(null, s).vrsta, 'nema');
  assert.equal(stanjePretplate(l(null, 0), s).vrsta, 'nema');
  assert.deepEqual(stanjePretplate(l('2026-12-22 23:59:59'), s), { vrsta: 'istekla', naziv: 'Pretplata istekla', opis: 'Važila je do 22.12.2026.' });
  assert.equal(stanjePretplate(l('2027-03-31 23:59:59'), s).opis, 'Važi do 31.03.2027.');
  assert.equal(stanjePretplate(l('2026-12-23 23:59:59'), s).opis, 'Važi do 23.12.2026. Ističe danas.');
  assert.equal(stanjePretplate(l('2026-12-24 23:59:59'), s).opis, 'Važi do 24.12.2026. Ističe sutra.');
  assert.equal(stanjePretplate(l('2026-12-28 23:59:59'), s).opis, 'Važi do 28.12.2026. Ističe za 5 dana.');
});
test('iskljucena ili neispravna pretplata ne vazi', () => {
  assert.equal(pretplataVazi(l('2027-01-01 23:59:59', 0), s), false);
  assert.equal(pretplataVazi(l('nije datum'), s), false);
  assert.equal(pretplataVazi(l('2027-01-01 23:59:59', '1'), s), true); // PHP nekad vraca broj kao tekst
});
test('pregled: svaka mogucnost je zaseban red i svaka proba je tu tacno jednom', () => {
  const sve = MOGUCNOSTI.flatMap(g => g.stavke);
  assert.deepEqual(sve.map(m => m.besplatno).filter(b => typeof b === 'string').sort(), [...PROBE].sort());
  assert.equal(new Set(MOGUCNOSTI.flatMap(g => g.stavke.map(m => g.grupa + m.naziv))).size, sve.length);
  assert.ok(sve.some(m => m.besplatno === true) && sve.some(m => m.besplatno === false));
  assert.deepEqual([1, 2, 10, 21].map(puta), ['1 put', '2 puta', '10 puta', '21 put']);
});
test('ponuda pretplate', () => {
  const broj = (beleski, poslova = 0) => ({ beleski, poslova }), dan = 86400000;
  assert.equal(ponudaPretplate(null, broj(4), 0, s), null);
  assert.match(ponudaPretplate(null, broj(5), 0, s).naslov, /telefonu i računaru/);
  assert.match(ponudaPretplate(null, broj(5, 1), 0, s).naslov, /predračun/);
  assert.match(ponudaPretplate(l('2026-12-01 23:59:59'), broj(5, 1), 0, s).naslov, /istekla/);
  assert.equal(ponudaPretplate(l('2027-01-01 23:59:59'), broj(50, 5), 0, s), null);
  assert.equal(ponudaPretplate(null, broj(5), s.getTime() - 29 * dan, s), null);
  assert.ok(ponudaPretplate(null, broj(5), s.getTime() - 31 * dan, s));
});
test('svaka proba ima svoj brojac', () => {
  assert.deepEqual(pocetneProbe(), { posao: 10, zakazano: 10, slanje: 10, pdf: 10 });
  const p = n => Array.from({ length: n }, (_, i) => 'u' + i);
  assert.equal(ostaloProba([], 10), 10); assert.equal(ostaloProba(['a', 'a'], 10), 9); assert.equal(ostaloProba(p(12), 10), 0);
  assert.equal(smeUzProbu(p(9), 10), true); assert.equal(smeUzProbu(p(10), 10), false); assert.equal(smeUzProbu([], 0), false);
  assert.equal(smeUzProbu(p(10), 10, 'u2'), true); // posao koji je vec potrosio probu
  assert.deepEqual(['posao', 'zakazano', 'beleska', 'nabavka'].map(probaZaGovor), ['posao', 'zakazano', null, null]);
  assert.deepEqual([10, 3, 1, 0].map(n => opisProbe('slanje', n)), ['Još 10 besplatnih slanja', 'Još 3 besplatna slanja', 'Još 1 besplatno slanje', 'Uz pretplatu']);
  assert.equal(opisProbe('pdf', 2), 'Još 2 besplatna PDF-a'); assert.match(opisProbe('posao', 5), /^Još 5 poslova/); assert.match(opisProbe('zakazano', 1), /^Još 1 termin /);
  for (const k of PROBE) { assert.match(zakljucano(k, 10).naslov, /deo pretplate/); assert.match(zakljucano(k, 10).tekst, /\(10\)/); assert.doesNotMatch(zakljucano(k, 0).tekst, /Iskoristili/); assert.ok(NAZIV_PROBE[k]); }
});
