// Pekstyrning för surfplatta och telefon. Styrspaken ligger till vänster, resten av skärmen vrider blicken och ett
// kort tryck använder det man siktar på. Slås på av sig själv vid den första beröringen och av när en mus används.
import * as THREE from 'three';
import { skriver } from './spelare.js';
import { lasUppLjud, skarmljud } from './pekljud.js';
import { Detalj } from './detalj.js';

const RADIE = 52, SPRING = 1.25, DOD = 0.16, KORT = 260, STILLA = 10, KANSLA = 2.1;
const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

// "E: nästa replik, Q: pausa" blir { E: 'nästa replik', Q: 'pausa' }, och det som inte är en tangent blir kvar som text.
export function tolkaTips(text) {
  const knappar = {}, rest = text.replace(/(?:^|(?<=[,.] ))([A-Z]): (.+?)(?=, [A-Z]: |$)/g, (_, k, vad) => { knappar[k] = vad[0].toUpperCase() + vad.slice(1); return ''; });
  return { knappar, rest: rest.replace(/^[,\s]+|[,\s]+$/g, '') };
}

export class Pek {
  // gor: { E, T, Q } som gör samma sak som tangenterna. val: raderna i menyn, [text, gor, finns].
  constructor({ duk, kamera, rit, himmel, varld, spelare, dialog, gor, val, volym }) {
    Object.assign(this, { duk, kamera, rit, varld, spelare, dialog, gor, pa: false, finger: new Map(), tips: null });
    this.detalj = new Detalj({ rit, himmel });
    this.spak = el('div', { id: 'pekspak', hidden: true }, el('i')); this.vila = el('div', { id: 'pekvila', ariaHidden: 'true' }, el('i'));
    this.yta = el('div', { id: 'pekyta' }, this.vila, this.spak);
    const hall = (id, text, ner, upp) => { const b = el('button', { type: 'button', id, textContent: text }); b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('nere'); ner(); }); for (const h of ['pointerup', 'pointercancel']) b.addEventListener(h, () => { b.classList.remove('nere'); upp?.(); }); return b; };
    this.knappar = { E: hall('peke', 'Använd', () => gor.E()), T: hall('pekt', '', () => gor.T()), Q: hall('pekq', '', () => gor.Q()) };
    const hopp = hall('pekhopp', 'Hoppa', () => { if (!spelare.sparr) spelare.tangent.add('Space'); }, () => spelare.tangent.delete('Space'));
    this.volym = el('div', { id: 'pekvred', hidden: true }, hall('pekner', 'Lägre', () => dialog.vrid(-1)), hall('pekupp', 'Högre', () => dialog.vrid(1)));
    this.handling = el('div', { id: 'pekhandling' }, this.volym, this.knappar.Q, this.knappar.T, this.knappar.E, hopp);
    this.horn = el('div', { id: 'pekhorn' }, el('button', { type: 'button', textContent: 'Meny', onclick: () => this.visaMeny() }));
    this.ruta = el('div', { id: 'pek', hidden: true }, this.yta, this.handling, this.horn); $('start').before(this.ruta);
    this.meny(val, volym); this.lyssna(); skarmljud(varld);
    this.satt(matchMedia('(pointer: coarse)').matches);
  }

  // En egen knapp i övre högra hörnet, till exempel för kartan. Syns bara vid pekstyrning.
  knapp(text, gor) { const b = el('button', { type: 'button', textContent: text, onclick: gor }); this.horn.prepend(b); return b; }

  meny(val, volym) {
    const stang = () => this.menyn.close();
    const sort = el('select', { ariaLabel: 'Bildkvalitet', onchange: () => this.detalj.valj(sort.value) }, ...Object.entries({ auto: 'Anpassas själv', skarp: 'Skarp', snabb: 'Snabb' }).map(([value, textContent]) => el('option', { value, textContent, selected: value === this.detalj.val })));
    const ljud = el('input', { type: 'range', min: 0, max: 10, step: 0.5, value: volym.las(), ariaLabel: 'Stadsljudets volym', oninput: () => volym.satt(+ljud.value) });
    this.menyn = el('dialog', { id: 'pekmeny', ariaLabel: 'Meny' }, el('div', { className: 'rad' }, el('b', { textContent: 'Meny' }), el('button', { type: 'button', textContent: 'Stäng', onclick: stang })),
      ...val.filter(([, , finns]) => finns !== false).map(([text, gor]) => el('button', { type: 'button', textContent: text, onclick: () => { stang(); gor(); if (skriver()) document.activeElement.blur(); } })),
      el('label', {}, 'Stadsljud', ljud), el('label', {}, 'Bild', sort));
    this.visaMeny = () => { this.slapp(); ljud.value = volym.las(); this.menyn.showModal(); };
    document.body.append(this.menyn);
    // Ett tryck utanför stänger de fönster som annars bara stängs med Esc.
    document.addEventListener('click', e => { const d = e.target; if (this.pa && d.matches?.('#pekmeny,.hissval')) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  }

  lyssna() {
    const vaxla = e => { if (e.pointerType === 'touch') this.satt(true); else if (e.pointerType === 'mouse' && this.duk.requestPointerLock && (e.type === 'pointerdown' || e.movementX || e.movementY)) this.satt(false); };
    for (const h of ['pointerdown', 'pointermove']) addEventListener(h, vaxla, { capture: true, passive: true });
    // Safari låter bara ljud börja inne i en tryckning, och bara när fingret släpps.
    for (const h of ['touchend', 'click']) addEventListener(h, () => { if (this.pa) lasUppLjud(this.varld); }, { capture: true, passive: true });
    // Utan det här zoomar Safari vid dubbeltryck och nyp, och bläddrar bakåt från skärmens kant.
    this.ruta.addEventListener('touchstart', e => { if (!e.target.closest('#pekhorn')) e.preventDefault(); }, { passive: false });
    for (const h of ['gesturestart', 'gesturechange']) document.addEventListener(h, e => { if (this.pa) e.preventDefault(); }, { passive: false });
    this.yta.addEventListener('pointerdown', e => {
      e.preventDefault(); if (skriver()) document.activeElement.blur(); this.yta.setPointerCapture(e.pointerId); const r = this.yta.getBoundingClientRect();
      const gar = e.clientX - r.left < r.width * 0.42 && e.clientY > r.height * 0.3 && ![...this.finger.values()].some(f => f.gar);
      this.finger.set(e.pointerId, { gar, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, tid: e.timeStamp, langst: 0 });
    });
    this.yta.addEventListener('pointermove', e => {
      const f = this.finger.get(e.pointerId); if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.langst = Math.max(f.langst, Math.hypot(f.x - f.x0, f.y - f.y0));
      if (f.gar) { if (f.langst > STILLA) this.styr(f); } else if (!this.spelare.fryst) this.spelare.titta(dx * KANSLA, dy * KANSLA);
    });
    const upp = e => {
      const f = this.finger.get(e.pointerId); if (!f) return; this.finger.delete(e.pointerId); if (f.gar) this.styr(null);
      if (e.type === 'pointerup' && f.langst < STILLA && e.timeStamp - f.tid < KORT) this.gor.E();   // ett kort tryck
    };
    for (const h of ['pointerup', 'pointercancel']) this.yta.addEventListener(h, upp);
    addEventListener('blur', () => this.slapp()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.slapp(); });
    // Safari säger ibland till om den nya storleken innan skärmen har vridits färdigt.
    addEventListener('orientationchange', () => setTimeout(() => dispatchEvent(new Event('resize')), 350)); addEventListener('resize', () => this.synfalt());
    const syns = () => { const v = visualViewport, s = document.documentElement.style; s.setProperty('--synlig', `${Math.round(v.height)}px`); s.setProperty('--synligtopp', `${Math.round(v.offsetTop)}px`); };
    if (window.visualViewport) { for (const h of ['resize', 'scroll']) visualViewport.addEventListener(h, syns); syns(); }   // tangentbordet täcker annars det man skriver
  }
  // Styrspaken hamnar där tummen landar. Drar man förbi ringen springer man.
  styr(f) {
    this.spak.hidden = !f; this.vila.hidden = !!f; if (!f) { this.spelare.spak = null; return; }
    const dx = f.x - f.x0, dy = f.y - f.y0, l = Math.hypot(dx, dy), k = Math.min(1, l / RADIE), snabb = l > RADIE * SPRING, r = this.yta.getBoundingClientRect();
    this.spak.style.translate = `${f.x0 - r.left}px ${f.y0 - r.top}px`; this.spak.classList.toggle('snabb', snabb); this.spak.firstChild.style.translate = `${dx / (l || 1) * k * RADIE}px ${dy / (l || 1) * k * RADIE}px`;
    this.spelare.spak = k < DOD ? null : { x: dx / l * k, y: dy / l * k, snabb };
  }
  slapp() { this.finger.clear(); this.styr(null); this.spelare.tangent.delete('Space'); }

  satt(pa) {
    if (pa === this.pa) return; this.pa = pa; document.body.classList.toggle('pek', pa); this.synfalt();
    if (pa) this.detalj.borja(); else { this.slapp(); this.ruta.hidden = true; this.detalj.sluta(); }
  }
  // På en stående telefon blir synfältet annars smalt som en springa.
  synfalt() {
    const grad = THREE.MathUtils.radToDeg, rad = THREE.MathUtils.degToRad, k = this.kamera, bred = grad(2 * Math.atan(Math.tan(rad(26)) / k.aspect));
    const fov = this.pa ? Math.min(88, Math.max(70, bred)) : 70; if (k.fov !== fov) { k.fov = fov; k.updateProjectionMatrix(); }
  }

  // Körs varje bild, sist, när tipset längst ner är skrivet.
  uppdatera(dt, igang) {
    if (!this.pa) return;
    const oppen = !!document.querySelector('dialog[open]'), syns = igang && !this.spelare.flyger && !this.spelare.fryst && !oppen;
    if (this.ruta.hidden === syns) { this.ruta.hidden = !syns; if (!syns) this.slapp(); }
    this.detalj.uppdatera(dt, igang && !oppen && !document.hidden);
    const vred = !!this.dialog.sikte && !this.dialog.nu; if (this.volym.hidden === vred) this.volym.hidden = !vred;
    const text = $('tips').textContent, { knappar, rest } = vred ? { knappar: {}, rest: '' } : tolkaTips(text); if (rest !== text) $('tips').textContent = rest;
    if (text === this.tips) return; this.tips = text;
    for (const [k, b] of Object.entries(this.knappar)) { b.hidden = !knappar[k]; if (knappar[k]) b.textContent = knappar[k]; }
  }
}
