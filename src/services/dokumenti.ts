import { kategorija, POLJA_ZAPISNIKA, poljeZapisnika } from './sabloni.ts';
import { cistaFirma, ispravanLogo, pozivNaBroj, vaziDo, VAZENJE } from './firma.ts';
import { cisteSlicice, ispravnaOznaka, NAJVECA_SLIKA } from './slikeLogika.ts';
import type { Firma } from './firma.ts';
import type { LokalniPodsetnik, StavkaSpecifikacije } from './storage';

/** Beleška kao tekst, kao stranica za PDF i kao rezervna kopija. Bez pristupa telefonu. */

const cifra = (n: number) => (Number(n) || 0).toLocaleString('sr-RS');
const datum = (v: string | null | undefined, saVremenom = false) => {
  const d = v ? new Date(v) : null;
  if (!d || isNaN(d.getTime())) return '';
  const dan = `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`;
  return saVremenom ? `${dan} u ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}` : dan;
};
export const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]!));

/** Iznos koji klijent plaća, isti kao "Ukupno" na ekranu. */
export const zaNaplatu = (b: LokalniPodsetnik) => (b.obracunaj_pdv && b.ukupno_sa_pdv ? b.ukupno_sa_pdv : b.iznos) || 0;

/** Poslovi sa cenom koji nisu označeni kao naplaćeni, i zbir po valuti. */
export function neplaceni(beleske: LokalniPodsetnik[]): { poslovi: LokalniPodsetnik[]; zbir: string } {
  const poslovi = beleske.filter(b => (b.tip_zabelezke || 'posao') === 'posao' && !b.meta?.naplaceno && zaNaplatu(b) > 0);
  const po = new Map<string, number>();
  poslovi.forEach(b => po.set(b.valuta, (po.get(b.valuta) || 0) + zaNaplatu(b)));
  return { poslovi, zbir: [...po].map(([v, n]) => `${cifra(n)} ${v}`).join(' + ') };
}
export const poslovaCeka = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'posao čeka' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'posla čekaju' : 'poslova čeka'} naplatu`;

const saKucicama = (b: LokalniPodsetnik) => b.tip_zabelezke === 'nabavka' || !!b.meta?.kucice;
const pune = (b: LokalniPodsetnik) => (b.stavke || []).filter(s => (s.opis || '').trim());

const uRedove = (t: string | null | undefined) => (t || '').split('\n').map(r => r.trim()).filter(Boolean);
/** Popunjeni delovi zapisnika, uvek istim redom, i ono što je upisano van njih. */
function deloviZapisnika(b: LokalniPodsetnik) {
  const polja = pune(b).map(s => poljeZapisnika(s.opis));
  return {
    odeljci: POLJA_ZAPISNIKA.map(p => ({ naziv: p.naziv, redovi: polja.flatMap(x => (x?.naziv === p.naziv ? uRedove(x.vrednost) : [])) })).filter(o => o.redovi.length),
    ostalo: pune(b).flatMap(s => (poljeZapisnika(s.opis) ? [] : uRedove(s.opis)))
  };
}

function redStavke(b: LokalniPodsetnik, s: StavkaSpecifikacije): string {
  if (b.tip_zabelezke === 'posao') {
    const kol = s.kolicina ? `, ${s.kolicina} ${s.jed_mere || ''}`.trimEnd() : '';
    return `- ${s.opis}${kol}${s.iznos ? `: ${cifra(s.iznos)} ${b.valuta}` : ''}`;
  }
  const kol = b.tip_zabelezke === 'nabavka' && s.kolicina ? `, ${s.kolicina}` : '';
  return `${saKucicama(b) ? (s.kupljeno ? '[x] ' : '[ ] ') : ''}${s.opis}${kol}`;
}

export function tekstBeleske(b: LokalniPodsetnik): string {
  const redovi: string[] = [];
  if (b.naslov) redovi.push(b.naslov, '');
  if (b.klijent_ime && !b.naslov?.includes(b.klijent_ime)) redovi.push(`Klijent: ${b.klijent_ime}`);
  if (b.klijent_telefon) redovi.push(`Telefon: ${b.klijent_telefon}`);
  if (b.lokacija) redovi.push(`Adresa: ${b.lokacija}`);
  if (b.rok_datum && b.tip_zabelezke !== 'beleska') redovi.push(`${b.tip_zabelezke === 'zakazano' ? 'Termin' : 'Rok'}: ${datum(b.rok_datum, true)}`);
  const stavke = pune(b);
  if (kategorija(b) === 'zapisnik') {
    const { odeljci, ostalo } = deloviZapisnika(b);
    odeljci.forEach(o => redovi.push(`${o.naziv}:`, ...o.redovi.map(r => `- ${r}`), ''));
    redovi.push(...ostalo);
  } else if (stavke.length) redovi.push(...stavke.map(s => redStavke(b, s)));
  else if (b.opis_zadatka || b.sirovi_tekst) redovi.push(b.opis_zadatka || b.sirovi_tekst);
  if (b.tip_zabelezke === 'posao' && zaNaplatu(b)) redovi.push('', `Ukupno${b.obracunaj_pdv ? ' sa PDV-om' : ''}: ${cifra(zaNaplatu(b))} ${b.valuta}`);
  return redovi.join('\n').trim();
}

export function izvozTeksta(beleske: LokalniPodsetnik[]): string {
  return beleske.map(b => `${datum(b.kreirano_na_uredjaju, true)}${b.meta?.oznake?.length ? ` | ${b.meta.oznake.join(', ')}` : ''}\n${tekstBeleske(b)}`)
    .join('\n\n----------------------------------------\n\n') + '\n';
}

/** Naziv fajla bez znakova koje Windows i Android ne dozvoljavaju. */
export function nazivFajla(b: LokalniPodsetnik, nastavak: string): string {
  const osnova = (b.naslov || pune(b)[0]?.opis || 'Beleška').replace(/[\\/:*?"<>|\n\r\t.]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  return `${osnova || 'Beleška'}.${nastavak}`;
}

// ---------------- Dokumenti za PDF ----------------
// Svaka vrsta zapisa ima svoj stalan izgled, a zaglavlje, slova i razmaci su svima isti.

const STIL = `
  @page { size: A4; margin: 18mm 18mm 20mm; @bottom-right { content: counter(page) " / " counter(pages); font: 11px sans-serif; color: #52625B; } }
  * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #14211C; font-size: 14px; line-height: 1.5; margin: 0; overflow-wrap: anywhere; }
  header { display: flex; justify-content: space-between; align-items: flex-end; gap: 32px; border-bottom: 2px solid #047857; padding-bottom: 14px; margin-bottom: 22px; }
  .vrsta { font-size: 13px; font-weight: 700; color: #047857; margin-bottom: 2px; }
  h1 { font-size: 25px; line-height: 1.25; margin: 0; }
  h2 { font-size: 16px; margin: 24px 0 6px; break-after: avoid; page-break-after: avoid; }
  .desno { text-align: right; flex: none; max-width: 45%; } .sivo { color: #52625B; }
  p { margin: 0 0 10px; }
  table { width: 100%; border-collapse: collapse; margin: 0 0 16px; }
  thead { display: table-header-group; } tr, .kraj, .potpisi, .zbir { break-inside: avoid; page-break-inside: avoid; }
  th { text-align: left; font-size: 12px; color: #52625B; border-bottom: 1.5px solid #14211C; padding: 6px 8px; }
  td { border-bottom: 1px solid #D5DEDA; padding: 8px; vertical-align: top; }
  .rb { width: 38px; color: #52625B; white-space: nowrap; } .b { text-align: right; white-space: nowrap; }
  .podaci td:first-child { width: 130px; color: #52625B; } .podaci td:last-child { font-weight: 600; }
  .kad { background: #E6F4EE; border-radius: 10px; padding: 16px 20px; margin-bottom: 20px; font-size: 21px; line-height: 1.35; font-weight: 700; }
  .k { display: inline-block; width: 15px; height: 15px; border: 1.5px solid #52625B; border-radius: 3px; vertical-align: -2px; }
  .ima { background: #047857; border-color: #047857; } .ima svg { display: block; width: 12px; height: 12px; }
  .gotovo { text-decoration: line-through; color: #52625B; }
  .zbir { margin-left: auto; width: 290px; } .zbir div { display: flex; justify-content: space-between; padding: 4px 8px; }
  .ukupno { font-size: 18px; font-weight: 700; border-top: 2px solid #14211C; margin-top: 4px; }
  .uz table { margin: 0; }
  .memo { align-items: flex-start; } .logo { display: block; max-width: 230px; max-height: 90px; margin-bottom: 8px; } .firma { font-size: 19px; line-height: 1.3; font-weight: 700; }
  .predmet { font-size: 16px; margin-top: 2px; } .dvoje { display: flex; justify-content: space-between; gap: 28px; margin: 18px 0 20px; break-inside: avoid; page-break-inside: avoid; }
  .kupac { flex: 1; min-width: 0; border: 1px solid #D5DEDA; border-radius: 8px; padding: 12px 14px; } .prazan { height: 44px; border-bottom: 1px solid #52625B; }
  .detalji { width: 46%; flex: none; margin: 0; } .detalji td { padding: 5px 0; } .detalji td:first-child { width: 118px; color: #52625B; } .detalji td:last-child { font-weight: 600; }
  .detalji { align-self: flex-start; } .stavke td { padding: 6px 8px; } .rbr { white-space: nowrap; }
  .dno { display: flex; justify-content: space-between; align-items: flex-start; gap: 28px; break-inside: avoid; page-break-inside: avoid; } .dno .zbir { flex: none; }
  .uplata { flex: 1; min-width: 0; } .uplata h2 { margin: 0 0 4px; font-size: 14px; } .uplata .podaci { margin: 0; } .uplata td { padding: 3px 0; border: 0; font-size: 13px; } .uplata .podaci td:first-child { width: 100px; }
  .napomene { margin-top: 18px; } .napomene h2 { margin: 0 0 4px; font-size: 14px; } .napomene p { margin: 0 0 3px; font-size: 13px; } .sitno { font-size: 12px; margin: 18px 0 0; }
  .potpisi { display: flex; justify-content: space-between; gap: 60px; padding-top: 48px; }
  .potpisi div { flex: 1; border-top: 1px solid #14211C; padding-top: 6px; text-align: center; font-size: 12px; color: #52625B; }`;
const KVACICA = '<svg viewBox="0 0 12 12"><path d="M2.5 6.5 5 9l4.5-5.5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const stranica = (naslov: string, telo: string) =>
  `<!DOCTYPE html><html lang="sr-Latn"><head><meta charset="utf-8"><title>${esc(naslov)}</title><style>${STIL}</style></head><body>${telo}</body></html>`;
/** Svaki red teksta ostaje u svom redu. */
const saRedovima = (t: unknown) => esc(t).replace(/\r?\n/g, '<br>');
const zaglavlje = (vrsta: string, naslov: string, desno: string) =>
  `<header><div>${naslov && naslov !== vrsta ? `<div class="vrsta">${esc(vrsta)}</div>` : ''}<h1>${esc(naslov || vrsta)}</h1></div><div class="desno sivo">${desno}</div></header>`;
const pasusi = (redovi: string[]) => redovi.map(r => `<p>${esc(r)}</p>`).join('');
const numerisano = (redovi: string[], od = 1) => `<table>${redovi.map((r, i) => `<tr><td class="rb">${i + od}.</td><td>${esc(r)}</td></tr>`).join('')}</table>`;
const podaci = (redovi: [string, string | null | undefined][]) => {
  const puni = redovi.filter(x => (x[1] || '').trim());
  return puni.length ? `<table class="podaci">${puni.map(x => `<tr><td>${x[0]}</td><td>${saRedovima(x[1]!.trim())}</td></tr>`).join('')}</table>` : '';
};
const kucica = (s: StavkaSpecifikacije) => `<td class="rb"><span class="k${s.kupljeno ? ' ima' : ''}">${s.kupljeno ? KVACICA : ''}</span></td>`;
const naziv = (s: StavkaSpecifikacije) => `<td${s.kupljeno ? ' class="gotovo"' : ''}>${saRedovima(s.opis)}</td>`;

const DANI = ['nedelja', 'ponedeljak', 'utorak', 'sreda', 'četvrtak', 'petak', 'subota'];
const MESECI = ['januar', 'februar', 'mart', 'april', 'maj', 'jun', 'jul', 'avgust', 'septembar', 'oktobar', 'novembar', 'decembar'];
const dugDatum = (v: string | null | undefined) => {
  const d = new Date(v || '');
  return isNaN(d.getTime()) ? '' : `${d.getDate()}. ${MESECI[d.getMonth()]} ${d.getFullYear()}.`;
};

function teloZapisnika(b: LokalniPodsetnik): string {
  const { odeljci, ostalo } = deloviZapisnika(b);
  const svi = [...odeljci, ...(ostalo.length ? [{ naziv: 'Ostalo', redovi: ostalo }] : [])];
  const zadnji = svi.pop();
  // Naslov koji aplikacija sama upiše već sadrži datum sastanka
  const sam = /^Zapisnik, (\d{1,2})\. (\d{1,2})\. (\d{4})\.$/.exec((b.naslov || '').trim());
  const dan = sam ? dugDatum(new Date(+sam[3], +sam[2] - 1, +sam[1]).toISOString()) : dugDatum(b.kreirano_na_uredjaju);
  return zaglavlje('Zapisnik', sam ? '' : b.naslov || '', dan) +
    svi.map(o => `<h2>${esc(o.naziv)}</h2>${numerisano(o.redovi)}`).join('') +
    // Potpisi ne smeju da ostanu sami na novoj strani, pa poslednja stavka ide uz njih
    (zadnji && zadnji.redovi.length > 1 ? `<h2>${esc(zadnji.naziv)}</h2><div class="uz">${numerisano(zadnji.redovi.slice(0, -1))}</div>` : '') +
    `<div class="kraj">${zadnji ? `${zadnji.redovi.length > 1 ? '' : `<h2>${esc(zadnji.naziv)}</h2>`}${numerisano(zadnji.redovi.slice(-1), zadnji.redovi.length)}` : ''}` +
    '<div class="potpisi"><div>Zapisnik sastavio/la</div><div>Saglasan/na</div></div></div>';
}

function teloListe(b: LokalniPodsetnik): string {
  const stavke = pune(b);
  const nabavka = b.tip_zabelezke === 'nabavka';
  const gotovih = stavke.filter(s => s.kupljeno).length;
  const kolicine = nabavka && stavke.some(s => s.kolicina);
  return zaglavlje(nabavka ? 'Lista za nabavku' : 'Lista', b.naslov || '', dugDatum(b.kreirano_na_uredjaju)) +
    (gotovih ? `<p class="sivo">${nabavka ? 'Kupljeno' : 'Urađeno'}: ${gotovih} od ${stavke.length}</p>` : '') +
    `<table><thead><tr><th></th><th>${nabavka ? 'Artikal' : 'Stavka'}</th>${kolicine ? '<th class="b">Količina</th>' : ''}</tr></thead><tbody>` +
    stavke.map(s => `<tr>${kucica(s)}${naziv(s)}${kolicine ? `<td class="b">${esc(s.kolicina ?? '')}</td>` : ''}</tr>`).join('') + '</tbody></table>';
}

function teloTermina(b: LokalniPodsetnik): string {
  const d = new Date(b.rok_datum || '');
  const kada = isNaN(d.getTime()) ? '' : `${DANI[d.getDay()]}, ${dugDatum(b.rok_datum)} u ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const naslov = /^(?:Termin: |Zakazan termin$)/.test(b.naslov || '') ? '' : b.naslov || '';
  const opis = uRedove(b.opis_zadatka).length ? uRedove(b.opis_zadatka) : pune(b).flatMap(s => uRedove(s.opis));
  return zaglavlje('Termin', naslov, `Zakazano ${datum(b.kreirano_na_uredjaju)}`) +
    (kada ? `<div class="kad">${kada.charAt(0).toUpperCase()}${kada.slice(1)}</div>` : '') +
    podaci([['Klijent', b.klijent_ime], ['Telefon', b.klijent_telefon], ['Adresa', b.lokacija]]) +
    (opis.length ? `<h2>Opis</h2>${pasusi(opis)}` : '');
}

/** Beleška, zapisnik, lista, nabavka i termin. Posao se šalje kao predračun. */
export function htmlBeleske(b: LokalniPodsetnik, slike: string[] = []): string {
  const vrsta = kategorija(b);
  const telo = vrsta === 'zapisnik' ? teloZapisnika(b)
    : (vrsta === 'lista' || vrsta === 'nabavka') && pune(b).length ? teloListe(b)
    : vrsta === 'zakazano' ? teloTermina(b)
    : zaglavlje('Beleška', b.naslov || '', dugDatum(b.kreirano_na_uredjaju)) +
      pasusi(pune(b).length ? pune(b).flatMap(s => uRedove(s.opis)) : uRedove(b.opis_zadatka || b.sirovi_tekst));
  // Fotografija se ne seče između dve strane
  return stranica(b.naslov || 'Beleška', telo + slike.map(s => `<div style="text-align:center;margin-top:18px;page-break-inside:avoid"><img src="data:image/jpeg;base64,${s}" alt="" style="max-width:100%;max-height:230mm"></div>`).join(''));
}

const novac = (n: number) => (Number(n) || 0).toLocaleString('sr-RS', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const redovi = (r: (string | false | null | undefined)[]) => r.filter(x => x && x.trim()).map(x => `<div>${esc((x as string).trim())}</div>`).join('');
const uz = (naziv: string, v: string | null | undefined) => (v || '').trim() && `${naziv}: ${v!.trim()}`;

/** `izdaje` je ime sa naloga i važi samo dok podaci firme nisu upisani. */
export function htmlPredracuna(b: LokalniPodsetnik, f: Firma, izdaje: string): string {
  const stavke = pune(b);
  const v = esc(b.valuta);
  const p = b.meta?.predracun;
  const dat = p?.datum || new Date().toISOString();
  const broj = (p?.broj || '').trim();
  const firma = f.naziv.trim() || izdaje;
  const placanje = (p?.placanje ?? f.placanje).trim();
  const redoviTabele = (stavke.length ? stavke : [{ opis: b.opis_zadatka || b.naslov || 'Ugovoreni radovi', kolicina: 1, jed_mere: '', jed_cena: b.iznos, iznos: b.iznos, valuta: b.valuta }])
    .map((s, i) => `<tr><td class="rb">${i + 1}.</td><td>${saRedovima(s.opis)}</td><td>${esc(s.jed_mere ?? '')}</td><td class="b">${esc(String(s.kolicina ?? '').replace('.', ','))}</td><td class="b">${s.jed_cena ? novac(Number(String(s.jed_cena).replace(',', '.'))) : ''}</td><td class="b">${novac(s.iznos)}</td></tr>`).join('');
  const detalji: [string, string][] = [
    [f.mesto.trim() ? 'Mesto i datum' : 'Datum izdavanja', `${f.mesto.trim() ? `${f.mesto.trim()}, ` : ''}${datum(dat)}`],
    ['Važi do', datum(vaziDo(dat, p?.vazi || f.vazi).toISOString())],
    ['Rok završetka', datum(b.rok_datum)],
    ['Plaćanje', placanje]
  ];
  const uplata = f.racun.trim() ? `<div class="uplata"><h2>Podaci za uplatu</h2>${podaci([['Primalac', firma], ['Tekući račun', f.racun], ['Banka', f.banka], ['Poziv na broj', pozivNaBroj(broj)], ['Svrha uplate', broj ? `Uplata po predračunu ${broj}` : '']])}</div>` : '';
  return stranica(`Predračun ${broj}`.trim(),
    `<header class="memo"><div>${ispravanLogo(f.logo) ? `<img class="logo" src="${f.logo}" alt="">` : ''}<div class="firma">${esc(firma)}</div></div>` +
    `<div class="desno sivo">${redovi([[f.adresa, f.mesto].map(x => x.trim()).filter(Boolean).join(', '), uz('PIB', f.pib), uz('Matični broj', f.mb), uz('Tekući račun', f.racun), uz('Telefon', f.telefon), f.email, f.sajt])}</div></header>` +
    `<h1>Predračun${broj ? ` br. ${esc(broj)}` : ''}</h1>${(b.naslov || '').trim() ? `<div class="predmet">${esc(b.naslov!.trim())}</div>` : ''}` +
    `<div class="dvoje"><div class="kupac"><div class="vrsta">Kupac</div>${(b.klijent_ime || '').trim() ? `<strong>${esc(b.klijent_ime.trim())}</strong>` : '<div class="prazan"></div>'}` +
    `${redovi([b.lokacija, uz('PIB', b.meta?.kupac?.pib), uz('Matični broj', b.meta?.kupac?.mb), uz('Telefon', b.klijent_telefon)])}</div>` +
    `<table class="detalji">${detalji.filter(x => x[1]).map(x => `<tr><td>${x[0]}</td><td>${esc(x[1])}</td></tr>`).join('')}</table></div>` +
    `<table class="stavke"><thead><tr><th class="rbr">R. br.</th><th>Naziv robe ili usluge</th><th>Jed. mere</th><th class="b">Količina</th><th class="b">Cena${b.obracunaj_pdv ? ' bez PDV-a' : ''}</th><th class="b">Iznos (${v})</th></tr></thead><tbody>${redoviTabele}</tbody></table>` +
    '<div class="dno">' + uplata + '<div class="zbir">' +
    (b.obracunaj_pdv ? `<div><span>Osnovica</span><span>${novac(b.iznos)} ${v}</span></div><div><span>PDV ${b.pdv_procenat || 20}%</span><span>${novac(b.pdv_iznos || 0)} ${v}</span></div>` : '') +
    `<div class="ukupno"><span>Za uplatu</span><span>${novac(zaNaplatu(b))} ${v}</span></div></div></div>` +
    (b.obracunaj_pdv || !f.naziv.trim() ? '' : `<p class="sivo sitno">${f.pdv ? 'Iznosi su bez PDV-a.' : 'Izdavalac nije u sistemu PDV-a, pa PDV nije obračunat.'}</p>`) +
    (uRedove(b.napomene).length ? `<div class="napomene"><h2>Napomene</h2><div class="sivo">${pasusi(uRedove(b.napomene))}</div></div>` : '') +
    `<div class="kraj"><div class="potpisi"><div>${f.potpisnik.trim() ? `${esc(f.potpisnik.trim())}<br>` : ''}Za izdavaoca</div><div>Za kupca</div></div>` +
    '<p class="sivo sitno">Predračun je ponuda za plaćanje. Nije fiskalni račun i ne potvrđuje da je iznos plaćen.</p></div>');
}

// ---------------- Rezervna kopija ----------------

export function napraviKopiju(beleske: LokalniPodsetnik[], firma?: Firma, slike: Record<string, string> = {}): string {
  // Podaci o nalogu i serveru ne idu u fajl
  const ciste = beleske.filter(b => b.deljeno?.uloga !== 'clan') // tuđa lista se vraća samo novim pozivom
    .map(({ server_id, vlasnik_id, is_synced, verzija, osnova, izKopije, deljeno, ...b }) => b);
  return JSON.stringify({ aplikacija: 'zapisito', verzija: 1, napravljeno: new Date().toISOString(), ...(firma?.naziv ? { firma } : {}), beleske: ciste, ...(Object.keys(slike).length ? { slike } : {}) }, null, 1);
}

/** Fotografije iz kopije, samo ispravan JPG. */
export function slikeIzKopije(sadrzaj: string): [string, string][] {
  const s = JSON.parse(sadrzaj.replace(/^\uFEFF/, '')).slike;
  return !s || typeof s !== 'object' ? [] : (Object.entries(s) as [string, any][]).filter(([id, t]) => ispravnaOznaka(id) && typeof t === 'string' && t.length <= NAJVECA_SLIKA * 1.4 && /^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(t));
}

/** Podaci firme iz kopije koju je `procitajKopiju` već prihvatio. */
export function firmaIzKopije(sadrzaj: string): Firma | null {
  const f = JSON.parse(sadrzaj.replace(/^\uFEFF/, '')).firma;
  return f && typeof f === 'object' ? cistaFirma(f) : null;
}

const tekst = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const br = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : 0);
const val = (v: unknown): 'RSD' | 'EUR' => (v === 'EUR' ? 'EUR' : 'RSD');
const vreme = (v: unknown) => (typeof v === 'string' && !isNaN(new Date(v).getTime()) ? v : null);
const TIPOVI = ['beleska', 'posao', 'nabavka', 'zakazano'];

/** Čita kopiju i prihvata samo poznata polja, pa oštećen ili tuđ fajl ne može da pokvari beleške. */
export function procitajKopiju(sadrzaj: string): LokalniPodsetnik[] {
  let k: any;
  try { k = JSON.parse(sadrzaj.replace(/^\uFEFF/, '')); } catch { throw new Error('Ovo nije kopija iz ZapišiTo.'); }
  if (k?.aplikacija !== 'zapisito' || !Array.isArray(k.beleske)) throw new Error('Ovo nije kopija iz ZapišiTo.');
  if (k.verzija > 1) throw new Error('Kopija je iz novije verzije. Prvo ažurirajte aplikaciju.');
  return k.beleske
    .filter((b: any) => b && typeof b === 'object' && typeof b.uuid_lokalni === 'string' && /^[\w-]{1,100}$/.test(b.uuid_lokalni))
    .map((b: any): LokalniPodsetnik => {
      const m = b.meta && typeof b.meta === 'object' ? b.meta : null;
      const p = m?.podsetnik && typeof m.podsetnik === 'object' ? m.podsetnik : null;
      return {
        uuid_lokalni: b.uuid_lokalni, is_synced: false,
        sirovi_tekst: tekst(b.sirovi_tekst), naslov: tekst(b.naslov), opis_zadatka: tekst(b.opis_zadatka), napomene: tekst(b.napomene),
        klijent_ime: tekst(b.klijent_ime), klijent_telefon: tekst(b.klijent_telefon) || null, lokacija: tekst(b.lokacija),
        tip_zabelezke: TIPOVI.includes(b.tip_zabelezke) ? b.tip_zabelezke : 'posao',
        iznos: br(b.iznos), valuta: val(b.valuta), obracunaj_pdv: !!b.obracunaj_pdv, pdv_procenat: br(b.pdv_procenat) || 20,
        pdv_iznos: br(b.pdv_iznos), ukupno_sa_pdv: br(b.ukupno_sa_pdv), je_kapara: !!b.je_kapara, kapara_iznos: br(b.kapara_iznos),
        rok_datum: vreme(b.rok_datum), je_zavrseno: !!b.je_zavrseno,
        kreirano_na_uredjaju: vreme(b.kreirano_na_uredjaju) || new Date().toISOString(),
        stavke: (Array.isArray(b.stavke) ? b.stavke : []).filter((s: any) => s && typeof s === 'object').map((s: any) => ({
          id: tekst(s.id) || undefined, opis: tekst(s.opis), jed_mere: tekst(s.jed_mere) || undefined,
          kolicina: typeof s.kolicina === 'number' ? s.kolicina : tekst(s.kolicina) || undefined,
          jed_cena: typeof s.jed_cena === 'string' ? (s.jed_cena as any) : br(s.jed_cena), iznos: br(s.iznos), valuta: val(s.valuta), kupljeno: !!s.kupljeno
        })),
        meta: m && {
          ...(typeof m.boja === 'string' ? { boja: m.boja } : {}),
          ...(Array.isArray(m.oznake) ? { oznake: m.oznake.filter((o: any) => typeof o === 'string') } : {}),
          ...(typeof m.arhivirana === 'boolean' ? { arhivirana: m.arhivirana } : {}),
          ...(vreme(m.naplaceno) ? { naplaceno: m.naplaceno } : {}),
          ...(m.predracun && typeof m.predracun === 'object' ? { predracun: { broj: tekst(m.predracun.broj), datum: vreme(m.predracun.datum) || '', vazi: VAZENJE.includes(m.predracun.vazi) ? m.predracun.vazi : 15, placanje: tekst(m.predracun.placanje) } } : {}),
          ...(m.kupac && typeof m.kupac === 'object' ? { kupac: { pib: tekst(m.kupac.pib), mb: tekst(m.kupac.mb) } } : {}),
          ...(cisteSlicice(m.slike).length ? { slike: cisteSlicice(m.slike) } : {}),
          zakacena: !!m.zakacena, kucice: !!m.kucice, obrisana: vreme(m.obrisana), sablon: !!m.sablon,
          podsetnik: p && {
            ...(vreme(p.kada) ? { kada: p.kada } : {}),
            ...(typeof p.pre === 'number' ? { pre: p.pre } : {}),
            ponavljanje: ['dan', 'nedelja', 'mesec'].includes(p.ponavljanje) ? p.ponavljanje : 'ne'
          }
        }
      };
    });
}
