import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlBeleske, htmlPredracuna, izvozTeksta, napraviKopiju, nazivFajla, procitajKopiju, tekstBeleske, zaNaplatu, neplaceni, poslovaCeka, firmaIzKopije } from '../src/services/dokumenti.ts';
import { praznaFirma } from '../src/services/firma.ts';
import { bezPraznihRedova, jeZapisnik, kategorija, osnovaOd, poKategorijama, poljeZapisnika, prazna, UGRADJENI, upisiPolje } from '../src/services/sabloni.ts';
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
  const h = htmlPredracuna(posao, praznaFirma(), 'Ana & sin');
  assert.match(h, /Za uplatu<\/span><span>1\.200,00 RSD/); assert.match(h, /Osnovica<\/span><span>1\.000,00 RSD/); assert.match(h, /Fug &lt;b&gt;masa/); assert.match(h, /Ana &amp; sin/); assert.match(h, /<td>kg<\/td><td class="b">2<\/td>/);
  assert.ok(!/<img|Podaci za uplatu|PIB|u sistemu PDV-a/.test(h));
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
  assert.deepEqual(poljeZapisnika(upisiPolje('Prisutni', 'Marko\nAna')), { naziv: 'Prisutni', vrednost: 'Marko\nAna' });
  assert.equal(poljeZapisnika('Prisutni su svi'), null); assert.equal(jeZapisnik([{ opis: 'Teme: x' }]), false);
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
test('neplaceni poslovi', () => {
  const p = (iznos, x = {}, meta = {}) => ({ tip_zabelezke: 'posao', valuta: 'RSD', iznos, ...x, meta });
  const r = neplaceni([p(1000, { obracunaj_pdv: true, ukupno_sa_pdv: 1200 }), p(500), p(0), p(900, {}, { naplaceno: '2026-12-25T10:00:00.000Z' }), p(50, { valuta: 'EUR' }), p(700, { tip_zabelezke: 'beleska' })]);
  assert.equal(r.poslovi.length, 3); assert.equal(r.zbir, `${(1700).toLocaleString('sr-RS')} RSD + 50 EUR`);
  assert.deepEqual(neplaceni([]), { poslovi: [], zbir: '' });
  assert.deepEqual([1, 3, 5, 11, 12, 21, 22].map(n => poslovaCeka(n).split(' ').slice(1, 3).join(' ')), ['posao čeka', 'posla čekaju', 'poslova čeka', 'poslova čeka', 'poslova čeka', 'posao čeka', 'posla čekaju']);
});
test('pdf: svaka stavka je u svom redu, a svaka vrsta ima svoj izgled', () => {
  const zap = b({ naslov: 'Zapisnik, 24. 12. 2026.', stavke: [s('Prisutni: Ana\nMarko'), s('Teme: '), s('Dogovoreno: Prvo\n\nDrugo <b>'), s('Van polja')] });
  const h = htmlBeleske(zap);
  assert.equal((h.match(/<tr>/g) || []).length, 5);
  for (const x of ['<td>Ana</td>', '<td>Marko</td>', '<td>Prvo</td>', '<td>Drugo &lt;b&gt;</td>', '<h2>Ostalo</h2>', '24. decembar 2026.', '<h1>Zapisnik</h1>']) assert.ok(h.includes(x), x);
  assert.ok(!h.includes('<h2>Teme</h2>'));
  assert.equal(tekstBeleske(zap), 'Zapisnik, 24. 12. 2026.\n\nPrisutni:\n- Ana\n- Marko\n\nDogovoreno:\n- Prvo\n- Drugo <b>\n\nVan polja');
  const n = htmlBeleske(b({ tip_zabelezke: 'nabavka', stavke: [s('Mleko', { kolicina: '1 l' }), s('Hleb', { kupljeno: true })] }));
  assert.match(n, /Lista za nabavku/); assert.match(n, /<td class="b">1 l<\/td>/); assert.match(n, /Kupljeno: 1 od 2/);
  assert.match(htmlBeleske(b({ meta: { kucice: true }, stavke: [s('x')] })), /<h1>Lista<\/h1>/);
  const t = htmlBeleske(b({ tip_zabelezke: 'zakazano', naslov: 'Termin: Ana', klijent_ime: 'Ana', rok_datum: new Date(2026, 11, 25, 9, 5).toISOString(), opis_zadatka: 'Krečenje\nGletovanje' }));
  assert.match(t, /Petak, 25\. decembar 2026\. u 9:05/); assert.match(t, /<p>Krečenje<\/p><p>Gletovanje<\/p>/);
  assert.match(htmlBeleske(b({ stavke: [s('Jedan'), s('Dva')] })), /<p>Jedan<\/p><p>Dva<\/p>/);
  assert.match(htmlBeleske(b({ meta: { kucice: true }, sirovi_tekst: 'a\nb' })), /<p>a<\/p><p>b<\/p>/);
  assert.match(htmlPredracuna({ ...posao, napomene: 'Prva\nDruga' }, praznaFirma(), ''), /<p>Prva<\/p><p>Druga<\/p>/);
});

test('zaglavlje predracuna', () => {
  const f = { ...praznaFirma(), logo: 'data:image/png;base64,AAAA', naziv: 'Petrović <PR>', adresa: 'Glavna 1', mesto: 'Smederevo', pib: '100002887', mb: '17162543', racun: '160-1-22', banka: 'Banka', pdv: false, placanje: 'Avans', potpisnik: 'Marko' };
  const p = { ...posao, obracunaj_pdv: false, klijent_ime: 'Kupac d.o.o.', rok_datum: new Date(2027, 0, 20).toISOString(), meta: { kupac: { pib: '104052135', mb: '' }, predracun: { broj: '5/2026', datum: new Date(2026, 11, 25).toISOString(), vazi: 15, placanje: '' } } };
  const h = htmlPredracuna(p, f, 'ana');
  for (const x of ['src="data:image/png;base64,AAAA"', 'Petrović &lt;PR&gt;', 'Glavna 1, Smederevo', 'PIB: 100002887', 'Matični broj: 17162543', 'Predračun br. 5/2026', 'Smederevo, 25. 12. 2026.', '<td>Važi do</td><td>9. 1. 2027.', '20. 1. 2027.', 'Kupac d.o.o.', 'PIB: 104052135', '<td>5-2026</td>', 'nije u sistemu PDV-a', 'Marko<br>']) assert.ok(h.includes(x), x);
  assert.ok(!h.includes('Avans')); // na poslu je namerno obrisano
  assert.ok(!htmlPredracuna(p, { ...f, logo: 'data:image/png;base64,"x' }, '').includes('<img'));
  assert.ok(!htmlPredracuna(posao, f, '').includes('nije u sistemu PDV-a'));
  const k = napraviKopiju([p], f), [n] = procitajKopiju(k);
  assert.deepEqual([n.meta.predracun, n.meta.kupac, firmaIzKopije(k)], [p.meta.predracun, p.meta.kupac, f]);
  assert.equal(firmaIzKopije(napraviKopiju([p])), null);
});
