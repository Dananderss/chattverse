// Papper som går att ta upp och läsa: ett objekt med fältet lapp: { bild, album (visar hellre den beskurna bilden där), text, svar: { modell, ljud, repliker } }.
// Inget pekar ut dem. Först när man står nära och siktar rakt på pappret syns att det går att ta upp.
// Efteråt säger en figur i närheten en av replikerna. ljud är mappen där de finns inspelade som 01.wav, 02.wav och så vidare.
import * as THREE from 'three';
import { original } from './poster.js';
import { albumen, hamtaAlbum } from './bildspel.js';

const NARA = 1.9, HORS = 14, MITT = new THREE.Vector2(0, 0);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Lappar {
  constructor({ varld, spelare, kamera, liv, suggan, vidStang }) {
    Object.assign(this, { varld, spelare, kamera, liv, suggan, tips: '', nara: null, tur: 0, strale: new THREE.Raycaster() }); this.strale.far = NARA + 0.6;
    this.ruta = el('dialog', { className: 'lapp' }); this.ruta.onclick = () => this.ruta.close(); document.body.append(this.ruta);
    this.ruta.addEventListener('keydown', e => { if (e.code === 'KeyE' && !e.repeat) { e.preventDefault(); e.stopPropagation(); this.ruta.close(); } });
    this.ruta.addEventListener('close', () => { this.svara(); vidStang(); });
  }
  uppdatera(igang) {
    this.tips = ''; this.nara = null; if (this.nr !== this.varld.byggnr) { this.nr = this.varld.byggnr; this.alla = Object.keys(this.varld.objekt).filter(id => this.varld.objekt[id].lapp); }
    if (!igang || this.spelare.flyger) return;
    for (const id of this.alla) {
      const g = this.varld.grupper.get(id); if (g.position.distanceTo(this.kamera.position) > NARA + 0.5) continue;
      this.strale.setFromCamera(MITT, this.kamera); if (this.strale.intersectObject(g, true).length) { this.nara = id; this.tips = 'E: ta upp'; if (this.varld.objekt[id].lapp.album) hamtaAlbum(); return; }
    }
  }
  // Ger true om E användes här.
  tryck() {
    if (!this.nara || document.querySelector('dialog[open]')) return false; const l = this.varld.objekt[this.nara].lapp; this.last = this.nara;
    document.exitPointerLock?.(); this.spelare.tangent.clear();
    this.ruta.replaceChildren(...(l.bild ? [el('img', { src: albumen()[l.album]?.bilder[0] ?? original(l.bild), alt: '' })] : []), ...(l.text ? [el('p', { textContent: l.text })] : [])); this.ruta.showModal(); return true;
  }
  svara() {
    const o = this.varld.objekt[this.last], s = o?.lapp.svar; this.last = null; if (!s?.repliker?.length) return;
    const f = [...this.liv.alla.values()].find(x => x.o.modell === s.modell); if (!f || f.g.position.distanceTo(this.spelare.pos) > HORS) return;
    const i = this.tur++ % s.repliker.length; this.suggan.sag(f.g, s.repliker[i], 2.05, 7, s.ljud && [s.ljud, `${String(i + 1).padStart(2, '0')}.wav`]);
  }
}
