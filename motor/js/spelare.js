// Spelaren: går och krockar i vanligt läge, flyger fritt i byggläge.
import * as THREE from 'three';

const RADIE = 0.35, OGON = 1.65, STEG = 0.45, DJUPAST = -80;
export const skriver = () => ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName) &&
  !['checkbox', 'range', 'color'].includes(document.activeElement.type) || !!document.querySelector('dialog[open]');

export class Spelare {
  constructor(kamera, duk, varld) {
    Object.assign(this, { kamera, duk, varld, flyger: false, aktiv: false, fart: 0, pos: new THREE.Vector3(), hast: new THREE.Vector3(), vrid: 0, lut: 0, pa: false });
    this.tangent = new Set();
    kamera.rotation.order = 'YXZ';
    addEventListener('keydown', e => { if (!skriver() && !e.ctrlKey && !this.sparr) this.tangent.add(e.code); });
    addEventListener('keyup', e => this.tangent.delete(e.code));
    addEventListener('blur', () => this.tangent.clear());
    addEventListener('mousemove', e => {
      if (!this.tittar()) return;
      if (this.flyger && e.shiftKey) this.flytta(-e.movementX * 0.03, e.movementY * 0.03, 0); else this.titta(e.movementX, e.movementY);
    });
    duk.addEventListener('wheel', e => { if (this.flyger) { e.preventDefault(); this.flytta(0, 0, -Math.sign(e.deltaY) * (e.shiftKey ? 0.3 : 2)); } }, { passive: false });
    duk.addEventListener('mousedown', e => { if (this.flyger && e.button === 1) { e.preventDefault(); this.drar = true; } });
    addEventListener('mouseup', e => { if (e.button === 1) this.drar = false; });
    addEventListener('contextmenu', e => { if (e.target === duk) e.preventDefault(); });
  }
  // sida, upp och fram räknat från kameran
  flytta(s, u, f) { this.pos.add(new THREE.Vector3(s, u, -f).applyEuler(new THREE.Euler(this.lut, this.vrid, 0, 'YXZ'))); }
  tittar() { return !this.fryst && (this.flyger ? this.drar : !this.haller && document.pointerLockElement === this.duk); }
  titta(dx, dy) {
    this.vrid -= dx * 0.0022;
    this.lut = THREE.MathUtils.clamp(this.lut - dy * 0.0022, -1.55, 1.55);
  }
  stallTill(pos, vrid) { this.pos.fromArray(pos); this.vrid = THREE.MathUtils.degToRad(vrid || 0); this.lut = 0; this.fart = 0; this.hast.set(0, 0, 0); }

  uppdatera(dt) {
    if (this.fryst) dt = 0;   // medan man ändrar sin figur
    const t = this.tangent, ner = c => t.has(c) ? 1 : 0;
    const fram = ner('KeyW') + ner('ArrowUp') - ner('KeyS') - ner('ArrowDown'), sida = ner('KeyD') + ner('ArrowRight') - ner('KeyA') - ner('ArrowLeft');
    const spak = this.sparr ? null : this.spak, snabb = t.has('ShiftLeft') || t.has('ShiftRight') || !!spak?.snabb;   // spaken är styrspaken i pek.js
    const r = new THREE.Vector3(sida, 0, -fram);
    if (r.lengthSq()) r.normalize(); else if (spak) r.set(spak.x, 0, spak.y);
    const g = this.varld.data.granser;
    if (this.flyger) {
      r.applyEuler(new THREE.Euler(this.lut, this.vrid, 0, 'YXZ')).multiplyScalar(snabb ? 60 : 18);
      r.y += (ner('Space') - ner('KeyX')) * (snabb ? 16 : 5);   // upp och ner går lugnare än framåt
      this.hast.lerp(r, 1 - Math.exp(-dt * 9)); if (!r.lengthSq() && this.hast.lengthSq() < 1e-4) this.hast.set(0, 0, 0);   // mjuk start och mjukt stopp
      this.pos.addScaledVector(this.hast, dt);
      this.pos.y = THREE.MathUtils.clamp(this.pos.y, DJUPAST, 200);
    } else if (this.aktiv) {
      r.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.vrid).multiplyScalar(dt * (snabb ? 10 : 4.5));
      if (t.has('Space') && this.pa) { this.fart = 5.2; this.pa = false; }
      // Korta delsteg, så att man inte kan springa rakt genom tunna väggar.
      const n = Math.max(1, Math.ceil(r.length() / 0.12));
      for (let i = 0; i < n; i++) { this.pos.x += r.x / n; this.pos.z += r.z / n; this.krocka(); }
      this.fall(dt);
    }
    this.pos.x = THREE.MathUtils.clamp(this.pos.x, g.x0, g.x1);
    this.pos.z = THREE.MathUtils.clamp(this.pos.z, g.z0, g.z1);
    this.kamera.position.copy(this.pos); this.kamera.position.y += OGON;
    this.kamera.rotation.set(this.lut, this.vrid, 0);
  }
  // Spelarens läge i hindrets egna koordinater, eller null om det är långt bort.
  lokalt(h) {
    const dx = this.pos.x - h.gx, dz = this.pos.z - h.gz;
    if (dx * dx + dz * dz > h.r2) return null;
    return [dx * h.cos - dz * h.sin - h.x, dx * h.sin + dz * h.cos - h.z];
  }
  krocka() {
    for (const h of this.varld.hinder) {
      if (h.inom || (this.iHiss && h.id !== this.iHiss) || h.y1 <= this.pos.y + STEG || h.y0 >= this.pos.y + OGON + 0.15) continue;
      const l = this.lokalt(h); if (!l) continue;
      let [x, z] = l;
      const nx = THREE.MathUtils.clamp(x, -h.hx, h.hx), nz = THREE.MathUtils.clamp(z, -h.hz, h.hz);
      let ux = x - nx, uz = z - nz, a = Math.hypot(ux, uz);
      if (a >= RADIE) continue;
      if (a > 1e-6) { ux *= (RADIE - a) / a; uz *= (RADIE - a) / a; }
      else if (h.hx - Math.abs(x) < h.hz - Math.abs(z)) { ux = Math.sign(x || 1) * (h.hx - Math.abs(x) + RADIE); uz = 0; }
      else { uz = Math.sign(z || 1) * (h.hz - Math.abs(z) + RADIE); ux = 0; }
      this.pos.x += ux * h.cos + uz * h.sin; this.pos.z += -ux * h.sin + uz * h.cos;
    }
  }
  fall(dt) {
    let mark = -Infinity;
    for (const kant of [0.1, 0.4]) {   // finns inget golv alls står man kanske i en smal glipa mellan två rum, så leta lite längre bort
      for (const h of this.varld.hinder) {
        if (h.y1 > this.pos.y + STEG || h.y1 <= mark || (this.iHiss && h.id !== this.iHiss)) continue;
        const l = this.lokalt(h);
        if (l && Math.abs(l[0]) < h.hx + kant && Math.abs(l[1]) < h.hz + kant && (!h.inom || h.inom(...l))) mark = h.y1;
      }
      if (mark > -1e3) break;
    }
    if (mark < -1e3) { mark = 0; this.pos.y = Math.max(0, this.pos.y); }   // utanför rummen under jord hamnar man på marken
    this.fart -= 14 * dt;
    let y = this.pos.y + this.fart * dt;
    if (this.fart > 0) for (const h of this.varld.hinder) {   // slå i taket
      if (h.inom || (this.iHiss && h.id !== this.iHiss) || h.y0 < this.pos.y + OGON || h.y0 > y + OGON + 0.15) continue;
      const l = this.lokalt(h);
      if (l && Math.abs(l[0]) < h.hx && Math.abs(l[1]) < h.hz) { y = this.pos.y; this.fart = 0; }
    }
    this.pa = y <= mark + 0.02 && this.fart <= 0;
    if (this.pa) { y = mark; this.fart = 0; }
    this.pos.y = y;
  }
}
