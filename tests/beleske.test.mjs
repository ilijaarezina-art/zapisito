import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { obrisiIzBaze, pripremiBazu, sveIzBaze, upisiUBazu } from '../src/services/beleskeSql.ts';
import { citajDatum, pretplataVazi, primeniOdgovor, vidljiveBeleske, zaSlanje } from '../src/services/beleskeLogika.ts';

const b = (u, x = {}) => ({ uuid_lokalni: u, sirovi_tekst: u, kreirano_na_uredjaju: '2026-01-01', is_synced: false, vlasnik_id: 1, ...x });
function sql() {
  const d = new DatabaseSync(':memory:');
  return { execAsync: async s => { d.exec(s); }, runAsync: async (s, p) => d.prepare(s).run(...p), getAllAsync: async s => d.prepare(s).all(),
    withTransactionAsync: async f => { d.exec('BEGIN'); try { await f(); d.exec('COMMIT'); } catch (e) { d.exec('ROLLBACK'); throw e; } } };
}
test('prenos starih beleski jednom, sa svim podacima', async () => {
  const db = sql(); let puta = 0;
  const stare = async () => { puta++; return [b('a', { stavke: [{ opis: 'Čekić', iznos: 5 }] }), b('b', { vlasnik_id: undefined })]; };
  await pripremiBazu(db, stare); await obrisiIzBaze(db, ['b']); await pripremiBazu(db, stare);
  const sve = await sveIzBaze(db); assert.equal(puta, 1); assert.equal(sve.length, 1); assert.equal(sve[0].stavke[0].opis, 'Čekić');
});
test('prekinut prenos se ponavlja ceo', async () => {
  const db = sql(); const run = db.runAsync; let n = 0;
  db.runAsync = async (...a) => { if (++n === 2) throw Error('ugasen telefon'); return run(...a); };
  const stare = async () => [b('a'), b('b')];
  await assert.rejects(pripremiBazu(db, stare)); db.runAsync = run;
  await pripremiBazu(db, stare); assert.equal((await sveIzBaze(db)).length, 2);
});
test('izmena menja red, ne pravi novi', async () => {
  const db = sql(); await pripremiBazu(db, async () => []);
  await upisiUBazu(db, [b('a')]); await upisiUBazu(db, [b('a', { sirovi_tekst: 'novo' })]);
  const s = await sveIzBaze(db); assert.equal(s.length, 1); assert.equal(s[0].sirovi_tekst, 'novo');
});
test('poslata beleska ostaje oznacena (stari kvar)', () => {
  const r = primeniOdgovor([b('a', { izmenjeno: 't1' })], { snimljeni_uuid: [{ uuid_lokalni: 'a', server_id: 7 }] }, new Map([['a', 't1']]), [], 1);
  assert.equal(r[0].is_synced, true); assert.equal(r[0].server_id, 7);
});
test('izmena tokom slanja se ne gubi', () => {
  const r = primeniOdgovor([b('a', { izmenjeno: 't2', sirovi_tekst: 'novo' })],
    { snimljeni_uuid: [{ uuid_lokalni: 'a', server_id: 7 }], server_podsetnici: [b('a', { sirovi_tekst: 'staro' })] }, new Map([['a', 't1']]), [], 1);
  assert.equal(r[0].is_synced, false); assert.equal(r[0].sirovi_tekst, 'novo');
});
test('obrisana se ne vraca sa servera, nova stize', () => {
  const r = primeniOdgovor([], { server_podsetnici: [b('x'), b('y')] }, new Map(), [{ uuid: 'x', vlasnik_id: 1 }], 1);
  assert.deepEqual(r.map(z => z.uuid_lokalni), ['y']); assert.equal(r[0].is_synced, true);
});
test('bez pretplate se salju samo izmene postojecih', () => {
  const sve = [b('nova'), b('stara', { server_id: 3 }), b('tudja', { vlasnik_id: 2, server_id: 4 }), b('gost', { vlasnik_id: null })];
  assert.deepEqual(zaSlanje(sve, 1, false).map(x => x.uuid_lokalni), ['stara']);
  assert.deepEqual(zaSlanje(sve, 1, true).map(x => x.uuid_lokalni), ['nova', 'stara']);
  assert.deepEqual(vidljiveBeleske(sve, 1).map(x => x.uuid_lokalni), ['nova', 'stara', 'gost']);
});
test('pretplata i MySQL datum', () => {
  assert.ok(citajDatum('2026-12-31 23:59:59')); assert.equal(citajDatum('glupost'), null);
  const l = { token_active: 1, token_expires_at: '2026-12-31 23:59:59' };
  assert.equal(pretplataVazi(l, new Date('2026-12-30')), true); assert.equal(pretplataVazi(l, new Date('2027-01-02')), false); assert.equal(pretplataVazi(null), false);
});
