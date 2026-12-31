// Rum under marken. Ett rum är en sluten låda, och en nedgång är en trappa genom mark eller golv.
// Där en öppen sida möter ett annat rum, en nedgång eller ett hus görs ett hål i båda väggarna. Hålen räknas ut här
// och skärs ur av lada() och hindra() i varld.js. Det som möts måste stå i rät vinkel mot varandra.
import * as THREE from 'three';
import { byggLucka, stopp } from './hiss.js';

export const SIDOR = { fram: 'Fram', bak: 'Bak', vanster: 'Vänster', hoger: 'Höger' };
export const SKARS = new Set(['yta', 'vag', 'flak', 'hus', 'rum', 'nedgang']);   // det som får hål
const VAGG = 0.3, GOLV = 0.1, TAK = 0.25, SCHAKT = 0.15, GLAPP = 0.32, MINST = 0.6;
const grad = THREE.MathUtils.degToRad, varv = v => ((Math.round(v) % 4) + 4) % 4;

// Fritt utrymme inne i objektet, i dess egna koordinater: [halv bredd, halvt djup, golv, tak].
function inne(o) {
  const [b, h, d] = o.storlek;
  return o.typ === 'nedgang' ? [b / 2 - SCHAKT, d / 2, -h, -0.2] : [b / 2 - VAGG, d / 2 - VAGG, GOLV, h - (o.typ === 'rum' ? TAK : 0)];
}
// En låda i världen, sedd från objektet o: { x, z, hx, hz, y0, y1 }, eller null om vinkeln mellan dem inte är rät.
function sedd(o, l) {
  const steg = ((l.rot || 0) - (o.rot || 0)) / 90, n = varv(steg); if (Math.abs(steg - Math.round(steg)) > 0.02) return null;
  const v = grad(o.rot || 0), dx = l.x - o.pos[0], dz = l.z - o.pos[2];
  return { x: dx * Math.cos(v) - dz * Math.sin(v), z: dx * Math.sin(v) + dz * Math.cos(v), hx: n % 2 ? l.hz : l.hx, hz: n % 2 ? l.hx : l.hz, y0: l.y0 - o.pos[1], y1: l.y1 - o.pos[1] };
}
// Tvärtom: en låda i objektets koordinater blir en låda i världen.
function ut(o, x0, x1, y0, y1, z0, z1) {
  const v = grad(o.rot || 0), x = (x0 + x1) / 2, z = (z0 + z1) / 2;
  return { x: o.pos[0] + x * Math.cos(v) + z * Math.sin(v), z: o.pos[2] - x * Math.sin(v) + z * Math.cos(v), hx: (x1 - x0) / 2, hz: (z1 - z0) / 2, y0: o.pos[1] + y0, y1: o.pos[1] + y1, rot: o.rot || 0 };
}

// Alla hål i världen: [{ utom, x, z, hx, hz, y0, y1, rot }]. Objektet i utom får inget hål.
export function halen(objekt) {
  const alla = Object.entries(objekt).filter(([, o]) => ['rum', 'nedgang', 'hus'].includes(o.typ)), svar = [];
  // En hiss går genom alla golv och tak i sin höjd. Våningarna följer med, så att den byggs om när de ändras.
  for (const [id, o] of Object.entries(objekt)) if (o.typ === 'hiss') { const [b, h, d] = o.storlek; svar.push({ utom: id, ...ut(o, -b / 2, b / 2, 0.02, h + 0.35, -d / 2, d / 2), ...(o.osynlig && { y0: 1e5, y1: 1e5 }), stopp: stopp(objekt, o) }); }   // den osynliga åker igenom allt utan hål
  for (const [id, o] of alla) {
    if (o.typ === 'hus') continue;
    const [b, h, d] = o.storlek, [ix, iz, i0, i1] = inne(o);
    if (o.typ === 'nedgang') svar.push({ utom: id, ...ut(o, -b / 2, b / 2, -h, 0.35, -d / 2, d / 2) });
    for (const sida of o.typ === 'nedgang' ? ['bak'] : Object.keys(SIDOR).filter(s => o.sidor?.[s])) {
      const langs = sida === 'fram' || sida === 'bak', tecken = sida === 'fram' || sida === 'hoger' ? 1 : -1, kant = (langs ? d : b) / 2;
      for (const [annat, a] of alla) {
        if (annat === id) continue;
        const [ax, az, a0, a1] = inne(a), l = sedd(o, { x: a.pos[0], z: a.pos[2], hx: ax, hz: az, y0: a.pos[1] + a0, y1: a.pos[1] + a1, rot: a.rot }); if (!l) continue;
        const [mitt, halv, mot, djup] = langs ? [l.x, l.hx, l.z * tecken, l.hz] : [l.z, l.hz, l.x * tecken, l.hx];
        if (mot - djup > kant + VAGG + GLAPP || mot + djup < kant + 0.1) continue;   // för långt bort, eller inte utanför sidan
        const u0 = Math.max(-(langs ? ix : iz), mitt - halv), u1 = Math.min(langs ? ix : iz, mitt + halv), y0 = Math.max(i0, l.y0), y1 = Math.min(o.typ === 'nedgang' ? Math.min(i1, i0 + 2.6) : i1, l.y1);
        if (u1 - u0 < MINST || y1 - y0 < 1.8) continue;   // för smalt eller lågt för att gå igenom
        const [f0, f1] = [kant - VAGG - 0.02, Math.max(kant, mot - djup) + 0.02].map(x => x * tecken).sort((x, y) => x - y);
        svar.push({ ...(langs ? ut(o, u0, u1, y0, y1, f0, f1) : ut(o, f0, f1, y0, y1, u0, u1)) });
      }
    }
  }
  return svar;
}
const nara = (o, l) => Math.hypot(o.pos[0] - l.x, o.pos[2] - l.z) < Math.hypot(o.storlek[0], o.storlek[2]) / 2 + Math.hypot(l.hx, l.hz) + 0.5;
// Det som måste byggas om när hålen har ändrats.
export function berorda(objekt, fore, efter) {
  const f = new Set(fore.map(x => JSON.stringify(x))), e = new Set(efter.map(x => JSON.stringify(x)));
  const nya = [...fore.filter(x => !e.has(JSON.stringify(x))), ...efter.filter(x => !f.has(JSON.stringify(x)))];
  return nya.length ? Object.keys(objekt).filter(id => (SKARS.has(objekt[id].typ) || objekt[id].typ === 'hiss') && nya.some(l => (l.utom !== id || l.stopp) && nara(objekt[id], l))) : [];
}

// Skär hålen ur en låda med mitten i x och z och botten i y. Ger tillbaka bitarna som blir kvar: [[b, h, d], [x, y, z]].
export function skar(o, id, hal, [b, h, d], [x, y, z]) {
  let bitar = [[x - b / 2, x + b / 2, y, y + h, z - d / 2, z + d / 2]];
  for (const l of hal) {
    if (l.utom === id || !nara(o, l)) continue;
    // Står det snett blir hålet en ram i närmaste räta vinkel.
    const s = sedd(o, l) ?? sedd({ ...o, rot: 0 }, { ...l, rot: 0 }), H = [s.x - s.hx, s.x + s.hx, s.y0, s.y1, s.z - s.hz, s.z + s.hz];
    bitar = bitar.flatMap(k => {
      if ([0, 2, 4].some(i => k[i] >= H[i + 1] - 1e-6 || k[i + 1] <= H[i] + 1e-6)) return [k];
      const ut = [], rest = [...k];
      for (const i of [0, 4, 2]) {
        if (rest[i] < H[i] - 1e-6) { const n = [...rest]; n[i + 1] = H[i]; ut.push(n); rest[i] = H[i]; }
        if (rest[i + 1] > H[i + 1] + 1e-6) { const n = [...rest]; n[i] = H[i + 1]; ut.push(n); rest[i + 1] = H[i + 1]; }
      }
      return ut;
    });
  }
  return bitar.map(([x0, x1, y0, y1, z0, z1]) => [[x1 - x0, y1 - y0, z1 - z0], [(x0 + x1) / 2, y0, (z0 + z1) / 2]]);
}

// Är punkten inne i rummet eller huset? Lite marginal nedåt, så att den som står på golvet räknas.
export function iRummet(o, p) {
  const v = grad(o.rot || 0), dx = p.x - o.pos[0], dz = p.z - o.pos[2], [b, h, d] = o.storlek;
  return Math.abs(dx * Math.cos(v) - dz * Math.sin(v)) < b / 2 && Math.abs(dx * Math.sin(v) + dz * Math.cos(v)) < d / 2 && p.y > o.pos[1] - 0.5 && p.y < o.pos[1] + h;
}
// Hur mycket under jord ögonen är, från 0 till 1.
export const underJord = y => 1 - THREE.MathUtils.smoothstep(y, -1.2, 1);

// Konturen syns genom marken i byggläget, så att man hittar det som ligger där nere.
function kontur(g, [b, h, d], y) {
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b, h, d)), new THREE.LineBasicMaterial({ color: '#ffb300', depthTest: false, transparent: true, opacity: 0.55 }));
  l.position.y = y + h / 2; l.name = 'byggmarke'; l.userData.egen = true; l.raycast = () => {}; l.visible = document.body.classList.contains('bygger'); g.add(l);
}
export const BYGG_UNDER = {
  rum(g, o, id) {
    const [b, h, d] = o.storlek, t = VAGG, m = this.matAv(o);
    this.lada(g, id, this.mat(o.golvfarg || '#6f6a62', o.golvtextur), [b, GOLV, d], [0, 0, 0]);
    this.lada(g, id, this.mat(o.takfarg || '#5c5a58'), [b, TAK, d], [0, h - TAK, 0]);
    const vh = h - TAK - GOLV;
    for (const s of [-1, 1]) {
      this.lada(g, id, m, [b, vh, t], [0, GOLV, s * (d - t) / 2]);
      this.lada(g, id, m, [t, vh, d - 2 * t], [s * (b - t) / 2, GOLV, 0]);
    }
    kontur(g, o.storlek, 0);
  },
  // Platsen är överkanten. Man går ner från framsidan, och utgången är längst bak i botten.
  nedgang(g, o, id) {
    const [b, h, d] = o.storlek, t = SCHAKT, m = this.matAv(o), n = Math.max(1, Math.ceil(h / 0.25)), langd = d - 2 * t, steg = langd / n;
    for (const s of [-1, 1]) this.lada(g, id, m, [t, h, d], [s * (b - t) / 2, -h, 0]);
    for (const s of [-1, 1]) this.lada(g, id, m, [b - 2 * t, h, t], [0, -h, s * (d - t) / 2]);
    this.skars = null;   // stegen ska vara hela
    const s = this.mat(o.stegfarg || '#77736b', o.stegtextur);
    this.lada(g, id, s, [b, 0.1, d], [0, -h - 0.1, 0]);
    for (let i = 0; i < n - 1; i++) this.lada(g, id, s, [b - 2 * t, h - h * (i + 1) / n, steg], [0, -h, d / 2 - t - steg * (i + 0.5)]);
    if (o.lucka) byggLucka.call(this, g, o, id);
    else if (!o.utanracke) {
      for (const x of [-1, 1]) this.lada(g, id, m, [t, 0.95, d], [x * (b - t) / 2, 0, 0]);
      this.lada(g, id, m, [b - 2 * t, 0.95, t], [0, 0, -(d - t) / 2]);
    }
    kontur(g, [b, h, d], -h);
  },
};
