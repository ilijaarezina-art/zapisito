import type { LokalniPodsetnik } from './storage';

export function sadrzajObavestenja(b: LokalniPodsetnik): { naslov: string; tekst: string } {
  const stavke = (b.stavke || []).filter(s => !s.kupljeno && (s.opis || '').trim()).map(s => s.opis.trim());
  const naslov = (b.naslov || stavke.shift() || b.opis_zadatka || 'Podsetnik').slice(0, 120);
  const jos = [b.tip_zabelezke === 'zakazano' ? b.lokacija : '', ...stavke.slice(0, 4)].filter(Boolean);
  return { naslov, tekst: jos.join('\n') || (b.opis_zadatka !== naslov ? b.opis_zadatka || '' : '') };
}
