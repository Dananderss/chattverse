// Hissar och luckor. En hiss stannar av sig själv vid varje golv som finns framför dörren, och en lucka täcker en nedgång.
import * as THREE from 'three';
import { paYtan } from './mark.js';
import { skanna } from './skanning.js';

const KORG = 2.4, STOLPE = 0.08, GOLV = 0.08, LUCKA = 0.06, FART = 8;
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const lokalt = (o, p) => { const v = THREE.MathUtils.degToRad(o.rot || 0), x = p.x - o.pos[0], z = p.z - o.pos[2]; return [x * Math.cos(v) - z * Math.sin(v), x * Math.sin(v) + z * Math.cos(v)]; };

// Våningarna nerifrån och upp: [{ y, namn }], där y är höjden i världen.
export function stopp(objekt, o) {
  const v = THREE.MathUtils.degToRad(o.rot || 0), ut = o.storlek[2] / 2 + 0.8, p = { x: o.pos[0] + Math.sin(v) * ut, z: o.pos[2] + Math.cos(v) * ut }, golv = [];
  for (const a of Object.values(objekt)) {
    if (!['hus', 'rum', 'yta', 'flak'].includes(a.typ)) continue;
    const [x, z] = lokalt(a, p); if (Math.abs(x) > a.storlek[0] / 2 || Math.abs(z) > a.storlek[2] / 2 || (a.typ === 'flak' && !paYtan(a, p.x, p.z))) continue;
    if (a.typ === 'yta' || a.typ === 'flak') golv.push({ y: a.pos[1] + a.storlek[1], namn: a.namn }); else golv.push({ y: a.pos[1] + 0.1, namn: a.namn, rum: true });
    if (a.typ === 'hus') golv.push({ y: a.pos[1] + a.storlek[1] + 0.25, namn: `${a.namn}, taket` });
  }
  const svar = [];
  for (const g of golv.filter(g => g.y > o.pos[1] - 0.3 && g.y < o.pos[1] + o.storlek[1] + 0.35).sort((a, b) => a.y - b.y)) {
    const f = svar.at(-1);   // golv som ligger tätt är samma våning, till exempel gräset under ett hus
    if (f && g.y - f.y < 1) svar[svar.length - 1] = { y: g.y, namn: f.rum && !g.rum ? f.namn : g.namn, rum: f.rum || g.rum }; else svar.push(g);
  }
  if (o.osynlig) svar.splice(1, Infinity, { y: o.pos[1] + o.storlek[1], namn: 'Ovanför staden' });
  return svar.map(({ y, namn }) => ({ y: Math.round(y * 100) / 100, namn }));
}

export const BYGG_HISS = {
  hiss(g, o, id) {
    if (o.osynlig) return glashiss.call(this, g, o, id);
    const [b, h, d] = o.storlek, m = this.mat('#3b3e44'), glas = this.material.hamta(o.farg || '#9fb4c4', o.textur, { roughness: 0.85, alpha: 0.18, ...o }), t = 0.06, topp = h + KORG;
    const plan = stopp(this.objekt, o).map(s => s.y - o.pos[1]), dold = (fast, del, x) => { if (fast) Object.assign(this.hinder.at(-1), { del, ...x }); };
    for (const x of [-1, 1]) for (const z of [-1, 1]) this.lada(g, id, m, [STOLPE, topp, STOLPE], [x * (b - STOLPE) / 2, 0, z * (d - STOLPE) / 2]);
    for (const x of [-1, 1]) this.lada(g, id, glas, [t, topp, d - 2 * STOLPE], [x * (b - t) / 2, 0, 0]);
    this.lada(g, id, glas, [b - 2 * STOLPE, topp, t], [0, 0, -(d - t) / 2]);
    // Framsidan är glas mellan våningarna och en dörr på varje våning.
    let y = 0;
    for (const [i, p] of plan.entries()) {
      if (p - y > 0.05) this.lada(g, id, glas, [b - 2 * STOLPE, p - y, t], [0, y, (d - t) / 2]);
      const dorr = this.lada(g, id, glas, [b - 2 * STOLPE, KORG, t], [0, Math.max(0, p), (d - t) / 2]); dorr.name = `dorr${i}`; dold(true, 'dorr', { vaning: i });
      y = Math.max(0, p) + KORG;
    }
    if (topp - y > 0.05) this.lada(g, id, glas, [b - 2 * STOLPE, topp - y, t], [0, y, (d - t) / 2]);
    this.lada(g, id, m, [b, 0.1, d], [0, topp, 0]);
    const korg = new THREE.Group(); korg.name = 'korg'; g.add(korg);
    const golv = this.lada(g, id, m, [b - 0.2, GOLV, d - 0.16], [0, 0, 0]); dold(true, 'korg'); korg.add(golv);
    korg.add(this.lada(g, id, m, [b - 0.2, 0.05, d - 0.2], [0, KORG - 0.12, 0], false));
    const ljus = new THREE.Mesh(new THREE.BoxGeometry(b * 0.5, 0.03, d * 0.3), new THREE.MeshBasicMaterial({ color: o.ljusfarg || '#fff1d6' })); ljus.position.y = KORG - 0.14; ljus.userData.egen = true; korg.add(ljus);
    g.userData.hiss = { korg, plan, y: 0 };
  },
};
// Den osynliga hissen är bara en korg av glas. Väggarna följer med korgen, och inget syns förrän man är nära.
function glashiss(g, o, id) {
  const [b, , d] = o.storlek, genomskinlig = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, transparent: true, depthWrite: false }), glas = genomskinlig(o.farg || '#9fb4c4', 0.05), list = genomskinlig('#dff4ff', 0.35), t = 0.05;
  const korg = new THREE.Group(); korg.name = 'korg'; g.add(korg);
  const del = (matt, plats, namn) => { const m = this.lada(g, id, glas, matt, plats); m.castShadow = false; this.hinder.at(-1).del = namn; korg.add(m); return m; };
  del([b, GOLV, d], [0, 0, 0], 'korg'); for (const s of [-1, 1]) del([t, KORG, d], [s * (b - t) / 2, 0, 0], 'vagg');
  del([b, KORG, t], [0, 0, -(d - t) / 2], 'vagg'); del([b, KORG, t], [0, 0, (d - t) / 2], 'fram').name = 'fram';
  for (const y of [0, KORG]) for (const s of [-1, 1]) for (const m of [this.lada(g, id, list, [b, 0.025, 0.025], [0, y, s * d / 2], false), this.lada(g, id, list, [0.025, 0.025, d], [s * b / 2, y, 0], false)]) { m.castShadow = false; korg.add(m); }
  korg.traverse(m => { if (m.isMesh) m.userData.egen = true; });
  g.userData.hiss = { korg, plan: stopp(this.objekt, o).map(s => s.y - o.pos[1]), y: 0 };
}
// Läggs till av nedgången när den har en lucka.
export function byggLucka(g, o, id) {
  const [b, , d] = o.storlek, m = this.lada(g, id, this.mat(o.luckfarg || o.farg || '#8f8a80', o.lucktextur), [b, LUCKA, d], [0, 0, 0]); m.name = 'lucka'; this.hinder.at(-1).del = 'lucka';
}

export class Hissar {
  constructor(varld, spelare) { Object.assign(this, { varld, spelare, lage: new Map(), nara: null, tips: '', vidStang: () => {} }); }

  uppdatera(dt, igang) {
    this.nara = null; this.tips = ''; this.spelare.iHiss = null; const s = this.spelare, p = s.pos, gar = igang && !s.flyger;
    for (const [id, g] of this.varld.grupper) {
      const o = this.varld.objekt[id];
      if (o.typ === 'hiss') this.hiss(dt, id, g, o, p, gar); else if (o.typ === 'nedgang' && o.lucka) this.lucka(dt, id, g, o, p, gar);
    }
  }
  hiss(dt, id, g, o, p, gar) {
    const { korg, plan } = g.userData.hiss; if (!plan.length) return;
    let l = this.lage.get(id); if (!l) this.lage.set(id, l = { y: plan[0], mal: 0 });
    l.mal = Math.min(l.mal, plan.length - 1);
    const [x, z] = lokalt(o, p), [b, , d] = o.storlek, y0 = l.y, inne = Math.abs(x) < b / 2 && Math.abs(z) < d / 2 && Math.abs(p.y - (o.pos[1] + y0 + GOLV)) < 0.7;
    const kvar = plan[l.mal] - l.y;
    if (Math.abs(kvar) > 0.002) l.y += Math.sign(kvar) * Math.min(Math.abs(kvar), dt * Math.min(FART, Math.abs(kvar) * 1.6 + 0.4)); else l.y = plan[l.mal];
    if (inne && gar && l.y !== y0) { p.y = o.pos[1] + l.y + GOLV; this.spelare.fart = 0; this.spelare.pa = true; }
    const framme = l.y === plan[l.mal]; g.userData.hiss.y = l.y; korg.position.y = l.y;
    if (o.osynlig) return this.glas(id, g, o, l, p, inne, framme, gar);
    for (const h of this.varld.hinder) if (h.id === id && h.del) {
      if (h.del === 'korg') { h.y0 = o.pos[1] + l.y; h.y1 = h.y0 + GOLV; }
      else { h.hojd ??= [h.y0, h.y1]; const oppen = framme && h.vaning === l.mal; [h.y0, h.y1] = oppen ? [-1e4, -1e4] : h.hojd; g.getObjectByName(`dorr${h.vaning}`).visible = !oppen; }
    }
    if (!gar) return;
    if (inne) { if (framme && plan.length > 1) { this.nara = { id, inne }; this.tips = 'E: välj våning'; } return; }
    const i = plan.findIndex(q => Math.abs(p.y - o.pos[1] - q) < 1);
    if (i >= 0 && !(framme && i === l.mal) && Math.abs(x) < b / 2 + 0.6 && z > 0 && z < d / 2 + 2) { this.nara = { id, vaning: i }; this.tips = l.mal === i ? 'Hissen kommer' : 'E: kalla på hissen'; }
  }
  glas(id, g, o, l, p, inne, framme, gar) {
    const { korg, plan } = g.userData.hiss, oppen = framme && l.mal === 0, nere = Math.abs(p.y - o.pos[1] - plan[0]) < 1, vid = Math.hypot(p.x - o.pos[0], p.z - o.pos[2]);
    for (const h of this.varld.hinder) if (h.id === id && h.del) { h.y0 = o.pos[1] + l.y; h.y1 = h.y0 + (h.del === 'korg' ? GOLV : KORG); if (h.del === 'fram' && oppen) h.y0 = h.y1 = -1e4; }
    korg.getObjectByName('fram').visible = !oppen; korg.visible = inne || this.spelare.flyger || (vid < 5 && Math.abs(p.y - o.pos[1] - l.y) < 3);
    if (inne && gar && !oppen) this.spelare.iHiss = id;   // på väg genom tak och mark
    if (!gar || plan.length < 2) return;
    if (inne) { if (framme) { this.nara = { id, byt: l.mal ? 0 : 1 }; this.tips = l.mal ? 'E: åk ner' : 'E: åk upp'; } }
    else if (nere && !oppen && vid < 3) { this.nara = { id, vaning: 0 }; this.tips = l.mal ? 'E: kalla på hissen' : 'Hissen kommer'; }
  }
  // Öppnas med E, och av sig själv för den som kommer nerifrån. Stängs när man har gått därifrån.
  lucka(dt, id, g, o, p, gar) {
    let l = this.lage.get(id); if (!l) this.lage.set(id, l = { oppen: false, k: 0 });
    const [x, z] = lokalt(o, p), [b, h, d] = o.storlek, over = p.y - o.pos[1], ute = Math.max(Math.abs(x) - b / 2, Math.abs(z) - d / 2);
    if (gar && ute < 0.3 && over < -0.4 && over > -h - 1) l.oppen = true; else if (ute > 3) l.oppen = false;
    l.k = THREE.MathUtils.clamp(l.k + (l.oppen ? 1 : -1) * dt * 1.6, 0, 1);
    const m = g.getObjectByName('lucka'); m.position.set(b * l.k, LUCKA / 2 + 0.005, 0);
    const v = this.varld.hinder.find(q => q.id === id && q.del === 'lucka'); v.hojd ??= [v.y0, v.y1]; [v.y0, v.y1] = l.k > 0.5 ? [-1e4, -1e4] : v.hojd;
    if (gar && !l.oppen && ute < 1.5 && Math.abs(over) < 1.5) { this.nara = { id, lucka: true }; if (!o.hemlig) this.tips = document.getElementById('skanning') ? '' : o.skanning ? 'E: låt luckan läsa dina ögon' : 'E: öppna luckan'; }
  }
  // Ger true om knappen E användes här.
  tryck() {
    const n = this.nara; if (!n) return false; const l = this.lage.get(n.id), oga = this.varld.objekt[n.id].skanning ? f => skanna(this.spelare, f) : f => f();
    if (n.lucka) oga(() => { l.oppen = true; }); else if (n.byt != null) oga(() => { l.mal = n.byt; }); else if (n.inne) this.valj(n.id); else l.mal = n.vaning;
    return true;
  }
  valj(id) {
    const o = this.varld.objekt[id], l = this.lage.get(id), alla = stopp(this.varld.objekt, o);
    if (document.querySelector('dialog[open]')) return;
    document.exitPointerLock?.(); this.spelare.tangent.clear();
    const d = el('dialog', { className: 'hissval', ariaLabel: 'Välj våning' }, el('b', { textContent: 'Vart ska du?' }), ...alla.map((s, i) => el('button', { type: 'button', textContent: `${i + 1}. ${s.namn}`, disabled: i === l.mal, onclick: () => { l.mal = i; d.close(); } })).reverse());
    d.onkeydown = e => { const i = +e.key - 1; if (i >= 0 && i < alla.length) { l.mal = i; d.close(); } if (e.code === 'KeyE') d.close(); };
    d.onclose = () => { d.remove(); this.vidStang(); }; document.body.append(d); d.showModal();
  }
}
