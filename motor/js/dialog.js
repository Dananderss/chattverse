// Spelar upp dialoger ur privat/exempel/exempel.json och sköter ljud och video på skärmarna.
import * as THREE from 'three';

const $ = id => document.getElementById(id);

export class Dialog {
  constructor(varld, kamera) { Object.assign(this, { varld, kamera, nu: null, nara: null }); }

  tryck() {   // tangenten E
    if (this.nu) return this.visa(this.nu.i + 1);
    if (!this.nara) return;
    this.nu = { id: this.nara, d: this.varld.dialoger[this.varld.objekt[this.nara].dialog] };
    this.visa(0);
  }
  visa(i) {
    const n = this.nu, r = n.d.repliker[i];
    this.stang();
    if (!r) { this.nu = null; return; }
    n.i = i; n.kvar = 1.3 + r.text.length * 0.06; n.prat = r.skratt ? n.kvar * 0.7 : r.text.length * 0.055;
    n.figur = this.varld.grupper.get(n.d.roller[r.vem]);
    const vem = document.createElement('b'); vem.textContent = r.vem;
    $('replik').replaceChildren(vem, r.text); $('replik').hidden = false;
    $('bubbla').textContent = r.text;
    this.prata(r);
  }
  stang() {
    $('replik').hidden = $('bubbla').hidden = true;
    const h = this.nu?.figur?.getObjectByName('huvud'); if (h) { h.rotation.x = 0; h.position.y = this.nu.y ?? h.position.y; }
    if (this.nu) this.nu.y = undefined;
  }
  // Korta påhittade ljud, ett per stavelse. Byts mot riktiga röster senare.
  prata(r) {
    const c = this.ljud ??= new AudioContext(), ton = Object.keys(this.nu.d.roller).indexOf(r.vem) ? 150 : 105;
    this.volym?.disconnect(); this.volym = c.createGain(); this.volym.connect(c.destination); this.volym.gain.value = 0.05;
    const antal = Math.min(40, (r.text.match(/[aeiouyåäö]+/gi) || ['a']).length);
    for (let i = 0; i < antal; i++) {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * this.nu.prat / antal;
      o.type = 'sawtooth'; o.frequency.value = ton * (0.9 + Math.random() * 0.3) * (r.skratt ? 1.5 : 1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.09);
      o.connect(g).connect(this.volym); o.start(t); o.stop(t + 0.1);
    }
  }

  uppdatera(dt, pos, igang) {
    this.nara = null; let plats = '', yta = Infinity;
    for (const [id, o] of Object.entries(this.varld.objekt)) {
      const dx = pos.x - o.pos[0], dz = pos.z - o.pos[2];
      if (o.typ === 'scen' && this.varld.dialoger[o.dialog] && Math.hypot(dx, dz) < Math.max(o.storlek[0], o.storlek[2]) / 2) this.nara = id;
      if (o.skylt && o.storlek[0] * o.storlek[2] < yta) {
        const r = THREE.MathUtils.degToRad(o.rot || 0), x = dx * Math.cos(r) - dz * Math.sin(r), z = dx * Math.sin(r) + dz * Math.cos(r);
        if (Math.abs(x) < o.storlek[0] / 2 && Math.abs(z) < o.storlek[2] / 2) { plats = o.namn; yta = o.storlek[0] * o.storlek[2]; }
      }
    }
    if (!plats && Math.abs(pos.x) < 30 && Math.abs(pos.z) < 30 && this.varld.objekt.torget) plats = this.varld.objekt.torget.namn;
    $('plats').textContent = plats;
    $('tips').textContent = !igang ? '' : this.nu ? 'E: nästa replik' : this.nara ? 'E: lyssna' : '';

    const n = this.nu;
    if (n) {
      const s = this.varld.objekt[n.id];
      if (!s || Math.hypot(pos.x - s.pos[0], pos.z - s.pos[2]) > Math.max(s.storlek[0], s.storlek[2]) + 4) { this.volym?.disconnect(); this.stang(); this.nu = null; }
      else {
        n.kvar -= dt; n.prat -= dt;
        const h = n.figur?.getObjectByName('huvud');
        if (h) {
          n.y ??= h.position.y;
          const gap = n.prat > 0 ? Math.abs(Math.sin(n.prat * 16)) : 0;
          h.position.y = n.y + gap * 0.09; h.rotation.x = -gap * 0.18;
          const p = h.getWorldPosition(new THREE.Vector3()); p.y += 0.6; p.project(this.kamera);
          const b = $('bubbla'); b.hidden = p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1;
          b.style.transform = `translate(${(p.x + 1) / 2 * innerWidth}px,${(1 - p.y) / 2 * innerHeight}px) translate(-50%,-100%)`;
        }
        if (n.kvar <= 0) this.visa(n.i + 1);
      }
    }
    // Videon spelas bara i närheten och hörs svagare på avstånd.
    for (const [id, g] of this.varld.grupper) if (this.varld.objekt[id].typ === 'skarm') g.traverse(x => {
      const v = x.userData.video; if (!v) return;
      const a = g.position.distanceTo(pos);
      if (igang && a < 60) {
        v.volume = this.nu ? 0.03 : THREE.MathUtils.clamp(1 - a / 40, 0, 1) ** 2 * 0.7;
        if (v.paused && !x.userData.startar) { x.userData.startar = true; v.play().catch(() => {}).finally(() => { x.userData.startar = false; }); }
      } else if (!v.paused) v.pause();
    });
  }
}
