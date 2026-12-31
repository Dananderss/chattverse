// Anteckningar medan man spelar (J): en skärmbild att rita på, en text, och var man var och vad man siktade på.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { skriver } from './spelare.js';

const $ = id => document.getElementById(id);

export class Anteckna {
  constructor({ foto, maklare, varld, bygg, dialog, kamera, sagTill, igang, vidStang }) {
    Object.assign(this, { foto, maklare, varld, bygg, dialog, kamera, sagTill, igang });
    const ruta = this.ruta = $('foto'); $('antecknaknapp').hidden = false;
    $('antecknaknapp').onclick = e => { e.currentTarget.blur(); this.oppna(); };
    $('fotospara').onclick = () => this.spara();
    $('fotonotis').addEventListener('keydown', e => { if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); this.spara(); } });
    // Första Esc stänger inte om det finns något ritat eller skrivet.
    ruta.addEventListener('cancel', e => { if ((foto.minne.length || $('fotonotis').value.trim()) && !this.varnad) { e.preventDefault(); this.varnad = true; $('fotostatus').textContent = 'Inte sparat än. Tryck Esc en gång till för att slänga.'; } });
    ruta.addEventListener('close', () => { if (this.pausad && dialog.paus) dialog.pausa(); this.pausad = false; vidStang?.(); });
    addEventListener('keydown', e => { if (e.code === 'KeyJ' && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !skriver() && !bygg.modal.nu && igang()) { e.preventDefault(); this.oppna(); } });
  }
  // Det närmaste under muspekaren i byggläget, annars det i mitten av bilden.
  sikte() {
    const s = new THREE.Raycaster(); this.kamera.updateMatrixWorld(); s.setFromCamera(new THREE.Vector2(), this.kamera);
    const stralar = this.bygg.pa && this.bygg.pekare ? this.bygg.straleFran(this.bygg.pekare) : s;
    for (const t of stralar.intersectObject(this.varld.rot, true)) {
      if (t.object.name === 'byggmarke') continue;
      let x = t.object; while (x && !x.userData.id) x = x.parent; const o = x && this.varld.objekt[x.userData.id]; if (!o) continue;
      return { id: x.userData.id, namn: o.namn, typ: o.typ, ...(o.modell && { modell: o.modell }), punkt: t.point.toArray().map(v => Math.round(v * 100) / 100), avstand: Math.round(t.distance * 10) / 10 };
    }
    return null;
  }
  oppna() {
    if (this.ruta.open) return;
    const { platser, ...lage } = this.maklare.lage(); this.nu = { bygger: this.bygg.pa, sikte: this.sikte(), lage };
    if (this.dialog.nu) { this.nu.lage.dialog = $('repliktext').textContent; if (!this.dialog.paus) { this.dialog.pausa(); this.pausad = true; } }
    this.varnad = false; document.exitPointerLock?.(); this.foto.ta(true);
    $('fotostatus').textContent = [this.nu.lage.plats, this.nu.sikte && `Du siktar på ${this.nu.sikte.namn}`].filter(Boolean).join('. '); $('fotonotis').focus();
  }
  async spara() {
    const k = $('fotospara'); if (k.disabled) return; k.disabled = true;
    try {
      const a = await hamta('/api/anteckningar', { ...this.nu, text: $('fotonotis').value, bild: this.foto.c.toDataURL('image/jpeg', 0.92).split(',')[1] });
      this.ruta.close(); this.sagTill(`Sparat som ${a.id}`);
    } catch (e) { $('fotostatus').textContent = `Inte sparat: ${e.message}. Rutan är kvar, så prova igen.`; }
    k.disabled = false;
  }
}
