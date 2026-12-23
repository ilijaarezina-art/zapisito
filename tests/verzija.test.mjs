import test from 'node:test';
import assert from 'node:assert/strict';
import { imaNoviPaket, vremeZaProveru } from '../src/services/verzija.ts';

const p = h => `<script src="/zapisito/_expo/static/js/web/index-${h}.js" defer></script>`;

test('novi paket na sajtu', () => {
  assert.equal(imaNoviPaket(p('aa11'), p('bb22')), true);
  assert.equal(imaNoviPaket(p('aa11'), p('aa11')), false);
  assert.equal(imaNoviPaket('', p('aa11')), false);           // razvojni server
  assert.equal(imaNoviPaket(p('aa11'), '<h1>Greska</h1>'), false);
});

test('kada se proverava', () => {
  const sada = 1e12, min = 60000;
  assert.equal(vremeZaProveru(0, sada, false), true);
  assert.equal(vremeZaProveru(sada - 10 * min, sada, false), false);
  assert.equal(vremeZaProveru(sada - 60 * min, sada, false), true);
  assert.equal(vremeZaProveru(sada - min, sada, true), true); // posle ugradnje dugme odmah nestaje
});
