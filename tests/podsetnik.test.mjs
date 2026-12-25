import test from 'node:test';
import assert from 'node:assert/strict';
import { danasnje, okidac, opisPodsetnika, opisVremena, pojava, prepoznajPodsetnik, sledeci } from '../src/services/podsetnikLogika.ts';
const D = (...a) => new Date(...a);
const b = (podsetnik, x = {}, meta = {}) => ({ uuid_lokalni: 'a', ...x, meta: { podsetnik, ...meta } });
const kada = d => d.toISOString();
const isto = (a, e) => assert.equal(a?.toString(), e?.toString());

test('sledeci: jednom, ponavljanje, korpa, sablon', () => {
  const p = { kada: kada(D(2026, 11, 23, 9)) };
  isto(sledeci(b(p), D(2026, 11, 23, 8)), D(2026, 11, 23, 9));
  assert.equal(sledeci(b(p), D(2026, 11, 23, 9)), null);
  isto(sledeci(b({ ...p, ponavljanje: 'dan' }), D(2027, 4, 1, 10)), D(2027, 4, 2, 9)); // preko letnjeg vremena
  isto(sledeci(b({ ...p, ponavljanje: 'nedelja' }), D(2026, 11, 23, 9)), D(2026, 11, 30, 9));
  assert.equal(sledeci(b(p, {}, { obrisana: 'x' }), D(2026, 0, 1)), null);
  assert.equal(sledeci(b(p, {}, { sablon: true }), D(2026, 0, 1)), null);
  assert.equal(sledeci(b({ kada: 'glupost' }), D(2026, 0, 1)), null);
});
test('31. u kratkom mesecu', () => {
  isto(pojava(D(2027, 0, 31, 9), 'mesec', 1), D(2027, 1, 28, 9));
  isto(pojava(D(2027, 0, 31, 9), 'mesec', 2), D(2027, 2, 31, 9));
});
test('pre termina prati termin', () => {
  isto(sledeci(b({ pre: 60 }, { rok_datum: kada(D(2027, 0, 5, 10)) }), D(2027, 0, 1)), D(2027, 0, 5, 9));
  assert.equal(sledeci(b({ pre: 60 }, { rok_datum: null }), D(2027, 0, 1)), null);
});
test('okidac: sistemsko ponavljanje tek kad je vreme', () => {
  const p = { kada: kada(D(2027, 0, 10, 9)), ponavljanje: 'dan' };
  assert.equal(okidac(b(p), D(2027, 0, 9, 10)).vrsta, 'dan');
  const daleko = okidac(b(p), D(2027, 0, 1));
  assert.equal(daleko.vrsta, 'datum'); assert.equal(daleko.vremena.length, 10); isto(daleko.vremena[1], D(2027, 0, 11, 9));
  assert.equal(okidac(b({ kada: kada(D(2027, 0, 31, 9)), ponavljanje: 'mesec' }), D(2027, 0, 20)).vrsta, 'datum');
});
test('opis', () => {
  const s = D(2026, 11, 23, 12);
  assert.equal(opisVremena(D(2026, 11, 24, 9), s), 'sutra u 9:00');
  assert.equal(opisVremena(D(2026, 11, 25, 9, 5), s), 'u petak u 9:05');
  assert.equal(opisVremena(D(2027, 2, 5, 9), s), '5. 3. 2027. u 9:00');
  assert.deepEqual(opisPodsetnika(b({ kada: kada(D(2026, 11, 22, 9)) }), s), { tekst: 'juče u 9:00', prosao: true });
});
test('podseti me, izgovoreno', () => {
  const s = D(2026, 11, 23, 12, 0); // sreda
  const g = t => { const p = prepoznajPodsetnik(t, s); return p && [D(p.kada).toString(), p.ponavljanje]; };
  const e = (t, d, p = 'ne') => assert.deepEqual(g(t), [d.toString(), p], t);
  e('Podseti me sutra u 10 da pozovem majstora', D(2026, 11, 24, 10));
  e('Podseti me prekosutra', D(2026, 11, 25, 9));
  e('podseti me u petak u 10:30', D(2026, 11, 25, 10, 30));
  e('podseti me u petak u pet popodne', D(2026, 11, 25, 17));
  e('podseti me za 20 minuta', D(2026, 11, 23, 12, 20));
  e('podseti me za sat vremena', D(2026, 11, 23, 13));
  e('podseti me za pola sata', D(2026, 11, 23, 12, 30));
  e('podseti me za dva dana', D(2026, 11, 25, 12));
  e('podseti me večeras', D(2026, 11, 23, 20));
  e('podseti me u 8', D(2026, 11, 24, 8));
  e('podseti me u pola 9 ujutru', D(2026, 11, 24, 8, 30));
  e('podseti me svaki dan u 8 da popijem lek', D(2026, 11, 24, 8), 'dan');
  e('podseti me svakog ponedeljka u 7', D(2026, 11, 28, 7), 'nedelja');
  e('Kupi hleb\nPodseti me u nedelju ujutru', D(2026, 11, 27, 9));
  for (const t of ['kupiti hleb sutra u 10', 'podseti me da kupim hleb', 'podseti me danas u 10', 'Podsetnik za sednicu']) assert.equal(g(t), null, t);
});

test('izabrano vreme za jutro i vece', () => {
  const s = D(2026, 11, 23, 13), dan = { jutro: 7 * 60 + 30, vece: 21 * 60 + 15 };
  const t = x => { const p = prepoznajPodsetnik(x, s, dan); return p && D(p.kada); };
  isto(t('podseti me sutra ujutru'), D(2026, 11, 24, 7, 30));
  isto(t('podseti me sutra'), D(2026, 11, 24, 7, 30));
  isto(t('podseti me u petak'), D(2026, 11, 25, 7, 30));
  isto(t('podseti me večeras'), D(2026, 11, 23, 21, 15));
  isto(t('podseti me svaki dan'), D(2026, 11, 24, 7, 30));
  isto(t('podseti me sutra uveče u 8'), D(2026, 11, 24, 20)); // izgovoreni sat je jaci
  isto(t('podseti me sutra popodne'), D(2026, 11, 24, 17));
  assert.equal(t('podseti me na hleb'), null);
});
test('danas: termini i podsetnici, prosli na kraju', () => {
  const sada = D(2026, 11, 25, 12);
  const t = (id, d, x = {}, m = {}) => ({ uuid_lokalni: id, tip_zabelezke: 'zakazano', rok_datum: kada(d), ...x, meta: m });
  const p = (id, d, ponavljanje = 'ne') => ({ uuid_lokalni: id, tip_zabelezke: 'beleska', meta: { podsetnik: { kada: kada(d), ponavljanje } } });
  const r = danasnje([
    t('prosao', D(2026, 11, 25, 9)), t('kasnije', D(2026, 11, 25, 18)), t('ponoc', D(2026, 11, 26, 0)), t('juce', D(2026, 11, 24, 23, 59)),
    p('rano', D(2026, 11, 25, 0)), p('uskoro', D(2026, 11, 25, 12, 30)), p('stari', D(2026, 11, 20, 9)), p('svaki', D(2026, 10, 1, 13), 'dan'),
    t('sa', D(2026, 11, 25, 15), {}, { podsetnik: { pre: 60 } }), t('sutra', D(2026, 11, 26, 10), {}, { podsetnik: { pre: 1440 } }),
    { uuid_lokalni: 'posao', tip_zabelezke: 'posao', rok_datum: kada(sada), meta: {} }, t('los', D(2026, 11, 25), { rok_datum: 'glupost' })
  ], sada);
  assert.deepEqual(r.map(x => x.b.uuid_lokalni), ['uskoro', 'svaki', 'sa', 'kasnije', 'rano', 'prosao', 'sutra']);
  assert.deepEqual(r.map(x => x.prosao), [false, false, false, false, true, true, true]);
  assert.equal(r.find(x => x.b.uuid_lokalni === 'sa').vrsta, 'termin');
  assert.equal(r.find(x => x.b.uuid_lokalni === 'sutra').vrsta, 'podsetnik');
});
