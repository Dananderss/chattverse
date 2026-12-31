// Din egen kropp. I spelläget en hel figur, i byggläget bara ett flygande huvud. Samma klass ritar gästens kropp.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { tal } from './falt.js';
import { BYXOR, FLYG, FRISYRER, HAR, HUD, TILLBEHOR, byggFlyg } from './figur.js';

const $ = id => document.getElementById(id), OGON = 1.65;
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
// Ritar inget men kastar skugga, så att ditt eget huvud inte skymmer sikten i förstaperson.
const OSYNLIG = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });

export class Kropp {
  constructor(scen, varld, utseende) {
    Object.assign(this, { varld, grupp: new THREE.Group(), fas: 0, gang: 0, forr: null }); this.grupp.rotation.order = 'YXZ'; scen.add(this.grupp); this.klad(utseende);
  }
  klad(u) {
    this.utseende = u; this.slang(); this.u = { farg: '#3f6f8f', ...u, typ: 'figur', storlek: [u.bredd ?? 1, 1.8, 1] };
    this.figur = this.varld.losFigur({ ...this.u, pos: [0, 0, 0] }); this.flyg = byggFlyg(this.varld, this.u); this.figur.getObjectByName('huvud').add(this.flyg); this.grupp.add(this.figur);
    this.figur.traverse(x => { if (x.isMesh) x.userData.mat = x.material; });
  }
  slang() { this.figur?.traverse(x => x.geometry?.dispose()); this.figur?.removeFromParent(); }
  bort() { this.slang(); this.skylt?.material.map.dispose(); this.skylt?.material.dispose(); this.grupp.removeFromParent(); }
  // lage: { pos (fötterna), vrid, lut, flyger }. Med huvudlos syns inte huvudet, bara dess skugga.
  uppdatera(dt, { pos, vrid, lut, flyger }, huvudlos = false) {
    const f = this.figur, g = this.grupp, h = 1.8, topp = f.getObjectByName('huvud');
    const fart = this.forr && dt > 0 ? Math.min(12, Math.hypot(pos.x - this.forr.x, pos.z - this.forr.z) / dt) : 0; (this.forr ??= new THREE.Vector3()).copy(pos);
    this.gang += ((flyger ? 0 : Math.min(1, fart / 4.5)) - this.gang) * Math.min(1, dt * 10); this.fas += dt * (4 + fart * 1.3);
    const svang = Math.sin(this.fas) * 0.65 * this.gang;
    for (const x of f.children) {
      const l = x.userData.led;
      if (l) { const v = svang * l.hall, a = l.y - l.langd / 2; x.rotation.x = v; x.position.set(x.position.x, l.y - Math.cos(v) * (l.y - a), -Math.sin(v) * (l.y - a)); }
      x.visible = !flyger || x === topp || !!x.userData.huvud;
    }
    this.flyg.visible = flyger;
    for (const x of this.flyg.children) { if (x.userData.snurr) x.rotation.y += dt * 22; if (x.userData.vinge) x.rotation.z = x.userData.vinge * (0.25 + Math.sin(performance.now() / 110) * 0.45); }
    f.traverse(x => { if (x.isMesh && x.userData.mat) { let del = x; while (del.parent !== f) del = del.parent; x.material = huvudlos && (del === topp || del.userData.huvud) ? OSYNLIG : x.userData.mat; } });
    const s = flyger ? this.u.huvudstorlek ?? 1 : 1; g.position.copy(pos); g.rotation.set(flyger ? -lut : 0, vrid + Math.PI, 0); g.scale.setScalar(s);
    topp.rotation.x = flyger ? 0 : -lut * 0.6;
    if (flyger) { g.position.y += OGON + Math.sin(performance.now() / 500) * 0.03; f.position.set(0, -h * 0.8, 0); }
    else f.position.set(0, 0, huvudlos ? -0.17 : 0);   // i förstaperson står kroppen lite bakom ögonen, så att man ser den när man tittar ner
  }
  namnskylt(namn) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 256; c.height = 56;
    x.font = '600 30px Segoe UI, Arial'; const b = Math.min(250, x.measureText(namn).width + 28); x.fillStyle = '#1d1f23cc'; x.beginPath(); x.roundRect(128 - b / 2, 4, b, 48, 12); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(namn, 128, 29, 236);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.skylt = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); this.skylt.scale.set(1.3, 0.285, 1); this.grupp.add(this.skylt);
  }
}

export class Jag {
  constructor({ scen, kamera, duk, varld, spelare, jag }) {
    Object.assign(this, { scen, kamera, duk, varld, spelare, namn: jag.namn, gast: jag.gast, bygg: jag.bygg, fraga: jag.fraga, utseende: jag.figur, tredje: false, redigerar: false, sida: 0.5 });
    this.kropp = new Kropp(scen, varld, this.utseende); this.strale = new THREE.Raycaster();
    $('jagstang').onclick = () => this.redigera(false);
    $('jagvy').onclick = () => { this.huvud = !this.huvud; this.rita(); };
    duk.addEventListener('pointerdown', e => { if (this.redigerar && e.button === 0) { e.stopImmediatePropagation(); this.drar = true; } }, true);
    addEventListener('pointerup', () => { this.drar = false; }); addEventListener('pointermove', e => { if (this.drar) this.sida -= e.movementX * 0.01; });
  }
  redigera(pa) {
    if (this.redigerar === pa) return;
    this.redigerar = this.spelare.fryst = pa; this.huvud = this.spelare.flyger; this.sida = 0.5; $('jag').hidden = !pa; document.body.classList.toggle('jag', pa); this.spelare.tangent.clear();
    if (pa) { document.exitPointerLock?.(); this.rita(); $('jagstatus').textContent = ''; }
  }
  satt(k, v) {
    const u = structuredClone(this.utseende);
    if (k.startsWith('tillbehor.')) { u.tillbehor = { ...u.tillbehor }; if (v === null) delete u.tillbehor[k.slice(10)]; else u.tillbehor[k.slice(10)] = v; } else if (v === null || v === '') delete u[k]; else u[k] = v;
    this.utseende = u; this.kropp.klad(u); this.rita(); clearTimeout(this.sparTid); this.sparTid = setTimeout(() => this.spara(), 400);
  }
  async spara() { try { await hamta('/api/figur', { figur: this.utseende }); $('jagstatus').textContent = 'Sparat'; } catch (e) { $('jagstatus').textContent = `Inte sparat: ${e.message}`; } }
  rita() {
    const u = this.utseende, rad = (t, e) => el('label', {}, t, e), farg = (k, std) => el('input', { type: 'color', value: (k.startsWith('tillbehor.') ? u.tillbehor?.[k.slice(10)] : u[k]) || std, onchange: e => this.satt(k, e.target.value) });
    const val = (k, alla, tom) => el('select', { onchange: e => this.satt(k, e.target.value) }, ...(tom ? [el('option', { value: '', textContent: tom })] : []), ...alla.map(x => el('option', { value: x, textContent: x, selected: u[k] === x })));
    const tillbehor = nycklar => nycklar.map(k => { const [namn, std] = TILLBEHOR[k], pa = !!u.tillbehor?.[k]; return el('div', { className: 'tillbehor' }, el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: pa, onchange: e => this.satt(`tillbehor.${k}`, e.target.checked ? std : null) }), namn), ...(pa ? [farg(`tillbehor.${k}`, std)] : [])); });
    const pa = ['glasogon', 'hatt', 'keps', 'mustasch', 'skagg'], ruta = (t, ...b) => el('fieldset', {}, el('legend', { textContent: t }), ...b);
    const reglage = (t, k, min, max) => rad(t, tal({ varde: u[k] ?? 1, titel: t, min, max, jamnt: 0.1, vidDrag: x => this.kropp.klad({ ...u, [k]: x }), vidSlut: () => {}, vidKlar: x => this.satt(k, x === 1 ? null : x) }));
    $('jagvy').textContent = this.huvud ? 'Visa kroppen' : 'Visa huvudet';
    $('jagfalt').replaceChildren(ruta('Huvudet', rad('Hud', farg('hud', HUD)), rad('Frisyr', val('frisyr', FRISYRER)), rad('Hårfärg', farg('harfarg', HAR)), ...tillbehor(pa)),
      this.huvud ? ruta('När du flyger', rad('Flyger med', val('flyg', Object.keys(FLYG))), rad('Färg', farg('flygfarg', FLYG[u.flyg] ?? FLYG.Propeller)), reglage('Storlek', 'huvudstorlek', 0.5, 2.5))
        : ruta('Kroppen', rad('Tröja', farg('farg', '#3f6f8f')), rad('Mönster', val('textur', Object.keys(this.varld.rev.texturer), 'Inget')), rad('Byxor', farg('byxfarg', BYXOR)), reglage('Bredd', 'bredd', 0.7, 1.5), ...tillbehor(Object.keys(TILLBEHOR).filter(k => !pa.includes(k)))));
  }
  // Körs efter att spelaren har flyttat sig och ställt kameran i ögonhöjd.
  uppdatera(dt, igang) {
    const s = this.spelare, k = this.kamera, flyger = this.redigerar ? this.huvud : s.flyger, ute = this.redigerar || this.tredje;
    this.kropp.grupp.visible = igang;
    let nara = !ute;
    if (ute) {
      const fran = k.position.clone(), riktning = new THREE.Vector3(); let avst;
      if (this.redigerar) { if (!flyger) fran.y -= 0.7; avst = flyger ? 1.7 * Math.max(1, this.utseende.huvudstorlek ?? 1) : 3.1; riktning.set(-Math.sin(s.vrid + this.sida), 0.12, -Math.cos(s.vrid + this.sida)); }
      else { avst = flyger ? 2.4 : 3.2; fran.y += 0.25; riktning.set(0.12, 0.05, 1).applyEuler(k.rotation); }
      riktning.normalize(); this.strale.set(fran, riktning); this.strale.far = avst + 0.3;
      const hit = this.strale.intersectObject(this.varld.rot, true).find(x => x.object.name !== 'byggmarke'); if (hit) avst = Math.max(0.2, Math.min(avst, hit.distance - 0.25));
      k.position.copy(fran).addScaledVector(riktning, avst); if (this.redigerar) k.lookAt(fran); nara = !this.redigerar && avst < 0.9;
    }
    // Det flygande huvudet är du själv i förstaperson, så då syns det bara för andra.
    if (nara && flyger) this.kropp.grupp.visible = false;
    this.kropp.uppdatera(dt, { pos: s.pos, vrid: s.vrid, lut: this.redigerar ? 0 : s.lut, flyger }, nara);
  }
}
