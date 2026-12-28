import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { Diktat, SastavljacGovora, uLatinicu } from '../src/services/diktat.ts';

test('dve celine: nista se ne sece i ne prepisuje (stari kvar)', () => {
  const s = new SastavljacGovora();
  s.primi('podna plocica', false);
  s.primi('podna pločica 120 kvadrata', true);
  s.primi('lepak za pločice hiljadu dvesta kilograma', true);
  assert.equal(s.stanje().tekst, 'podna pločica 120 kvadrata lepak za pločice hiljadu dvesta kilograma');
});
test('ista rec izgovorena dvaput ostaje dvaput', () => {
  const s = new SastavljacGovora();
  s.primi('jedan', true); s.primi('jedan', true);
  assert.equal(s.stanje().tekst, 'jedan jedan');
});
test('pretrazivac na Androidu ponavlja prethodnu celinu', () => {
  const s = new SastavljacGovora(true);
  s.primi('dva hleba', true); s.primi('dva hleba i mleko', false); s.primi('dva hleba i mleko', true); s.primi('dva hleba i mleko', true);
  assert.equal(s.stanje().tekst, 'dva hleba i mleko');
});
test('govorna komanda deli stavke', () => {
  const s = new SastavljacGovora();
  assert.deepEqual(s.primi('hleb nova stavka mleko sledeća stavka jaja', true), ['hleb', 'mleko']);
  assert.equal(s.stanje().tekst, 'hleb\nmleko\njaja');
  const n = new SastavljacGovora(); n.primi('obnova stavka', true);
  assert.equal(n.stanje().tekst, 'obnova stavka');
});
test('cirilica u latinicu', () => assert.equal(uLatinicu('Љубљана џак чекић Ђорђе'), 'Ljubljana džak čekić Đorđe'));
test('rucna izmena usred reci se ne duplira niti gubi', () => {
  const s = new SastavljacGovora();
  s.primi('dva', true); s.primi('kila jabuka', false);
  s.postaviTekst('tri kila jabuka');
  s.primi('kila jabuka crvenih', true);
  assert.equal(s.stanje().tekst, 'tri kila jabuka crvenih');
});

function pripremi(opcije = {}) {
  let d; const motor = { sesija: 0, stao: 0, prekinut: 0, async pokreni(x) { d = x; motor.sesija++; }, stani() { motor.stao++; opcije.naStani?.(d); }, prekini() { motor.prekinut++; } };
  const log = { stavke: [], greske: [], kraj: [], tekst: '' };
  const dik = new Diktat(motor, { ...opcije, onStavka: t => log.stavke.push(t), onGreska: k => log.greske.push(k), onKraj: t => log.kraj.push(t), onPromena: s => { log.tekst = s.tekst; } });
  return { dik, motor, log, d: () => d };
}
const sa = fn => async () => { mock.timers.enable({ apis: ['setTimeout', 'Date'] }); try { await fn(ms => mock.timers.tick(ms)); } finally { mock.timers.reset(); } };

test('pauza 3s zakljucuje stavku', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  d().rezultat('hleb', true); tik(2900); assert.deepEqual(log.stavke, []);
  tik(200); assert.deepEqual(log.stavke, ['hleb']);
  d().rezultat('mleko', true); assert.equal(log.tekst, 'hleb\nmleko');
}));
test('pauza pre zavrsnog rezultata: stavka jednom, bez duplikata', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  d().rezultat('dva hleba', false); tik(3100); assert.deepEqual(log.stavke, []);
  d().rezultat('2 hleba', true); assert.deepEqual(log.stavke, ['2 hleba']);
}));
test('prekid sesije: privremeni tekst ostaje i slusanje se nastavlja', sa(async tik => {
  const { dik, motor, log, d } = pripremi(); await dik.pokreni(); tik(2000);
  d().rezultat('kupi ekser', false); d().kraj(); assert.equal(log.tekst, 'kupi ekser');
  tik(300); assert.equal(motor.sesija, 2);
  d().rezultat('i čekić', true); assert.equal(log.tekst, 'kupi ekser i čekić');
}));
test('zakasneli dogadjaj stare sesije se ignorise', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni(); const stara = d(); tik(2000);
  stara.kraj(); tik(300); stara.rezultat('duh', true); stara.kraj(); assert.equal(log.tekst, '');
  assert.equal(dik.radi, true);
}));
test('zaustavi ceka poslednje reci', sa(async () => {
  const { dik, log, d } = pripremi({ naStani: x => { x.rezultat('poslednje reči', true); x.kraj(); } });
  await dik.pokreni(); d().rezultat('poslednje', false);
  assert.equal(await dik.zaustavi(), 'poslednje reči');
  assert.deepEqual(log.stavke, ['poslednje reči']); assert.equal(log.kraj.length, 1);
}));
test('zaustavi kad motor cuti: istekne i sacuva privremeno', sa(async tik => {
  const { dik, d } = pripremi(); await dik.pokreni(); d().rezultat('nešto', false);
  const p = dik.zaustavi(); tik(3100); assert.equal(await p, 'nešto');
}));
test('odbijen mikrofon staje, bez beskonacnog pokretanja', sa(async tik => {
  const { dik, motor, log, d } = pripremi(); await dik.pokreni(); d().greska('not-allowed'); d().kraj(); tik(5000);
  assert.deepEqual(log.greske, ['not-allowed']); assert.equal(motor.sesija, 1); assert.equal(dik.radi, false);
}));
test('tisina nije greska, ali posle 2 minuta se gasi', sa(async tik => {
  const { dik, motor, log, d } = pripremi({ naStani: x => x.kraj() }); await dik.pokreni();
  for (let i = 0; i < 9; i++) { tik(5000); d().greska('no-speech'); d().kraj(); tik(300); await null; }
  assert.equal(dik.radi, true); assert.equal(motor.sesija, 10);
  assert.deepEqual(log.greske, []);
  tik(80000); for (let i = 0; i < 6; i++) await null; assert.equal(dik.radi, false); assert.deepEqual(log.greske, ['tisina']);
}));
test('stalni trenutni prekidi se prijave', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  for (let i = 0; i < 10 && dik.radi; i++) { d().kraj(); tik(3000); await null; }
  assert.deepEqual(log.greske, ['prekidi']);
}));
test('prekini ne zove nista vise', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni(); d().rezultat('a', true); dik.prekini();
  d().rezultat('b', true); d().kraj(); tik(90000); assert.deepEqual(log.stavke, []); assert.deepEqual(log.kraj, []);
}));
test('nastavak na postojeci tekst', sa(async () => {
  const { dik, log, d } = pripremi({ pocetniTekst: 'hleb\n' }); await dik.pokreni(); d().rezultat('mleko', true);
  assert.equal(log.tekst, 'hleb\nmleko');
}));
test('prazan zavrsni rezultat ne brise prikazane reci', () => {
  const s = new SastavljacGovora();
  s.primi('marko i ana', false); s.primi('', true); s.primi('jovan', true);
  assert.equal(s.stanje().tekst, 'marko i ana jovan');
  const a = new SastavljacGovora(true);
  a.primi('marko i ana', false); a.primi('', true); a.primi('marko i ana jovan', true);
  assert.equal(a.stanje().tekst, 'marko i ana jovan');
});
test('telefon odbaci privremeni tekst posle pauze: prva recenica ostaje', () => {
  const s = new SastavljacGovora(false, true);
  s.primi('rok je do petka', false); s.primi('marko', false);
  assert.equal(s.stanje().tekst, 'rok je do petka marko');
  s.primi('marko naručuje', false); s.primi('marko naručuje materijal', true);
  assert.equal(s.stanje().tekst, 'rok je do petka marko naručuje materijal');
  const n = new SastavljacGovora(false, true);
  n.primi('rok je do petka', false); n.primi('marko', false); n.primi('rok je do petka marko dolazi', true);
  assert.equal(n.stanje().tekst, 'rok je do petka marko dolazi');
  const b = new SastavljacGovora(false, true);
  b.primi('dvesta pedeset kvadratnih metara', false); b.primi('250 m²', true);
  assert.equal(b.stanje().tekst, '250 m²');
});
test('nova sesija se otvara bez razmaka kad motor to dozvoli', sa(async tik => {
  const { dik, motor, d } = pripremi(); motor.razmakMs = 0; await dik.pokreni(); tik(5000);
  d().rezultat('hleb', true); d().kraj(); tik(1); assert.equal(motor.sesija, 2);
}));
test('pauza pa nastavak u istoj celini: nov red ostaje', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  d().rezultat('marko naručuje dvadeset pet vreća', false); tik(3100);
  assert.equal(log.tekst, 'marko naručuje dvadeset pet vreća\n');
  d().rezultat('marko naručuje dvadeset pet vreća ana zove', false);
  assert.equal(log.tekst, 'marko naručuje dvadeset pet vreća\nana zove');
  tik(3100); d().rezultat('marko naručuje 25 vreća ana zove majstora do petka', true);
  assert.equal(log.tekst, 'marko naručuje 25 vreća\nana zove\nmajstora do petka');
  assert.deepEqual(log.stavke, ['marko naručuje 25 vreća', 'ana zove']);
}));
test('zakasnela potvrda ne produzava pauzu', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  d().rezultat('dva hleba', false); tik(2000); d().rezultat('dva hleba', true); tik(1100);
  assert.deepEqual(log.stavke, ['dva hleba']);
}));
test('pauza pa prekid sesije: nov red ostaje', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  d().rezultat('prva stavka', false); tik(3100); d().kraj(); tik(300); d().rezultat('druga', true);
  assert.equal(log.tekst, 'prva stavka\ndruga');
}));
test('kratka pauza ne deli', sa(async tik => {
  const { dik, log, d } = pripremi(); await dik.pokreni();
  d().rezultat('prvi', false); tik(2500); d().rezultat('prvi drugi', false); tik(2500); d().rezultat('prvi drugi treći', true);
  assert.equal(log.tekst, 'prvi drugi treći');
}));
test('drugi dodir na Zaustavi ne preseca poslednje reci', sa(async () => {
  const { dik, d } = pripremi(); await dik.pokreni(); d().rezultat('dva hleba i ml', false);
  const a = dik.zaustavi(), b = dik.zaustavi(); d().rezultat('dva hleba i mleko', true); d().kraj();
  assert.deepEqual(await Promise.all([a, b]), ['dva hleba i mleko', 'dva hleba i mleko']);
}));
test('mikrofon koji se ne javi posle prekida otvara se ponovo', sa(async tik => {
  const { dik, motor, log, d } = pripremi(); await dik.pokreni(); tik(5000); assert.equal(motor.sesija, 1); // korisnik jos odobrava mikrofon
  d().pocetak(); d().rezultat('hleb', true); d().kraj(); tik(300); assert.equal(motor.sesija, 2);
  tik(4100); tik(300); assert.equal(motor.sesija, 3); d().pocetak(); d().rezultat('mleko', true); assert.match(log.tekst, /hleb\s+mleko/);
}));
test('neuspelo otvaranje se ponavlja, pa javlja', sa(async tik => {
  const { dik, motor, log } = pripremi(); let puta = 0; motor.pokreni = async () => { puta++; throw new Error('InvalidState'); };
  await dik.pokreni(); for (let i = 0; i < 12; i++) { tik(3000); await null; await null; }
  assert.equal(puta, 6); assert.deepEqual(log.greske, ['prekidi']);
}));
test('ponovljena celina sa ispravljenom poslednjom reci', () => {
  const s = new SastavljacGovora(true); s.primi('kupi hleb i mlek', true); s.primi('kupi hleb i mleko i jaja', true);
  assert.equal(s.stanje().tekst, 'kupi hleb i mlek i jaja');
});
test('mikrofon zanemi posle 55 s: 15 stavki u nabavci se upise do kraja', sa(async tik => {
  const { dik, motor, log, d: sad } = pripremi({ naStani: x => x.kraj() }); await dik.pokreni(); sad().pocetak();
  const stavke = Array.from({ length: 15 }, (_, i) => `artikal${i + 1}`);
  let pocetak = Date.now(), broj = motor.sesija;
  for (const s of stavke) {
    if (motor.sesija !== broj) { broj = motor.sesija; pocetak = Date.now(); sad().pocetak(); }
    if (Date.now() - pocetak < 55000) sad().rezultat(s, true);
    for (let i = 0; i < 50; i++) tik(100);
  }
  assert.deepEqual(log.stavke, stavke); assert.ok(motor.sesija > 1); assert.equal(dik.radi, true); assert.deepEqual(log.greske, []);
}));
test('zanemela sesija se menja posle 10 s, i kad se ne zatvori sama, a prikazane reci ostaju', sa(async tik => {
  const { dik, motor, log, d } = pripremi(); await dik.pokreni(); d().pocetak();
  d().rezultat('hleb', false); const stara = d(); tik(9900); assert.equal(motor.sesija, 1);
  tik(200); assert.equal(motor.stao, 1); tik(700); assert.equal(motor.prekinut, 1); tik(300); assert.equal(motor.sesija, 2);
  stara.rezultat('duh', true); d().rezultat('mleko', true); assert.equal(log.tekst, 'hleb\nmleko');
}));
