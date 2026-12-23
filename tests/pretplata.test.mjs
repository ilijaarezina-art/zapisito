import test from 'node:test';
import assert from 'node:assert/strict';
import { mogucnosti, opisProba, ostaloProba, ponudaPretplate, pretplataVazi, smeSnimanje, trosiProbu, stanjePretplate } from '../src/services/pretplata.ts';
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
test('pregled ima i besplatno i pretplatu', () => {
  assert.ok(mogucnosti(5).some(m => m.besplatno) && mogucnosti(5).some(m => !m.besplatno));
  const snimanje = n => mogucnosti(n).find(m => m.naziv === 'Snimanje posla i termina').besplatno;
  assert.deepEqual([0, 1, 3, 5, 11, 21].map(snimanje), [false, '1 proba', '3 probe', '5 proba', '11 proba', '21 proba']);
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
test('probna snimanja posla i termina', () => {
  const p = n => Array.from({ length: n }, (_, i) => 'u' + i);
  assert.equal(ostaloProba([], 5), 5); assert.equal(ostaloProba(['a', 'a'], 5), 4); assert.equal(ostaloProba(p(9), 5), 0);
  for (const t of ['posao', 'zakazano']) {
    assert.equal(smeSnimanje(t, false, p(4), 5), true);
    assert.equal(smeSnimanje(t, false, p(5), 5), false);
    assert.equal(smeSnimanje(t, true, p(5), 5), true);
    assert.equal(smeSnimanje(t, false, p(5), 5, 'u2'), true); // vec placeno probom
    assert.equal(trosiProbu(t, false), true); assert.equal(trosiProbu(t, true), false);
  }
  for (const t of ['beleska', 'nabavka']) { assert.equal(smeSnimanje(t, false, p(9), 5), true); assert.equal(trosiProbu(t, false), false); }
  assert.deepEqual([5, 3, 1].map(n => opisProba(n, 5)), ['Imate još 5 besplatnih snimanja posla ili termina.', 'Imate još 3 besplatna snimanja posla ili termina.', 'Imate još 1 besplatno snimanje posla ili termina.']);
});
test('super admin menja broj proba', () => {
  assert.equal(smeSnimanje('posao', false, ['a', 'b'], 2), false); assert.equal(smeSnimanje('posao', false, ['a', 'b'], 3), true);
  assert.equal(smeSnimanje('posao', false, [], 0), false); assert.equal(ostaloProba(['a', 'b', 'c'], 2), 0);
  assert.match(opisProba(0, 0), /deo pretplate/);
});
