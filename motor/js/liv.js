// Figurer som lever: går längs gator, strosar i ett område, sitter och funderar, och låter medan de gör det.
// Beteendet ligger i objektets fält liv, och i byggläget står alla på sin plats. Är någon mer inne bestämmer Dans dator var
// figurerna går, så att alla ser dem på samma ställe, se gast.js.
// Ljuden spelas från privat/ljud/<modell eller läte>/ om det finns filer där. Annars är de påhittade här, som pratljuden.
import * as THREE from 'three';
import { mittlinje, paYtan } from './mark.js';
import { kategori } from './kategori.js';

export const GOR = ['Går längs gator', 'Går i ett område', 'Sitter', 'Följer någon'];
export const LJUD = ['Hmm', 'Sjunger och hummar', 'Grymtar', 'Pratljud'];
const RUTA = 0.5, KROPP = 0.38, HINK = 8, TAK = 40000, VATTEN = /\b(hav|havet|vatten|vattnet|sjö|sjön|damm|dammen)\b/i;
const grad = THREE.MathUtils.degToRad, slump = (a, b) => a + Math.random() * (b - a), runt = v => Math.atan2(Math.sin(v), Math.cos(v));
export const levande = (o, id) => o.typ === 'figur' || (o.typ === 'modell' && /^(figurer|karaktärer|djur)$/i.test(kategori(o, id)));

const lokalt = (o, x, z) => { const v = grad(o.rot || 0), a = x - o.pos[0], b = z - o.pos[2]; return [a * Math.cos(v) - b * Math.sin(v), a * Math.sin(v) + b * Math.cos(v)]; };
const varlden = (o, x, z) => { const v = grad(o.rot || 0); return [o.pos[0] + x * Math.cos(v) + z * Math.sin(v), o.pos[2] - x * Math.sin(v) + z * Math.cos(v)]; };
const arHus = (o, id) => o.typ === 'hus' || (o.typ === 'modell' && kategori(o, id) === 'Hus');
// Det som går att välja som område: hus, rum och mark som inte är gata.
export const omraden = varld => Object.entries(varld.objekt).filter(([id, o]) => o.typ === 'rum' || arHus(o, id) || (['yta', 'flak'].includes(o.typ) && kategori(o, id) !== 'Gator'))
  .map(([id, o]) => [id, o.namn]).sort((a, b) => a[1].localeCompare(b[1], 'sv'));
const arSits = o => o.typ === 'bank' || (o.typ === 'block' && o.form === 'Stol') || (o.typ === 'modell' && /stol|bank|soff/.test(o.modell) && !/talarstol|lp-bank/.test(o.modell));
export const andraLevande = (varld, jag) => Object.entries(varld.objekt).filter(([id, o]) => id !== jag && levande(o, id)).map(([id, o]) => [id, o.namn]);
// Det figuren kan ha som utflyktsmål: allt i en kategori, eller ett enda objekt av de som har en skylt.
export const besoksmal = varld => [...new Set(Object.entries(varld.objekt).filter(([id, o]) => !levande(o, id)).map(([id, o]) => kategori(o, id)))].sort((a, b) => a.localeCompare(b, 'sv')).map(k => [`kategori:${k}`, `Allt i ${k}`])
  .concat(Object.entries(varld.objekt).filter(([id, o]) => o.skylt || kategori(o, id) === 'Skulpturer').map(([id, o]) => [id, o.namn]).sort((a, b) => a[1].localeCompare(b[1], 'sv')));
export const sitsar = varld => Object.entries(varld.objekt).filter(([, o]) => arSits(o)).map(([id, o]) => [id, o.namn]);

// Ben och armar svänger runt sina fästen. v är benens vinkel.
export function sving(f, v) {
  const m = f.userData.leder;   // modeller från Blender har egna leder
  if (m) for (const [namn, w] of [['ben-v', v], ['ben-h', -v], ['arm-v', -v * 0.8], ['arm-h', v * 0.8]]) if (m[namn]) m[namn].rotation.x = w;
  for (const x of f.children) {
    const l = x.userData.led; if (!l) continue;
    const w = v * l.hall, a = l.y - l.langd / 2; x.rotation.x = w; x.position.set(x.position.x, l.y - Math.cos(w) * (l.y - a), -Math.sin(w) * (l.y - a));
  }
}
function vridHuvud(f, v, lut = 0) {
  const l = f.userData.leder?.huvud; if (l) { l.rotation.order = 'YXZ'; l.rotation.set(lut ?? 0, v, 0); }
  const topp = f.getObjectByName('huvud'); if (!topp) return; topp.rotation.y = v; if (lut !== null) topp.rotation.x = lut;
  for (const x of f.children) if (x.userData.huvud) { const z = x.userData.z0 ??= x.position.z; x.rotation.y = v; x.position.x = Math.sin(v) * z; x.position.z = Math.cos(v) * z; }
}

// ---------------------------------------------------------------- var man kan gå
// Marken i rutor på en halv meter. En ruta räknas ut först när någon frågar efter den.
class Marken {
  constructor(varld) { this.varld = varld; this.nr = -1; }
  fraga() {
    if (this.nr === this.varld.byggnr) return; this.nr = this.varld.byggnr;
    this.rutor = new Map(); this.hinkar = new Map(); this.gatbitar = new Map(); const o = this.varld.objekt;
    const lagg = (hinkar, x0, x1, z0, z1, d) => { for (let i = Math.floor(x0 / HINK); i <= Math.floor(x1 / HINK); i++) for (let j = Math.floor(z0 / HINK); j <= Math.floor(z1 / HINK); j++) { const k = i * 1000 + j; if (!hinkar.has(k)) hinkar.set(k, []); hinkar.get(k).push(d); } };
    this.gator = Object.entries(o).filter(([id, x]) => x.typ === 'vag' || (x.typ === 'yta' && kategori(x, id) === 'Gator')).map(([, x]) => x);
    this.vatten = Object.values(o).filter(x => ['yta', 'flak'].includes(x.typ) && VATTEN.test(x.namn)).map(x => ({ o: x, r: Math.hypot(...(x.typ === 'flak' ? [Math.max(...mittlinje(x).map(p => Math.hypot(p[0] - x.pos[0], p[1] - x.pos[2])))] : [x.storlek[0] / 2, x.storlek[2] / 2])) }));
    // Gatorna bit för bit, så att en ruta bara jämförs med bitarna intill.
    for (const x of this.gator) {
      if (x.typ !== 'vag') { const r = Math.hypot(x.storlek[0], x.storlek[2]) / 2; lagg(this.gatbitar, x.pos[0] - r, x.pos[0] + r, x.pos[2] - r, x.pos[2] + r, { o: x }); continue; }
      const p = mittlinje(x), b = (x.bredd ?? 6) / 2, v = b + (x.trottoar ?? 0);
      for (let i = 1; i < p.length; i++) { const [[ax, az], [bx, bz]] = [p[i - 1], p[i]]; lagg(this.gatbitar, Math.min(ax, bx) - v, Math.max(ax, bx) + v, Math.min(az, bz) - v, Math.max(az, bz) + v, { ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1, gata: b > 1.75 ? b * b : -1, v2: v * v }); }
    }
    for (const h of this.varld.hinder) {
      if (h.del || o[h.id]?.liv) continue;   // luckor, hissar och andra levande flyttar på sig
      const x = h.gx + h.x * h.cos + h.z * h.sin, z = h.gz - h.x * h.sin + h.z * h.cos, a = Math.abs(h.cos), b = Math.abs(h.sin), rx = h.hx * a + h.hz * b + KROPP, rz = h.hx * b + h.hz * a + KROPP;
      lagg(this.hinkar, x - rx, x + rx, z - rz, z + rz, h);
    }
  }
  // Rutan runt punkten: { y, sort } eller null om man inte kan stå där. sort är trottoar, gata eller mark.
  ruta(niva, x, z) {
    const i = Math.round(x / RUTA), j = Math.round(z / RUTA), nyckel = (i + 2048) * 4096 + j + 2048; let m = this.rutor.get(niva); if (!m) this.rutor.set(niva, m = new Map()); let r = m.get(nyckel);
    if (r === undefined) m.set(nyckel, r = this.rakna(niva, i * RUTA, j * RUTA)); return r;
  }
  rakna(niva, x, z) {
    const g = this.varld.data.granser; if (g && (x < g.x0 || x > g.x1 || z < g.z0 || z > g.z1)) return null;
    const hink = Math.floor(x / HINK) * 1000 + Math.floor(z / HINK), alla = (this.hinkar.get(hink) ?? []).map(h => { const a = x - h.gx, b = z - h.gz; return [h, a * h.cos - b * h.sin - h.x, a * h.sin + b * h.cos - h.z]; });
    let y = -Infinity;
    for (const [h, a, b] of alla) if (h.y1 > y && h.y1 <= niva + 0.4 && h.y1 >= niva - 0.7 && Math.abs(a) <= h.hx && Math.abs(b) <= h.hz && (!h.inom || h.inom(a, b))) y = h.y1;
    if (y === -Infinity) return null;
    for (const [h, a, b] of alla) if (h.y1 > y + 0.3 && h.y0 < y + 1.8 && (h.inom ? h.inom(a, b) : Math.hypot(Math.max(0, Math.abs(a) - h.hx), Math.max(0, Math.abs(b) - h.hz)) < KROPP)) return null;
    if (y > -1 && this.vatten.some(({ o, r }) => Math.hypot(x - o.pos[0], z - o.pos[2]) <= r && this.pa(o, x, z))) return null;
    let sort = 'mark';
    if (Math.abs(niva) < 1.5) for (const d of this.gatbitar.get(hink) ?? []) {
      if (d.o) { const s = this.gatan(d.o, x, z); if (s === 'gata') { sort = s; break; } if (s) sort = s; continue; }
      const t = Math.max(0, Math.min(1, ((x - d.ax) * d.dx + (z - d.az) * d.dz) / d.l2)), a = (x - d.ax - d.dx * t) ** 2 + (z - d.az - d.dz * t) ** 2;
      if (a <= d.gata) { sort = 'gata'; break; } if (a <= d.v2) sort = 'trottoar';
    }
    return { y, sort };
  }
  pa(o, x, z) { if (o.typ === 'flak') return paYtan(o, x, z); const [a, b] = lokalt(o, x, z); return Math.abs(a) <= o.storlek[0] / 2 && Math.abs(b) <= o.storlek[2] / 2; }
  gatan(o, x, z) { return !this.pa(o, x, z) ? null : /trottoar|gångväg|stig/i.test(o.namn) || Math.min(o.storlek[0], o.storlek[2]) <= 3.5 ? 'trottoar' : 'gata'; }
  // En slumpad punkt längs någon gata.
  langsGata() {
    const o = this.gator[Math.floor(Math.random() * this.gator.length)]; if (!o) return null;
    if (o.typ !== 'vag') return varlden(o, slump(-0.5, 0.5) * o.storlek[0], slump(-0.5, 0.5) * o.storlek[2]);
    const p = mittlinje(o), i = 1 + Math.floor(Math.random() * (p.length - 1)), [a, b] = [p[i - 1], p[i]], t = Math.random(), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = slump(-0.5, 0.5) * ((o.bredd ?? 6) + 2 * (o.trottoar ?? 0));
    return [a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) / l * s, a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) / l * s];
  }
  narmast(niva, x, z) {   // närmaste ruta man kan stå på, högst tre meter bort
    for (let r = 0; r <= 6; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && this.ruta(niva, x + i * RUTA, z + j * RUTA)) return [Math.round(x / RUTA + i) * RUTA, Math.round(z / RUTA + j) * RUTA];
    return null;
  }
  // Billigaste vägen mellan två punkter (A*), uträtad. kost säger vad en ruta kostar, eller Infinity om den är förbjuden.
  // Räknas i småbitar, så att bilden inte hackar.
  *vag(niva, fran, till, kost) {
    const s = fran.map(v => Math.round(v / RUTA)), m = till.map(v => Math.round(v / RUTA)), N = 4096, nyckel = (i, j) => (i + 2048) * N + j + 2048;
    const g = new Map([[nyckel(...s), 0]]), fore = new Map(), klar = new Set(), hog = [[0, ...s]];
    const in_ = e => { let i = hog.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (hog[p][0] <= e[0]) break; hog[i] = hog[p]; i = p; } hog[i] = e; };
    const ut = () => { const topp = hog[0], e = hog.pop(); if (hog.length) { let i = 0; for (;;) { let b = 2 * i + 1; if (b >= hog.length) break; if (b + 1 < hog.length && hog[b + 1][0] < hog[b][0]) b++; if (hog[b][0] >= e[0]) break; hog[i] = hog[b]; i = b; } hog[i] = e; } return topp; };
    for (let n = 0; hog.length && n < TAK; n++) {
      const [, i, j] = ut(), k = nyckel(i, j); if (klar.has(k)) continue; klar.add(k); if (n % 40 === 39) yield;
      if (i === m[0] && j === m[1]) { const p = [[i, j]]; let q = k; while (fore.has(q)) { q = fore.get(q); p.push([Math.floor(q / N) - 2048, q % N - 2048]); } return yield* this.rata(niva, p.reverse().map(([a, b]) => [a * RUTA, b * RUTA]), kost); }
      const har = this.ruta(niva, i * RUTA, j * RUTA);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue; const k2 = nyckel(i + a, j + b); if (klar.has(k2)) continue;
        const r = this.ruta(niva, (i + a) * RUTA, (j + b) * RUTA); if (!r || (har && Math.abs(r.y - har.y) > 0.3)) continue;
        if (a && b && (!this.ruta(niva, (i + a) * RUTA, j * RUTA) || !this.ruta(niva, i * RUTA, (j + b) * RUTA))) continue;   // inte snett förbi ett hörn
        const d = g.get(k) + Math.hypot(a, b) * kost(r, (i + a) * RUTA, (j + b) * RUTA); if (d >= (g.get(k2) ?? Infinity)) continue;
        g.set(k2, d); fore.set(k2, k); in_([d + Math.hypot(i + a - m[0], j + b - m[1]) * 1.2, i + a, j + b]);
      }
    }
    return null;
  }
  *rata(niva, p, kost) {
    const dyr = q => { const r = this.ruta(niva, ...q); return r ? kost(r, ...q) : Infinity; }, ut = [p[0]];
    for (let i = 0; i < p.length - 1;) {
      let j = Math.min(p.length - 1, i + 40);
      for (; j > i + 1; j--) {
        const [a, b] = [p[i], p[j]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2), max = Math.max(1, Math.min(dyr(a), dyr(b))); let fri = true;
        for (let k = 1; k < n && fri; k++) fri = dyr([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) <= max;
        if (fri) break;
      }
      ut.push(p[i = j]); yield;
    }
    return ut;
  }
}

// ---------------------------------------------------------------- ljuden
class Rost {
  constructor() { this.filer = {}; this.buffertar = new Map(); this.hamta(); }
  async hamta() { try { this.filer = await (await fetch('/api/ljud')).json(); if (this.filer.fel) this.filer = {}; } catch { /* då används de påhittade ljuden */ } }
  // Mappen med inspelade läten: figurens egen först, sedan den för sorten.
  mapp(s) { const namn = x => x?.toLowerCase().replaceAll(' ', '-'); return [s.o?.modell, s.id, namn(s.liv?.ljud)].find(m => m && this.filer[m]?.length); }
  // Spelar en av inspelningarna, aldrig samma två gånger i rad. Ger längden, 0 medan filen hämtas och null om den inte går att spela.
  spela(s, mapp) {
    const alla = this.filer[mapp], val = alla.filter(f => f !== s.senast || alla.length === 1), fil = s.nasta ?? val[Math.floor(Math.random() * val.length)], url = `/ljud/${encodeURIComponent(mapp)}/${encodeURIComponent(fil)}`; const { v } = this.nod(s);
    if (!this.buffertar.has(url)) { this.buffertar.set(url, 0); fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(d => this.c.decodeAudioData(d)).then(b => this.buffertar.set(url, b)).catch(e => { console.warn(url, e); this.buffertar.set(url, null); }); }
    const b = this.buffertar.get(url); s.nasta = b === 0 ? fil : null; if (!b) return b; s.senast = fil;
    const k = this.c.createBufferSource(); k.buffer = b; k.connect(v); k.start(); return b.duration;
  }
  nod(s) {   // figurens egen volym och riktning, som följer med när den går
    const c = this.c ??= new AudioContext(); if (c.state === 'suspended') c.resume().catch(() => {});
    if (!s.nod) { const v = c.createGain(), r = c.createStereoPanner(); v.gain.value = 0; v.connect(r).connect(c.destination); s.nod = { v, r }; } return s.nod;
  }
  stall(s, volym, sida) { if (!s.nod) return; s.nod.v.gain.setTargetAtTime(volym, this.c.currentTime, 0.08); s.nod.r.pan.setTargetAtTime(sida, this.c.currentTime, 0.08); }
  // En ton: [start, längd, frekvens, frekvens i slutet, styrka]
  ton(s, [t, l, f, f2, styrka], { form = 'sawtooth', dov = 500, vibrato = 0, rassel = 0 } = {}) {
    const { v } = this.nod(s), c = this.c, t0 = c.currentTime + t, o = c.createOscillator(), g = c.createGain(), d = c.createBiquadFilter();
    o.type = form; o.frequency.setValueAtTime(f, t0); o.frequency.linearRampToValueAtTime(f2, t0 + l); d.type = 'lowpass'; d.frequency.value = dov;
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(styrka, t0 + Math.min(0.12, l * 0.25)); g.gain.setValueAtTime(styrka, t0 + l * 0.65); g.gain.linearRampToValueAtTime(0, t0 + l);
    if (vibrato) { const w = c.createOscillator(), m = c.createGain(); w.frequency.value = 5; m.gain.value = vibrato; w.connect(m).connect(o.frequency); w.start(t0); w.stop(t0 + l); }
    let sist = o.connect(d);
    if (rassel) { const w = c.createOscillator(), m = c.createGain(), a = c.createGain(); w.type = 'square'; w.frequency.value = rassel; m.gain.value = 0.5; a.gain.value = 0.5; w.connect(m).connect(a.gain); w.start(t0); w.stop(t0 + l); sist = sist.connect(a); }
    sist.connect(g).connect(v); o.start(t0); o.stop(t0 + l + 0.02);
  }
  hmm(s) {
    const f = s.ton; if (Math.random() < 0.35) { this.ton(s, [0, 0.28, f, f * 0.96, 0.5], { dov: 380 }); this.ton(s, [0.36, 0.75, f * 1.12, f * 0.86, 0.55], { dov: 380 }); return 1.1; }
    const l = slump(0.8, 1.5); this.ton(s, [0, l, f * 1.04, f * slump(0.8, 0.92), 0.55], { dov: 380, vibrato: 1 }); return l;
  }
  sang(s) {   // en kort fras i moll, sjungen eller hummad med stängd mun
    const hum = Math.random() < 0.45;
    const steg = [0, 3, 5, 7, 10, 12]; let t = 0, i = Math.floor(slump(0, 4));
    for (let n = Math.floor(slump(4, 8)); n > 0; n--) { const l = slump(0.45, 0.8) * (n === 1 ? 2 : 1), f = s.ton * 2 ** (steg[i] / 12); this.ton(s, [t, l, f, f, 0.5], hum ? { dov: 300, vibrato: 1.5 } : { form: 'triangle', dov: 900, vibrato: 2.5 }); t += l * 0.95; i = Math.max(0, Math.min(5, i + Math.floor(slump(-2, 3)))); }
    return t;
  }
  grymt(s) {   // ett eller två korta, låga läten i halsen
    const f = s.ton * 0.62; let t = 0; for (let n = Math.random() < 0.4 ? 2 : 1; n > 0; n--) { const l = slump(0.22, 0.45); this.ton(s, [t, l, f * slump(1, 1.15), f * slump(0.75, 0.88), 0.7], { dov: 420, rassel: slump(19, 27) }); t += l + 0.12; }
    return t;
  }
  pratljud(s) {   // en kort obegriplig fras, ett ljud per stavelse, med samma röst som dialogerna hade i den första versionen
    const antal = Math.floor(slump(2, 11)), takt = slump(0.125, 0.16);
    for (let i = 0; i < antal; i++) { const f = 105 * slump(0.9, 1.2); this.ton(s, [i * takt, 0.09, f, f, 0.25], { dov: 18000 }); }
    return antal * takt;
  }
  knarr(s) { const f = slump(70, 95); this.ton(s, [0, slump(0.13, 0.2), f, f * slump(1.5, 2.1), 0.13], { dov: 1900, rassel: slump(38, 55) }); }
}

// ---------------------------------------------------------------- figurerna
export class Liv {
  constructor({ scen, varld, spelare, dialog, bygg }) { Object.assign(this, { scen, varld, spelare, dialog, bygg, alla: new Map(), marken: new Marken(varld), rost: new Rost(), nr: -1 }); }

  // Var figuren står just nu. Den kan ha gått långt från platsen i världsfilen.
  nulage(id) {
    const s = this.alla.get(id); if (!s || this.varld.grupper.get(id) !== s.g) return null; const p = s.g.position, r = x => Math.round(x * 100) / 100;
    return { pos: [r(p.x), s.sits ? s.sits.golv : r(p.y), r(p.z)], rot: Math.round(THREE.MathUtils.radToDeg(runt(s.g.rotation.y)) * 10) / 10 };
  }
  // Byggaren tar tag i figuren: den reser sig, men står kvar där den är.
  fatta(id) { const s = this.alla.get(id); if (!s?.sits) return; const y = s.sits.golv; this.resSig(s); s.g.position.y = y; s.vantar = 2; }
  hindret(s, fast) {   // den som går knuffar ingen, den som står är i vägen
    const g = s.g, c = Math.cos(g.rotation.y), sn = Math.sin(g.rotation.y), alla = this.varld.hinder;
    if (s.hinder?.alla !== alla || s.hinder.antal !== alla.length) s.hinder = { alla, antal: alla.length, egna: alla.filter(h => h.id === s.id) };
    for (const h of s.hinder.egna) { h.hojd ??= [h.y0 - s.o.pos[1], h.y1 - s.o.pos[1]]; h.gx = g.position.x; h.gz = g.position.z; h.cos = c; h.sin = sn; [h.y0, h.y1] = fast ? h.hojd.map(y => y + g.position.y) : [-1e4, -1e4]; }
  }
  samla() {
    if (this.nr === this.varld.byggnr) return; this.nr = this.varld.byggnr;
    const byggda = new Map();   // figurer som har byggts om, till exempel för att man har ändrat färgen
    for (const [id, s] of this.alla) if (this.varld.grupper.get(id) !== s.g) { byggda.set(id, { s, var: s.sits ? [s.g.position.x, s.sits.golv, s.g.position.z] : s.g.position.toArray(), rot: s.g.rotation.y }); this.rost.stall(s, 0, 0); this.slappKoppel(s); this.alla.delete(id); }
    for (const [id, o] of Object.entries(this.varld.objekt)) {
      const s = this.alla.get(id); if (s) { s.vag = null; continue; } if (!o.liv) continue;   // något är ombyggt, så vägen kan vara spärrad
      let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      this.varld.grupper.get(id).userData.los = true;   // rör sig varje bild och ska inte samlas i en bunt
      this.alla.set(id, { id, o, g: this.varld.grupper.get(id), liv: o.liv, niva: Math.round(o.pos[1] * 10) / 10, vantar: slump(0, 2), vag: null, fas: h % 6, gang: 0, blick: 0, trott: 0, ljudtid: slump(1, 6), miss: 0,
        ton: 118 * (1.8 / Math.max(0.5, o.storlek[1])) ** 0.7 * (0.88 + h % 25 / 100) });
      const f = byggda.get(id), ny = this.alla.get(id);   // har den inte flyttats för hand står den kvar där den var
      if (f && (f.s.o.rot || 0) === (o.rot || 0)) ny.g.rotation.y = f.rot;
      if (f && String(f.s.o.pos) === String(o.pos)) {
        ny.g.position.fromArray(f.var); ny.y = f.s.sits ? undefined : f.s.y; ny.golv = f.s.golv;
      }
      if (f) { ny.g.updateMatrixWorld(true); this.hindret(ny, true); }
    }
  }

  // Var alla är, för de andra spelarna. Den som sitter gör det på samma ställe hos alla.
  lagen() {
    const r = x => Math.round(x * 100) / 100, ut = {};
    for (const s of this.alla.values()) if (s.liv.gor !== 'Sitter') { const p = s.g.position; ut[s.id] = [r(p.x), r(s.y ?? s.o.pos[1]), r(p.z), r(s.g.rotation.y), s.gang > 0.3 ? 1 : 0]; }
    return ut;
  }
  taLagen(d) { this.fjarr = d; this.fjarrtid = performance.now(); }
  // Hos gästen: glid till platsen som Dans dator har sagt. Benen går i samma takt som figuren faktiskt flyttar sig.
  foljFjarr(s, m, dt, nara, dx, dz) {
    const g = s.g, k = 1 - Math.exp(-dt * 8), a = Math.hypot(m[0] - g.position.x, m[2] - g.position.z), x = g.position.x, z = g.position.z;
    if (a > 6) { g.position.x = m[0]; g.position.z = m[2]; s.y = m[1]; } else { g.position.x += (m[0] - x) * k; g.position.z += (m[2] - z) * k; s.y = (s.y ?? m[1]) + (m[1] - (s.y ?? m[1])) * k; }
    g.rotation.y += runt(m[3] - g.rotation.y) * k; s.vag = null; s.spar = null;
    this.ga(s, dt, m[4] ? s.liv.fart ?? 1 : 0); this.hindret(s, !m[4]);
    const blick = nara < 3.5 && !s.liv.ointresserad ? THREE.MathUtils.clamp(runt(Math.atan2(dx, dz) - g.rotation.y), -0.7, 0.7) : 0; s.blick += (blick - s.blick) * Math.min(1, dt * 4); vridHuvud(g, s.blick, s.pratar ? null : 0);
    if (s.liv.koppel) { const l = this.alla.get(s.liv.foljer); if (l && l !== s) this.koppel(s, l); }
  }
  // Spelas i örat, oavsett var figuren är.
  provlyssna(id) { const s = this.alla.get(id) ?? { id, o: this.varld.objekt[id], liv: this.varld.objekt[id].liv ?? {}, ton: 118 }, p = this.prov = { id, o: s.o, liv: s.liv, ton: s.ton }; this.rost.nod(p); this.rost.stall(p, (s.liv.volym ?? 5) / 10 * 0.5, 0); const forsok = n => { if (this.prov === p && this.laten(p) === 0 && n) setTimeout(() => forsok(n - 1), 150); }; forsok(40); }

  uppdatera(dt, igang) {
    this.samla(); if (!this.alla.size) return;
    if (this.bygg.pa) { if (!this.stilla) for (const s of this.alla.values()) { this.rost.stall(s, 0, 0); this.hindret(s, true); } this.stilla = true; return; }   // alla stannar där de är medan man bygger, och fortsätter sedan
    this.stilla = false;
    const pratar = this.dialog.nu ? new Set(Object.values(this.dialog.nu.d.roller)) : null;
    for (const s of this.alla.values()) {
      const p = this.spelare.pos, g = s.g, dx = p.x - g.position.x, dz = p.z - g.position.z, a = Math.hypot(dx, dz), nara = igang && Math.abs(p.y - g.position.y) < 2.5 ? a : Infinity;
      s.pratar = !!pratar?.has(s.id);
      const fjarr = this.fjarr && performance.now() - this.fjarrtid < 2500 && this.fjarr[s.id];
      if (fjarr && s.liv.gor !== 'Sitter') this.foljFjarr(s, fjarr, dt, nara, dx, dz);
      else if (s.liv.gor === 'Sitter') this.sitt(s, dt, nara, dx, dz); else if (s.liv.gor === GOR[3]) this.folj(s, dt); else this.rorSig(s, dt, nara, dx, dz);
      this.lat(s, dt, igang, Math.hypot(a, p.y - g.position.y), dx, dz);
    }
  }

  // Får figuren gå här, och hur gärna? Trottoar före gata, och gata före gräs.
  kostnad(s) {
    const o = this.varld.objekt[s.liv.omrade], gata = s.liv.gor === GOR[0], radie = s.liv.radie ?? 10; let inom;
    if (o && arHus(o, s.liv.omrade)) {
      const [hx, hz] = [o.storlek[0] / 2, o.storlek[2] / 2], ute = (x, z) => { const [a, b] = lokalt(o, x, z); return Math.hypot(Math.max(0, Math.abs(a) - hx), Math.max(0, Math.abs(b) - hz)); }, inne = !ute(s.o.pos[0], s.o.pos[2]);
      inom = inne ? (x, z) => !ute(x, z) : (x, z) => { const u = ute(x, z); return u > 0 && u < radie; };   // den som står utanför håller sig runt huset
    } else if (o) inom = (x, z) => this.marken.pa(o, x, z);
    else inom = gata ? () => true : (x, z) => Math.hypot(x - s.o.pos[0], z - s.o.pos[2]) < radie;
    return { inom, kost: gata ? r => ({ trottoar: 1, gata: 2.5, mark: 5 })[r.sort] : (r, x, z) => (inom(x, z) ? 1 : 6) };
  }
  slumpmal(s) {
    const m = this.marken, x = s.g.position.x, z = s.g.position.z, { inom } = s.regler, o = this.varld.objekt[s.liv.omrade], radie = s.liv.radie ?? 10, gata = s.liv.gor === GOR[0]; let bast = null, poang = -Infinity;
    for (let i = 0; i < 60; i++) {
      const p = gata ? m.langsGata() : o ? varlden(o, slump(-1, 1) * (o.storlek[0] / 2 + (arHus(o, s.liv.omrade) ? radie : 0)), slump(-1, 1) * (o.storlek[2] / 2 + (arHus(o, s.liv.omrade) ? radie : 0))) : [s.o.pos[0] + slump(-radie, radie), s.o.pos[2] + slump(-radie, radie)];
      if (!p) return null; const r = inom(...p) && m.ruta(s.niva, ...p); if (!r) continue;
      const a = Math.hypot(p[0] - x, p[1] - z), fram = Math.cos(runt(Math.atan2(p[0] - x, p[1] - z) - s.g.rotation.y));
      if (a < 2) continue;
      const v = gata ? (r.sort === 'trottoar' ? 2 : 0) + fram * 0.8 - Math.abs(a - 28) / 20 + Math.random() : Math.random() + Math.min(a, 8) / 8;
      if (v > poang) { poang = v; bast = p; }
    }
    return bast;
  }
  // En plats intill något av besöksmålen: { p, mot } där mot är det man tittar på.
  besok(s) {
    const v = s.liv.besok; if (!v || Math.random() > 0.5) return null;
    const alla = Object.entries(this.varld.objekt).filter(([id, o]) => (id === v || (v.startsWith('kategori:') && kategori(o, id) === v.slice(9))) && id !== s.besokt && Math.abs(o.pos[1] - s.niva) < 1.5);
    const [id, o] = alla[Math.floor(Math.random() * alla.length)] ?? []; if (!o) return null;
    for (let i = 0; i < 16; i++) {
      const r = Math.hypot(o.storlek[0], o.storlek[2]) / 2 + slump(0.8, 1.8), w = (i < 8 ? grad(o.rot || 0) + slump(-0.9, 0.9) : slump(0, 6.3)), p = [o.pos[0] + Math.sin(w) * r, o.pos[2] + Math.cos(w) * r];   // helst framför
      if (s.regler.inom(...p) && this.marken.ruta(s.niva, ...p)) { s.besokt = id; return { p, mot: [o.pos[0], o.pos[2]] }; }
    }
    return null;
  }
  // En väg i taget, högst två millisekunder per bild.
  planera(s) {
    if (this.jobb && this.jobb.s !== s) { if (this.alla.get(this.jobb.s.id) === this.jobb.s && this.jobb.nr === this.varld.byggnr && performance.now() - this.jobb.tid < 500) return; this.jobb = null; }
    if (this.jobb && this.jobb.nr !== this.varld.byggnr) this.jobb = null;
    if (!this.jobb) { const nr = this.varld.byggnr; this.jobb = { s, nr, it: this.sokVag(s) }; }
    const slut = performance.now() + 2; let r; this.jobb.tid = performance.now();
    do r = this.jobb.it.next(); while (!r.done && performance.now() < slut);
    if (r.done) this.jobb = null;
  }
  *sokVag(s) {
    this.marken.fraga(); yield; s.regler ??= this.kostnad(s);
    const har = [s.g.position.x, s.g.position.z], start = this.marken.narmast(s.niva, ...har), besok = start && this.besok(s), mal = besok?.p ?? (start && this.slumpmal(s));
    s.tittaPa = null; yield;
    s.vag = mal ? yield* this.marken.vag(s.niva, start, mal, s.regler.kost) : null;
    if (s.vag) { s.miss = 0; s.tittaPa = besok?.mot; } else s.vantar = Math.min(10, ++s.miss);   // hittar den ingen väg försöker den igen lite senare
  }

  vand(s, mot, dt, fart = 4) { const d = runt(mot - s.g.rotation.y); s.g.rotation.y += Math.sign(d) * Math.min(Math.abs(d), dt * fart); return Math.abs(d); }
  rorSig(s, dt, nara, dx, dz) {
    const { g, o, liv } = s, gar = GOR.includes(liv.gor); let fart = 0, blick = 0;
    // Ser spelaren: stannar och vänder sig, men tröttnar efter en stund och bryr sig inte förrän man har gått.
    if (nara > 5) s.trott = 0;
    const ser = !liv.ointresserad && nara < 2.6 && s.trott < 7;
    // En modell utan ben sitter fast i sin bänk eller sitt bord, och en med flera hinder har ett stånd eller en möbel med sig. De vrider bara huvudet.
    const k = o.typ === 'modell' && this.varld.modeller.katalog[o.modell], sitter = k && (k.leder?.['ben-v'] ? k.hinder?.length > 1 : !gar);
    if (sitter) { if (ser) blick = THREE.MathUtils.clamp(runt(Math.atan2(dx, dz) - g.rotation.y), -1, 1); else blick = this.titta(s, dt); }
    else if (ser || s.pratar) {
      s.trott += dt; if (ser && !s.pratar) { const mot = Math.atan2(dx, dz); this.vand(s, mot, dt); blick = THREE.MathUtils.clamp(runt(mot - g.rotation.y), -0.7, 0.7); }
    } else if (!gar) this.vand(s, grad(o.rot || 0), dt, 2);
    else if ((s.vantar -= dt) > 0) { if (s.tittaPa) this.vand(s, Math.atan2(s.tittaPa[0] - g.position.x, s.tittaPa[1] - g.position.z), dt, 3); blick = this.titta(s, dt); }
    else if (!s.vag) this.planera(s);
    else {
      const m = s.vag[0], x = m[0] - g.position.x, z = m[1] - g.position.z, a = Math.hypot(x, z);
      if (a < 0.12) { s.vag.shift(); if (!s.vag.length) { s.vag = null; s.vantar = s.tittaPa ? slump(7, 14) : Math.random() < 0.6 ? slump(2, 7) : 0; } }
      else if (this.ivagen(s, x / a, z / a, dt)) fart = 0;
      else {
        const d = this.vand(s, Math.atan2(x, z), dt, 5); fart = 1.15 * (liv.fart ?? 1) * (d > 1 ? 0.15 : 1);
        const l = Math.min(a, fart * dt); g.position.x += x / a * l; g.position.z += z / a * l;
        const r = this.marken.rutor && this.marken.ruta(s.niva, g.position.x, g.position.z); if (r) s.golv = r.y;
      }
    }
    if (s.golv !== undefined) s.y = THREE.MathUtils.lerp(s.y ?? o.pos[1], s.golv, Math.min(1, dt * 10));
    this.ga(s, dt, fart); s.blick += (blick - s.blick) * Math.min(1, dt * 4); if (s.later > 0) s.later -= dt; s.lut = (s.lut ?? 0) + ((s.later > 0 ? -0.16 : 0) - (s.lut ?? 0)) * Math.min(1, dt * 3); vridHuvud(g, s.blick, s.pratar ? null : s.lut);
    if ((fart > 0) === !!s.star || s.star === undefined) { s.star = fart === 0; } this.hindret(s, s.star);
  }
  // Går i den andras spår, så att den aldrig fastnar, med eller utan koppel.
  folj(s, dt) {
    const l = this.alla.get(s.liv.foljer), g = s.g, ledare = l && l !== s ? l : null, langd = (s.liv.avstand ?? 1.5) + s.o.storlek[2] / 2; let fart = 0;
    if (!ledare || Math.abs(ledare.o.pos[1] - s.o.pos[1]) > 2) { this.ga(s, dt, 0); this.hindret(s, false); return; }
    const p = ledare.g.position; s.spar ??= [[g.position.x, g.position.z]]; const sist = s.spar.at(-1);
    if (Math.hypot(p.x - sist[0], p.z - sist[1]) > 0.15) s.spar.push([p.x, p.z]);
    let kvar = Math.hypot(p.x - s.spar.at(-1)[0], p.z - s.spar.at(-1)[1]) + Math.hypot(s.spar[0][0] - g.position.x, s.spar[0][1] - g.position.z); for (let i = 1; i < s.spar.length; i++) kvar += Math.hypot(s.spar[i][0] - s.spar[i - 1][0], s.spar[i][1] - s.spar[i - 1][1]);
    if (kvar > langd) {   // hinner ikapp mjukt när den har kommit efter
      let steg = Math.min(kvar - langd, dt * Math.min(5, 1.3 + (kvar - langd) * 2)); fart = steg / dt;
      while (steg > 0 && s.spar.length > 1) { const [x, z] = s.spar[0], a = Math.hypot(x - g.position.x, z - g.position.z); if (a <= steg) { g.position.x = x; g.position.z = z; steg -= a; s.spar.shift(); } else { s.mot = Math.atan2(x - g.position.x, z - g.position.z); g.position.x += Math.sin(s.mot) * steg; g.position.z += Math.cos(s.mot) * steg; steg = 0; } }
      if (s.mot !== undefined) this.vand(s, s.mot, dt, 6);
    }
    this.marken.fraga(); const r = this.marken.ruta(s.niva, g.position.x, g.position.z); if (r) s.y = THREE.MathUtils.lerp(s.y ?? s.o.pos[1], r.y, Math.min(1, dt * 10));
    this.ga(s, dt, fart > 0.05 ? fart : 0); this.hindret(s, false); if (s.liv.koppel) this.koppel(s, ledare);
  }
  koppel(s, l) {   // från ledarens hand till djurets hals, i en liten båge
    const N = 8, h = l.o.storlek[1], v = l.g.rotation.y, a = new THREE.Vector3(l.g.position.x - Math.cos(v) * l.o.storlek[0] * 0.36, l.g.position.y + h * 0.36, l.g.position.z + Math.sin(v) * l.o.storlek[0] * 0.36);
    const w = s.g.rotation.y, d = s.o.storlek[2] * 0.3, b = new THREE.Vector3(s.g.position.x + Math.sin(w) * d, s.g.position.y + s.o.storlek[1] * 0.75, s.g.position.z + Math.cos(w) * d);
    if (!s.rep) { s.rep = new THREE.Group(); const geo = new THREE.BoxGeometry(0.022, 0.022, 1), m = new THREE.MeshStandardMaterial({ color: s.liv.koppel, roughness: 0.8 }); for (let i = 0; i < N; i++) s.rep.add(new THREE.Mesh(geo, m)); this.scen.add(s.rep); }
    const hang = Math.max(0.03, 0.35 - a.distanceTo(b) * 0.12), punkt = i => a.clone().lerp(b, i / N).setY(THREE.MathUtils.lerp(a.y, b.y, i / N) - Math.sin(i / N * Math.PI) * hang);
    s.rep.children.forEach((m, i) => { const p = punkt(i), q = punkt(i + 1); m.position.copy(p).lerp(q, 0.5); m.scale.z = p.distanceTo(q) + 0.01; m.lookAt(q); });
  }
  slappKoppel(s) { if (!s.rep) return; s.rep.children[0].geometry.dispose(); s.rep.children[0].material.dispose(); s.rep.removeFromParent(); s.rep = null; }
  titta(s, dt) { s.titt = (s.titt ?? 0) - dt; if (s.titt < 0) { s.titt = slump(1.5, 5); s.hall = slump(-0.7, 0.7); } return s.hall ?? 0; }
  // Står en annan levande i vägen väntar man lite, och går sedan förbi ändå.
  ivagen(s, x, z, dt) {
    let hinder = false;
    for (const a of this.alla.values()) if (a !== s && Math.abs(a.g.position.y - s.g.position.y) < 1.5) { const u = a.g.position.x - s.g.position.x, v = a.g.position.z - s.g.position.z, d = Math.hypot(u, v); if (d < 0.9 && u * x + v * z > d * 0.5 && a.id > s.id) hinder = true; }
    s.stod = hinder ? (s.stod ?? 0) + dt : Math.max(0, (s.stod ?? 0) - dt * 0.2); return hinder && s.stod < 1.5;
  }
  ga(s, dt, fart) {
    const g = s.g, h = s.o.storlek[1], v = s.liv.vaggar ? 1 : 0;
    s.gang += ((fart ? 1 : 0) - s.gang) * Math.min(1, dt * 8); const forr = Math.sin(s.fas); if (fart) s.fas += dt * (v ? 3.4 : 4.2) * (0.35 + 0.65 * (s.liv.fart ?? 1)) * (1.8 / h) ** 0.5 * 1.25;
    const nu = Math.sin(s.fas); s.steg = fart > 0 && forr * nu < 0; const led = !!g.userData.leder?.['ben-v'] || g.children.some(x => x.userData.led);
    sving(g, Math.sin(s.fas) * (v ? 0.4 : 0.5) * s.gang);
    g.rotation.z = Math.cos(s.fas) * (v ? 0.13 : led ? 0 : 0.04) * s.gang; g.position.y = (s.y ?? s.o.pos[1]) + (led && !v ? 0 : Math.abs(Math.cos(s.fas)) * 0.035 * s.gang);
    if (s.liv.snubblar) this.snubbla(s, dt);
  }

  // Går ostadigt, svajar åt sidorna och snavar till framåt ibland.
  snubbla(s, dt) {
    const g = s.g; s.svaj = (s.svaj ?? 0) + dt; g.rotation.order = 'YXZ';
    if ((s.snav ??= slump(2, 6)) > 0) s.snav -= dt * s.gang; else if ((s.snavat = (s.snavat ?? 0) + dt / 0.9) >= 1) { s.snavat = 0; s.snav = slump(3, 9); }
    const p = Math.sin((s.snavat ?? 0) * Math.PI);
    g.rotation.z += (Math.sin(s.svaj * 1.3) * 0.09 + Math.sin(s.svaj * 2.9) * 0.05) * (0.35 + 0.65 * s.gang); g.rotation.x = 0.05 * s.gang + p * 0.38; g.position.y -= p * 0.05;
  }

  // ------------------------------------------------------------ sitta
  sits(s) {
    const v = s.liv.sits, id = v && this.varld.objekt[v] ? v : Object.entries(this.varld.objekt).filter(([, o]) => arSits(o) && Math.abs(o.pos[1] - s.o.pos[1]) < 1).map(([k, o]) => [Math.hypot(o.pos[0] - s.o.pos[0], o.pos[2] - s.o.pos[2]), k]).filter(x => x[0] < 6).sort((a, b) => a[0] - b[0])[0]?.[1];
    if (!id) return { y: s.o.pos[1] + 0.45, golv: s.o.pos[1], x: s.o.pos[0], z: s.o.pos[2], rot: grad(s.o.rot || 0) };   // ingen bänk: sitt där figuren står
    const o = this.varld.objekt[id], g = this.varld.grupper.get(id), max = Math.max(0, o.storlek[0] / 2 - 0.35), x = THREE.MathUtils.clamp(lokalt(o, s.o.pos[0], s.o.pos[2])[0], -max, max);
    for (const djup of [0.12, 0.06, 0.18, 0, 0.24]) {   // strålen kan gå ner mellan två ribbor i sitsen
    const [wx, wz] = varlden(o, x, o.storlek[2] * djup), t = new THREE.Raycaster(new THREE.Vector3(wx, o.pos[1] + o.storlek[1] + 0.5, wz), new THREE.Vector3(0, -1, 0), 0, o.storlek[1] + 0.6).intersectObject(g, true)[0];
    if (t) return { y: t.point.y, golv: o.pos[1], x: wx, z: wz, rot: grad(o.rot || 0) };
    }
    return null;   // modellen kanske inte är hämtad än
  }
  satt(s, p) {
    const g = s.g, h = s.o.storlek[1], djup = 0.4 * h / 1.8, ben = g.children.filter(x => x.userData.led && x.userData.led.y < h * 0.5);
    s.sits = p; s.extra = [];
    for (const b of ben) {   // låren fram och underbenen ner
      const { width, depth, height } = b.geometry.parameters, lar = new THREE.Mesh(new THREE.BoxGeometry(width, depth * 0.8, djup + depth / 2), b.material), smal = new THREE.Mesh(new THREE.BoxGeometry(width, Math.max(0.05, p.y - p.golv + 0.02), depth * 0.9), b.material);
      lar.position.set(b.position.x, height + depth * 0.4, djup / 2 + depth / 4); smal.position.set(b.position.x, height - (p.y - p.golv) / 2, djup); b.visible = false;
      for (const m of [lar, smal]) { m.castShadow = true; g.add(m); s.extra.push(m); }
    }
    g.position.set(p.x, ben.length ? p.y - h * 0.3 : p.y, p.z); g.rotation.set(0, p.rot, 0); this.hindret(s, true);
    for (const x of g.children) if (x.userData.led && x.userData.led.y > h * 0.5) { const l = x.userData.led, v = l.hall > 0 ? -0.75 : -0.45; x.rotation.x = v; x.position.set(x.position.x, l.y - Math.cos(v) * l.langd / 2, -Math.sin(v) * l.langd / 2); }
  }
  resSig(s) { for (const m of s.extra ?? []) { m.geometry.dispose(); m.removeFromParent(); } for (const x of s.g.children) if (x.userData.led) x.visible = true; s.extra = null; s.sits = null; }
  sitt(s, dt, nara, dx, dz) {
    if (!s.sits) { if ((s.vantar -= dt) > 0) return; const p = this.sits(s); if (!p) { s.vantar = 1; return; } this.satt(s, p); }
    let blick, lut = Math.sin(performance.now() / 2600 + s.fas) * 0.05 + 0.1;   // tittar lite nedåt och tänker
    if (nara < 3.5 && !s.liv.ointresserad) { blick = THREE.MathUtils.clamp(runt(Math.atan2(dx, dz) - s.g.rotation.y), -1, 1); lut = 0; } else { s.titt = (s.titt ?? 0) - dt; if (s.titt < 0) { s.titt = slump(3, 8); s.mot = slump(-0.5, 0.5); } blick = s.mot ?? 0; }
    if (s.later > 0) { s.later -= dt; lut = -0.16; }   // lyfter hakan när den låter
    s.blick += (blick - s.blick) * Math.min(1, dt * 2.5); s.lut = (s.lut ?? 0) + (lut - (s.lut ?? 0)) * Math.min(1, dt * 3); vridHuvud(s.g, s.blick, s.pratar ? null : s.lut);
  }

  // Ett läte. Ger hur länge det håller på, eller 0 om det inte är hämtat än.
  laten(s) {
    const { ljud } = s.liv, mapp = this.rost.mapp(s), l = mapp ? this.rost.spela(s, mapp) : null; if (l !== null) return l;
    return ljud === LJUD[0] ? this.rost.hmm(s) : ljud === LJUD[1] ? this.rost.sang(s) : ljud === LJUD[2] ? this.rost.grymt(s) : ljud === LJUD[3] ? this.rost.pratljud(s) : null;
  }
  lat(s, dt, igang, a, dx, dz) {
    const { ljud, knarrar } = s.liv; if (!ljud && !knarrar && !this.rost.mapp(s)) return;
    const hors = ljud === LJUD[1] ? 20 : 14, k = Math.max(0, 1 - a / hors), v = this.spelare.vrid, prat = this.dialog.nu && !this.dialog.paus;
    // Nära öronen är allt lika starkt. Marken och taken släpper inte igenom mycket.
    const volym = !igang || s.pratar || s.tystTill > performance.now() / 1000 || document.hidden ? 0 : k * k * (s.liv.volym ?? 5) / 10 * 0.5 * (prat ? 0.15 : 1) * (Math.abs(this.spelare.pos.y - s.g.position.y) > 2.7 ? 0.15 : 1);
    this.rost.stall(s, volym, a < 0.5 ? 0 : THREE.MathUtils.clamp((dx * -Math.cos(v) + dz * Math.sin(v)) / a, -1, 1) * 0.8);
    if (volym <= 0) return;
    if (s.steg && knarrar) this.rost.knarr(s);
    if ((s.ljudtid -= dt) > 0) return;
    const l = this.laten(s); if (l === 0) { s.ljudtid = 0.2; return; } if (l === null) { s.ljudtid = 5; return; }
    if (ljud !== LJUD[1] && ljud !== LJUD[2]) s.later = l;
    s.ljudtid = l + (ljud === LJUD[1] ? slump(1.5, 5) : ljud === LJUD[2] ? slump(2.5, 7) : slump(5, 13));
  }
}
