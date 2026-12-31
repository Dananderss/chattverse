// Spelar upp dialoger, ritar pratbubblan och sköter ljudet på skärmarna.
import { iRummet } from './underjord.js';
import * as THREE from 'three';
import { HUMOR, kontur } from './replik.js';
import { Klipp, youtube } from './klipp.js';

const $ = id => document.getElementById(id);
const MITT = new THREE.Vector2();

export class Dialog {
  constructor(varld, kamera, duk, spelare) {
    Object.assign(this, { varld, kamera, spelare, paus: false, nu: null, nara: null, sikte: null, tid: 0 });
    this.klipp = new Klipp(spelare); this.naraKlipp = null;
    this.stilla = matchMedia('(prefers-reduced-motion: reduce)');
    this.strale = new THREE.Raycaster(); this.strale.far = 6;
    $('rpaus').onclick = () => this.pausa(); $('rslut').onclick = () => this.avbryt();
    duk.addEventListener('wheel', e => { if (this.sikte) { e.preventDefault(); this.vrid(-Math.sign(e.deltaY) * 0.5); } }, { passive: false });
    // Så länge man håller i vredet styr musen bara vredet och inte kameran.
    duk.addEventListener('mousedown', e => { this.haller = spelare.haller = e.button === 0 && !!this.sikte; });
    addEventListener('mouseup', e => { if (e.button === 0) this.haller = spelare.haller = false; });
    addEventListener('blur', () => { this.haller = spelare.haller = false; });
    addEventListener('mousemove', e => { if (this.haller) this.vrid((e.movementX - e.movementY) / 40); });
  }

  tryck() {   // tangenten E
    if (this.nu) return this.visa(this.nu.i + 1);
    if (this.nara) this.spela(this.varld.dialoger[this.varld.objekt[this.nara].dialog], this.nara);
    else if (this.naraKlipp) this.klipp.visa(this.varld.objekt[this.naraKlipp]);
  }
  // scen är platsen man måste vara nära. Utan den spelas dialogen var man än är.
  spela(d, scen = null, i = 0) { this.avbryt(); this.nu = { d, scen }; this.visa(i); }
  pausa(pa = !this.paus) {   // tangenten Q
    if (!this.nu && pa) return;
    this.paus = pa; $('rpaus').textContent = pa ? 'Fortsätt' : 'Pausa'; $('replik').classList.toggle('pausad', pa);
    if (pa) this.ljud?.suspend(); else this.ljud?.resume();
  }
  avbryt() { this.pausa(false); this.volym?.disconnect(); this.stang(); this.nu = null; }

  visa(i) {
    const n = this.nu, r = n.d.repliker[i];
    this.stang(); this.pausa(false);
    if (!r) { this.nu = null; return; }
    n.i = i; n.r = r; n.kvar = 1.8 + r.text.length * 0.07; n.prat = r.humor === 'skratt' ? n.kvar * 0.7 : 0.25 + r.text.length * 0.055;
    n.figur = n.d.figur || this.varld.grupper.get(n.d.roller[r.vem]);
    const vem = document.createElement('b'); vem.textContent = r.vem;
    $('repliktext').replaceChildren(vem, r.text); $('replik').hidden = false;
    $('bubbeltext').textContent = r.text;
    const b = $('bubbla'); b.hidden = false; n.matt = [b.offsetWidth, b.offsetHeight]; b.hidden = true;
    this.prata(r);
  }
  stang() {
    $('replik').hidden = $('bubbla').hidden = true;
    const h = this.nu?.figur?.getObjectByName('huvud'); if (h) { h.rotation.x = 0; h.position.y = this.nu.y ?? h.position.y; }
    if (this.nu) this.nu.y = undefined;
  }
  // Korta påhittade ljud, ett per stavelse. Humöret styr tonhöjd och styrka.
  prata(r) {
    const c = this.ljud ??= new AudioContext(), f = HUMOR[r.humor] || HUMOR.lugn;
    const ton = (Object.keys(this.nu.d.roller).indexOf(r.vem) > 0 ? 150 : 105) * f.ton;
    this.volym?.disconnect(); this.volym = c.createGain(); this.volym.connect(c.destination); this.volym.gain.value = 0.05 * f.styrka;
    const antal = Math.min(40, (r.text.match(/[aeiouyåäö]+/gi) || ['a']).length);
    for (let i = 0; i < antal; i++) {
      const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * this.nu.prat / antal;
      o.type = r.humor === 'viskar' ? 'triangle' : 'sawtooth'; o.frequency.value = ton * (0.9 + Math.random() * 0.3);
      if (r.humor === 'ledsen') o.frequency.linearRampToValueAtTime(ton * 0.75, t + 0.1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02); g.gain.linearRampToValueAtTime(0, t + 0.09);
      o.connect(g).connect(this.volym); o.start(t); o.stop(t + 0.1);
    }
  }

  // Bubblan fästs vid huvudets viloläge, så att den står still medan huvudet rör sig.
  bubbla(n) {
    const p = n.figur.localToWorld(new THREE.Vector3(0, n.y + 0.62, 0)).project(this.kamera), b = $('bubbla'), [w, h] = n.matt;
    b.hidden = p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.3;
    if (b.hidden) return;
    const x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight, kant = 24;
    const v0 = $('maklare').hidden ? kant : 354, h0 = innerWidth - w - ($('panel').hidden ? kant : 314);   // inte under panelerna
    const vx = THREE.MathUtils.clamp(x - w / 2, v0, Math.max(v0, h0)), vy = THREE.MathUtils.clamp(y - h - 22, kant, Math.max(kant, innerHeight - h - 160));
    b.style.transform = `translate(${Math.round(vx)}px,${Math.round(vy)}px)`;
    const [form, pil] = $('bubbelram').children, humor = n.r.humor;
    form.setAttribute('d', kontur(w, h, humor, this.stilla.matches ? 0 : this.tid, n.prat > 0));
    form.setAttribute('stroke-dasharray', humor === 'viskar' ? '5 6' : '');
    const px = THREE.MathUtils.clamp(x - vx, 24, w - 24);
    pil.setAttribute('d', `M${px - 9} ${h - 2}L${px} ${h + 20}L${px + 9} ${h - 2}`);
  }

  // ------------------------------------------------------------ volymvredet
  styrka(id) { return this.varld.volym[id] ?? this.varld.objekt[id].volym ?? 7; }
  vrid(d) {
    const id = this.sikte; if (!id) return;
    this.varld.volym[id] = Math.round(THREE.MathUtils.clamp(this.styrka(id) + d, 0, 10) * 10) / 10;
    this.varld.stallVrede(id, this.styrka(id));
  }
  siktaPaVrede(igang) {
    const vreden = igang && !this.nu ? [...this.varld.grupper.values()].map(g => g.getObjectByName('vredesyta')).filter(Boolean) : [];
    this.strale.setFromCamera(MITT, this.kamera);
    const t = this.strale.intersectObjects(vreden, false)[0];
    if (!this.haller || !igang) this.sikte = t ? t.object.parent.userData.id : null;
  }

  uppdatera(dt, pos, igang) {
    if (!this.paus) this.tid += dt;
    this.nara = this.naraKlipp = null; let narmast = Infinity, plats = '', yta = Infinity;
    for (const [id, o] of Object.entries(this.varld.objekt)) {
      const dx = pos.x - o.pos[0], dz = pos.z - o.pos[2];
      if (o.typ === 'scen' && this.varld.dialoger[o.dialog] && Math.hypot(dx, dz) < Math.max(o.storlek[0], o.storlek[2]) / 2 && Math.abs(pos.y - o.pos[1]) < 3) this.nara = id;
      if (o.lank && Math.hypot(dx, dz) < Math.min(narmast, Math.max(o.storlek[0], o.storlek[2]) / 2 + 2) && Math.abs(pos.y - o.pos[1]) < 3 && youtube(o.lank)) { this.naraKlipp = id; narmast = Math.hypot(dx, dz); }
      if (o.typ === 'rum' ? iRummet(o, pos) : o.skylt && pos.y > o.pos[1] - 1 && o.storlek[0] * o.storlek[2] < yta) {
        const r = THREE.MathUtils.degToRad(o.rot || 0), x = dx * Math.cos(r) - dz * Math.sin(r), z = dx * Math.sin(r) + dz * Math.cos(r);
        if (Math.abs(x) < o.storlek[0] / 2 && Math.abs(z) < o.storlek[2] / 2) { plats = o.namn; yta = o.storlek[0] * o.storlek[2]; }
      }
    }
    if (!plats && pos.y > -1 && Math.abs(pos.x) < 30 && Math.abs(pos.z) < 30 && this.varld.objekt.torget) plats = this.varld.objekt.torget.namn;
    $('plats').textContent = plats;
    this.siktaPaVrede(igang);
    $('tips').textContent = !igang ? this.byggtext?.() || '' : this.sikte ? 'Vrid med mushjulet, eller håll vänster musknapp och dra' : this.nu ? (this.paus ? 'Pausad. Q: fortsätt, E: nästa replik' : 'E: nästa replik, Q: pausa') : this.nara ? 'E: lyssna' : this.naraKlipp ? 'E: spela klippet' : '';

    const n = this.nu;
    if (n) {
      const s = n.scen && this.varld.objekt[n.scen];
      if (n.scen && (!s || Math.hypot(pos.x - s.pos[0], pos.z - s.pos[2]) > Math.max(s.storlek[0], s.storlek[2]) + 4)) this.avbryt();
      else {
        if (!this.paus) { n.kvar -= dt; n.prat -= dt; }
        const h = n.figur?.getObjectByName('huvud');
        if (h) {
          n.y ??= h.position.y;
          const gap = n.prat > 0 && !this.paus ? Math.abs(Math.sin(n.prat * 16)) : 0;
          h.position.y = n.y + gap * 0.09; h.rotation.x = -gap * 0.18;
          this.bubbla(n);
        }
        if (n.kvar <= 0) this.visa(n.i + 1);
      }
    }
    // Ljudet beror på både vredet och avståndet. Videon spelas bara i närheten.
    for (const [id, g] of this.varld.grupper) if (this.varld.objekt[id].typ === 'skarm') g.traverse(x => {
      const v = x.userData.video; if (!v) return;
      const a = g.position.distanceTo(pos);
      if (a < 60 && (igang || this.lyssna === id)) {
        v.volume = THREE.MathUtils.clamp(1 - a / 40, 0, 1) ** 2 * this.styrka(id) / 10 * (this.nu && !this.paus ? 0.06 : 1);
        if (v.paused && !x.userData.startar) { x.userData.startar = true; v.play().catch(() => {}).finally(() => { x.userData.startar = false; }); }
      } else if (!v.paused) v.pause();
    });
  }
}
