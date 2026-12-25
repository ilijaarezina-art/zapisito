import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { obrisiIzBaze, pripremiBazu, sveIzBaze, upisiUBazu } from '../src/services/beleskeSql.ts';
import { primeniOdgovor, vidljiveBeleske, zaSlanje } from '../src/services/beleskeLogika.ts';
import { citajDatum, pretplataVazi } from '../src/services/pretplata.ts';

import { isto, saOznakama, slika, spoji } from '../src/services/spajanje.ts';

const primeni = (t, o, p = [], br = [], otv = []) => primeniOdgovor(t, o, new Map(p.map(x => [x.uuid_lokalni, x])), br, 1, { slika, isto, spoji }, new Set(otv), () => 'kopija');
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
test('poslata beleska ostaje oznacena', () => {
  const a = b('a', { izmenjeno: 't1' });
  const [r] = primeni([a], { snimljeni_uuid: [{ uuid_lokalni: 'a', server_id: 7, verzija: 1 }], server_podsetnici: [{ ...a, server_id: 7, verzija: 1 }] }, [a]).upisi;
  assert.deepEqual([r.is_synced, r.server_id, r.verzija], [true, 7, 1]);
  assert.equal(primeni([r], { server_podsetnici: [{ ...a, server_id: 7, verzija: 1 }] }).upisi.length, 0);
});
test('izmena tokom slanja se ne gubi', () => {
  const p = b('a', { izmenjeno: 't1', sirovi_tekst: 'staro' });
  const [r] = primeni([{ ...p, izmenjeno: 't2', sirovi_tekst: 'novo' }], { snimljeni_uuid: [{ uuid_lokalni: 'a', server_id: 7, verzija: 1 }], server_podsetnici: [{ ...p, server_id: 7, verzija: 1 }] }, [p]).upisi;
  assert.deepEqual([r.is_synced, r.sirovi_tekst, r.osnova.sirovi_tekst], [false, 'novo', 'staro']);
});
test('obrisana se ne vraca sa servera, nova stize', () => {
  const r = primeni([], { server_podsetnici: [b('x'), b('y')] }, [], [{ uuid: 'x', vlasnik_id: 1 }]).upisi;
  assert.deepEqual(r.map(z => z.uuid_lokalni), ['y']); assert.equal(r[0].is_synced, true);
});
test('brisanje sa drugog uredjaja', () => {
  const l = [b('a', { is_synced: true, server_id: 1 }), b('b', { server_id: 2, verzija: 3 }), b('c', { server_id: 3, meta: { obrisana: 'x' } }), b('d', { is_synced: true, vlasnik_id: 2 }), b('e', { is_synced: true, server_id: 5 })];
  const r = primeni(l, { obrisane: ['a', 'b', 'c', 'd', 'e', 'nema'] }, [], [], ['e']);
  assert.deepEqual(r.obrisi, ['a', 'c']); assert.deepEqual(r.upisi.map(x => [x.uuid_lokalni, x.server_id]), [['b', undefined]]);
});
const st = (id, opis, x = {}) => ({ id, opis, iznos: 0, valuta: 'RSD', kupljeno: false, ...x });
const lista = (stavke, x = {}) => slika(b('a', { tip_zabelezke: 'nabavka', naslov: 'N', stavke, ...x }));
const opisi = r => r.spojena.stavke.map(s => s.opis + (s.kupljeno ? '+' : '')).join();
test('spajanje: razlicite stavke, kvacice, naslov, brisanje i redosled', () => {
  const o = lista([st('1', 'hleb'), st('2', 'mleko'), st('3', 'sir')]);
  const r = spoji(o, lista([st('1', 'hleb', { kupljeno: true }), st('4', 'so'), st('2', 'mleko'), st('3', 'sir')]), lista([st('3', 'sir'), st('1', 'crni hleb'), st('5', 'ulje')], { naslov: 'Pijaca' }));
  assert.equal(r.sukob, false); assert.equal(r.spojena.naslov, 'Pijaca'); assert.equal(opisi(r), 'sir,crni hleb+,so,ulje'); assert.equal(r.spojena.sirovi_tekst, 'sir\ncrni hleb\nso\nulje');
});
test('spajanje: ista stavka na oba uredjaja cuva oba teksta', () => {
  const r = spoji(lista([st('1', 'hleb')]), lista([st('1', 'beli hleb')]), lista([st('1', 'crni hleb')]));
  assert.equal(opisi(r), 'crni hleb,beli hleb'); assert.equal(r.sukob, false);
  assert.equal(opisi(spoji(lista([st('1', 'hleb')]), lista([]), lista([st('1', 'crni hleb')]))), 'crni hleb');
});
test('spajanje: posao ponovo sabira, a isto polje pravi kopiju', () => {
  const p = (s, x = {}) => { const iznos = s.reduce((z, y) => z + y.iznos, 0); return lista(s, { tip_zabelezke: 'posao', obracunaj_pdv: true, pdv_procenat: 20, iznos, pdv_iznos: iznos * 0.2, ukupno_sa_pdv: iznos * 1.2, ...x }); };
  const o = p([st('1', 'a', { iznos: 100 }), st('2', 'b', { iznos: 200 })]);
  const r = spoji(o, p([st('1', 'a', { iznos: 150 }), st('2', 'b', { iznos: 200 })]), p([st('1', 'a', { iznos: 100 }), st('2', 'b', { iznos: 200 }), st('3', 'c', { iznos: 50 })]));
  assert.deepEqual([r.sukob, r.spojena.iznos, r.spojena.pdv_iznos, r.spojena.ukupno_sa_pdv], [false, 400, 80, 480]);
  assert.equal(spoji(o, p([st('1', 'a', { iznos: 1 })]), p([st('1', 'a', { iznos: 2 })])).sukob, true);
  assert.equal(spoji(o, { ...o, klijent_ime: 'Ana' }, { ...o, klijent_ime: 'Iva' }).sukob, true);
  assert.equal(spoji(o, { ...o, klijent_ime: 'Ana' }, { ...o, lokacija: 'SD' }).spojena.klijent_ime, 'Ana');
});
test('spajanje: oznake, arhiva i korpa', () => {
  const o = lista([st('1', 'a')], { meta: { oznake: ['A', 'B'] } });
  const r = spoji(o, { ...o, meta: { oznake: ['A', 'C'], boja: 'plava' } }, { ...o, meta: { oznake: ['A', 'B', 'D'], zakacena: true } }).spojena.meta;
  assert.deepEqual([r.oznake.sort().join(), r.boja, r.zakacena], ['A,C,D', 'plava', true]);
  const bacena = { ...o, meta: { ...o.meta, obrisana: '2026-01-01' } };
  assert.equal(spoji(o, bacena, lista([st('1', 'novo')], { meta: o.meta })).spojena.meta.obrisana, null);
  assert.equal(spoji(o, bacena, { ...o, meta: { ...o.meta, boja: 'plava' } }).spojena.meta.obrisana, '2026-01-01');
});
test('sukob ostavlja obe verzije, a otvorena beleska ceka', () => {
  const o = b('a', { naslov: 'O', tip_zabelezke: 'zakazano', server_id: 1, verzija: 1 });
  const moja = { ...o, naslov: 'Moj', osnova: slika(o) }, s = { ...o, naslov: 'Njihov', verzija: 2 };
  const r = primeni([moja], { server_podsetnici: [s] });
  assert.equal(r.kopija, 1); assert.deepEqual(r.upisi.map(x => [x.uuid_lokalni, x.naslov, x.verzija, x.is_synced]), [['a', 'Njihov', 2, true], ['kopija', 'Moj (druga verzija)', undefined, false]]);
  assert.equal(primeni([moja], { server_podsetnici: [s] }, [], [], ['a']).upisi.length, 0);
  assert.equal(primeni([{ ...moja, osnova: undefined, server_id: undefined, izKopije: true }], { server_podsetnici: [s] }).upisi[0].naslov, 'Njihov');
  const izgubljena = primeni([b('n', { naslov: 'novije' })], { server_podsetnici: [b('n', { naslov: 'poslato', server_id: 4, verzija: 1 })] });
  assert.deepEqual([izgubljena.kopija, izgubljena.upisi[0].naslov, izgubljena.upisi[0].is_synced], [0, 'novije', false]);
});
test('zapis sa servera je isti i kad je drugacije zapisan', () => {
  const a = b('a', { rok_datum: '2026-12-24T08:00:00.000Z', stavke: [{ opis: 'x', jed_cena: '95', iznos: 95, kolicina: undefined }], meta: { oznake: [], boja: undefined } });
  assert.ok(isto(slika(a), slika({ ...a, naslov: '', klijent_telefon: null, rok_datum: '2026-12-24T09:00:00+01:00', pdv_procenat: 20, stavke: [{ id: 's0', opis: 'x', jed_cena: 95, iznos: 95 }], meta: {}, ukupno_sa_pdv: 0, iznos: 0 })));
  assert.deepEqual(saOznakama([{ id: 's1' }, {}, {}, { id: 's1' }]).map(x => x.id), ['s1', 's2', 's3', 's4']);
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
test('naplata se uskladjuje izmedju uredjaja', () => {
  const o = { tip_zabelezke: 'posao', stavke: [], meta: {}, je_zavrseno: false };
  const n = { ...o, meta: { naplaceno: '2026-12-25T10:00:00.000Z' } };
  assert.ok(!isto(slika(o), slika(n)));
  assert.equal(spoji(slika(o), slika(n), slika({ ...o, naslov: 'Drugi naslov' })).spojena.meta.naplaceno, n.meta.naplaceno);
  assert.equal(spoji(slika(n), slika({ ...o, meta: { naplaceno: null } }), slika(n)).spojena.meta.naplaceno, null);
});
