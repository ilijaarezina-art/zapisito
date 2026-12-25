import test from 'node:test';
import assert from 'node:assert/strict';
import { kaoSvoja, primeniOdgovor, zaSlanje } from '../src/services/beleskeLogika.ts';
import { firmaIzKopije, htmlBeleske, napraviKopiju, procitajKopiju, slikeIzKopije } from '../src/services/dokumenti.ts';
import { prazna } from '../src/services/sabloni.ts';
import { cisteSlicice, ispravnaOznaka, neuskladjene, novaOznaka, suvisne, velicina } from '../src/services/slikeLogika.ts';
import { isto, slika, spoji } from '../src/services/spajanje.ts';

const S = id => ({ id, s: 4, v: 3 });
const b = (u, x = {}) => ({ uuid_lokalni: u, sirovi_tekst: '', tip_zabelezke: 'nabavka', stavke: [], kreirano_na_uredjaju: '2026-01-01', is_synced: true, vlasnik_id: 1, server_id: 5, verzija: 2, ...x });
const primeni = (t, o, otv = []) => { let n = 0; return primeniOdgovor(t, o, new Map(), [], 1, { slika, isto, spoji }, new Set(otv), () => 'nov' + ++n); };

test('slike: oznaka, veličina i čišćenje', () => {
  const T = Date.now(), nova = novaOznaka(T), stara = novaOznaka(T - 2 * 86400000), koristi = novaOznaka(T - 9 * 86400000);
  assert.ok([nova, stara].every(ispravnaOznaka)); assert.ok(!['../x/yyyyyyy', 'kratko', null, 'a'.repeat(41)].some(ispravnaOznaka));
  assert.deepEqual(velicina(4000, 3000), { s: 1600, v: 1200 }); assert.deepEqual(velicina(800, 600), { s: 800, v: 600 }); assert.deepEqual(velicina(90000, 2), { s: 1600, v: 1 });
  const beleske = [b('a', { meta: { slike: [S(koristi)] } })];
  assert.deepEqual(suvisne([nova, stara, koristi], beleske, T), [stara]); assert.deepEqual(suvisne([nova, koristi], beleske, Infinity), [nova]);
  assert.deepEqual(cisteSlicice([S('f_12345678'), { id: '../../etc' }, null, 'x', { id: 'f_22345678', s: -1 }]), [S('f_12345678'), S('f_22345678')]); assert.equal(cisteSlicice(Array.from({ length: 30 }, (_, i) => S('f_123456' + (10 + i)))).length, 10);
});
test('slike: šta ide na server, a šta sa njega', () => {
  const l = [b('a', { meta: { slike: [S('ovde1111'), S('tamo1111')] } }), b('neposlata', { is_synced: false, meta: { slike: [S('ovde1111')] } }), b('tudja', { vlasnik_id: 2, meta: { slike: [S('tamo2222')] } }), b('lokalna', { server_id: undefined, meta: { slike: [S('ovde1111')] } })];
  const r = neuskladjene(l, 1, new Set(['ovde1111']), new Set());
  assert.deepEqual([r.saljem.map(x => x.kljuc), r.preuzimam.map(x => x.kljuc)], [['5|ovde1111'], ['5|tamo1111']]);
  assert.equal(neuskladjene(l, 1, new Set(['ovde1111']), new Set(['5|ovde1111'])).saljem.length, 0);
  l[0].server_id = 9; assert.equal(neuskladjene(l, 1, new Set(['ovde1111']), new Set(['5|ovde1111'])).saljem.length, 1); // ponovo upisana na serveru
});
test('spajanje slika: dodate ostaju, obrisana nestaje', () => {
  const m = (...i) => slika(b('a', { meta: { slike: i.map(S) } }));
  const ids = r => r.spojena.meta.slike.map(x => x.id).join();
  assert.equal(ids(spoji(m('a', 'b'), m('a', 'b', 'c'), m('b', 'd'))), 'b,d,c');
  assert.equal(ids(spoji(m('a'), m(), m('a'))), ''); assert.equal(ids(spoji(m(), m('x'), m('y'))), 'y,x');
  assert.equal(isto(m('a'), m('a')), true); assert.equal(isto(m('a'), m('b')), false); assert.equal(isto(m(), slika(b('a'))), true);
  assert.equal('slike' in spoji(slika(b('a')), slika(b('a')), slika(b('a'))).spojena.meta, false);
});
test('deljenje: promena članova stiže i bez nove verzije', () => {
  const d = { uloga: 'vlasnik', vlasnik: null, clanova: 1 };
  let r = primeni([b('a')], { server_podsetnici: [b('a', { deljeno: d })] }, ['a']); assert.deepEqual(r.upisi[0].deljeno, d); assert.equal(r.upisi[0].is_synced, true);
  assert.equal(primeni([b('a', { deljeno: d })], { server_podsetnici: [b('a', { deljeno: { ...d } })] }).upisi.length, 0);
  assert.equal(primeni([b('a')], { server_podsetnici: [b('a')] }).upisi.length, 0); // server koji ne zna za deljenje
  r = primeni([b('a', { deljeno: d, is_synced: false })], { server_podsetnici: [b('a', { deljeno: null })] }); assert.deepEqual([r.upisi[0].deljeno, r.upisi[0].is_synced], [null, false]);
});
test('deljenje: izgubljen pristup', () => {
  const clan = { deljeno: { uloga: 'clan', vlasnik: 'Vera', clanova: 1 } };
  assert.deepEqual(primeni([b('a', clan)], { obrisane: ['a'] }).obrisi, ['a']);
  const r = primeni([b('a', { ...clan, is_synced: false, naslov: 'X', meta: { deljena: true, slike: [S('f_12345678')] } })], { obrisane: ['a'] });
  assert.deepEqual([r.obrisi, r.upisi.length, r.upisi[0].uuid_lokalni, r.upisi[0].naslov, r.upisi[0].deljeno, r.upisi[0].server_id, r.upisi[0].meta.deljena, r.upisi[0].meta.slike.length], [['a'], 1, 'nov1', 'X', undefined, undefined, false, 1]);
  assert.equal(primeni([b('a', clan)], { obrisane: ['a'] }, ['a']).obrisi.length, 0); // otvorena čeka
  assert.equal(kaoSvoja(b('a', clan), 'z').is_synced, false);
});
test('deljena lista ide na server i bez pretplate', () => {
  const l = [b('a', { is_synced: false, server_id: undefined, meta: { deljena: true } }), b('b', { is_synced: false, server_id: undefined })];
  assert.deepEqual(zaSlanje(l, 1, false).map(x => x.uuid_lokalni), ['a']);
});
test('beleška sa slikom ili zajednička nije prazna', () => {
  assert.equal(prazna(b('a')), true); assert.equal(prazna(b('a', { meta: { slike: [S('f_12345678')] } })), false); assert.equal(prazna(b('a', { deljeno: { uloga: 'clan' } })), false);
});
test('kopija nosi slike, a ne i tuđe liste', () => {
  const jpg = '/9j/' + 'A'.repeat(40) + '==';
  const k = napraviKopiju([b('a', { naslov: 'A', deljeno: { uloga: 'vlasnik' }, meta: { slike: [S('f_12345678')], deljena: true } }), b('t', { deljeno: { uloga: 'clan' } })], undefined, { f_12345678: jpg, '../zlo____': jpg, f_22345678: '<script>', f_32345678: 'data:x' });
  const r = procitajKopiju(k); assert.deepEqual(r.map(x => x.uuid_lokalni), ['a']); assert.deepEqual(r[0].meta.slike, [S('f_12345678')]); assert.equal('deljeno' in r[0] || 'deljena' in r[0].meta, false);
  assert.deepEqual(slikeIzKopije(k), [['f_12345678', jpg]]); assert.deepEqual(slikeIzKopije(napraviKopiju([])), []); assert.equal(firmaIzKopije(k), null);
  assert.match(htmlBeleske(r[0], ['AAAA']), /<img src="data:image\/jpeg;base64,AAAA"/); assert.doesNotMatch(htmlBeleske(r[0]), /<img/);
});
