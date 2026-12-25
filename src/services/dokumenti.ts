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
  if (stavke.length) redovi.push(...stavke.map(s => redStavke(b, s)));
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

const STIL = `
  @page { margin: 18mm; }
  body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #14211C; font-size: 14px; line-height: 1.5; margin: 0; }
  h1 { font-size: 24px; line-height: 1.25; margin: 0 0 4px; }
  .sivo { color: #52625B; } .red { display: flex; justify-content: space-between; gap: 32px; }
  table { width: 100%; border-collapse: collapse; margin: 24px 0 12px; }
  th { text-align: left; font-size: 12px; color: #52625B; border-bottom: 2px solid #14211C; padding: 6px 8px; }
  td { border-bottom: 1px solid #D5DEDA; padding: 8px; vertical-align: top; } tr { page-break-inside: avoid; }
  .b { text-align: right; white-space: nowrap; }
  .zbir { margin-left: auto; width: 280px; } .zbir div { display: flex; justify-content: space-between; padding: 4px 8px; }
  .ukupno { font-size: 18px; font-weight: 700; border-top: 2px solid #14211C; margin-top: 4px; }
  .napomene { margin-top: 28px; white-space: pre-line; }
  ul { list-style: none; padding: 0; margin: 20px 0; } li { padding: 7px 0; border-bottom: 1px solid #D5DEDA; display: flex; gap: 10px; }
  .k { flex: none; width: 13px; height: 13px; border: 1.5px solid #52625B; border-radius: 3px; margin-top: 3px; } .ima { background: #047857; border-color: #047857; }
  .gotovo { text-decoration: line-through; color: #52625B; }`;
const stranica = (naslov: string, telo: string) =>
  `<!DOCTYPE html><html lang="sr"><head><meta charset="utf-8"><title>${esc(naslov)}</title><style>${STIL}</style></head><body>${telo}</body></html>`;

export function htmlBeleske(b: LokalniPodsetnik): string {
  const stavke = pune(b);
  const kucice = saKucicama(b);
  const lista = stavke.map(s =>
    `<li>${kucice ? `<span class="k${s.kupljeno ? ' ima' : ''}"></span>` : ''}<span class="${kucice && s.kupljeno ? 'gotovo' : ''}">${esc(s.opis)}${b.tip_zabelezke === 'nabavka' && s.kolicina ? `, ${esc(s.kolicina)}` : ''}</span></li>`
  ).join('');
  const podaci = b.tip_zabelezke === 'zakazano'
    ? [['Termin', datum(b.rok_datum, true)], ['Telefon', b.klijent_telefon], ['Adresa', b.lokacija]].filter(x => x[1]).map(x => `<div>${x[0]}: ${esc(x[1])}</div>`).join('')
    : '';
  return stranica(b.naslov || 'Beleška',
    `<h1>${esc(b.naslov || 'Beleška')}</h1><div class="sivo">${datum(b.kreirano_na_uredjaju)}</div>${podaci}` +
    (lista ? `<ul>${lista}</ul>` : `<p style="white-space:pre-line">${esc(b.opis_zadatka || b.sirovi_tekst)}</p>`));
}

export function htmlPredracuna(b: LokalniPodsetnik, izdaje: string): string {
  const stavke = pune(b);
  const v = esc(b.valuta);
  const redovi = (stavke.length ? stavke : [{ opis: b.opis_zadatka || b.naslov || 'Ugovoreni radovi', kolicina: 1, jed_mere: '', jed_cena: b.iznos, iznos: b.iznos, valuta: b.valuta }])
    .map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.opis)}</td><td class="b">${esc(s.kolicina ?? '')} ${esc(s.jed_mere ?? '')}</td><td class="b">${s.jed_cena ? cifra(Number(String(s.jed_cena).replace(',', '.'))) : ''}</td><td class="b">${cifra(s.iznos)}</td></tr>`).join('');
  const klijent = [b.klijent_ime, b.klijent_telefon, b.lokacija].filter(Boolean).map(x => `<div>${esc(x)}</div>`).join('');
  return stranica(`Predračun ${b.naslov || ''}`.trim(),
    `<div class="red"><div><h1>Predračun</h1><div>${esc(b.naslov)}</div></div>` +
    `<div style="text-align:right"><strong>${esc(izdaje)}</strong><div class="sivo">${datum(new Date().toISOString())}</div>${b.rok_datum ? `<div class="sivo">Rok: ${datum(b.rok_datum)}</div>` : ''}</div></div>` +
    (klijent ? `<div style="margin-top:20px"><div class="sivo">Za</div>${klijent}</div>` : '') +
    `<table><thead><tr><th></th><th>Opis</th><th class="b">Količina</th><th class="b">Cena (${v})</th><th class="b">Iznos (${v})</th></tr></thead><tbody>${redovi}</tbody></table>` +
    '<div class="zbir">' +
    (b.obracunaj_pdv ? `<div><span>Bez PDV-a</span><span>${cifra(b.iznos)} ${v}</span></div><div><span>PDV ${b.pdv_procenat || 20}%</span><span>${cifra(b.pdv_iznos || 0)} ${v}</span></div>` : '') +
    `<div class="ukupno"><span>Ukupno</span><span>${cifra(zaNaplatu(b))} ${v}</span></div></div>` +
    (b.napomene ? `<div class="napomene sivo">${esc(b.napomene)}</div>` : ''));
}

// ---------------- Rezervna kopija ----------------

export function napraviKopiju(beleske: LokalniPodsetnik[]): string {
  // Podaci o nalogu i serveru ne idu u fajl
  const ciste = beleske.map(({ server_id, vlasnik_id, is_synced, verzija, osnova, izKopije, ...b }) => b);
  return JSON.stringify({ aplikacija: 'zapisito', verzija: 1, napravljeno: new Date().toISOString(), beleske: ciste }, null, 1);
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
