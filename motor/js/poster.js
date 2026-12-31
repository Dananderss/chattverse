// "Placera poster": välj en bild ur chatten och sätt upp den på en vägg. Bilden visas som den är, i sina egna proportioner.
// Objektet sparar bara filnamnet och hamnar alltid i den privata världsfilen.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { tal } from './falt.js';

const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const SIDA = 60, TJOCK = 0.02, avrunda = x => Math.round(x * 1000) / 1000;
export const mini = fil => `/api/bilder/mini/${encodeURIComponent(fil)}`;
export const original = fil => `/media/chatt/${encodeURIComponent(fil)}`;
const kort = t => { t = t.split(/[.\n]/)[0].trim(); return t.length > 44 ? `${t.slice(0, 44).replace(/\s+\S*$/, '')} …` : t; };
export const postermatt = (bredd, kvot) => [avrunda(bredd), avrunda(bredd / kvot), TJOCK];

export class Poster {
  constructor({ scen, varld, bygg, duk }) {
    Object.assign(this, { scen, varld, bygg, duk, alla: [], antal: SIDA, bredd: 1 });
    this.sok = el('input', { type: 'search', placeholder: 'Sök i beskrivningen, eller ett datum som 2023-05', ariaLabel: 'Sök bild', oninput: () => { this.antal = SIDA; this.rita(); } });
    this.sort = el('select', { ariaLabel: 'Sorts bild', onchange: () => { this.antal = SIDA; this.rita(); } });
    this.status = el('p', { className: 'svag' }); this.status.setAttribute('role', 'status');
    this.galleri = el('div', { className: 'bildgalleri' }); this.vald = el('section');
    this.ruta = el('dialog', { id: 'poster' }, el('div', { className: 'rad' }, el('b', { textContent: 'Placera poster' }), this.sok, this.sort, el('button', { textContent: 'Stäng', onclick: () => this.ruta.close() })), this.status,
      el('div', { className: 'posterdelar' }, this.galleri, this.vald));
    document.body.append(this.ruta);
    duk.addEventListener('pointermove', e => { if (this.spoke) { this.sist = e; this.folj(e); } }, true);
    duk.addEventListener('pointerdown', e => { if (this.spoke && e.button === 0) { e.stopImmediatePropagation(); this.folj(e); this.satt(e.shiftKey); } }, true);
    duk.addEventListener('wheel', e => { if (!this.spoke) return; e.preventDefault(); e.stopImmediatePropagation(); this.bredd = Math.min(12, Math.max(0.1, this.bredd * (e.deltaY < 0 ? 1.08 : 1 / 1.08))); this.nySpoke(); if (this.sist) this.folj(this.sist); }, { capture: true, passive: false });
    addEventListener('keydown', e => { if (this.spoke && (e.code === 'Escape' || e.code === 'Tab')) { this.avbryt(); if (e.code === 'Escape') e.stopImmediatePropagation(); } }, true);
  }

  // byt: id på en poster som ska få en annan bild, annars sätts en ny upp.
  async visa(byt = null) {
    this.byt = byt; this.avbryt(); this.bild = null; document.exitPointerLock?.(); if (!this.ruta.open) this.ruta.showModal();
    try { this.alla = await hamta('/api/bilder'); } catch (e) { this.status.textContent = `Går inte att läsa bilderna: ${e.message}`; return; }
    const v = this.sort.value, antal = {}; for (const b of this.alla) antal[b.kategori] = (antal[b.kategori] || 0) + 1;
    this.sort.replaceChildren(new Option('Alla sorter', '*'), ...Object.keys(antal).filter(Boolean).sort((a, b) => a.localeCompare(b, 'sv')).map(k => new Option(`${k} (${antal[k]})`, k)), ...(antal[''] ? [new Option(`inte sorterade än (${antal['']})`, '')] : []));
    this.sort.value = v || '*'; if (this.sort.selectedIndex < 0) this.sort.value = '*'; this.rita(); this.ritaVald();
  }
  rita() {
    const s = this.sok.value.trim().toLowerCase().split(/\s+/).filter(Boolean), k = this.sort.value, traffar = this.alla.filter(b => (k === '*' || b.kategori === k) && s.every(o => `${b.text} ${b.kategori} ${b.tid} ${b.nr}`.toLowerCase().includes(o)));
    this.status.textContent = traffar.length ? `${traffar.length} bilder` : 'Ingen bild passar.';
    this.galleri.replaceChildren(...traffar.slice(0, this.antal).map(b => el('button', { type: 'button', title: b.text || b.tid, className: b === this.bild ? 'pa' : '', onclick: e => { this.bild = b; for (const x of this.galleri.querySelectorAll('.pa')) x.classList.remove('pa'); e.currentTarget.classList.add('pa'); this.ritaVald(); }, ondblclick: () => this.klar() },
      el('img', { src: mini(b.fil), loading: 'lazy', alt: b.text || `Bild från ${b.tid}` }))), ...(traffar.length > this.antal ? [el('button', { type: 'button', className: 'fler', textContent: 'Visa fler', onclick: () => { this.antal += SIDA; this.rita(); } })] : []));
  }
  ritaVald() {
    const b = this.bild; if (!b) return this.vald.replaceChildren(el('p', { className: 'svag', textContent: 'Välj en bild till vänster.' }));
    const bild = el('img', { src: original(b.fil), alt: b.text }), knapp = el('button', { className: 'pa', textContent: this.byt ? 'Byt till den här bilden' : 'Sätt upp på en vägg', disabled: true, onclick: () => this.klar() });
    bild.onload = () => { if (this.bild === b) { this.kvot = bild.naturalWidth / bild.naturalHeight; knapp.disabled = false; } }; bild.onerror = () => { this.status.textContent = 'Bilden går inte att visa.'; }; this.kvot = null;
    this.vald.replaceChildren(bild, el('p', { textContent: b.text || 'Ingen beskrivning än.' }), el('p', { className: 'svag', textContent: `${b.tid}  Bild ${b.nr}` }),
      ...(this.byt ? [] : [el('label', {}, 'Bredd i meter', tal({ varde: this.bredd, titel: 'Bredd', min: 0.1, max: 12, jamnt: 0.1, vidDrag: x => { this.bredd = x; }, vidSlut: () => {}, vidKlar: x => { this.bredd = x; } }))]), knapp);
  }
  klar() {
    if (!this.bild || !this.kvot) return; const b = this.bild; this.ruta.close();
    if (this.byt) { const o = this.varld.objekt[this.byt]; if (o) this.bygg.andra({ bild: b.fil, namn: this.namn(), storlek: postermatt(o.storlek[0], this.kvot) }, this.byt); return; }
    if (!this.bygg.pa) this.vidBygg?.();
    this.bygg.markera(null); this.nySpoke(); this.varld.sagTill('Peka på en vägg och klicka. Hjulet ändrar storleken, Skift och klick sätter upp flera, Esc avbryter.', 8000);
  }
  namn() { return `Poster: ${kort(this.bild.text) || this.bild.tid.slice(0, 10) || this.bild.nr}`; }
  nySpoke() {
    this.avbryt(); const [b, h] = this.matt = postermatt(this.bredd, this.kvot);
    this.spoke = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshBasicMaterial({ map: this.varld.posterbild(this.bild.fil), transparent: true, opacity: 0.85 })); this.spoke.visible = false; this.scen.add(this.spoke);
  }
  avbryt() { if (!this.spoke) return; this.spoke.geometry.dispose(); this.spoke.material.map.dispose(); this.spoke.material.dispose(); this.spoke.removeFromParent(); this.spoke = null; }
  folj(e) {
    const t = this.bygg.straleFran(e).intersectObject(this.varld.rot, true).find(x => x.face && x.object.name !== 'byggmarke'), n = t?.face.normal.clone().transformDirection(t.object.matrixWorld);
    this.yta = null; this.spoke.visible = false; if (!t || t.distance > 200 || Math.abs(n.y) > 0.5) return;
    const v = Math.atan2(n.x, n.z), p = t.point.clone().add(new THREE.Vector3(Math.sin(v), 0, Math.cos(v)).multiplyScalar(TJOCK / 2 + 0.012));
    this.spoke.visible = true; this.spoke.position.copy(p).add(new THREE.Vector3(Math.sin(v), 0, Math.cos(v)).multiplyScalar(0.02)); this.spoke.rotation.y = v;
    this.yta = { pos: [avrunda(p.x), avrunda(p.y - this.matt[1] / 2), avrunda(p.z)], rot: Math.round(THREE.MathUtils.radToDeg(v) * 10) / 10 };
  }
  satt(fler) {
    if (!this.yta) return this.varld.sagTill('En poster behöver en vägg. Peka på en sida av ett hus eller något annat som står upp.', 5000);
    const id = this.bygg.nyttId('poster'); this.varld.andra([{ id, efter: { typ: 'poster', namn: this.namn(), ...this.yta, storlek: this.matt, farg: '#efece4', bild: this.bild.fil, privat: true } }]);
    if (!fler) { this.avbryt(); this.bygg.markera(id); this.varld.sagTill('Uppsatt. Ctrl+Z ångrar.'); }
  }
}
