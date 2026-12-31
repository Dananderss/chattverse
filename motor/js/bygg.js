// Byggläget: markera, flytta, vrida, ändra storlek och namn, lägga till och ta bort.
import * as THREE from 'three';
import { TransformControls } from '../lib/TransformControls.js';
import { TYPER, TYPSNITT } from './varld.js';
import { vrede } from './vrede.js';
import { tal } from './falt.js';
import { kategori } from './kategori.js';
import { Modal, ORD, TECKEN } from './modal.js';
import { skriver } from './spelare.js';

const $ = id => document.getElementById(id);
const avrunda = (x, n = 100) => Math.round(x * n) / n;
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Bygg {
  constructor(scen, kamera, duk, varld, spelare, himmel) {
    Object.assign(this, { kamera, duk, varld, spelare, himmel, id: null, pa: false });
    const g = this.grepp = new TransformControls(kamera, duk);
    this.hjalp = g.getHelper(); scen.add(this.hjalp);
    g.setColors('#ff3653', '#2c8fff', '#8adb00', '#ffff40');   // som i Blender: X röd, Y grön, Z blå och uppåt
    this.modal = new Modal(this); this.oppna = new Set();
    this.ram = new THREE.Box3Helper(new THREE.Box3(), '#ffb300'); this.ram.visible = false; scen.add(this.ram);
    $('manusknapp').onclick = () => this.manus.visa(varld.objekt[this.id]?.dialog);
    g.addEventListener('dragging-changed', e => { varld.pausad = e.value; if (!e.value) this.slappt(); });
    g.addEventListener('objectChange', () => this.ramen());
    varld.vidAndring = () => { this.lista(); this.stegen(); if (this.id && !varld.objekt[this.id]) this.markera(null); else this.markera(this.id); };

    duk.addEventListener('pointerdown', e => { if (this.pa && e.button === 0 && !g.axis) this.klick(e); });
    document.querySelectorAll('[data-lage]').forEach(k => k.onclick = () => this.lage(k.dataset.lage));
    $('rutnat').onchange = () => this.rutnat();
    $('angra').onclick = () => this.angra(-1); $('gorom').onclick = () => this.angra(1);
    for (const [typ, t] of Object.entries(TYPER)) $('nya').append(el('button', { textContent: t.namn, onclick: () => this.ny(typ) }));
    $('sok').oninput = () => this.lista(true);
    $('sok').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('sok').blur(); $('lista').querySelector('button')?.click(); } if (e.key === 'Escape') { $('sok').value = ''; $('sok').blur(); this.lista(true); } };
    // En knapp som man just klickat på ska inte tryckas igen av mellanslag, som flyger uppåt.
    addEventListener('click', e => { if (this.pa && e.detail && !document.querySelector('dialog[open]')) e.target.closest?.('button,summary,input[type=checkbox]')?.blur(); });
    addEventListener('keyup', e => { if (e.code === 'Space' && this.pa && !skriver() && document.activeElement?.matches('button,summary')) e.preventDefault(); });
    $('tid').oninput = () => { himmel.tid = $('tid').value % 24; };
    $('tidstopp').onchange = () => { himmel.stopp = $('tidstopp').checked; };
    addEventListener('keydown', e => {
      if (!this.pa || skriver()) return;
      if (e.ctrlKey && (e.code === 'KeyZ' || e.code === 'KeyY')) { e.preventDefault(); return this.angra(e.code === 'KeyY' || e.shiftKey ? 1 : -1); }
      if (e.ctrlKey && e.code === 'KeyD') { e.preventDefault(); return this.kopiera(); }
      if (e.ctrlKey) return;
      const l = { Digit1: 'translate', Digit2: 'rotate', Digit3: 'scale' }[e.code];
      if (l) this.lage(l);
      if (e.repeat) return;
      const m = { KeyG: 'flytta', KeyR: 'vrid', KeyF: 'storlek' }[e.code];
      if (m) { e.preventDefault(); return this.modal.starta(m); }
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'End') { e.preventDefault(); this.pafot(); }
      if (e.code === 'NumpadDecimal' && this.id) this.flygTill(this.id);
      if (e.code === 'Delete') this.taBort();
    });
    this.lage('translate'); this.rutnat();
  }

  vaxla(pa) {
    this.modal.slut(false); this.pa = pa; $('panel').hidden = !pa; document.body.classList.toggle('bygger', pa);
    this.varld.rot.traverse(x => { if (x.name === 'byggmarke') x.visible = pa; });
    if (pa) { this.lista(); this.stegen(); } else { this.markera(null); this.dialog.lyssna = null; }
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
  lista(tvinga = false) {
    if (!this.pa) return;
    const sok = $('sok').value.trim().toLowerCase(), grupper = {}, sort = (a, b) => a.localeCompare(b, 'sv', { numeric: true });
    for (const [id, o] of Object.entries(this.varld.objekt)) {
      const k = kategori(o, id); if (!sok || `${o.namn} ${id} ${k}`.toLowerCase().includes(sok)) (grupper[k] ??= []).push([o.namn, id]);
    }
    const nyckel = JSON.stringify([sok, grupper]); if (nyckel === this.listnyckel && !tvinga) return this.markeraILista();
    this.listnyckel = nyckel;
    const alla = Object.keys(grupper).sort(sort);
    $('lista').replaceChildren(...alla.map(k => {
      // Heter flera likadant får de sitt nummer efter namnet, så att de går att skilja åt.
      const antal = {}; for (const [n] of grupper[k]) antal[n] = (antal[n] || 0) + 1;
      const rader = grupper[k].map(([n, id]) => [antal[n] > 1 ? `${n} ${id.match(/\d+$/)?.[0] ?? '1'}` : n, id]).sort((a, b) => sort(a[0], b[0]) || sort(a[1], b[1]));
      const d = el('details', { open: !!sok || this.oppna.has(k) }, el('summary', {}, k, el('small', { textContent: rader.length })), ...rader.map(([n, id]) => {
        const b = el('button', { type: 'button', textContent: n, title: id, onclick: () => { this.markera(id); this.flygTill(id); } }); b.dataset.id = id; return b;
      }));
      d.ontoggle = () => { if (!$('sok').value) this.oppna[d.open ? 'add' : 'delete'](k); };
      return d;
    }), ...(alla.length ? [] : [el('p', { className: 'svag', textContent: 'Inget objekt heter så.' })]));
    this.markeraILista();
  }
  markeraILista() { for (const b of $('lista').querySelectorAll('button')) b.classList.toggle('pa', b.dataset.id === this.id); }
  stegen() { $('angra').disabled = !this.varld.historik.length; $('gorom').disabled = !this.varld.framtid.length; }
  angra(hall) { const id = this.varld.angra(hall); if (id) this.markera(this.varld.objekt[id] ? id : null); this.stegen(); }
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
    this.ramen(); this.falt(o); this.markeraILista();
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
  // Visar en ändring direkt utan att spara den. Sparas gör den med andra().
  forhandsvisa(bit) {
    const g = this.varld.grupper.get(this.id), o = this.varld.objekt[this.id]; if (!g) return;
    if (bit.pos) g.position.fromArray(bit.pos);
    if (bit.rot !== undefined) g.rotation.set(0, THREE.MathUtils.degToRad(bit.rot), 0);
    if (bit.storlek) g.scale.fromArray(bit.storlek.map((s, i) => s / o.storlek[i]));
    g.updateMatrixWorld(true); this.ramen();
  }
  // Höjden på det som finns rakt under en punkt, räknat från y och neråt.
  ytaUnder(x, z, y, utom = null) {
    const s = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)), g = [...this.varld.grupper].filter(([id]) => id !== utom && this.varld.objekt[id].typ !== 'scen').map(([, g]) => g);
    return s.intersectObjects(g, true)[0]?.point.y ?? null;
  }
  pafot() {   // ställer det markerade på ytan under
    const o = this.varld.objekt[this.id]; if (!o || o.last) return;
    const y = this.ytaUnder(o.pos[0], o.pos[2], o.pos[1] + Math.min(o.storlek[1], 1.5), this.id);
    if (y !== null) this.andra({ pos: [o.pos[0], avrunda(y), o.pos[2]] });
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
    const o = { typ, namn: `${t.namn} ${id.split('-').pop()}`, pos: [runt(k.x + r.x), 0, runt(k.z + r.z)], rot: 0, storlek: [...t.storlek], farg: t.farg };
    o.pos[1] = avrunda(this.ytaUnder(o.pos[0], o.pos[2], k.y) ?? 0);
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
    // Ordningen är Blenders: X, Y och Z, där Z är uppåt.
    const dra = v => { this.varld.pausad = true; this.forhandsvisa(v); }, klar = v => { this.varld.pausad = false; this.andra(v); };
    const tre = (k, namn, minst, tecken) => el('div', { className: 'tre' }, ...ORD.map((i, a) => {
      const med = x => { const v = [...this.varld.objekt[this.id][k]]; v[i] = x * tecken[a]; return { [k]: v }; };
      return tal({ varde: o[k][i] * tecken[a] || 0, namn: 'XYZ'[a], titel: namn[a], min: minst, vidDrag: x => dra(med(x)), vidKlar: x => klar(med(x)) });
    }));
    const barn = [rad('Namn', text('namn')), rad('Typ', el('span', { textContent: TYPER[o.typ]?.namn || o.typ })),
      rad('Plats', tre('pos', ['Plats X', 'Plats Y', 'Höjd över marken, Z'], -500, TECKEN)), rad('Storlek', tre('storlek', ['Bredd, X', 'Djup, Y', 'Höjd, Z'], 0.05, [1, 1, 1])),
      rad('Vridning', tal({ varde: o.rot || 0, titel: 'Vridning', min: -360, max: 360, jamnt: 15, dec: 1, enhet: '°', vidDrag: rot => dra({ rot }), vidKlar: rot => klar({ rot }) })),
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
    const kat = el('input', { value: o.kategori ?? '', placeholder: kategori({ ...o, kategori: '' }, this.id), onchange: e => this.andra({ kategori: e.target.value.trim() }) }); kat.setAttribute('list', 'kategorier');
    $('kategorier').replaceChildren(...[...new Set(Object.entries(this.varld.objekt).map(([i, x]) => kategori(x, i)))].map(k => el('option', { value: k })));
    barn.push(rad('Kategori', kat), kryss('last', 'Låst, går inte att klicka på'), el('button', { type: 'button', textContent: 'Ställ på ytan under', title: 'End', disabled: !!o.last, onclick: () => this.pafot() }),
      el('div', { className: 'rad' }, el('button', { type: 'button', textContent: 'Kopiera', title: 'Ctrl+D', onclick: () => this.kopiera() }),
        el('button', { type: 'button', textContent: 'Ta bort', title: 'Delete', disabled: !!o.last, onclick: () => this.taBort() })));
    f.replaceChildren(...barn);
  }
}
