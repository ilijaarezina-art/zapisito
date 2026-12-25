import test from 'node:test';
import assert from 'node:assert/strict';
import { dodajProbu, imaNeposlatih, imaProbe, ispravnoPravilo, MOGUCNOSTI, opisProbe, ostaloProba, pocetneProbe, ponudaPretplate, posleIsteka, potrebanNalog, praznoStanjeProba, pretplataVazi, primeniProbe, PROBE, procitajPravila, puta, smeUzProbu, stanjePretplate, uzNalog, zakljucano } from '../src/services/pretplata.ts';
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
  assert.deepEqual(sve.map(m => m.kljuc).filter(Boolean).sort(), [...PROBE].sort());
  assert.equal(new Set(MOGUCNOSTI.flatMap(g => g.stavke.map(m => g.grupa + m.naziv))).size, sve.length);
  assert.equal(sve.filter(m => !m.kljuc).length, 1); // kucanje je uvek besplatno
  assert.ok(sve.every(m => !m.kljuc || !imaProbe(m.kljuc) || m.proba));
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
  const { posao, zakazano, slanje, pdf, predracun, beleska, server } = pocetneProbe();
  assert.deepEqual([posao, zakazano, slanje, pdf, predracun, beleska, server], [10, 10, 10, 10, 0, -1, 0]);
  const p = n => Array.from({ length: n }, (_, i) => 'u' + i);
  assert.equal(ostaloProba([], 10), 10); assert.equal(ostaloProba(['a', 'a'], 10), 9); assert.equal(ostaloProba(p(12), 10), 0);
  assert.equal(smeUzProbu(p(9), 10), true); assert.equal(smeUzProbu(p(10), 10), false); assert.equal(smeUzProbu([], 0), false);
  assert.equal(smeUzProbu(p(10), 10, 'u2'), true); // posao koji je vec potrosio probu
  assert.deepEqual([10, 3, 1, 0].map(n => opisProbe('slanje', n)), ['Još 10 besplatnih slanja', 'Još 3 besplatna slanja', 'Još 1 besplatno slanje', 'Uz pretplatu']);
  assert.equal(opisProbe('pdf', 2), 'Još 2 besplatna PDF-a'); assert.match(opisProbe('posao', 5), /^Još 5 poslova/); assert.match(opisProbe('zakazano', 1), /^Još 1 termin /);
  for (const k of PROBE) { assert.match(zakljucano(k, 10).naslov, /deo pretplate/); assert.match(zakljucano(k, 10).tekst, /\(10\)/); assert.doesNotMatch(zakljucano(k, 0).tekst, /Iskoristili/); }
});
test('pravila: besplatno, probe ili pretplata', () => {
  const mnogo = Array.from({ length: 500 }, (_, i) => 'u' + i);
  assert.equal(smeUzProbu(mnogo, -1), true); assert.equal(opisProbe('pdf', ostaloProba(mnogo, -1)), '');
  assert.equal(smeUzProbu(['a'], 0, 'a'), false); // super admin je zakljucao: ni ranija proba vise ne vazi
  for (const k of PROBE) {
    assert.deepEqual([-1, 0, 1, 100].map(n => ispravnoPravilo(k, n)), [true, true, k !== 'server', k !== 'server'], k);
    for (const n of [-2, 101, 1.5, '5', null, undefined, NaN]) assert.equal(ispravnoPravilo(k, n), false);
    for (const n of [1, 3, 5]) if (imaProbe(k)) assert.match(opisProbe(k, n), new RegExp(`^Još ${n} [a-zčćšđž]{4}`));
  }
});
test('procitana pravila: neispravno i nepoznato se preskace', () => {
  const p = procitajPravila({ posao: -1, pdf: 101, server: 5, slanje: 0, hak: 3 }, pocetneProbe());
  assert.deepEqual([p.posao, p.pdf, p.server, p.slanje, p.hak], [-1, 10, 0, 0, undefined]);
  assert.deepEqual(procitajPravila(null, pocetneProbe()), pocetneProbe()); assert.deepEqual(Object.keys(p).sort(), [...PROBE].sort());
});
test('ponuda ne nudi ono sto je vec besplatno', () => {
  const broj = { beleski: 9, poslova: 2 }, p = x => ({ ...pocetneProbe(), ...x });
  assert.match(ponudaPretplate(null, broj, 0, s, p({ predracun: -1 })).naslov, /telefonu i računaru/);
  assert.equal(ponudaPretplate(null, broj, 0, s, p({ predracun: -1, server: -1 })), null);
  assert.equal(ponudaPretplate(l('2026-12-01 23:59:59'), broj, 0, s, Object.fromEntries(PROBE.map(k => [k, -1]))), null);
  assert.doesNotMatch(ponudaPretplate(l('2026-12-01 23:59:59'), broj, 0, s, p({ server: -1 })).tekst, /serveru/);
  assert.notEqual(posleIsteka(p({})), posleIsteka(p({ server: -1 })));
});
test('probe po nalogu: server je merodavan, a neposlato se ne gubi', () => {
  let s = praznoStanjeProba(); assert.equal(s.uskladjeno, false);
  s = dodajProbu(dodajProbu(dodajProbu(s, 'pdf', 'a'), 'pdf', 'a'), 'posao', 'p1');
  assert.deepEqual([s.stavke.pdf, s.neposlato.pdf, imaNeposlatih(s)], [['a'], ['a'], true]);
  const poslato = s.neposlato; s = dodajProbu(s, 'pdf', 'b'); // potroseno dok odgovor putuje
  s = primeniProbe(s, { pdf: ['staro', 'a'], posao: ['p1'], hak: ['x'] }, poslato);
  assert.deepEqual([s.stavke.pdf, s.neposlato, s.uskladjeno, s.stavke.hak], [['staro', 'a', 'b'], { pdf: ['b'] }, true, undefined]);
  s = primeniProbe(s, { pdf: ['staro', 'a', 'b'] }, s.neposlato); assert.equal(imaNeposlatih(s), false);
  s = primeniProbe(s, { pdf: [] }, {}); assert.deepEqual(s.stavke.pdf, []); // super admin je vratio probe
  const nov = primeniProbe(praznoStanjeProba(), { slanje: Array.from({ length: 10 }, (_, i) => 's' + i) }, {});
  assert.equal(smeUzProbu(nov.stavke.slanje, 10), false); // nova instalacija
  assert.deepEqual([1, 3, 10].map(uzNalog), ['1 proba uz besplatan nalog', '3 probe uz besplatan nalog', '10 proba uz besplatan nalog']);
  assert.match(potrebanNalog('posao', 10).tekst, /10 proba.*kucate/); assert.doesNotMatch(potrebanNalog('pdf', 10).tekst, /kucate/);
});
