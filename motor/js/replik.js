// Dialogernas textformat och de humör som styr röst och pratbubbla.
//
//   titel: En titel
//   roll Kim: figur-1
//
//   Kim: En vanlig replik
//   Kim (arg): En arg replik
//
export const HUMOR = {
  lugn:   { namn: 'Lugn',    form: 'vag',    langd: 46, hojd: 2,  takt: 1.5, ton: 1,    styrka: 1 },
  glad:   { namn: 'Glad',    form: 'vag',    langd: 26, hojd: 5,  takt: 4,   ton: 1.2,  styrka: 1.1 },
  skratt: { namn: 'Skratt',  form: 'bubbla', langd: 24, hojd: 9,  takt: 5,   ton: 1.5,  styrka: 1.1 },
  arg:    { namn: 'Arg',     form: 'tagg',   langd: 20, hojd: 9,  takt: 6,   ton: 0.85, styrka: 1.5 },
  ropar:  { namn: 'Ropar',   form: 'tagg',   langd: 34, hojd: 17, takt: 8,   ton: 1.35, styrka: 2 },
  ledsen: { namn: 'Ledsen',  form: 'vag',    langd: 80, hojd: 6,  takt: 0.8, ton: 0.75, styrka: 0.7 },
  stel:   { namn: 'Stel',    form: 'kant',   langd: 30, hojd: 5,  takt: 1.2, ton: 0.95, styrka: 1 },
  viskar: { namn: 'Viskar',  form: 'rak',    langd: 30, hojd: 0,  takt: 1,   ton: 1.1,  styrka: 0.35 },
};

export function tolka(text) {
  const d = { huvud: [], titel: '', roller: {}, repliker: [] };
  let iHuvudet = true;
  for (const rad of text.replace(/^\ufeff/, '').split(/\r?\n/)) {
    if (!rad.trim()) { if (d.huvud.length || d.titel || Object.keys(d.roller).length) iHuvudet = false; continue; }
    const h = iHuvudet && rad.match(/^([^:]+):\s*(.*)$/);
    if (h) {
      const k = h[1].trim(), roll = k.match(/^roll\s+(.+)$/i);
      if (roll) { d.roller[roll[1]] = h[2].trim(); continue; }
      if (/^titel$/i.test(k)) { d.titel = h[2].trim(); continue; }
      if (/^[a-zåäö]+$/.test(k)) { d.huvud.push([k, h[2].trim()]); continue; }
    }
    iHuvudet = false;
    const r = rad.match(/^([^:(]{1,60}?)\s*(?:\(([^)]*)\))?:\s*(.*)$/);
    if (r) d.repliker.push({ vem: r[1].trim(), humor: HUMOR[r[2]?.trim().toLowerCase()] ? r[2].trim().toLowerCase() : 'lugn', text: r[3].trim() });
    else if (d.repliker.length) d.repliker.at(-1).text += ' ' + rad.trim();
  }
  return d;
}

export function skriv(d) {
  const enrad = t => t.replace(/\s+/g, ' ').trim();
  return [`titel: ${enrad(d.titel)}`, ...d.huvud.map(([k, v]) => `${k}: ${v}`),
    ...Object.entries(d.roller).map(([vem, id]) => `roll ${vem}: ${id}`), '',
    ...d.repliker.map(r => `${r.vem}${r.humor === 'lugn' ? '' : ` (${r.humor})`}: ${enrad(r.text)}`), ''].join('\n');
}

// Bubblans kontur: en rundad rektangel där kanten buktar utåt i en form som följer rösten.
export function kontur(b, h, humor, tid, prat) {
  const f = HUMOR[humor] || HUMOR.lugn, r = Math.min(18, h / 2), rak = [b - 2 * r, h - 2 * r], hor = Math.PI * r / 2;
  const omkrets = 2 * (rak[0] + rak[1]) + 4 * hor;
  const antal = Math.max(4, Math.round(omkrets / f.langd)), steg = { tagg: antal * 2, kant: antal * 8, rak: 60 }[f.form] || antal * 10;
  const hojd = f.hojd * (prat ? 1 : 0.55), fas = prat ? tid * f.takt : 0;
  let ut = '';
  for (let i = 0; i < steg; i++) {
    let s = i / steg * omkrets, x, y, nx, ny;
    const horn = (cx, cy, v0) => { const v = v0 + s / r; nx = Math.cos(v); ny = Math.sin(v); x = cx + nx * r; y = cy + ny * r; };
    if (s < rak[0]) [x, y, nx, ny] = [r + s, 0, 0, -1];
    else if ((s -= rak[0]) < hor) horn(b - r, r, -Math.PI / 2);
    else if ((s -= hor) < rak[1]) [x, y, nx, ny] = [b, r + s, 1, 0];
    else if ((s -= rak[1]) < hor) horn(b - r, h - r, 0);
    else if ((s -= hor) < rak[0]) [x, y, nx, ny] = [b - r - s, h, 0, 1];
    else if ((s -= rak[0]) < hor) horn(r, h - r, Math.PI / 2);
    else if ((s -= hor) < rak[1]) [x, y, nx, ny] = [0, h - r - s, -1, 0];
    else { s -= rak[1]; horn(r, r, Math.PI); }
    const v = i / steg * antal * Math.PI * 2;
    // Taggarna står still och växer olika mycket. Övriga former vandrar lugnt runt kanten.
    const u = f.form === 'tagg' ? (i % 2 ? 0.65 + 0.35 * Math.sin(fas + i * 2.4) : 0)
      : f.form === 'bubbla' ? Math.abs(Math.sin(v / 2 + fas * 0.3)) : f.form === 'kant' ? (Math.sin(v + 0.01) > 0 ? 1 : 0)
      : f.form === 'rak' ? 0 : (Math.sin(v + fas) + 1) / 2;
    ut += `${i ? 'L' : 'M'}${(x + nx * u * hojd).toFixed(1)} ${(y + ny * u * hojd).toFixed(1)}`;
  }
  return ut + 'Z';
}
