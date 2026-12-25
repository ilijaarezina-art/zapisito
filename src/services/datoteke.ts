import { ispravanLogo, LOGO_SIRINA, LOGO_VISINA, LOS_LOGO } from './firma';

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

/** Logo se smanjuje na veličinu koja je dovoljna za štampu. Vraća sliku upisanu u tekst, ili null ako je izbor otkazan. */
export function izaberiLogo(): Promise<string | null> {
  return new Promise((resi, odbij) => {
    const u = document.createElement('input');
    u.type = 'file';
    u.accept = 'image/*';
    u.oncancel = () => resi(null);
    u.onchange = () => {
      if (!u.files?.[0]) return resi(null);
      const url = URL.createObjectURL(u.files[0]);
      const slika = document.createElement('img');
      slika.onerror = () => { URL.revokeObjectURL(url); odbij(new Error(LOS_LOGO)); };
      slika.onload = () => {
        URL.revokeObjectURL(url);
        // Crtež bez upisane veličine (SVG) se razvlači na najveću dozvoljenu
        const w = slika.naturalWidth || LOGO_SIRINA, h = slika.naturalHeight || LOGO_VISINA;
        const x = Math.min(1, LOGO_SIRINA / w, LOGO_VISINA / h);
        const p = document.createElement('canvas');
        p.width = Math.max(1, Math.round(w * x));
        p.height = Math.max(1, Math.round(h * x));
        const c = p.getContext('2d')!;
        c.drawImage(slika, 0, 0, p.width, p.height);
        let t = p.toDataURL('image/png');
        if (!ispravanLogo(t)) {
          // Fotografija je kao PNG prevelika, a JPG nema providnu pozadinu
          c.globalCompositeOperation = 'destination-over';
          c.fillStyle = '#fff';
          c.fillRect(0, 0, p.width, p.height);
          t = p.toDataURL('image/jpeg', 0.85);
        }
        if (ispravanLogo(t)) resi(t); else odbij(new Error(LOS_LOGO));
      };
      slika.src = url;
    };
    u.click();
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
