// Byggläget: markera, flytta, vrida, ändra storlek och namn, lägga till och ta bort.
import * as THREE from 'three';
import { TransformControls } from '../lib/TransformControls.js';
import { TYPER, TYPSNITT } from './varld.js';
import { vrede } from './vrede.js';
import { skriver } from './spelare.js';

const $ = id => document.getElementById(id);
const avrunda = (x, n = 100) => Math.round(x * n) / n;
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Bygg {
  constructor(scen, kamera, duk, varld, spelare, himmel) {
    Object.assign(this, { kamera, duk, varld, spelare, himmel, id: null, pa: false });
    const g = this.grepp = new TransformControls(kamera, duk);
    this.hjalp = g.getHelper(); scen.add(this.hjalp);
    this.ram = new THREE.Box3Helper(new THREE.Box3(), '#ffb300'); this.ram.visible = false; scen.add(this.ram);
    $('manusknapp').onclick = () => this.manus.visa(varld.objekt[this.id]?.dialog);
    g.addEventListener('dragging-changed', e => { varld.pausad = e.value; if (!e.value) this.slappt(); });
    g.addEventListener('objectChange', () => this.ramen());
    varld.vidAndring = () => { this.lista(); if (this.id && !varld.objekt[this.id]) this.markera(null); else this.markera(this.id); };

    duk.addEventListener('pointerdown', e => { if (this.pa && e.button === 0 && !g.axis) this.klick(e); });
    document.querySelectorAll('[data-lage]').forEach(k => k.onclick = () => this.lage(k.dataset.lage));
    $('rutnat').onchange = () => this.rutnat();
    $('angra').onclick = () => varld.angra();
    for (const [typ, t] of Object.entries(TYPER)) $('nya').append(el('button', { textContent: t.namn, onclick: () => this.ny(typ) }));
    $('sok').onchange = () => {
      const id = [...$('allaobjekt').children].find(o => o.value === $('sok').value)?.dataset.id;
      if (id) { this.markera(id); this.flygTill(id); $('sok').value = ''; }
    };
    $('tid').oninput = () => { himmel.tid = $('tid').value % 24; };
    $('tidstopp').onchange = () => { himmel.stopp = $('tidstopp').checked; };
    addEventListener('keydown', e => {
      if (!this.pa || skriver()) return;
      if (e.ctrlKey && e.code === 'KeyZ') { e.preventDefault(); return varld.angra(); }
      if (e.ctrlKey && e.code === 'KeyD') { e.preventDefault(); return this.kopiera(); }
      if (e.ctrlKey) return;
      const l = { Digit1: 'translate', Digit2: 'rotate', Digit3: 'scale' }[e.code];
      if (l) this.lage(l);
      if (e.code === 'Delete') this.taBort();
    });
    this.lage('translate'); this.rutnat();
  }

  vaxla(pa) {
    this.pa = pa; $('panel').hidden = !pa; document.body.classList.toggle('bygger', pa);
    this.varld.rot.traverse(x => { if (x.name === 'byggmarke') x.visible = pa; });
    if (pa) this.lista(); else { this.markera(null); this.dialog.lyssna = null; }
  }
  lage(l) {
    this.grepp.setMode(l); this.grepp.setSpace(l === 'translate' ? 'world' : 'local');
    this.grepp.showX = this.grepp.showZ = l !== 'rotate';
    document.querySelectorAll('[data-lage]').forEach(k => k.classList.toggle('pa', k.dataset.lage === l));
  }
  rutnat() {
    const pa = $('rutnat').checked;
    this.grepp.setTranslationSnap(pa ? 0.5 : null); this.grepp.setRotationSnap(pa ? Math.PI / 12 : null);
  }
  lista() {
    $('allaobjekt').replaceChildren(...Object.entries(this.varld.objekt).map(([id, o]) => {
      const e = el('option', { value: `${o.namn} (${id})` }); e.dataset.id = id; return e;
    }));
  }
  straleFran(e) {
    const r = this.duk.getBoundingClientRect(), s = new THREE.Raycaster();
    s.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.kamera);
    return s;
  }
  klick(e) {
    document.activeElement?.blur();
    if (this.maklare?.oppen && this.straleFran(e).intersectObject(this.maklare.figur, true).length) return $('mtext').focus({ preventScroll: true });
    for (const t of this.straleFran(e).intersectObject(this.varld.rot, true)) {
      let x = t.object; while (x && !x.userData.id) x = x.parent;
      if (x) return this.markera(this.varld.objekt[x.userData.id].last ? null : x.userData.id);
    }
    this.markera(null);
  }
  markera(id) {
    this.id = id; const o = id && this.varld.objekt[id], g = id && this.varld.grupper.get(id);
    if (o && !o.last) this.grepp.attach(g); else this.grepp.detach();
    this.ramen(); this.falt(o);
    this.varld.rot.traverse(x => { if (x.name === 'byggmarke') x.visible = this.pa; });
  }
  ramen() {
    const g = this.id && this.varld.grupper.get(this.id);
    this.ram.visible = !!g; if (g) this.ram.box.setFromObject(g);
  }
  flygTill(id) {
    const o = this.varld.objekt[id], s = this.spelare, a = Math.min(60, Math.max(...o.storlek) * 1.4 + 4);
    s.stallTill([o.pos[0], o.pos[1] + a * 0.6, o.pos[2] + a], 0); s.lut = -0.45;
  }
  slappt() {   // musen släpptes efter ett drag
    const o = this.varld.objekt[this.id], g = this.varld.grupper.get(this.id);
    if (!o || !g) return;
    const steg = $('rutnat').checked && o.storlek.some(s => s >= 2) ? 2 : 100;
    this.andra({
      pos: g.position.toArray().map(x => avrunda(x)),
      rot: avrunda(THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(g.quaternion, 'YXZ').y), 10),
      storlek: o.storlek.map((s, i) => { const k = Math.abs(g.scale.getComponent(i)); return Math.abs(k - 1) < 1e-4 ? s : Math.max(0.05, avrunda(s * k, s < 2 ? 100 : steg)); }),
    });
  }
  andra(bit, id = this.id) {
    const o = { ...this.varld.objekt[id], ...bit };
    for (const k in bit) if (bit[k] === '' || bit[k] === false || bit[k] == null) delete o[k];
    this.varld.andra([{ id, efter: o }]);
    if (id === this.id) this.markera(id);
  }
  nyttId(typ) { let n = 1; while (this.varld.objekt[`${typ}-${n}`]) n++; return `${typ}-${n}`; }
  ny(typ) {
    const t = TYPER[typ], id = this.nyttId(typ);
    const r = this.kamera.getWorldDirection(new THREE.Vector3()), k = this.kamera.position, avst = Math.max(8, Math.max(...t.storlek) * 1.6);
    const m = r.y < -0.08 ? Math.min(60, k.y / -r.y) : avst, runt = x => Math.round(x * 2) / 2;
    r.multiplyScalar(Math.max(m, avst));
    const o = { typ, namn: `${t.namn} ${id.split('-').pop()}`, pos: [runt(k.x + r.x), 0.1, runt(k.z + r.z)], rot: 0, storlek: [...t.storlek], farg: t.farg };
    if (t.skylt) o.skylt = true;
    this.varld.andra([{ id, efter: o }]); this.markera(id);
  }
  kopiera() {
    const o = this.varld.objekt[this.id]; if (!o) return;
    const id = this.nyttId(o.typ), ny = structuredClone(o); delete ny.last;
    ny.pos[0] = avrunda(ny.pos[0] + Math.max(1, Math.min(o.storlek[0], 20)));
    this.varld.andra([{ id, efter: ny }]); this.markera(id);
  }
  taBort() { const id = this.id; if (id && !this.varld.objekt[id].last) { this.markera(null); this.varld.andra([{ id, efter: null }]); this.varld.sagTill('Borttaget. Ctrl+Z ångrar.'); } }

  falt(o) {
    const f = $('valt'); f.hidden = !o; if (!o) return;
    f.onsubmit = e => { e.preventDefault(); document.activeElement.blur(); };
    const rad = (text, e) => el('label', { className: e.className === 'tre' ? 'hog' : '' }, text, e);
    const text = (k, typ = 'text') => el('input', { type: typ, value: o[k] ?? '', onchange: e => this.andra({ [k]: e.target.value }) });
    const farg = (k, std) => el('input', { type: 'color', value: o[k] || std, onchange: e => this.andra({ [k]: e.target.value }) });
    const val = (k, lista, tomt) => {
      const alla = o[k] && !lista.includes(o[k]) ? [o[k], ...lista] : lista;
      const s = el('select', { onchange: e => this.andra({ [k]: e.target.value }) }, ...(tomt ? [el('option', { value: '', textContent: tomt })] : []), ...alla.map(x => el('option', { value: x, textContent: x })));
      s.value = o[k] || (tomt ? '' : lista[0]); return s;
    };
    const kryss = (k, t) => el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: !!o[k], onchange: e => this.andra({ [k]: e.target.checked }) }), t);
    const tre = (k, minst) => el('div', { className: 'tre' }, ...o[k].map((x, i) => el('input', { type: 'number', step: 0.1, value: x, ariaLabel: `${k} ${i + 1}`, onchange: e => {
      const v = [...this.varld.objekt[this.id][k]], n = Number(e.target.value); v[i] = Number.isFinite(n) ? Math.max(minst, n) : v[i]; this.andra({ [k]: v });
    } })));
    const barn = [rad('Namn', text('namn')), rad('Typ', el('span', { textContent: TYPER[o.typ]?.namn || o.typ })),
      rad('Plats x y z', tre('pos', -500)), rad('Bredd höjd djup', tre('storlek', 0.05)),
      rad('Vridning', el('input', { type: 'number', step: 5, value: o.rot || 0, onchange: e => this.andra({ rot: Number(e.target.value) || 0 }) })),
      rad('Färg', farg('farg', '#b8b8b8'))];
    if (!['lykta', 'scen', 'skarm'].includes(o.typ)) barn.push(rad('Textur', val('textur', Object.keys(this.varld.rev.texturer), 'Ingen')));
    if (o.typ === 'skarm') {
      barn.push(rad('Visar', val('media', Object.keys(this.varld.media), 'Inget')));
      if (this.varld.media[o.media] === 'video') {
        const id = this.id, d = this.dialog;
        barn.push(rad('Volym', vrede(o.volym ?? 7, v => { this.varld.volym[id] = v; this.varld.stallVrede(id, v); }, v => { delete this.varld.volym[id]; this.andra({ volym: v }, id); })),
          el('button', { type: 'button', textContent: d.lyssna === id ? 'Tysta' : 'Provlyssna', onclick: e => { d.lyssna = d.lyssna === id ? null : id; e.target.textContent = d.lyssna ? 'Tysta' : 'Provlyssna'; } }));
      }
    }
    if (o.typ === 'scen') barn.push(rad('Dialog', val('dialog', Object.keys(this.varld.dialoger), 'Ingen')),
      el('button', { type: 'button', textContent: 'Redigera dialogen', onclick: () => this.manus.visa(o.dialog) }));
    barn.push(kryss('skylt', 'Skylt med namnet'));
    if (o.skylt) barn.push(rad('Typsnitt', val('typsnitt', TYPSNITT)), rad('Textfärg', farg('skyltfarg', '#ffffff')), rad('Skyltfärg', farg('skyltbakgrund', '#26282c')));
    barn.push(kryss('last', 'Låst, går inte att klicka på'),
      el('div', { className: 'rad' }, el('button', { type: 'button', textContent: 'Kopiera', title: 'Ctrl+D', onclick: () => this.kopiera() }),
        el('button', { type: 'button', textContent: 'Ta bort', title: 'Delete', disabled: !!o.last, onclick: () => this.taBort() })));
    f.replaceChildren(...barn);
  }
}
