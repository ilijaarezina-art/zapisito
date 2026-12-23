export async function sacuvajFajl(naziv: string, sadrzaj: string, vrsta: 'txt' | 'json'): Promise<void> {
  // BOM da Windows prepozna naša slova u tekstu
  const url = URL.createObjectURL(new Blob([vrsta === 'txt' ? '\uFEFF' : '', sadrzaj], { type: vrsta === 'json' ? 'application/json' : 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = naziv;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Otvara štampu samo tog dokumenta; u njoj se bira "Sačuvaj kao PDF". */
export function podeliPdf(html: string, naziv: string): Promise<void> {
  return new Promise(resi => {
    const okvir = document.createElement('iframe');
    okvir.style.cssText = 'position:fixed;width:0;height:0;border:0;visibility:hidden';
    okvir.srcdoc = html;
    okvir.onload = () => {
      const stariNaslov = document.title;
      document.title = naziv.replace(/\.pdf$/, ''); // predloženi naziv fajla
      okvir.contentWindow!.focus();
      okvir.contentWindow!.print();
      document.title = stariNaslov;
      setTimeout(() => okvir.remove(), 60000);
      resi();
    };
    document.body.appendChild(okvir);
  });
}

export function izaberiFajl(): Promise<string | null> {
  return new Promise((resi, odbij) => {
    const u = document.createElement('input');
    u.type = 'file';
    u.accept = '.json,application/json';
    u.onchange = () => (u.files?.[0] ? u.files[0].text().then(resi, odbij) : resi(null));
    u.oncancel = () => resi(null);
    u.click();
  });
}
