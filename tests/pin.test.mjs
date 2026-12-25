import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { josCeka, lakPin, napraviPin, pokusaj, procitajPin, sha256, vremeCekanja } from '../src/services/pinLogika.ts';

test('sha256 je isti kao u node-u, za sve duzine oko granice bloka', () => {
  for (let n = 0; n < 200; n++) { const t = 'aZ9:'.repeat(60).slice(0, n); assert.equal(sha256(t), createHash('sha256').update(t).digest('hex'), String(n)); }
});
test('tacan i pogresan PIN, cekanje raste i ima gornju granicu', () => {
  let p = napraviPin('2580', 'so'); const T = 1e12;
  assert.equal(pokusaj(p, '2580', T).ok, true); assert.ok(!JSON.stringify(p).includes('2580'));
  for (let i = 0; i < 4; i++) p = pokusaj(p, '1111', T).pin;
  assert.equal(josCeka(p, T), 0);
  p = pokusaj(p, '1111', T).pin; assert.equal(josCeka(p, T), 30000);
  assert.deepEqual(pokusaj(p, '2580', T + 1000), { ok: false, pin: p }); // dok se ceka ni tacan ne prolazi
  let t = T; for (let i = 0; i < 12; i++) { t += josCeka(p, t); p = pokusaj(p, '1111', t).pin; }
  assert.equal(josCeka(p, t), 15 * 60000); assert.equal(josCeka(p, t - 1e9), 15 * 60000); // sat vracen unazad
  const r = pokusaj(p, '2580', t + 15 * 60000); assert.deepEqual([r.ok, r.pin.pogresnih, r.pin.cekaDo], [true, 0, 0]);
});
test('laki PIN i ostecen zapis', () => {
  assert.deepEqual(['1111', '1234', '9876', '7890', '2580', '1212'].map(lakPin), [true, true, true, true, false, false]);
  assert.equal(procitajPin(null), null);
  for (const x of ['', '{', 'null', '{}']) { const p = procitajPin(x); assert.ok(p); assert.equal(pokusaj(p, '0000', 1).ok, false); }
  const p = napraviPin('2580', 'x', 300); assert.deepEqual(procitajPin(JSON.stringify(p)), p);
  assert.deepEqual([500, 60000, 90000].map(vremeCekanja), ['1 s', '1 min', '1 min 30 s']);
});
