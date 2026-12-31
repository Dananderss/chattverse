// Byggläget: markera, flytta, vrida, ändra storlek och namn, lägga till och ta bort.
import * as THREE from 'three';
import { GOR, LJUD, andraLevande, besoksmal, levande, omraden, sitsar } from './liv.js';
import { TransformControls } from '../lib/TransformControls.js';
import { TYPER, TYPSNITT, FORMER, TANDNING, hamta } from './varld.js';
import { FONSTER, FORVAL, STANDARD } from './material.js';
import { BYXOR, FRISYRER, HAR, HUD, TILLBEHOR } from './figur.js';
import { vrede } from './vrede.js';
import { tal } from './falt.js';
import { kategori } from './kategori.js';
import { Meny } from './meny.js';
import { youtube } from './klipp.js';
import { Modal, ORD, TECKEN } from './modal.js';
import { skriver } from './spelare.js';
import { ledigt, platser } from './plats.js';
import { SIDOR } from './underjord.js';
import { stopp } from './hiss.js';
import { albumen, hamtaAlbum } from './bildspel.js';

const $ = id => document.getElementById(id);
const avrunda = (x, n = 100) => Math.round(x * n) / n;
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Bygg {
  constructor(scen, kamera, duk, varld, spelare, himmel) {
    Object.assign(this, { kamera, duk, varld, spelare, himmel, id: null, pa: false });
    const g = this.grepp = new TransformControls(kamera, duk);
    this.hjalp = g.getHelper(); scen.add(this.hjalp);
    g.setColors('#ff3653', '#2c8fff', '#8adb00', '#ffff40');   // som i Blender: X röd, Y grön, Z blå och uppåt
    this.modal = new Modal(this); this.meny = new Meny(); this.oppna = new Set(); this.avsnitt = {}; this.onskan = {};
    this.ram = new THREE.Box3Helper(new THREE.Box3(), '#ffb300'); this.ram.visible = false; scen.add(this.ram);
    $('manusknapp').onclick = () => this.manus.visa(varld.objekt[this.id]?.dialog);
    g.addEventListener('dragging-changed', e => { varld.pausad = e.value; if (e.value) varld.liv?.fatta(this.id); else this.slappt(); });
    g.addEventListener('objectChange', () => this.ramen());
    varld.vidBygge = id => { if (id === this.id) { this.ramen(); this.falt(varld.objekt[id]); } };
    varld.vidAndring = () => { this.lista(); this.stegen(); if (this.id && !varld.objekt[this.id]) this.markera(null); else this.markera(this.id); };

    this.urklipp = null; this.pekare = null;   // urklipp: { id, o, klippt }
    duk.addEventListener('pointermove', e => { this.pekare = { clientX: e.clientX, clientY: e.clientY }; });
    duk.addEventListener('pointerleave', () => { this.pekare = null; });
    duk.addEventListener('pointerdown', e => { if (this.pa && e.button === 0 && !g.axis && !this.maklare?.taTag(e)) this.klick(e); });
    // Högerklick öppnar menyn. Under G, R och F avbryter det i stället, och det sköter modalen.
    let hoger = null;
    duk.addEventListener('pointerdown', e => { hoger = this.pa && e.button === 2 ? [e.clientX, e.clientY] : null; });
    addEventListener('pointerup', e => { if (e.button === 2 && hoger && this.pa && Math.hypot(e.clientX - hoger[0], e.clientY - hoger[1]) < 6) this.hogerklick(e); if (e.button === 2) hoger = null; });
    document.querySelectorAll('[data-lage]').forEach(k => k.onclick = () => this.lage(k.dataset.lage));
    $('rutnat').onchange = () => this.rutnat();
    $('angra').onclick = () => this.angra(-1); $('gorom').onclick = () => this.angra(1);
    for (const [typ, t] of Object.entries(TYPER)) if (!t.katalog) $('nya').append(el('button', { textContent: t.namn, onclick: () => this.ny(typ) }));
    this.katalogen();
    $('sok').oninput = () => this.lista(true);
    $('sok').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('sok').blur(); $('lista').querySelector('button')?.click(); } if (e.key === 'Escape') { $('sok').value = ''; $('sok').blur(); this.lista(true); } };
    // En knapp som man just klickat på ska inte tryckas igen av mellanslag, som flyger uppåt.
    addEventListener('click', e => { if (this.pa && e.detail && !document.querySelector('dialog[open]')) e.target.closest?.('button,summary,input[type=checkbox]')?.blur(); });
    addEventListener('keyup', e => { if (e.code === 'Space' && this.pa && !skriver() && document.activeElement?.matches('button,summary')) e.preventDefault(); });
    $('tid').oninput = () => himmel.vader.stallKlockan(+$('tid').value % 24, $('tidstopp').checked);
    $('tidstopp').onchange = () => himmel.vader.stallKlockan(himmel.tid, $('tidstopp').checked);
    addEventListener('keydown', e => {
      if (!this.pa || skriver()) return;
      if (e.ctrlKey && (e.code === 'KeyZ' || e.code === 'KeyY')) { e.preventDefault(); return this.angra(e.code === 'KeyY' || e.shiftKey ? 1 : -1); }
      if (e.ctrlKey && e.code === 'KeyD') { e.preventDefault(); return this.kopiera(); }
      const u = e.ctrlKey && !e.shiftKey && !e.altKey && { KeyC: () => this.tillUrklipp(false), KeyX: () => this.tillUrklipp(true), KeyV: () => this.klistra(this.pekare) }[e.code];
      if (u && !(e.code !== 'KeyV' && String(getSelection()))) { e.preventDefault(); if (!e.repeat) u(); return; }   // markerad text kopieras som vanligt
      if (e.ctrlKey) return;
      const l = { Digit1: 'translate', Digit2: 'rotate', Digit3: 'scale' }[e.code];
      if (l) this.lage(l);
      if (e.repeat) return;
      const m = { KeyG: 'flytta', KeyR: 'vrid', KeyF: 'storlek' }[e.code];
      if (m) { e.preventDefault(); return this.modal.starta(m); }
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'End' || e.code === 'Home') { e.preventDefault(); this.pafot(e.code === 'End' ? -1 : 1); }
      if (e.code === 'Tab' && e.shiftKey) { e.preventDefault(); $('ytfaste').checked = !$('ytfaste').checked; varld.sagTill($('ytfaste').checked ? 'Fäster mot ytor när du flyttar med G' : 'Fäster inte mot ytor'); }
      if (e.code === 'NumpadDecimal' && this.id) this.flygTill(this.id);
      if (e.code === 'Delete') this.taBort();
    });
    this.lage('translate'); this.rutnat();
  }

  vaxla(pa) {
    this.modal.slut(false); this.meny.stang(); this.pa = this.himmel.arbetsljus = pa; $('panel').hidden = !pa; document.body.classList.toggle('bygger', pa);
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
  // Objektet under pekaren, låst eller inte.
  under(e) {
    for (const t of this.straleFran(e).intersectObject(this.varld.rot, true)) { let x = t.object; while (x && !x.userData.id) x = x.parent; if (x) return { id: x.userData.id, punkt: t.point }; }
    return null;
  }
  // Var det markerade hamnar om det ställs på, hängs i eller lutas mot ytan under pekaren.
  motYta(e, o = this.varld.objekt[this.id], id = this.id) {
    const utom = this.varld.grupper.get(id);
    const t = this.straleFran(e).intersectObjects([...this.varld.grupper.values()].filter(g => g !== utom), true).find(x => x.face && x.object.name !== 'byggmarke' && x.distance < 200); if (!t || !o) return null;
    const n = t.face.normal.clone().transformDirection(t.object.matrixWorld), p = t.point.clone(), [b, h, d] = o.storlek, v = THREE.MathUtils.degToRad(o.rot || 0);
    if (n.y < -0.5) p.y -= h;
    else if (n.y < 0.5) {   // en vägg: halva objektets djup åt väggens håll
      p.addScaledVector(n, Math.abs(n.x * Math.cos(v) - n.z * Math.sin(v)) * b / 2 + Math.abs(n.x * Math.sin(v) + n.z * Math.cos(v)) * d / 2); p.y -= h / 2;
    }
    return p.toArray().map(x => avrunda(x));
  }
  hogerklick(e) {
    const t = this.under(e), o = t && this.varld.objekt[t.id], id = t?.id, plats = t && t.punkt.toArray().map(x => avrunda(x)), forraId = this.id, forra = forraId && this.varld.objekt[forraId];
    const har = [forra && !forra.last && forraId !== id && plats && [`Flytta hit ${forra.namn}`, '', () => { this.andra({ pos: plats }, forraId); this.markera(forraId); }],
      this.urklipp && plats && [`Klistra in ${this.urklipp.o.namn}`, 'Ctrl+V', () => this.klistra(e)],
      plats && ['Placera poster …', '', () => this.poster?.visa(), !!this.varld.gast],
      plats && ['Hämta hit Mäklaren', '', () => { this.maklare.oppna(true); this.maklare.placera(e); }],
      ...(plats ? [{ knappar: Object.entries(TYPER).filter(([, t]) => !t.katalog).map(([typ, t]) => [`+ ${t.namn}`, '', () => this.ny(typ, plats)]) }] : [])];
    const allmant = [['Ångra', 'Ctrl+Z', () => this.angra(-1), !this.varld.historik.length], ['Gör om', 'Ctrl+Shift+Z', () => this.angra(1), !this.varld.framtid.length]];
    if (o && !o.last) {
      if (id !== this.id) this.markera(id);
      return this.meny.visa(e.clientX, e.clientY, o.namn, [
        ['Flytta', 'G', () => this.modal.starta('flytta')], ['Vrid', 'R', () => this.modal.starta('vrid')], ['Ändra storlek', 'F', () => this.modal.starta('storlek')], '-',
        ['Ställ på ytan under', 'End', () => this.pafot(-1)], ['Ställ på ytan över', 'Home', () => this.pafot(1)], '-',
        ['Kopiera', 'Ctrl+C', () => this.tillUrklipp(false)], ['Klipp ut', 'Ctrl+X', () => this.tillUrklipp(true)], ['Klistra in här', 'Ctrl+V', () => this.klistra(e), !this.urklipp], ['Dubblera', 'Ctrl+D', () => this.kopiera()],
        ['Flytta till …', '', () => this.meny.visa(e.clientX, e.clientY, `Flytta ${o.namn} till`, platser(this.varld).filter(([p]) => p !== id).map(([p, n]) => [n, '', () => this.flyttaTill(p, id)]))], '-', ['Återställ', '', () => this.aterstall(), !this.andrat()],
        ['Lägg till eller flytta hit …', '', () => this.meny.visa(e.clientX, e.clientY, `På ${o.namn}`, har)],
        o.typ === 'scen' && ['Redigera dialogen', '', () => this.manus.visa(o.dialog)],
        ['Prata med Mäklaren om det', '', () => { this.maklare.oppna(true); this.maklare.flik('samtal'); $('mtext').focus(); }], ['Lås', '', () => { this.andra({ last: true }, id); this.markera(null); }], '-',
        ...allmant, '-', ['Ta bort', 'Delete', () => this.taBort()]]);
    }
    this.meny.visa(e.clientX, e.clientY, o ? `${o.namn} (låst)` : 'Byggläge', [
      ...har, '-', ...allmant,
      ...(o ? ['-', ['Lås upp', '', () => { this.andra({ last: false }, id); this.markera(id); }]] : [])]);
  }
  klick(e) {
    document.activeElement?.blur();
    for (const t of this.straleFran(e).intersectObject(this.varld.rot, true)) {
      let x = t.object; while (x && !x.userData.id) x = x.parent;
      if (x) return this.markera(this.varld.objekt[x.userData.id].last ? null : x.userData.id);
    }
    this.markera(null);
  }
  markera(id) {
    if (id !== this.id) this.somDetVar = id && this.varld.objekt[id] ? structuredClone(this.varld.objekt[id]) : null;   // till Återställ
    this.id = id; const o = id && this.varld.objekt[id], g = id && this.varld.grupper.get(id);
    if (o && !o.last) this.grepp.attach(g); else this.grepp.detach();
    this.ramen(); this.falt(o); this.markeraILista(); this.maklare?.galler();
    this.varld.rot.traverse(x => { if (x.name === 'byggmarke') x.visible = this.pa; });
  }
  ramen() {
    const g = this.id && this.varld.grupper.get(this.id);
    this.ram.visible = !!g; if (g) this.ram.box.setFromObject(g);
  }
  // Objektet som det är just nu. En figur som har gått i väg står inte där världsfilen säger.
  nu(id = this.id) { const o = this.varld.objekt[id], n = o && this.varld.liv?.nulage(id); return n ? { ...o, ...n } : o; }
  flygTill(id) {
    const o = this.nu(id), s = this.spelare, a = Math.min(60, Math.max(...o.storlek) * 1.4 + 4);
    if (o.pos[1] < -1) return this.flygUnder(o);
    s.stallTill([o.pos[0], o.pos[1] + a * 0.6, o.pos[2] + a], 0); s.lut = -0.45;
  }
  // Under jord skymmer väggarna. Ett rum visas inifrån, annat från ett par meters håll.
  flygUnder(o) {
    const rum = o.typ === 'rum', a = rum ? o.storlek[2] / 2 - 0.8 : Math.min(3, Math.max(...o.storlek) * 0.7 + 1), v = rum ? THREE.MathUtils.degToRad(o.rot || 0) : 0, s = this.spelare;
    s.stallTill([o.pos[0] + Math.sin(v) * a, o.pos[1] + 0.3, o.pos[2] + Math.cos(v) * a], rum ? o.rot : 0); s.lut = -0.15;
  }
  // Visar en ändring direkt utan att spara den. Sparas gör den med andra().
  forhandsvisa(bit) {
    const g = this.varld.grupper.get(this.id), o = this.varld.objekt[this.id]; if (!g) return;
    if (bit.pos) g.position.fromArray(bit.pos);
    if (bit.rot !== undefined) g.rotation.set(0, THREE.MathUtils.degToRad(bit.rot), 0);
    if (bit.storlek) g.scale.fromArray(bit.storlek.map((s, i) => s / o.storlek[i]));
    g.updateMatrixWorld(true); this.ramen();
  }
  andrat() { return !!this.somDetVar && JSON.stringify(this.somDetVar) !== JSON.stringify(this.varld.objekt[this.id]); }
  aterstall(till = this.somDetVar) { if (this.id && till) { this.varld.andra([{ id: this.id, efter: till }]); this.markera(this.id); } }
  // Höjden på det som finns rakt under en punkt, räknat från y och neråt.
  ytaUnder(x, z, y, utom = null) {
    const s = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0)), g = [...this.varld.grupper].filter(([id]) => id !== utom && this.varld.objekt[id].typ !== 'scen').map(([, g]) => g);
    return s.intersectObjects(g, true)[0]?.point.y ?? null;
  }
  // Ställer det markerade på närmaste yta under (-1) eller över (1). Ytor som är täckta av en annan strax ovanför
  // räknas inte, till exempel gräset under torget.
  pafot(hall = -1) {
    const o = this.nu(); if (!o || o.last) return;
    const s = new THREE.Raycaster(new THREE.Vector3(o.pos[0], 400, o.pos[2]), new THREE.Vector3(0, -1, 0)), g = [...this.varld.grupper].filter(([id]) => id !== this.id && this.varld.objekt[id].typ !== 'scen').map(([, g]) => g);
    const alla = s.intersectObjects(g, true).filter(t => t.face && t.face.normal.clone().transformDirection(t.object.matrixWorld).y > 0.5).map(t => avrunda(t.point.y));
    const fria = alla.filter(y => !alla.some(z => z > y && z - y < 0.3)), nu = o.pos[1];
    const y = hall < 0 ? Math.max(...fria.filter(y => y < nu)) : Math.min(...fria.filter(y => y > nu));
    if (!Number.isFinite(y)) return this.varld.sagTill(hall > 0 ? 'Det finns ingen yta ovanför' : fria.includes(nu) ? 'Står redan på ytan' : 'Det finns ingen yta under');
    this.andra({ pos: [o.pos[0], y, o.pos[2]] });
  }
  slappt() {   // musen släpptes efter ett drag
    const o = this.varld.objekt[this.id], g = this.varld.grupper.get(this.id);
    if (!o || !g) return;
    const steg = $('rutnat').checked && o.storlek.some(s => s >= 2) ? 2 : 100;
    const flyttar = this.grepp.mode === 'translate', vrider = this.grepp.mode === 'rotate';
    this.andra({
      pos: flyttar ? g.position.toArray().map(x => avrunda(x)) : o.pos,
      rot: !vrider ? o.rot : avrunda(THREE.MathUtils.radToDeg(new THREE.Euler().setFromQuaternion(g.quaternion, 'YXZ').y), 10),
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
  // Objekten från Blender, med bild och i samma kategorier som listan.
  katalogen() {
    const m = this.varld.modeller, grupper = Object.groupBy(Object.entries(m.katalog), ([, k]) => k.kategori);
    $('modeller').replaceChildren(...Object.keys(grupper).sort((a, b) => a.localeCompare(b, 'sv')).map(k => el('details', { className: k === 'Figurer' ? 'figurkategori' : '' }, el('summary', {}, k, el('small', { textContent: grupper[k].length })),
      el('div', { className: 'katalog' }, ...grupper[k].map(([modell, x]) => el('button', { type: 'button', title: `Lägg till ${x.namn}`, onclick: () => this.ny('modell', null, m.mall(modell)) },
        el('img', { src: `${x.mapp ?? m.mapp}/bilder/${encodeURIComponent(modell)}.png`, loading: 'lazy', alt: '' }), x.namn))))));
  }
  ny(typ, plats = null, mall = null) {
    const t = mall ?? TYPER[typ], id = this.nyttId(mall?.modell ?? typ);
    const r = this.kamera.getWorldDirection(new THREE.Vector3()), k = this.kamera.position, fritt = k.y < 0 && typ !== 'rum' ? Math.max(1, (new THREE.Raycaster(k.clone(), r.clone().setY(0).normalize()).intersectObject(this.varld.rot, true)[0]?.distance ?? 99) - Math.max(t.storlek[0], t.storlek[2]) / 2 - 0.2) : Infinity,
      avst = Math.min(fritt, Math.max(8, Math.max(...t.storlek) * 1.6));   // under jord: innanför väggen man tittar mot
    const m = r.y < -0.08 && k.y > 0 ? Math.min(60, k.y / -r.y) : avst, runt = x => Math.round(x * 2) / 2;
    r.multiplyScalar(Math.max(m, avst));
    const o = { typ, namn: `${t.namn} ${id.split('-').pop()}`, pos: [runt(k.x + r.x), 0, runt(k.z + r.z)], rot: 0, storlek: [...t.storlek], farg: t.farg };
    if (mall) Object.assign(o, { modell: mall.modell, kategori: mall.kategori, ...(mall.privat && { privat: true }) });
    if (plats) o.pos = [...plats]; else o.pos[1] = avrunda(this.ytaUnder(o.pos[0], o.pos[2], k.y) ?? 0);
    if (typ === 'rum' && o.pos[1] > -o.storlek[1]) o.pos[1] = avrunda(Math.max(0, o.pos[1]) - o.storlek[1] - 0.4);   // taket hamnar under marken, och golvet där en ny nedgång slutar
    if (typ === 'armatur') {   // hängs i taket om det finns ett
      const tak = new THREE.Raycaster(new THREE.Vector3(o.pos[0], o.pos[1] + 1, o.pos[2]), new THREE.Vector3(0, 1, 0)).intersectObject(this.varld.rot, true)[0]?.point.y ?? o.pos[1] + 3.5;
      o.pos[1] = avrunda(tak - o.storlek[1]);
    }
    if (t.mer) Object.assign(o, structuredClone(t.mer));
    if (t.skylt) o.skylt = true;
    this.varld.andra([{ id, efter: o }]); this.markera(id); $('panel').scrollTop = 0;
  }
  kopiera() {
    const o = this.nu(); if (!o) return;
    const id = this.nyttId(o.modell ?? o.typ), ny = structuredClone(o); delete ny.last;
    ny.pos[0] = avrunda(ny.pos[0] + Math.max(1, Math.min(o.storlek[0], 20)));
    this.varld.andra([{ id, efter: ny }]); this.markera(id);
  }
  tillUrklipp(klippt) {
    const o = this.varld.objekt[this.id]; if (!o || (klippt && o.last)) return this.varld.sagTill('Markera ett objekt först');
    this.urklipp = { id: this.id, o: structuredClone(o), klippt };
    this.varld.sagTill(`${klippt ? 'Klippte ut' : 'Kopierade'} ${o.namn}. Peka där det ska stå och tryck Ctrl+V.${klippt ? ' Det står kvar tills dess.' : ''}`, 5000);
  }
  // Det som är utklippt flyttas och behåller sitt id. Klistrar man in en gång till blir det en kopia.
  klistra(e) {
    const u = this.urklipp; if (!u) return this.varld.sagTill('Inget att klistra in. Kopiera med Ctrl+C eller klipp ut med Ctrl+X.');
    const nu = this.varld.objekt[u.id], flyttar = u.klippt && nu && !nu.last, o = structuredClone(flyttar ? nu : u.o);
    const pos = e && this.motYta(e, o, flyttar ? u.id : null); if (!pos) return this.varld.sagTill('Peka på marken eller en yta och tryck Ctrl+V igen');
    const id = flyttar || (u.klippt && !nu) ? u.id : this.nyttId(o.modell ?? o.typ); if (!flyttar) delete o.last;
    this.varld.andra([{ id, efter: { ...o, pos } }]); u.klippt = false; this.markera(id);
    this.varld.sagTill(`${flyttar ? 'Flyttade' : 'Klistrade in'} ${o.namn}. Ctrl+Z ångrar.`);
  }
  // Ställer objektet på en ledig plats i huset eller på området och flyger dit. Ger false om det inte får plats.
  flyttaTill(platsId, id = this.id) {
    const o = this.varld.objekt[id], p = this.varld.objekt[platsId]; if (!o || o.last || !p || id === platsId) return false;
    const pos = ledigt(this.varld, o, platsId, id);
    if (!pos) { this.varld.sagTill(`${o.namn} får inte plats i ${p.namn}`, 5000); return false; }
    this.andra({ pos }, id); this.markera(id); this.varld.sagTill(`Flyttade ${o.namn} till ${p.namn}. Ctrl+Z ångrar.`, 4000);
    if (p.typ === 'yta' || p.typ === 'flak') { this.flygTill(id); return true; }
    // Inne i ett hus: stå på dörrens sida om objektet, så att ingen vägg skymmer.
    const v = THREE.MathUtils.degToRad(p.rot || 0), fram = new THREE.Vector3(Math.sin(v), 0, Math.cos(v)), z = (pos[0] - p.pos[0]) * fram.x + (pos[2] - p.pos[2]) * fram.z;
    const a = Math.min(Math.max(...o.storlek) * 1.3 + 2.5, Math.max(1.5, p.storlek[2] / 2 - 0.7 - z)), s = this.spelare;
    s.stallTill([pos[0] + fram.x * a, pos[1] + 0.3, pos[2] + fram.z * a], p.rot || 0); s.lut = Math.atan2(o.storlek[1] / 2 - 1.95, a);
    return true;
  }
  taBort() { const id = this.id; if (id && !this.varld.objekt[id].last) { this.markera(null); this.varld.andra([{ id, efter: null }]); this.varld.sagTill('Borttaget. Ctrl+Z ångrar.'); } }

  // ------------------------------------------------------------ redigeraren för det markerade
  // Med bara ritas de avsnitten i f i stället, till exempel i fönstret för karaktärer.
  falt(o, id = this.id, f = $('valt'), bara = null) {
    f.hidden = !o; if (!o) return;
    f.onsubmit = e => { e.preventDefault(); document.activeElement.blur(); };
    const nu = () => this.varld.objekt[id];
    // En punkt i nyckeln går in i ett underobjekt, till exempel fonster.alpha.
    const las = k => k.split('.').reduce((a, d) => a?.[d], o);
    const med = (k, v) => {
      const [a, b] = k.split('.'); if (!b) return { [a]: v };
      const u = { ...nu()[a] }; if (v === '' || v === false || v == null) delete u[b]; else u[b] = v;
      return { [a]: Object.keys(u).length ? u : null };
    };
    const satt = (k, v) => this.andra(med(k, v), id);
    // Har värdet ändrats får raden en knapp som sätter tillbaka det. Objektets egen färg går till hur den var när
    // man markerade, allt annat till standard.
    const rad = (text, e) => {
      const tillbaka = e.tillbaka && el('button', { type: 'button', className: 'tillbaka', textContent: '↺', title: `Återställ ${text.toLowerCase()}`, ariaLabel: `Återställ ${text.toLowerCase()}`, onclick: h => { h.preventDefault(); e.tillbaka(); } });
      return el('label', { className: e.className === 'tre' ? 'hog' : '' }, text, tillbaka ? el('span', { className: 'medtillbaka' }, e, tillbaka) : e);
    };
    const farg = (k, std) => {
      const v = las(k), e = el('input', { type: 'color', value: v || std, onchange: h => satt(k, h.target.value) }), forr = id === this.id && this.somDetVar?.farg;
      if (k === 'farg') { if (forr && forr !== v) e.tillbaka = () => satt(k, forr); } else if (v && v !== std) e.tillbaka = () => satt(k, null);
      return e;
    };
    const val = (k, lista, tomt) => {
      const v = las(k), alla = v && !lista.includes(v) ? [v, ...lista] : lista;
      const s = el('select', { onchange: e => satt(k, e.target.value) }, ...(tomt ? [el('option', { value: '', textContent: tomt })] : []), ...alla.map(x => el('option', { value: x, textContent: x })));
      s.value = v || (tomt ? '' : lista[0]); return s;
    };
    const kryss = (k, t) => el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: !!las(k), onchange: e => satt(k, e.target.checked) }), t);
    const slut = () => { this.varld.pausad = false; };
    // Ordningen är Blenders: X, Y och Z, där Z är uppåt.
    const dra = v => { this.varld.pausad = true; this.forhandsvisa(v); }, klar = v => { slut(); this.andra(v, id); };
    const tre = (k, namn, minst, tecken) => el('div', { className: 'tre' }, ...ORD.map((i, a) => {
      const ny = x => { const v = [...nu()[k]]; v[i] = x * tecken[a]; return { [k]: v }; };
      return tal({ varde: o[k][i] * tecken[a] || 0, namn: 'XYZ'[a], titel: namn[a], min: minst, vidDrag: x => dra(ny(x)), vidSlut: slut, vidKlar: x => klar(ny(x)) });
    }));
    const reglage = (namn, k, std, max = 1) => rad(namn, Object.assign(tal({ varde: las(k) ?? std, titel: namn, min: 0, max, jamnt: max / 10,
      vidDrag: x => { this.varld.pausad = true; this.varld.prova(id, med(k, x)); this.fast(); }, vidSlut: slut, vidKlar: x => { slut(); satt(k, x === std ? null : x); } }), las(k) !== undefined && las(k) !== std ? { tillbaka: () => satt(k, null) } : {}));
    // Avsnitten minns om de är öppna, även när man markerar något annat.
    const avsnitt = (namn, oppet, ...barn) => {
      this.avsnitt[namn] ??= oppet; const d = el('details', { open: this.avsnitt[namn] }, el('summary', { textContent: namn }), el('div', {}, ...barn)); d.ontoggle = () => { this.avsnitt[namn] = d.open; }; d.dataset.namn = namn; return d;
    };
    const forval = (k, std) => {
      const s = el('select', { onchange: e => { const v = FORVAL[e.target.value]; if (!v) return; const u = k ? { ...nu()[k] } : {}; for (const n of Object.keys(STANDARD)) if (k) { delete u[n]; if (n in v) u[n] = v[n]; } else u[n] = v[n] ?? null; this.andra(k ? { [k]: u } : u, id); } },
        el('option', { value: '', textContent: 'Välj' }), ...Object.keys(FORVAL).filter(n => !(k && n === 'Neon')).map(n => el('option', { value: n, textContent: n })));
      return s;
    };
    const texturer = Object.keys(this.varld.rev.texturer);

    const barn = [rad('Namn', el('input', { value: o.namn ?? '', onchange: e => { if (e.target.value.trim()) satt('namn', e.target.value.trim()); else e.target.value = o.namn; } })),
      avsnitt('Placering', true, rad('Plats', tre('pos', ['Plats X', 'Plats Y', 'Höjd över marken, Z'], -500, TECKEN)), rad('Storlek', tre('storlek', ['Bredd, X', 'Djup, Y', 'Höjd, Z'], 0.05, [1, 1, 1])),
        rad('Vridning', tal({ varde: o.rot || 0, titel: 'Vridning', min: -360, max: 360, jamnt: 15, dec: 1, enhet: '°', vidDrag: rot => dra({ rot }), vidSlut: slut, vidKlar: rot => klar({ rot }) })),
        rad('Flytta till', el('select', { disabled: !!o.last, onchange: e => { const p = e.target.value; e.target.value = ''; this.flyttaTill(p, id); } }, el('option', { value: '', textContent: 'Välj plats' }), ...platser(this.varld).filter(([p]) => p !== id).map(([p, n]) => el('option', { value: p, textContent: n })))),
        el('div', { className: 'rad verktyg' }, el('button', { type: 'button', textContent: 'Ytan under', title: 'Ställ på ytan under, End', disabled: !!o.last, onclick: () => this.pafot(-1) }),
          el('button', { type: 'button', textContent: 'Ytan över', title: 'Ställ på ytan över, Home', disabled: !!o.last, onclick: () => this.pafot(1) }))),
      this.aterstallning(avsnitt, id)];

    if (levande(o, id) && !bara && !this.varld.gast) barn.splice(1, 0, el('button', { type: 'button', textContent: 'Öppna karaktären', title: 'Lore, kommentarer och ljud', onclick: () => this.karaktarer?.visaObjekt(id) }));
    if (o.typ === 'figur') barn.push(avsnitt('Figur', true, rad('Tröja', farg('farg', '#4b6a9b')), rad('Mönster', val('textur', texturer, 'Inget')), rad('Byxor', farg('byxfarg', BYXOR)), rad('Hud', farg('hud', HUD)),
      rad('Frisyr', val('frisyr', FRISYRER)), rad('Hårfärg', farg('harfarg', HAR)),
      ...Object.entries(TILLBEHOR).map(([k, [namn, std]]) => { const pa = !!o.tillbehor?.[k]; return el('div', { className: 'tillbehor' }, el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: pa, onchange: e => satt(`tillbehor.${k}`, e.target.checked ? std : null) }), namn), ...(pa ? [farg(`tillbehor.${k}`, std)] : [])); })));
    if (levande(o, id)) {
      const lista = (k, alla, tomt) => { const e = el('select', { onchange: h => satt(k, h.target.value) }, el('option', { value: '', textContent: tomt }), ...alla.map(([v, n]) => el('option', { value: v, textContent: n }))); e.value = las(k) ?? ''; return e; };
      const gor = o.liv?.gor, gar = GOR.indexOf(gor) === 0 || GOR.indexOf(gor) === 1, plats = this.varld.objekt[o.liv?.omrade];
      barn.push(avsnitt('Liv', true, rad('Gör', val('liv.gor', GOR, 'Står på sin plats')),
        ...(gar ? [rad('Område', lista('liv.omrade', omraden(this.varld), gor === GOR[0] ? 'Hela staden' : 'Runt sin plats')), ...(gor === GOR[1] && !plats || plats?.typ === 'hus' || plats?.typ === 'modell' ? [reglage('Hur långt bort', 'liv.radie', 10, 40)] : []), rad('Besöker ofta', lista('liv.besok', besoksmal(this.varld), 'Inget särskilt')), reglage('Fart', 'liv.fart', 1, 3), kryss('liv.vaggar', 'Vaggar'), kryss('liv.snubblar', 'Snubblar'), kryss('liv.knarrar', 'Knarrar i stegen')] : []),
        ...(gor === 'Sitter' ? [rad('Sitter på', lista('liv.sits', sitsar(this.varld), 'Närmaste bänk eller stol'))] : []),
        ...(gor === GOR[3] ? [rad('Följer', lista('liv.foljer', andraLevande(this.varld, id), 'Välj figur')), el('div', { className: 'tillbehor' }, el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: !!o.liv.koppel, onchange: e => satt('liv.koppel', e.target.checked ? '#7a2f24' : null) }), 'Koppel'), ...(o.liv.koppel ? [farg('liv.koppel', '#7a2f24')] : [])), reglage('Avstånd', 'liv.avstand', 1.5, 6)] : []),
        rad('Ljud', val('liv.ljud', LJUD, 'Tyst')), ...(o.liv?.ljud || o.liv?.knarrar ? [reglage('Volym', 'liv.volym', 5, 10)] : []),
        ...(o.liv ? [kryss('liv.ointresserad', 'Bryr sig inte om spelaren'), el('p', { className: 'svag', textContent: 'Står stilla medan du bygger och fortsätter där den är när du går ut.' })] : [])));
    }
    if (o.typ === 'block') barn.push(avsnitt('Form', true, rad('Form', val('form', FORMER)),
      el('div', { className: 'tillbehor' }, el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: !!o.duk, onchange: e => satt('duk', e.target.checked ? '#f4f1ea' : null) }), 'Duk'), ...(o.duk ? [farg('duk', '#f4f1ea')] : [])),
      ...(o.duk ? [rad('Dukens mönster', val('duktextur', texturer, 'Inget'))] : [])));
    const bilder = o.typ === 'modell' ? this.varld.modeller.katalog[o.modell]?.bilder ?? [] : [];
    if (bilder.length) barn.push(avsnitt(bilder.length > 1 ? 'Bilder' : 'Bild', true, ...bilder.map(b => rad(b, val(`bilder.${b}`, texturer, 'Ingen')))));
    if (o.typ === 'armatur') barn.push(avsnitt('Ljus', true, rad('Tänd', val('tand', TANDNING)), rad('Ljusfärg', farg('ljusfarg', '#fff1d6')), reglage('Styrka', 'ljusstyrka', 5, 10)));
    if (o.typ === 'skarm') {
      hamtaAlbum(); const a = albumen(), spel = val('bildspel', Object.keys(a), 'Inget'); for (const x of spel.options) if (a[x.value]) x.textContent = a[x.value].namn;
      barn.push(rad('Bildspel', spel)); if (!o.bildspel) barn.push(rad('Visar', val('media', Object.keys(this.varld.media), 'Inget')));
      if (this.varld.media[o.media] === 'video') {
        const d = this.dialog;
        barn.push(rad('Volym', vrede(o.volym ?? 7, v => { this.varld.volym[id] = v; this.varld.stallVrede(id, v); }, v => { delete this.varld.volym[id]; this.andra({ volym: v }, id); })),
          el('button', { type: 'button', textContent: d.lyssna === id ? 'Tysta' : 'Provlyssna', onclick: e => { d.lyssna = d.lyssna === id ? null : id; e.target.textContent = d.lyssna ? 'Tysta' : 'Provlyssna'; } }));
      }
    }
    if (o.typ === 'scen') barn.push(rad('Dialog', val('dialog', Object.keys(this.varld.dialoger), 'Ingen')), rad('Färg', farg('farg', '#ffd23f')),
      el('button', { type: 'button', textContent: 'Redigera dialogen', onclick: () => this.manus.visa(o.dialog) }));
    else if (o.typ === 'skarm') barn.push(rad('Ramens färg', farg('farg', '#3a3a3a')));
    else if (o.typ === 'poster') barn.push(el('img', { className: 'posterbild', src: `/api/bilder/mini/${encodeURIComponent(o.bild)}`, alt: '', onerror: e => e.target.remove() }),
      rad('Bredd', tal({ varde: o.storlek[0], titel: 'Bredd', min: 0.1, max: 12, jamnt: 0.1, vidDrag: x => dra({ storlek: [x, x * o.storlek[1] / o.storlek[0], o.storlek[2]] }), vidSlut: slut, vidKlar: x => klar({ storlek: [x, avrunda(x * o.storlek[1] / o.storlek[0], 1000), o.storlek[2]] }) })),
      ...(this.varld.gast ? [] : [el('button', { type: 'button', textContent: 'Byt bild', onclick: () => this.poster.visa(id) })]));
    else barn.push(avsnitt(o.typ === 'figur' ? 'Tygets material' : 'Material', o.typ !== 'figur', ...(o.typ === 'figur' ? [] : [rad('Färg', farg('farg', '#b8b8b8')), rad('Textur', val('textur', texturer, 'Ingen'))]), rad('Förval', forval()),
      reglage('Roughness', 'roughness', o.typ === 'modell' ? this.varld.modeller.grov(o.modell) : 1), reglage('Metallic', 'metallic', 0), reglage('Opacitet', 'alpha', 1), reglage('Emission', 'emission', 0, 5)));
    if (o.typ === 'rum') barn.push(avsnitt('Rummet', true, el('p', { className: 'svag', textContent: 'En öppen sida blir en öppning där den möter ett annat rum, en nedgång eller ett hus.' }), ...Object.entries(SIDOR).map(([k, n]) => kryss(`sidor.${k}`, `${n} öppen`)),
      rad('Golvets färg', farg('golvfarg', '#6f6a62')), rad('Golvets textur', val('golvtextur', texturer, 'Ingen')), rad('Takets färg', farg('takfarg', '#5c5a58'))));
    if (o.typ === 'vag') barn.push(avsnitt('Vägen', true, reglage('Bredd', 'bredd', 6, 20), reglage('Trottoar', 'trottoar', 0, 6), rad('Trottoarens färg', farg('trottoarfarg', '#a9a9a9')), rad('Trottoarens textur', val('trottoartextur', texturer, 'Gatsten')), kryss('kantig', 'Raka hörn')));
    if (o.typ === 'flak') barn.push(avsnitt('Formen', true, kryss('kantig', 'Raka hörn')));
    if (o.typ === 'nedgang') barn.push(avsnitt('Trappan', true, rad('Stegens färg', farg('stegfarg', '#77736b')), rad('Stegens textur', val('stegtextur', texturer, 'Ingen')), kryss('lucka', 'Lucka över trappan, öppnas med E'), ...(o.lucka ? [kryss('skanning', 'Skannar ögonen först'), kryss('hemlig', 'Hemlig, visar ingen text'), rad('Luckans färg', farg('luckfarg', o.farg || '#8f8a80')), rad('Luckans textur', val('lucktextur', texturer, 'Ingen'))] : [kryss('utanracke', 'Utan räcke')])));
    if (o.typ === 'hiss') barn.push(avsnitt('Hissen', true, kryss('osynlig', 'Osynlig glashiss upp i luften'), kryss('skanning', 'Skannar ögonen först'), o.osynlig ? el('p', { className: 'svag', textContent: 'Går från golvet nederst till höjden överst, rakt igenom allt däremellan. Syns bara när man är nära.' }) : el('p', { className: 'svag', textContent: 'Stannar vid varje golv framför dörren, så långt som höjden räcker.' }), el('p', { textContent: stopp(this.varld.objekt, o).map(s => s.namn).reverse().join(', ') || 'Inget golv framför dörren' })));
    if (o.typ === 'hus') barn.push(avsnitt('Insidan', true, kryss('utandorr', 'Utan dörr, till exempel en övervåning'), rad('Färg inne', farg('insida.farg', o.insida?.textur ? '#ffffff' : o.farg || '#b8b8b8')), rad('Textur inne', val('insida.textur', texturer, 'Ingen')),
      el('div', { className: 'tillbehor' }, el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: !!o.insida?.list, onchange: e => satt('insida.list', e.target.checked ? '#efece4' : null) }), 'Golvlister'), ...(o.insida?.list ? [farg('insida.list', '#efece4')] : []))));
    if (o.typ === 'hus') barn.push(avsnitt('Fönster', true, rad('Glasets färg', farg('fonster.farg', FONSTER.farg)), rad('Förval', forval('fonster')), reglage('Opacitet', 'fonster.alpha', FONSTER.alpha), reglage('Roughness', 'fonster.roughness', FONSTER.roughness), reglage('Metallic', 'fonster.metallic', FONSTER.metallic)));

    const kat = el('input', { value: o.kategori ?? '', placeholder: kategori({ ...o, kategori: '' }, id), onchange: e => satt('kategori', e.target.value.trim()) }); kat.setAttribute('list', 'kategorier');
    $('kategorier').replaceChildren(...[...new Set(Object.entries(this.varld.objekt).map(([i, x]) => kategori(x, i)))].map(k => el('option', { value: k })));
    barn.push(avsnitt('Skylt och kategori', false, kryss('skylt', 'Skylt med namnet'), ...(o.skylt ? [rad('Typsnitt', val('typsnitt', TYPSNITT)), rad('Textfärg', farg('skyltfarg', '#ffffff')), rad('Skyltfärg', farg('skyltbakgrund', '#26282c'))] : []),
      el('label', { className: 'kryss', title: o.privat ? 'Ett privat objekt kan inte bli publikt igen i motorn' : 'Sparas i mappen privat i stället för i världsfilen på GitHub' }, el('input', { type: 'checkbox', checked: !!o.privat, disabled: !!o.privat, onchange: () => satt('privat', true) }), 'Privat, sparas bara på Dans dator'),
      rad('Klipp på Youtube', el('input', { value: o.lank ?? '', placeholder: 'Länk, spelas med E', title: 'Objektet blir privat, så att länken inte hamnar på GitHub', onchange: e => { const v = e.target.value.trim(); if (v && !youtube(v)) { e.target.value = o.lank ?? ''; return this.varld.sagTill('Det ser inte ut som en länk till Youtube'); } this.andra(v ? { lank: v, privat: true } : { lank: null }, id); } })),
      rad('Kategori', kat), rad('Typ', el('span', { textContent: (o.modell && this.varld.modeller.katalog[o.modell]?.namn) || TYPER[o.typ]?.namn || o.typ })), kryss('last', 'Låst, går inte att klicka på')));
    const onskan = el('textarea', { rows: 1, placeholder: 'Till exempel: ge bordet en vas', ariaLabel: 'Önskemål till Claude om objektet', value: this.onskan[id] ?? '', oninput: e => { this.onskan[id] = e.target.value; } });
    barn.push(avsnitt('Önskemål till Claude', false, onskan, el('button', { type: 'button', textContent: 'Spara i loggen', onclick: async () => {
      const t = onskan.value.trim(); if (!t) return onskan.focus();
      const p = await this.maklare.tillClaude(t, null, true); if (p) { delete this.onskan[id]; onskan.value = ''; this.varld.sagTill(`Sparat som ${p.id}. Claude läser loggen när du skriver i projekttråden.`, 5000); }
    } })));
    barn.push(el('div', { className: 'rad' }, el('button', { type: 'button', textContent: 'Dubblera', title: 'Ctrl+D', onclick: () => this.kopiera() }),
      el('button', { type: 'button', textContent: 'Ta bort', title: 'Delete', disabled: !!o.last, onclick: () => this.taBort() })));
    f.replaceChildren(...(bara ? barn.filter(b => bara.includes(b.dataset.namn)) : barn));
  }
  // Hela objektet: till hur det var när man markerade det, eller till en version från en tidigare start av motorn.
  aterstallning(avsnitt, id) {
    const val = el('select', { ariaLabel: 'Tidigare versioner', disabled: true }, el('option', { value: '', textContent: 'Tidigare versioner' }));
    const d = avsnitt('Återställ', false, el('button', { type: 'button', textContent: 'Som när du markerade det', disabled: !this.andrat(), onclick: () => this.aterstall() }), val), minns = d.ontoggle;
    const fyll = async () => {
      if (!d.open || val.hamtat) return; val.hamtat = true;
      try {
        const nu = this.varld.objekt[id], namn = { pos: 'plats', rot: 'vridning', storlek: 'storlek', farg: 'färg', ljusfarg: 'ljusfärg', ljusstyrka: 'ljusstyrka', fonster: 'fönster', textur: 'textur', namn: 'namn', tillbehor: 'tillbehör' };
        const v = (await hamta(`/api/versioner/${encodeURIComponent(id)}`)).filter(x => JSON.stringify(x.objekt) !== JSON.stringify(nu));
        const skillnad = x => [...new Set([...Object.keys(x), ...Object.keys(nu)])].filter(k => JSON.stringify(x[k]) !== JSON.stringify(nu[k])).map(k => namn[k] || k).join(', ');
        val.append(...v.map((x, i) => el('option', { value: i, textContent: `${x.tid}: annan ${skillnad(x.objekt)}` }))); val.disabled = !v.length; if (!v.length) val.options[0].textContent = 'Inga andra versioner';
        val.onchange = () => { if (val.value !== '') this.aterstall(v[val.value].objekt); };
      } catch (e) { val.options[0].textContent = `Gick inte att läsa: ${e.message}`; }
    };
    d.ontoggle = () => { minns(); fyll(); }; fyll(); return d;
  }
  // Efter en ombyggnad är gruppen ny, så pilarna och ramen måste flyttas till den.
  fast() { const o = this.varld.objekt[this.id]; if (o && !o.last) this.grepp.attach(this.varld.grupper.get(this.id)); this.ramen(); }
}
