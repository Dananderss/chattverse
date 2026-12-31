// Arkivet: sök och bläddra i hela chatten, med bilder, video och ljud på plats.
import { hamta } from './varld.js';

const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

// Texten med sökordet markerat.
function markera(text, ord) {
  if (!ord) return [text];
  const ut = [], l = text.toLowerCase(); let i = 0, j;
  while ((j = l.indexOf(ord, i)) >= 0) { ut.push(text.slice(i, j), el('mark', { textContent: text.slice(j, j + ord.length) })); i = j + ord.length; }
  return [...ut, text.slice(i)];
}
export function rader(lista, ord = '', valj = null) {
  return lista.map(m => {
    const p = el('p', {}, el('i', { textContent: `${m.vem}: ` }), ...markera(m.text, ord)), url = m.finns && `/media/chatt/${encodeURIComponent(m.media)}`;
    if (url && m.typ === 'bild') p.append(el('a', { href: url, target: '_blank', rel: 'noopener' }, el('img', { src: url, loading: 'lazy', alt: m.media })));
    else if (url && (m.typ === 'video' || m.typ === 'ljud')) p.append(el(m.typ === 'video' ? 'video' : 'audio', { src: url, controls: true, preload: 'none' }));
    if (m.media) p.append(el('small', { textContent: m.media }));
    if (valj && (m.text || m.media)) { const k = el('button', { type: 'button', textContent: 'Lägg till', className: 'laggtill', onclick: async () => { k.disabled = true; if (await valj({ tid: m.tid, text: `${m.vem}: ${m.text || m.media}`.slice(0, 600) })) k.textContent = 'Tillagd'; else k.disabled = false; } }); p.prepend(k); }
    return p;
  });
}

export class Arkiv {
  constructor() {
    this.fran = 0; this.nr = 0;
    $('arkivform').onsubmit = e => { e.preventDefault(); this.sok(); };
    $('arkivtyp').onchange = () => this.sok(); $('arkivmer').onclick = () => this.sok(true);
    $('arkivstang').onclick = () => $('arkiv').close();
    $('arkiv').addEventListener('close', () => { $('arkivtraffar').querySelectorAll('video,audio').forEach(m => m.pause()); this.vidStang?.(); });
  }
  visaTid(tid) { this.mal = null; $('arkivord').value = tid; $('arkivtyp').value = ''; this.sokt = true; this.visa(); this.sok(); }
  // Letar källor till ett uppslag i encyklopedin. Då får varje rad en knapp som lägger till den.
  samla(ord, mal) { $('arkivord').value = ord; $('arkivtyp').value = ''; this.sokt = true; this.visa(mal); this.sok(); }
  visa(mal = null) { if (this.mal !== mal) this.sokt = !!mal || this.sokt && !this.mal; this.mal = mal; $('arkivmal').hidden = !mal; $('arkivmal').textContent = mal ? `Välj källor till ${mal.namn}` : ''; document.exitPointerLock?.(); $('arkiv').showModal(); $('arkivord').focus(); if (!this.sokt) this.sok(); }
  async sok(mer = false) {
    const text = $('arkivord').value.trim(), typ = $('arkivtyp').value, nr = ++this.nr; this.sokt = true;
    if (!mer) { this.fran = 0; $('arkivstatus').textContent = 'Söker'; }
    try {
      const r = await hamta('/api/sok', { text, typ, fran: this.fran }); if (nr !== this.nr) return;   // en senare sökning hann före
      if (!mer) { $('arkivtraffar').replaceChildren(); $('arkivtraffar').scrollTop = 0; }
      const ord = /^\d{4}(-\d\d){0,2}( \d\d:\d\d)?$/.test(text) ? '' : text.replaceAll('"', '').toLowerCase();
      $('arkivtraffar').append(...r.avsnitt.map(a => this.avsnitt(a, r.sist, ord)));
      this.fran += r.avsnitt.length; $('arkivmer').hidden = this.fran >= r.antal;
      $('arkivstatus').textContent = r.antal ? `${r.antal} avsnitt${text ? '' : ', nyast först'}` : 'Inget i chatten passar. Prova ett annat ord.';
    } catch (e) { $('arkivstatus').textContent = e.message; }
  }
  // Ett avsnitt på 14 meddelanden. Knapparna hämtar det som skrevs strax före och efter.
  avsnitt({ nr, rader: r }, sist, ord) {
    const d = el('article', { className: 'kort kallor' }), mitt = el('div', {}, el('b', { textContent: r[0].tid }), ...rader(r, ord, this.mal?.lagg)); let forst = nr, sista = nr;
    const knapp = (text, hall) => {
      const k = el('button', { type: 'button', textContent: text, onclick: async () => {
        const n = hall < 0 ? forst - 1 : sista + 1; k.disabled = true;
        try { const a = await hamta(`/api/avsnitt/${n}`), b = [el('b', { textContent: a.rader[0].tid }), ...rader(a.rader, ord, this.mal?.lagg)]; if (hall < 0) { forst = n; mitt.prepend(...b); } else { sista = n; mitt.append(...b); } } catch (e) { $('arkivstatus').textContent = e.message; }
        k.disabled = false; k.hidden = hall < 0 ? forst <= 0 : sista >= sist;
      } }); k.hidden = hall < 0 ? forst <= 0 : sista >= sist; return k;
    };
    d.append(knapp('Visa det som kom före', -1), mitt, knapp('Visa det som kom efter', 1)); return d;
  }
}
