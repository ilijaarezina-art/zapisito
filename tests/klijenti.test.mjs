import test from 'node:test';
import assert from 'node:assert/strict';
import { cistaFirma, ispravanLogo, praznaFirma, pozivNaBroj, proveriMb, proveriPib, proveriRacun, sledeciBroj, srediRacun, vaziDo, zauzetBroj } from '../src/services/firma.ts';
import { klijenti, nadjiKlijente, zarada } from '../src/services/klijenti.ts';
const b = (id, x = {}) => ({ uuid_lokalni: id, tip_zabelezke: 'posao', klijent_ime: '', klijent_telefon: null, lokacija: '', iznos: 0, valuta: 'RSD', kreirano_na_uredjaju: '2026-12-01T10:00:00Z', meta: {}, ...x });

test('PIB, maticni broj i racun', () => {
  for (const x of ['100002887', '104052135', '']) assert.equal(proveriPib(x), '', x);
  for (const x of ['100002888', '12345', 'abc', '10000288a']) assert.notEqual(proveriPib(x), '', x);
  assert.equal(proveriMb('17162543'), ''); assert.notEqual(proveriMb('1716254'), '');
  const osnova = '1600000000012345', kontrola = String(98n - (BigInt(osnova) * 100n) % 97n).padStart(2, '0');
  const ceo = `160-0000000012345-${kontrola}`;
  for (const x of [ceo, `160-12345-${kontrola}`, ceo.replace(/-/g, '')]) assert.equal(srediRacun(x), ceo, x);
  assert.equal(proveriRacun(ceo), ''); assert.equal(proveriRacun(''), '');
  for (const x of [ceo.slice(0, -1) + ((+ceo.slice(-1) + 1) % 10), '160-1', 'RS35']) assert.notEqual(proveriRacun(x), '', x);
});
test('podaci firme: samo ispravno', () => {
  const f = cistaFirma({ naziv: 'Moler', pdv: false, vazi: 99, pib: 5, hak: 1, logo: 'data:image/svg+xml;base64,AAAA' });
  assert.deepEqual(f, { ...praznaFirma(), naziv: 'Moler', pdv: false });
  assert.deepEqual(cistaFirma(null), praznaFirma());
  assert.ok(ispravanLogo('data:image/png;base64,iVBORw0KGgo=')); assert.ok(!ispravanLogo('data:image/png;base64,"onerror=')); assert.ok(!ispravanLogo('https://x.rs/a.png'));
});
test('broj predracuna', () => {
  const p = (id, broj) => b(id, { meta: { predracun: { broj } } });
  assert.equal(sledeciBroj([], 2026), '1/2026');
  assert.equal(sledeciBroj([p('a', '4/2026'), p('b', '9/2025'), p('c', 'P-7'), p('d', '2/2026')], 2026), '5/2026');
  assert.equal(zauzetBroj([p('a', '4/2026')], '4 / 2026', 'b').uuid_lokalni, 'a'); assert.equal(zauzetBroj([p('a', '4/2026')], '4/2026', 'a'), undefined); assert.equal(zauzetBroj([p('a', '')], '', 'b'), undefined);
  assert.equal(pozivNaBroj('5/2026'), '5-2026'); assert.equal(pozivNaBroj('P-12/2026'), '12-2026');
  assert.equal(vaziDo(new Date(2026, 11, 25).toISOString(), 15).getDate(), 9);
});
test('klijenti se spajaju po telefonu i imenu', () => {
  const l = klijenti([
    b('1', { klijent_ime: 'Jovan Petrović', klijent_telefon: '064 123 45 67', kreirano_na_uredjaju: '2026-12-05T10:00:00Z' }),
    b('2', { tip_zabelezke: 'zakazano', klijent_ime: 'jovan petrovic', klijent_telefon: '+381641234567', lokacija: 'Nemanjina 3' }),
    b('3', { klijent_ime: 'Jovan  Petrović' }), b('4', { klijent_ime: 'Đorđe', meta: { obrisana: '2026-12-01' } }), b('5', { klijent_ime: 'Đorđe', meta: { kupac: { pib: '100002887', mb: '' } } }),
    b('6', { tip_zabelezke: 'beleska', klijent_ime: 'X' }), b('7'), b('8', { klijent_ime: 'Ana', klijent_telefon: '0611' }), b('9', { klijent_ime: 'Ana', klijent_telefon: '0622' }), b('10', { klijent_ime: 'Ana' })
  ]);
  const j = l.find(k => k.ime === 'Jovan Petrović');
  assert.deepEqual(j.beleske.map(x => x.uuid_lokalni), ['1', '2', '3']); assert.equal(j.adresa, 'Nemanjina 3');
  assert.equal(l[0], j); assert.equal(l.find(k => k.ime === 'Đorđe').pib, '100002887');
  assert.equal(l.filter(k => k.ime === 'Ana').length, 3); assert.equal(l.length, 5);
  assert.deepEqual(nadjiKlijente(l, 'petr').map(k => k.ime), ['Jovan Petrović']); assert.equal(nadjiKlijente(l, 'etr').length, 0);
  assert.equal(nadjiKlijente(l, '123 45').length, 1); assert.equal(nadjiKlijente(l, 'nemanj').length, 1); assert.equal(nadjiKlijente(l, '').length, 5); assert.equal(nadjiKlijente(l, 'djordje').length, 1);
});
test('zarada po mesecima', () => {
  const p = (id, iznos, meta = {}, x = {}) => b(id, { iznos, meta, kreirano_na_uredjaju: '2026-11-10T10:00:00Z', ...x });
  const l = [
    p('a', 1000, { naplaceno: '2026-12-02T10:00:00Z' }, { obracunaj_pdv: true, ukupno_sa_pdv: 1200 }), p('b', 500), p('c', 300, { predracun: { datum: '2026-12-10T10:00:00Z' } }),
    p('d', 700, { arhivirana: true, naplaceno: '2026-11-20T10:00:00Z' }), p('e', 900, { arhivirana: true }), p('f', 50, { naplaceno: '2026-12-02T10:00:00Z' }, { valuta: 'EUR' }),
    p('g', 80, {}, { kreirano_na_uredjaju: '2025-05-05T10:00:00Z' }), p('h', 999, { obrisana: '2026-12-01' }), p('i', 0), p('j', 5, {}, { tip_zabelezke: 'zakazano' })
  ];
  const r = zarada(l, 2026, 'RSD');
  assert.deepEqual([r.naplaceno, r.ceka, r.ranije], [1900, 800, 80]); assert.deepEqual(r.godine, [2026, 2025]); assert.deepEqual(r.valute, ['RSD', 'EUR']);
  assert.deepEqual(r.meseci.map(m => [m.mesec, m.naplaceno, m.ceka, m.poslovi.length]), [[11, 1200, 300, 2], [10, 700, 500, 2]]);
  assert.equal(zarada(l, 2026, 'EUR').naplaceno, 50); assert.deepEqual(zarada([], 2026, 'RSD').godine, [2026]);
});
