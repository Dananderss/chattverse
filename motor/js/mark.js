// Mjuka former på marken: böjda vägar och fria ytor. Punkterna är [x, z] från -0,5 till 0,5 av objektets storlek, så att
// flytt, vridning och storlek fungerar som för allt annat. Höga fria ytor går att krocka med, som en klippa eller ett runt hus.
import * as THREE from 'three';
import { avstand, inuti, mjuk, ytan } from './form.js';

const PER_TEXTUR = 2, STEG = 0.45;
const minne = new WeakMap();   // kurvan räknas ut en gång för varje version av objektet
const skala = o => { if (!minne.has(o)) { const p = o.punkter.map(([x, z]) => [x * o.storlek[0], z * o.storlek[2]]); minne.set(o, o.kantig ? p : mjuk(p, o.typ === 'flak', 12)); } return minne.get(o); };
const lokalt = (o, x, z) => { const v = THREE.MathUtils.degToRad(o.rot || 0), a = x - o.pos[0], b = z - o.pos[2]; return [a * Math.cos(v) - b * Math.sin(v), a * Math.sin(v) + b * Math.cos(v)]; };
// Ligger punkten i världen på den fria ytan?
// Vägens mittlinje i världen, och vilken del av den en punkt ligger på: gata, trottoar eller null. En smal väg är en gångväg.
export const mittlinje = o => { const v = THREE.MathUtils.degToRad(o.rot || 0); return skala(o).map(([x, z]) => [o.pos[0] + x * Math.cos(v) + z * Math.sin(v), o.pos[2] - x * Math.sin(v) + z * Math.cos(v)]); };
export function gatudel(o, x, z) {
  const b = (o.bredd ?? 6) / 2, t = o.trottoar ?? 0, [px, pz] = lokalt(o, x, z); if (Math.abs(px) > o.storlek[0] / 2 + b + t + 5 || Math.abs(pz) > o.storlek[2] / 2 + b + t + 5) return null;
  const p = skala(o); let a = Infinity; for (let i = 1; i < p.length; i++) a = Math.min(a, avstand([px, pz], p[i - 1], p[i]));
  return a > b + t ? null : a > b || b <= 1.75 ? 'trottoar' : 'gata';
}
export const paYtan = (o, x, z) => inuti(lokalt(o, x, z), skala(o));

// Kanten runt en väg: ena sidan fram och andra sidan tillbaka.
function sidor(p, bredd) {
  const v = [], h = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * bredd / 2, nz = (b[0] - a[0]) / l * bredd / 2;
    v.push([p[i][0] + nx, p[i][1] + nz]); h.push([p[i][0] - nx, p[i][1] - nz]);
  }
  return [v, h];
}
// Hålen till rum under jord och nedgångar, som fyra hörn i objektets koordinater.
function halI(varld, o, id, h, form) {
  return varld.hal.filter(l => l.utom !== id && l.y1 > o.pos[1] + 0.001 && l.y0 < o.pos[1] + h - 0.001).map(l => {
    const v = THREE.MathUtils.degToRad(l.rot || 0);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => lokalt(o, l.x + a * l.hx * Math.cos(v) + b * l.hz * Math.sin(v), l.z - a * l.hx * Math.sin(v) + b * l.hz * Math.cos(v)));
  }).filter(q => q.every(p => inuti(p, form)));
}

// En platta med formen p, från höjden y0 till y1. band är vägens två sidor, som ger jämnare trianglar.
function platta(varld, g, material, p, y0, y1, hal, band = null) {
  const pos = [], uv = [], ix = [], punkt = (x, y, z, u, v) => { pos.push(x, y, z); uv.push(u / PER_TEXTUR, v / PER_TEXTUR); return pos.length / 3 - 1; };
  if (band && !hal.length) {
    const [v, h] = band; for (let i = 0; i < v.length; i++) { punkt(v[i][0], y1, v[i][1], v[i][0], -v[i][1]); punkt(h[i][0], y1, h[i][1], h[i][0], -h[i][1]); if (i) { const n = i * 2; ix.push(n - 2, n, n - 1, n, n + 1, n - 1); } }
  } else {
    const v2 = q => q.map(([x, z]) => new THREE.Vector2(x, z)), ut = v2(p), inne = hal.map(v2);
    if (THREE.ShapeUtils.isClockWise(ut)) ut.reverse(); for (const q of inne) if (!THREE.ShapeUtils.isClockWise(q)) q.reverse();
    for (const q of [...ut, ...inne.flat()]) punkt(q.x, y1, q.y, q.x, -q.y);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(ut, inne)) ix.push(a, c, b);
  }
  const kant = (q, utat) => { const s = Math.sign(ytan(q)) * utat; let l = 0; for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], m = l + Math.hypot(b[0] - a[0], b[1] - a[1]), n = punkt(a[0], y0, a[1], l, y0); punkt(b[0], y0, b[1], m, y0); punkt(a[0], y1, a[1], l, y1); punkt(b[0], y1, b[1], m, y1); l = m;
    ix.push(...(s > 0 ? [n, n + 2, n + 1, n + 1, n + 2, n + 3] : [n, n + 1, n + 2, n + 1, n + 3, n + 2]));
  } };
  kant(p, 1); for (const q of hal) kant(q, -1);
  let geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(ix);
  geo = geo.toNonIndexed(); geo.computeVertexNormals();   // skarpa kanter
  const m = new THREE.Mesh(geo, material); m.receiveShadow = true; m.castShadow = y1 - y0 > 0.2; g.add(m); return m;
}
// Golvet man står på. inom avgör om en punkt är på ytan.
function golv(varld, g, o, id, y1, marginal, inom) {
  const [b, , d] = o.storlek, hx = b / 2 + marginal, hz = d / 2 + marginal, r = g.rotation.y;
  varld.hinder.push({ id, x: 0, z: 0, hx, hz, y0: g.position.y, y1: g.position.y + y1, gx: g.position.x, gz: g.position.z, cos: Math.cos(r), sin: Math.sin(r), r2: (Math.hypot(hx, hz) + 1) ** 2, inom });
}

export const TYPER_MARK = {
  vag:  { namn: 'Böjd väg', storlek: [30, 0.08, 14], farg: '#5f6166', mer: { textur: 'asfalt', bredd: 6, trottoar: 2, punkter: [[-0.5, 0.5], [-0.2, 0.3], [0.15, -0.3], [0.5, -0.5]] } },
  flak: { namn: 'Fri yta', storlek: [18, 0.1, 14], farg: '#7d9468', mer: { textur: 'gras', punkter: [[-0.5, 0], [-0.3, -0.42], [0.12, -0.5], [0.46, -0.25], [0.5, 0.2], [0.15, 0.5], [-0.32, 0.4]] } },
};
export const BYGG_MARK = {
  vag(g, o, id) {
    const h = o.storlek[1], b = o.bredd ?? 6, t = o.trottoar ?? 0, p = skala(o), langs = q => { let a = Infinity; for (let i = 1; i < p.length; i++) a = Math.min(a, avstand(q, p[i - 1], p[i])); return a; };
    const lagg = (bredd, hojd, material) => {
      const [v, s] = sidor(p, bredd), kant = [...v, ...[...s].reverse()], hal = halI(this, o, id, hojd, kant);
      platta(this, g, material, kant, 0, hojd, hal, [v, s]);
      golv(this, g, o, id, hojd, bredd / 2, (x, z) => langs([x, z]) < bredd / 2 && !hal.some(q => inuti([x, z], q)));
    };
    if (t > 0) lagg(b + 2 * t, h / 2, this.mat(o.trottoarfarg || '#a9a9a9', o.trottoartextur || 'gatsten'));
    lagg(b, h, this.matAv(o));
  },
  flak(g, o, id) {
    const h = o.storlek[1], p = skala(o), hal = halI(this, o, id, h, p);
    platta(this, g, this.matAv(o), p, 0, h, hal);
    golv(this, g, o, id, h, 1, (x, z) => inuti([x, z], p) && !hal.some(q => inuti([x, z], q)));
    if (h > STEG) for (let i = 0; i < p.length; i++) {   // en vägg längs varje kant
      const a = p[i], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.01) continue;
      const m = new THREE.Vector3((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2).applyAxisAngle(new THREE.Vector3(0, 1, 0), g.rotation.y).add(g.position), r = g.rotation.y - Math.atan2(c[1] - a[1], c[0] - a[0]);
      this.hinder.push({ id, x: 0, z: 0, hx: l / 2, hz: 0.1, y0: g.position.y, y1: g.position.y + h - 0.01, gx: m.x, gz: m.z, cos: Math.cos(r), sin: Math.sin(r), r2: (l / 2 + 1.5) ** 2 });
    }
  },
};
