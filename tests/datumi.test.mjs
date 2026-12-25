import test from 'node:test';
import assert from 'node:assert/strict';
import { srediDatume } from '../src/services/datumi.ts';
import { SastavljacGovora } from '../src/services/diktat.ts';
import { parsirajTekst } from '../src/services/parser.ts';
import { prepoznajPodsetnik } from '../src/services/podsetnikLogika.ts';

const DATUMI = [
  ['15 mart 2026', '15. mart 2026.'], ['15 marta', '15. marta'], ['sastanak 25 decembra u 10 sati', 'sastanak 25. decembra u 10 sati'],
  ['petnaestog marta dve hiljade dvadeset šeste', '15. marta 2026.'], ['dvadeset petog decembra 2026 godine', '25. decembra 2026. godine'],
  ['20 petog maja', '25. maja'], ['trideset prvi januar', '31. januar'], ['tridesetog juna', '30. juna'], ['prvi maj', '1. maj'], ['petnaest septembra', '15. septembra'],
  ['15 3 2026', '15. 3. 2026.'], ['15.3.2026', '15. 3. 2026.'], ['15/03/2026.', '15. 3. 2026.'], ['15-3-2026 u 9', '15. 3. 2026. u 9'], ['2026-03-05', '5. 3. 2026.'],
  ['petnaestog trećeg', '15. 3.'], ['petnaesti treći dvehiljade dvadeset sedme', '15. 3. 2027.'], ['rok je 15 trećeg', 'rok je 15. 3.'], ['20 petog trećeg', '25. 3.'],
  ['dvadesetog petog', '20. 5.'], ['završiti do 15.3', 'završiti do 15. 3.'], ['završiti do 15 3', 'završiti do 15. 3.'], ['važi od 15.3. do 20.4.', 'važi od 15. 3. do 20. 4.'],
  ['od petnaestog trećeg do dvadesetog četvrtog', 'od 15. 3. do 20. 4.'], ['između prvog trećeg i petog četvrtog', 'između 1. 3. i 5. 4.'], ['u 10 prvog trećeg', 'u 10 1. 3.'],
  ['u martu 2026 počinjemo', 'u martu 2026. počinjemo'], ['rođen hiljadu devetsto osamdeset pete godine', 'rođen 1985. godine'], ['2026 godine', '2026. godine'],
  ['Ana do 15 marta, Marko do 20 marta', 'Ana do 15. marta, Marko do 20. marta'], ['15 marta 2026, u Beogradu', '15. marta 2026, u Beogradu'], ['Rok (15 marta)', 'Rok (15. marta)'], ['Danas je 5 maj.', 'Danas je 5. maj.']
];
const NISU = ['2 hleba', 'lepak 20 kg po 850', 'cev 110 3 metra po 200', '064 123 45 67', '064 15 3 2026', 'zovi u 5 Marta dolazi', '15 minuta', 'prvi drugi treći', 'zamena prvog drugog i trećeg stuba',
  'dve hiljade dvadeset šest dinara', '2000 godina', 'mleko 2.5. l', 'u 15 do 6', 'od 2 do 3', 'sutra u 14 i 30', 'petog', 'dvadeset petog', '20 petog', '31 februara', '15 13 2026', 'do 2.5 kg', 'do 15 3 metra', 'cena 1.200 dinara', 'četvrt kile', 'dva i tri', ''];

test('izgovoreni datumi', () => {
  for (const [t, x] of DATUMI) { assert.equal(srediDatume(t), x, t); assert.equal(srediDatume(x), x, `ponovo: ${x}`); }
});
test('sve ostalo ostaje isto', () => { for (const t of NISU) assert.equal(srediDatume(t), t); });
test('cena posle datuma nije godina', () => assert.equal(srediDatume('15 marta 2000 dinara'), '15. marta 2000 dinara'));
test('diktat pise datume, i kad ga pauza preseče', () => {
  const s = new SastavljacGovora();
  s.primi('ana do petnaestog', true);
  s.primi('marta', false); assert.equal(s.stanje().tekst, 'ana do 15. marta');
  s.primi('marta 2026', true);
  assert.deepEqual(s.zakljuciStavku(), ['ana do 15. marta 2026.']);
  s.postaviTekst('kucano 15 3 2026'); assert.equal(s.stanje().tekst, 'kucano 15 3 2026'); // kucanje se ne menja pod prstima
});
test('termin i podsetnik razumeju sredjen datum', () => {
  for (const t of ['petnaestog marta u 14', '15 trećeg u 14 sati', 'petnaesti treći dve hiljade trideset prve u 14']) {
    const d = new Date(parsirajTekst(srediDatume(t), 'zakazano').rok_datum);
    assert.deepEqual([d.getDate(), d.getMonth(), d.getHours()], [15, 2, 14], t);
  }
  assert.equal(new Date(parsirajTekst(srediDatume('15 3 2031 u 14'), 'zakazano').rok_datum).getFullYear(), 2031);
  const p = { jutro: 540, podne: 780, vece: 1140 };
  for (const t of ['podseti me petnaestog marta u 10', 'podseti me 15 trećeg u 10']) {
    const kada = prepoznajPodsetnik(srediDatume(t), new Date(2026, 11, 25, 12), p)?.kada;
    const d = new Date(kada); assert.deepEqual([d.getDate(), d.getMonth(), d.getHours()], [15, 2, 10], t);
  }
});
