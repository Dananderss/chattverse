// Ett enkelt ritprogram för texturer, i samma anda som klassiska Paint.
import { hamta, TYPSNITT } from './varld.js';

const $ = id => document.getElementById(id);
const PALETT = ['#000000', '#7f7f7f', '#880015', '#ed1c24', '#ff7f27', '#fff200', '#22b14c', '#00a2e8', '#3f48cc', '#a349a4',
  '#ffffff', '#c3c3c3', '#b97a57', '#ffaec9', '#ffc90e', '#efe4b0', '#b5e61d', '#99d9ea', '#7092be', '#c8bfe7'];
const VERKTYG = { penna: 'Penna', sudd: 'Sudd', fyll: 'Fyll', linje: 'Linje', ruta: 'Ruta', oval: 'Oval', text: 'Text', pipett: 'Pipett' };

export class Rita {
  constructor(varld, bygg) {
    this.varld = varld; this.farg = '#000000'; this.minne = [];
    this.c = $('mal'); this.x = this.c.getContext('2d', { willReadFrequently: true });
    for (const [k, namn] of Object.entries(VERKTYG)) {
      const b = Object.assign(document.createElement('button'), { textContent: namn, onclick: () => this.valj(k) }); b.dataset.v = k; $('malverktyg').append(b);
    }
    for (const f of PALETT) {
      const b = Object.assign(document.createElement('button'), { title: f, onclick: () => this.valjFarg(f) }); b.style.background = f; b.dataset.f = f; $('palett').append(b);
    }
    this.egen = Object.assign(document.createElement('input'), { type: 'color', title: 'Egen färg', oninput: e => this.valjFarg(e.target.value) }); $('palett').append(this.egen);
    for (const t of TYPSNITT) $('malfont').append(new Option(t, t));
    this.valj('penna'); this.valjFarg('#000000'); this.tom(64);

    const punkt = e => { const r = this.c.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * this.c.width), Math.floor((e.clientY - r.top) / r.height * this.c.height)]; };
    this.c.onpointerdown = e => {
      const p = punkt(e);
      if (this.v === 'pipett') { const d = this.x.getImageData(...p, 1, 1).data; return this.valjFarg('#' + [...d].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('')); }
      this.spara_steg(); this.start = this.forra = p; this.c.setPointerCapture(e.pointerId);
      if (this.v === 'fyll') { this.fyll(...p); this.start = null; }
      else if (this.v === 'text') {
        Object.assign(this.x, { fillStyle: this.farg, font: `${$('malstorlek').value}px "${$('malfont').value}"`, textBaseline: 'top' });
        this.x.fillText($('maltext').value, ...p); this.start = null;
      } else this.dra(p);
      this.visaProv();
    };
    this.c.onpointermove = e => { if (this.start) { this.dra(punkt(e)); this.visaProv(); } };
    this.c.onpointerup = this.c.onpointercancel = () => { this.start = null; };

    $('rita').onclick = () => {
      this.fyllLista(); $('maleri').showModal();
      const t = bygg.id && varld.objekt[bygg.id]?.textur; if (t) this.oppna(t);
    };
    $('malstang').onclick = () => $('maleri').close();
    $('malangra').onclick = () => { const b = this.minne.pop(); if (b) { this.c.width = b.width; this.c.height = b.height; this.x.putImageData(b, 0, 0); this.visaProv(); } };
    $('maloppna').onchange = e => { if (e.target.value) this.oppna(e.target.value); };
    $('malny').onchange = e => { if (e.target.value) { this.spara_steg(); this.tom(Number(e.target.value)); $('malnamn').value = 'min-textur'; e.target.value = ''; } };
    $('malspara').onclick = async () => {
      const namn = $('malnamn').value.trim().toLowerCase().replace(/\s+/g, '-');
      try {
        await hamta('/api/textur', { namn, png: this.c.toDataURL('image/png').split(',')[1] });
        const { texturer } = await hamta('/api/rev');
        varld.rev.texturer = texturer; varld.laddaOmTextur(namn, texturer[namn]);
        const o = varld.objekt[bygg.id];
        if (o && !['lykta', 'scen', 'skarm'].includes(o.typ)) bygg.andra({ textur: namn });
        this.fyllLista(); $('maleri').close();
        varld.sagTill(`Texturen ${namn} är sparad${o ? ' och satt på det markerade objektet' : ''}`);
      } catch (e) { $('maleri').close(); varld.sagTill(`Kunde inte spara: ${e.message}`, 6000); }
    };
  }
  valj(v) { this.v = v; document.querySelectorAll('[data-v]').forEach(b => b.classList.toggle('pa', b.dataset.v === v)); }
  valjFarg(f) { this.farg = f; this.egen.value = f; document.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('vald', b.dataset.f === f)); }
  tom(n) { this.c.width = this.c.height = n; this.x.fillStyle = '#fff'; this.x.fillRect(0, 0, n, n); this.visaProv(); }
  spara_steg() { this.minne.push(this.x.getImageData(0, 0, this.c.width, this.c.height)); if (this.minne.length > 40) this.minne.shift(); }
  fyllLista() { $('maloppna').replaceChildren(new Option('Välj', ''), ...Object.keys(this.varld.rev.texturer).map(t => new Option(t, t))); }
  oppna(namn) {
    const b = new Image();
    b.onload = () => { this.spara_steg(); this.c.width = b.width; this.c.height = b.height; this.x.drawImage(b, 0, 0); $('malnamn').value = namn; this.visaProv(); };
    b.src = `/texturer/${encodeURIComponent(namn)}.png?v=${Date.now()}`;
  }
  prick(x, y) { const t = Number($('tjocklek').value); this.x.fillRect(x - (t >> 1), y - (t >> 1), t, t); }
  streck([x, y], [x2, y2]) {   // hårda pixlar utan kantutjämning
    const n = Math.max(Math.abs(x2 - x), Math.abs(y2 - y), 1);
    for (let i = 0; i <= n; i++) this.prick(Math.round(x + (x2 - x) * i / n), Math.round(y + (y2 - y) * i / n));
  }
  dra(p) {
    this.x.fillStyle = this.v === 'sudd' ? '#ffffff' : this.farg;
    if (this.v === 'penna' || this.v === 'sudd') { this.streck(this.forra, p); this.forra = p; return; }
    this.x.putImageData(this.minne.at(-1), 0, 0);
    const [a, b] = this.start, [c, d] = p;
    if (this.v === 'linje') this.streck(this.start, p);
    if (this.v === 'ruta') { this.streck([a, b], [c, b]); this.streck([c, b], [c, d]); this.streck([c, d], [a, d]); this.streck([a, d], [a, b]); }
    if (this.v === 'oval') {
      let f = null; const n = 90;
      for (let i = 0; i <= n; i++) { const v = i / n * Math.PI * 2, q = [Math.round((a + c) / 2 + Math.cos(v) * (c - a) / 2), Math.round((b + d) / 2 + Math.sin(v) * (d - b) / 2)]; if (f) this.streck(f, q); f = q; }
    }
  }
  fyll(sx, sy) {
    const { width: w, height: h } = this.c, b = this.x.getImageData(0, 0, w, h), d = new Uint32Array(b.data.buffer);
    const n = parseInt(this.farg.slice(1), 16), ny = (0xff000000 | (n & 255) << 16 | (n >> 8 & 255) << 8 | n >> 16) >>> 0, gammal = d[sy * w + sx];
    if (ny === gammal) return;
    const ko = [sy * w + sx];
    while (ko.length) {
      const i = ko.pop(); if (d[i] !== gammal) continue;
      d[i] = ny; const x = i % w;
      if (x) ko.push(i - 1); if (x < w - 1) ko.push(i + 1); if (i >= w) ko.push(i - w); if (i < w * (h - 1)) ko.push(i + w);
    }
    this.x.putImageData(b, 0, 0);
  }
  visaProv() { const p = $('prov').getContext('2d'); p.imageSmoothingEnabled = false; for (let i = 0; i < 9; i++) p.drawImage(this.c, i % 3 * 64, (i / 3 | 0) * 64, 64, 64); }
}
