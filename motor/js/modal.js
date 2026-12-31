// Blenders sätt att flytta (G), vrida (R) och ändra storlek (F): musen styr direkt, utan att man håller ner något.
// X, Y och Z låser en axel, siffror anger ett exakt värde, Shift ger precision, Ctrl växlar rutnätet.
// Med Fäst mot ytor följer objektet pekaren och ställer sig på det som finns under den.
// Z är uppåt, som i Blender. I filen är höjden det mittersta talet och Blenders Y är minus det sista.
import * as THREE from 'three';
import { visaTal, lasTal } from './falt.js';

export const ORD = [0, 2, 1], TECKEN = [1, -1, 1];   // Blenders X Y Z till filens plats i listan
const NAMN = { flytta: 'Flytta', vrid: 'Vrid', storlek: 'Storlek' };

export class Modal {
  constructor(bygg) {
    this.bygg = bygg; this.mus = [0, 0];
    addEventListener('pointermove', e => { const [dx, dy] = [e.clientX - this.mus[0], e.clientY - this.mus[1]]; this.mus = [e.clientX, e.clientY]; if (this.nu) this.dra(dx, dy, e); }, true);
    addEventListener('pointerdown', e => {
      if (!this.nu || e.button === 1) return;
      e.preventDefault(); e.stopPropagation(); this.slut(e.button === 0);
    }, true);
    addEventListener('keydown', e => { if (this.nu) this.tangent(e); }, true);
    addEventListener('blur', () => this.slut(false));
  }
  starta(vad) {
    const b = this.bygg, g = b.varld.grupper.get(b.id); if (!b.varld.objekt[b.id] || b.varld.objekt[b.id].last || this.nu) return;
    b.varld.liv?.fatta(b.id); const o = b.nu();   // en figur flyttas från där den står
    b.grepp.enabled = false; b.hjalp.visible = false; b.varld.pausad = true;
    b.spelare.sparr = true; b.spelare.tangent.clear();
    this.nu = { vad, o, g, axel: null, skrivet: '', mal: vad === 'storlek' ? 1 : vad === 'vrid' ? 0 : new THREE.Vector3(), d0: null };
    this.visa();
  }
  // Var i bilden en punkt hamnar, i pixlar.
  skarm(p) { const v = p.clone().project(this.bygg.kamera); return new THREE.Vector2((v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight); }

  dra(dx, dy, e) {
    const n = this.nu, k = this.bygg.kamera, fin = e.shiftKey ? 0.1 : 1, p = new THREE.Vector3(...n.o.pos), mitt = this.skarm(p);
    n.ctrl = e.ctrlKey; n.fin = e.shiftKey;
    n.yta = n.vad === 'flytta' && n.axel === null && document.getElementById('ytfaste').checked ? this.bygg.motYta(e) : null;
    if (n.vad === 'flytta') {
      const perPixel = 2 * k.position.distanceTo(p) * Math.tan(THREE.MathUtils.degToRad(k.fov / 2)) / innerHeight, v = k.rotation.y;
      if (n.axel === null) {   // längs marken, åt det håll musen rör sig
        const djup = perPixel / Math.max(0.3, Math.abs(Math.sin(k.rotation.x)));
        n.mal.x += (Math.cos(v) * dx * perPixel + Math.sin(v) * dy * djup) * fin;
        n.mal.z += (-Math.sin(v) * dx * perPixel + Math.cos(v) * dy * djup) * fin;
      } else {
        const a = new THREE.Vector3().setComponent(ORD[n.axel], perPixel * 40), s = this.skarm(p.clone().add(a)).sub(mitt).divideScalar(40);
        const l = Math.max(0.35, s.length()); if (s.length() < 0.05) s.set(0, -1);
        n.mal.setComponent(ORD[n.axel], n.mal.getComponent(ORD[n.axel]) + (dx * s.x + dy * s.y) / (l * l) * perPixel * fin);
      }
    } else {
      const nu = new THREE.Vector2(...this.mus).sub(mitt), forr = new THREE.Vector2(this.mus[0] - dx, this.mus[1] - dy).sub(mitt);
      if (n.vad === 'vrid') { let d = forr.angle() - nu.angle(); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; n.mal += THREE.MathUtils.radToDeg(d) * fin; }
      else { n.d0 ??= Math.max(30, forr.length()); n.mal = Math.max(0.01, n.mal + (nu.length() - forr.length()) / n.d0 * fin); }
    }
    this.visa();
  }
  tangent(e) {
    const n = this.nu, axel = { KeyX: 0, KeyY: 1, KeyZ: 2 }[e.code];
    if (e.key === 'Shift' || e.key === 'Control') return;
    e.preventDefault(); e.stopPropagation();
    if (axel !== undefined && n.vad !== 'vrid') { n.axel = n.axel === axel ? null : axel; if (n.vad === 'flytta') n.mal.set(0, 0, 0); }
    else if (/^[0-9.,-]$/.test(e.key)) n.skrivet = e.key === '-' ? (n.skrivet[0] === '-' ? n.skrivet.slice(1) : `-${n.skrivet}`) : n.skrivet + e.key;
    else if (e.key === 'Backspace') n.skrivet = n.skrivet.slice(0, -1);
    else if (e.key === 'Enter' || e.code === 'Space') return this.slut(true);
    else if (e.key === 'Escape') return this.slut(false);
    else { const v = { KeyG: 'flytta', KeyR: 'vrid', KeyF: 'storlek' }[e.code]; if (v) { this.slut(false); return this.starta(v); } }
    this.visa();
  }
  // Räknar fram objektets nya värden ur musen eller siffrorna.
  bit() {
    const { vad, o, axel, mal, skrivet, ctrl, fin } = this.nu, tal = lasTal(skrivet.replace(/^-$/, '')), fast = document.getElementById('rutnat').checked !== !!ctrl;
    const runt = (x, steg) => fast ? Math.round(x / steg) * steg : x, r = (x, n = 100) => Math.round(x * n) / n, skriv = Number.isFinite(tal);
    if (vad === 'flytta') {
      if (this.nu.yta && !skriv) return { pos: this.nu.yta };
      const pos = [...o.pos], s = fin ? 0.05 : 0.5;
      if (skriv) { const a = axel ?? 0; pos[ORD[a]] = r(o.pos[ORD[a]] + tal * TECKEN[a]); }
      else for (let i = 0; i < 3; i++) if (mal.getComponent(i)) pos[i] = r(o.pos[i] + runt(mal.getComponent(i), s));
      return { pos };
    }
    if (vad === 'vrid') { let rot = r((o.rot || 0) + (skriv ? tal : runt(mal, fin ? 1 : 15)), 10) % 360; if (rot > 180) rot -= 360; if (rot <= -180) rot += 360; return { rot }; }
    const f = skriv ? Math.abs(tal) : runt(mal, fin ? 0.01 : 0.1);
    return { storlek: o.storlek.map((s, i) => axel === null || i === ORD[axel] ? Math.max(0.05, r(s * f)) : s) };
  }
  visa() {
    const n = this.nu, b = this.bit(), axel = n.axel === null ? '' : ` ${'XYZ'[n.axel]}`; n.bit = b;
    this.bygg.forhandsvisa(b);
    const text = b.pos ? ORD.map((i, a) => `${'XYZ'[a]} ${visaTal((b.pos[i] - n.o.pos[i]) * TECKEN[a])}`).join('   ') : b.storlek ? b.storlek.map(x => visaTal(x)).join(' × ') : `${visaTal(b.rot, 1)}°`;
    this.text = `${NAMN[n.vad]}${axel}${n.yta ? ' mot ytan' : ''}: ${n.skrivet ? `[${n.skrivet}]  ` : ''}${text}`;
  }
  slut(behall) {
    const n = this.nu, b = this.bygg; if (!n) return;
    this.nu = null; this.text = ''; b.grepp.enabled = true; b.hjalp.visible = true; b.varld.pausad = false; b.spelare.sparr = false;
    b.forhandsvisa({ pos: n.o.pos, rot: n.o.rot || 0, storlek: n.o.storlek });
    if (behall) b.andra(n.bit); else b.ramen();
  }
}
