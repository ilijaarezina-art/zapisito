import test from 'node:test';
import assert from 'node:assert/strict';
import { bezLicnog, dodajIzvestaj, napraviIzvestaj, opisPregledaca, skratiStek } from '../src/services/greskeLogika.ts';
import { izAdrese, izUpita } from '../src/services/precice.ts';

const o = { verzija: '1', platforma: 'web', uredjaj: 'x', ekran: 'beleska' };
const gr = (m, stack = 'at a (index.js:1:2)') => Object.assign(new TypeError(m), { stack });

test('tekst beleške ne ide u izveštaj', () => {
  const t = [`Unexpected token 'h', "hleb mleko" is not valid JSON`, 'nije uspelo: "Pozovi Milana u pet"', 'Pera pera@gmail.com zvao 064 123-4567', '„Duguje 500“ ne valja', "vrednost '0641234567'", "x 'Dug Peri', y 'Dug Miri'"].map(bezLicnog).join('|');
  for (const x of ['hleb', 'Milana', 'gmail', '4567', 'Duguje', 'Peri', 'Miri']) assert.ok(!t.includes(x), `${x}: ${t}`);
  assert.equal(bezLicnog("Cannot read properties of undefined (reading 'opis')"), "Cannot read properties of undefined (reading 'opis')");
});
test('stek je kratak i bez putanja', () => {
  const s = skratiStek('TypeError: Moja tajna beleška\n    at f (https://bookmymusic.rs/zapisito/_expo/static/js/web/index-ab.js?x=1:10:20)\n    at index.android.bundle:1:33\ng@https://a.rs/b/c.js:4:5\n' + '  at x (a.js:1:1)\n'.repeat(30));
  assert.ok(!s.includes('tajna') && !s.includes('bookmymusic') && !s.includes('x=1'), s);
  assert.match(s, /^at f \(index-ab\.js:10:20\)\nat index\.android\.bundle:1:33\n/);
  assert.equal(s.split('\n').length, 12);
});
test('šta se ne prijavljuje', () => {
  for (const m of ['Network request failed', 'Failed to fetch', 'ResizeObserver loop limit exceeded', 'Script error.']) assert.equal(napraviIzvestaj(gr(m), o), null, m);
  assert.equal(napraviIzvestaj(gr('x', 'at a (chrome-extension://abc/x.js:1:1)'), o), null);
});
test('neobične greške', () => {
  for (const g of [undefined, null, 5, {}, { message: 5, stack: {} }]) assert.equal(napraviIzvestaj(g, o).poruka, 'Greška: bez opisa');
  assert.equal(napraviIzvestaj('puklo', o).poruka, 'Greška: puklo');
  assert.equal(napraviIzvestaj(gr('a '.repeat(500)), o).poruka.length, 300);
});
test('ista greška se broji, a red je ograničen', () => {
  const x = napraviIzvestaj(gr('a'), o);
  let l = [];
  for (let i = 0; i < 150; i++) l = dodajIzvestaj(l, x);
  assert.deepEqual(l.map(y => y.puta), [100]);
  for (let i = 0; i < 40; i++) l = dodajIzvestaj(l, { ...x, poruka: 'p' + i });
  assert.equal(l.length, 20); assert.equal(l[19].poruka, 'p39');
});
test('opis pregledača', () => {
  assert.equal(opisPregledaca('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'), 'Chrome 131, Windows');
  assert.equal(opisPregledaca('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0'), 'Edge 131, Windows');
  assert.equal(opisPregledaca('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari 18, iOS');
  assert.equal(opisPregledaca(''), 'Pregledač');
});
test('prečica važi samo kratko posle dodira', () => {
  const t = 1_800_000_000_000, a = v => `zapisito://snimi/${v}?t=${t}`;
  assert.equal(izAdrese(a('beleska'), t + 40000), 'beleska');
  assert.equal(izAdrese(a('nabavka'), t), 'nabavka');
  assert.equal(izAdrese(a('beleska'), t + 61000), null);   // vraćanje iz nedavnih aplikacija
  assert.equal(izAdrese(a('beleska'), t - 60000), null);
  for (const x of [null, '', 'zapisito://beleska', 'zapisito://snimi/beleska', a('admin'), 'https://a.rs/?t=1']) assert.equal(izAdrese(x, t), null);
});
test('prečica na webu', () => {
  assert.equal(izUpita('?snimi=lista'), 'lista');
  assert.equal(izUpita('?a=1&snimi=beleska&b=2'), 'beleska');
  for (const x of ['', '?snimi=', '?snimi=admin', '?xsnimi=lista', '?snimi=listax']) assert.equal(izUpita(x), null);
});
