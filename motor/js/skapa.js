// Fliken Skapa hos Mäklaren: beställ en textur eller bild. Beställningen väntar tills Dan ber Claude rita den i
// projektet. Sedan kan man prova bilden i världen och godkänna den.
import * as THREE from 'three';
import { hamta } from './varld.js';

const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const UTAN = ['lykta', 'scen', 'skarm'];   // har ingen egen textur

export class Skapa {
  constructor(maklare) {
    Object.assign(this, { maklare, varld: maklare.varld, bygg: maklare.bygg, poster: [], provar: null });
    $('skapaform').onsubmit = async e => {
      e.preventDefault(); const t = $('skapatext').value.trim(); if (!t) return $('skapatext').focus();
      const id = this.bygg.id; if (await this.bestall(t, $('skapasort').value, id ? { id, namn: this.varld.objekt[id].namn } : null)) $('skapatext').value = '';
    };
    $('skapatext').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('skapaform').requestSubmit(); } };
    $('skapaknapp').textContent = 'Beställ'; this.galler();
  }
  galler() { const o = this.varld.objekt[this.bygg.id]; $('skapagaller').textContent = o ? `Till det markerade: ${o.namn}` : 'Inget är markerat. Du kan sätta bilden på något senare.'; }

  async bestall(text, sort = 'textur', objekt = null) {
    try { await hamta('/api/skapa', { text, sort, objekt: objekt && { id: objekt.id, namn: objekt.namn } }); }
    catch (e) { this.varld.sagTill(e.message, 6000); return false; }
    this.varld.sagTill('Beställningen är sparad. Den ritas när du ber Claude om det i projektet.', 6000); this.maklare.flik('skapa'); this.maklare.hamtaPoster(); return true;
  }
  async hamta() {
    clearTimeout(this.tid);
    let d; try { d = await hamta('/api/skapat'); } catch (e) { $('skapastatus').textContent = e.message; return; }
    this.poster = d.poster; this.ritar = d.status.lage === 'ritar';
    const klara = this.poster.filter(p => p.lage === 'klar').map(p => p.id), nya = this.klara && klara.filter(id => !this.klara.includes(id)); this.klara = klara;
    document.querySelector('[data-flik=skapa]').textContent = klara.length ? `Skapa (${klara.length})` : 'Skapa';
    $('skapastatus').textContent = this.ritar ? d.status.text : 'Det du beställer sparas och väntar. Bilden ritas när du ber Claude om det i projektet.';
    if (nya?.length) { this.varld.sagTill(`${this.poster.find(p => p.id === nya[0]).titel}${nya.length > 1 ? ` och ${nya.length - 1} till` : ''} är klar. Titta under Skapa hos Mäklaren.`, 6000); this.maklare.hamtaPoster(); }
    const nyckel = JSON.stringify([this.ritar, this.poster]); if (nyckel !== this.nyckel) { this.nyckel = nyckel; this.rita(); }
    if (this.ritar) this.tid = setTimeout(() => this.hamta(), 1500);
  }

  // Objektet som bilden hamnar på: det markerade nu, annars det som var markerat vid beställningen.
  mal(p) { const id = this.bygg.id ?? p.objekt?.id, o = this.varld.objekt[id]; return o && !UTAN.includes(o.typ) ? { id, o } : null; }
  // Vad som ändras på objektet. En bild till en tavla går i ramen, allt annat täcker ytan. Färgen blir vit så att
  // texturen syns som den är.
  bit(p, { o }, namn) {
    const ramar = o.typ === 'modell' ? this.varld.modeller.katalog[o.modell]?.bilder ?? [] : [];
    if (p.sort === 'bild' && ramar.length) { const r = ramar.find(b => !o.bilder?.[b]) ?? ramar[0]; return { bilder: { ...o.bilder, [r]: namn } }; }
    return { textur: namn, farg: '#ffffff' };
  }
  prova(p) {
    this.slutaProva(); const m = this.mal(p); if (!m) return this.varld.sagTill('Markera först något att prova på');
    const namn = `prov-${p.id}`, klart = () => { if (this.provar?.p !== p) return; this.varld.prova(m.id, this.bit(p, m, namn)); this.bygg.fast(); };
    this.provar = { p, id: m.id }; this.rita();
    if (this.varld.texturer.has(namn)) return klart();
    const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const bild = new Image(); bild.onload = () => { t.image = bild; t.needsUpdate = true; klart(); }; bild.src = `/api/skapat/${p.id}.png`;
    this.varld.texturer.set(namn, t);
  }
  slutaProva() {
    const { id } = this.provar ?? {}; if (!id) return; this.provar = null;
    if (this.varld.objekt[id]) { this.varld.satt(id, this.varld.objekt[id]); this.bygg.fast(); }
    this.rita();
  }
  async godkann(p, sattPa) {
    const m = sattPa && (this.provar?.p.id === p.id ? { id: this.provar.id, o: this.varld.objekt[this.provar.id] } : this.mal(p));
    try {
      this.slutaProva(); const { textur } = await hamta('/api/skapat', { id: p.id, val: 'godkann' });
      const { texturer } = await hamta('/api/rev'); this.varld.rev.texturer = texturer;
      if (m?.o) { this.bygg.andra(this.bit(p, m, textur), m.id); this.varld.sagTill(`${p.titel} sitter nu på ${m.o.namn}. Ctrl+Z ångrar.`, 5000); }
      else { this.bygg.markera(this.bygg.id); this.varld.sagTill(`Sparad som texturen ${textur}`); }
    } catch (e) { this.varld.sagTill(e.message, 6000); }
    this.hamta();
  }
  async svara(p, val, text = '') { this.slutaProva(); try { await hamta('/api/skapat', { id: p.id, val, text }); } catch (e) { this.varld.sagTill(e.message, 6000); } this.hamta(); }

  rita() {
    const synliga = this.poster.filter(p => p.lage !== 'ratad');
    $('skapakort').replaceChildren(...(synliga.length ? synliga.map(p => this.kort(p)) : [el('p', { className: 'svag', textContent: 'Markera något i världen och skriv vad du vill ha.' })]));
  }
  kort(p) {
    const k = el('article', { className: 'kort' }, el('b', { textContent: p.titel })), knapp = (textContent, onclick, mer) => el('button', { type: 'button', textContent, onclick, ...mer });
    if (p.lage === 'bestalld' || p.lage === 'ritar') {
      k.append(el('p', { textContent: `”${p.onskan}”${p.objekt ? ` Till: ${p.objekt.namn}.` : ''}` }), el('p', { className: 'svag', textContent: p.lage === 'ritar' ? 'Ritas nu.' : 'Väntar på att du ber Claude rita den i projektet.' }));
      if (p.lage === 'bestalld') k.append(el('div', { className: 'val' }, knapp('Ta bort', () => this.svara(p, 'rata')))); return k;
    }
    if (p.lage === 'fel') { k.append(el('p', { textContent: p.fel }), el('div', { className: 'val' }, knapp('Beställ igen', () => this.svara(p, 'gor_om')), knapp('Ta bort', () => this.svara(p, 'rata')))); return k; }
    const bild = el('div', { className: `upprepad${p.sort === 'bild' ? ' hel' : ''}`, role: 'img', ariaLabel: p.titel }); bild.style.backgroundImage = `url(/api/skapat/${p.id}.png)`;
    k.append(bild, el('p', { className: 'svag', textContent: `”${p.onskan}”${p.sort === 'textur' ? ' Visas upprepad två gånger två.' : ''}` }));
    if (p.lage === 'godkand') { k.append(el('p', { className: 'svaret', textContent: `Godkänd, texturen heter ${p.textur}` }), el('div', { className: 'val' }, knapp('Sätt på det markerade', () => this.bygg.id ? this.godkann(p, true) : this.varld.sagTill('Markera först något')))); return k; }
    const provas = this.provar?.p.id === p.id, t = el('input', { placeholder: 'Ändra något? Till exempel: mindre mönster', ariaLabel: 'Ändring' });
    k.append(el('div', { className: 'val' }, provas ? knapp('Sluta prova', () => this.slutaProva()) : knapp('Prova i världen', () => this.prova(p)),
      knapp('Godkänn och sätt på', () => this.mal(p) || provas ? this.godkann(p, true) : this.varld.sagTill('Markera först något'), { className: 'pa' }), knapp('Bara spara', () => this.godkann(p, false))),
      t, el('div', { className: 'val' }, knapp('Beställ ändringen', () => this.svara(p, 'gor_om', t.value)), knapp('Rata', () => this.svara(p, 'rata'))));
    return k;
  }
}
