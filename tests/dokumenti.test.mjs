import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlBeleske, htmlPredracuna, izvozTeksta, napraviKopiju, nazivFajla, procitajKopiju, tekstBeleske, zaNaplatu } from '../src/services/dokumenti.ts';
import { bezPraznihRedova, jeZapisnik, kategorija, osnovaOd, poKategorijama, poljeZapisnika, prazna, UGRADJENI, upisiPolje, zapisnikIzTeksta } from '../src/services/sabloni.ts';
const b = x => ({ uuid_lokalni: 'local_1', sirovi_tekst: '', naslov: '', klijent_ime: '', lokacija: '', iznos: 0, valuta: 'RSD', je_kapara: false, rok_datum: null, opis_zadatka: '', je_zavrseno: false, kreirano_na_uredjaju: '2026-12-23T10:00:00.000Z', is_synced: true, vlasnik_id: 7, server_id: 3, tip_zabelezke: 'beleska', ...x });
const s = (opis, x = {}) => ({ opis, iznos: 0, valuta: 'RSD', kupljeno: false, ...x });
const posao = b({ tip_zabelezke: 'posao', naslov: 'Kupatilo', iznos: 1000, obracunaj_pdv: true, pdv_procenat: 20, pdv_iznos: 200, ukupno_sa_pdv: 1200, stavke: [s('Fug <b>masa</b>', { kolicina: 2, jed_mere: 'kg', jed_cena: 500, iznos: 1000 })] });

test('tekst beleske', () => {
  assert.equal(tekstBeleske(b({ naslov: 'Stan', meta: { kucice: true }, stavke: [s('Slavina'), s('Struja', { kupljeno: true }), s(' ')] })), 'Stan\n\n[ ] Slavina\n[x] Struja');
  assert.equal(tekstBeleske(b({ tip_zabelezke: 'nabavka', stavke: [s('Mleko', { kolicina: '1 l' })] })), '[ ] Mleko, 1 l');
  assert.match(tekstBeleske(posao), /masa<\/b>, 2 kg: 1\.000 RSD\n\nUkupno sa PDV-om: 1\.200 RSD$/);
  assert.match(izvozTeksta([posao, posao]), /-{40}/);
});
test('predracun ima PDV i ne propusta html', () => {
  assert.equal(zaNaplatu(posao), 1200); assert.equal(zaNaplatu({ ...posao, obracunaj_pdv: false }), 1000);
  const h = htmlPredracuna(posao, 'Ana & sin');
  assert.match(h, /Ukupno<\/span><span>1\.200 RSD/); assert.match(h, /Fug &lt;b&gt;masa/); assert.match(h, /Ana &amp; sin/); assert.match(h, /2 kg/);
  assert.match(htmlBeleske(b({ naslov: '<script>', stavke: [s('x')] })), /<h1>&lt;script&gt;/);
});
test('naziv fajla', () => { assert.equal(nazivFajla(b({ naslov: 'Posao: 1/2?' }), 'pdf'), 'Posao 1 2.pdf'); assert.equal(nazivFajla(b({ naslov: '...' }), 'pdf'), 'Beleška.pdf'); });
test('kopija tamo i nazad', () => {
  const meta = { boja: 'zuta', oznake: ['Kuća'], arhivirana: true, zakacena: true, kucice: true, obrisana: null, sablon: false, podsetnik: { kada: '2027-01-01T09:00:00.000Z', ponavljanje: 'dan' } };
  const k = napraviKopiju([{ ...posao, meta }]);
  assert.ok(!/vlasnik_id|server_id/.test(k));
  const [n] = procitajKopiju('\uFEFF' + k);
  assert.deepEqual(n.meta, meta); assert.equal(n.is_synced, false); assert.equal(n.vlasnik_id, undefined);
  assert.equal(n.ukupno_sa_pdv, 1200); assert.deepEqual([n.stavke[0].opis, n.stavke[0].kolicina, n.stavke[0].jed_cena], ['Fug <b>masa</b>', 2, 500]);
});
test('los fajl se odbija ili cisti', () => {
  for (const x of ['', '{}', '[]', 'null', '{"aplikacija":"drugo","beleske":[]}']) assert.throws(() => procitajKopiju(x), /nije kopija/);
  const f = beleske => procitajKopiju(JSON.stringify({ aplikacija: 'zapisito', verzija: 1, beleske }));
  assert.deepEqual(f([null, 5, {}, { uuid_lokalni: '../x' }]), []);
  const [n] = f([{ uuid_lokalni: 'a', naslov: { x: 1 }, stavke: 'ne', iznos: 'puno', meta: { oznake: [1, 'ok'], podsetnik: 5 } }]);
  assert.deepEqual([n.naslov, n.stavke, n.iznos, n.meta.oznake, n.meta.podsetnik], ['', [], 0, ['ok'], null]);
});
test('sabloni', () => {
  const o = osnovaOd({ ...posao, klijent_ime: 'Ana', rok_datum: 'x', stavke: [s('A', { id: '1', kupljeno: true })], meta: { boja: 'zuta', zakacena: true, podsetnik: {} } });
  assert.equal(o.klijent_ime, undefined); assert.equal(o.rok_datum, undefined); assert.deepEqual(o.stavke, [s('A')]);
  assert.deepEqual(Object.keys(o.meta), ['boja', 'oznake', 'kucice']);
  const sab = n => b(UGRADJENI.find(u => u.naziv === n).napravi(new Date()));
  assert.ok(prazna(sab('Lista'))); assert.ok(prazna(sab('Zapisnik'))); assert.ok(!prazna(b({ sirovi_tekst: 'staro' })));
});
test('zapisnik: polja i snimljen tekst', () => {
  const d = new Date(2026, 11, 23);
  assert.deepEqual(poljeZapisnika(upisiPolje('Prisutni', 'Marko\nAna')), { naziv: 'Prisutni', vrednost: 'Marko\nAna' });
  assert.equal(poljeZapisnika('Prisutni su svi'), null); assert.equal(jeZapisnik([{ opis: 'Teme: x' }]), false);
  const v = t => zapisnikIzTeksta(t, d).stavke.map(s => s.opis);
  assert.deepEqual(v('prisutni Marko i Ana teme rokovi i cene dogovoreno je da počinjemo u ponedeljak zaduženja Marko naručuje materijal'),
    ['Prisutni: Marko i Ana', 'Teme: Rokovi i cene', 'Dogovoreno: Počinjemo u ponedeljak', 'Zaduženja i rokovi: Marko naručuje materijal']);
  assert.deepEqual(v('sastanak u firmi\nprisutni su Marko\nAna'), ['Prisutni: Marko\nAna', 'Teme: ', 'Dogovoreno: ', 'Zaduženja i rokovi: ', 'Sastanak u firmi']);
  assert.deepEqual(v('samo običan tekst').slice(4), ['Samo običan tekst']);
  const z = zapisnikIzTeksta('teme budžet', d);
  assert.ok(jeZapisnik(z.stavke)); assert.ok(!prazna({ ...z, rok_datum: null, iznos: 0 }));
});
test('prazni redovi zapisnika se ne cuvaju', () => {
  assert.equal(bezPraznihRedova('Dogovoreno: a\n\nb\n'), 'Dogovoreno: a\nb');
  assert.equal(bezPraznihRedova('Teme: '), 'Teme: '); assert.equal(bezPraznihRedova('x\n'), 'x\n');
});
test('kategorije na pocetnom ekranu', () => {
  const zap = b({ stavke: [s('Prisutni: Ana'), s('Teme: ')] }), lista = b({ meta: { kucice: true }, stavke: [s('x')] }), obicna = b({ stavke: [s('y')] });
  assert.deepEqual([zap, lista, obicna, posao, b({ tip_zabelezke: undefined })].map(kategorija), ['zapisnik', 'lista', 'beleska', 'posao', 'posao']);
  const g = poKategorijama([posao, lista, zap, obicna, posao]);
  assert.deepEqual(g.map(k => [k.naziv, k.beleske.length]), [['Beleške', 1], ['Zapisnici', 1], ['Liste', 1], ['Poslovi', 2]]);
});
