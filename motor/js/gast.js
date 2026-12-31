// Andra spelare i världen, och rutan där Dan slår på och av gästlänken.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { Kropp } from './jag.js';

const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Andra {
  constructor({ scen, varld, spelare, jag, vidBygg }) {
    Object.assign(this, { scen, varld, spelare, jag, vidBygg, alla: new Map() }); this.hamta();
  }
  // Skickar var jag är och får veta var de andra är. Dans dator skickar även var figurerna är, så länge den räknar på dem. Vilar när gästlänken är avstängd.
  async hamta() {
    let paus = 2000;
    if (this.igang && (this.jag.gast || this.varld.rev.gast)) {
      const s = this.spelare, r = x => Math.round(x * 1000) / 1000;
      try {
        const d = await hamta('/api/narvaro', { pos: s.pos.toArray().map(r), vrid: r(s.vrid), lut: r(s.lut), flyger: s.flyger, ...(!this.jag.gast && this.alla.size && !document.hidden && this.varld.liv ? { levande: this.varld.liv.lagen() } : {}) });
        this.ta(d.andra); if (d.levande) this.varld.liv?.taLagen(d.levande); if (this.jag.gast) this.vidBygg(d.bygg); paus = Object.keys(d.andra).length ? 100 : 1000;
      } catch { this.ta({}); }
    } else if (this.alla.size) this.ta({});
    setTimeout(() => this.hamta(), paus);
  }
  ta(andra) {
    for (const [namn, l] of Object.entries(andra)) {
      let a = this.alla.get(namn); const nyckel = JSON.stringify(l.figur);
      if (!a) {
        a = { kropp: new Kropp(this.scen, this.varld, l.figur), nyckel, pos: new THREE.Vector3(...l.pos), vrid: l.vrid, lut: l.lut }; a.kropp.namnskylt(namn); this.alla.set(namn, a);
        this.varld.sagTill(`${namn} är här`);
      } else if (a.nyckel !== nyckel) { a.nyckel = nyckel; a.kropp.klad(l.figur); }
      a.mal = l;
    }
    for (const [namn, a] of this.alla) if (!andra[namn]) { a.kropp.bort(); this.alla.delete(namn); this.varld.sagTill(`${namn} gick`); }
  }
  uppdatera(dt) {
    const k = 1 - Math.exp(-dt * 12);
    for (const a of this.alla.values()) {
      const m = new THREE.Vector3(...a.mal.pos); if (a.pos.distanceTo(m) > 15) a.pos.copy(m); else a.pos.lerp(m, k);
      a.vrid += Math.atan2(Math.sin(a.mal.vrid - a.vrid), Math.cos(a.mal.vrid - a.vrid)) * k; a.lut += (a.mal.lut - a.lut) * k;
      a.kropp.uppdatera(dt, { pos: a.pos, vrid: a.vrid, lut: a.lut, flyger: a.mal.flyger });
      a.kropp.skylt.position.y = a.mal.flyger ? 0.85 : 2.15;
    }
  }
}

export class Gastruta {
  constructor(varld) {
    this.varld = varld; $('gastfraga').onclick = () => this.andra({ fraga_igen: true }, 'Frågan ställs nästa gång sidan öppnas.');
    $('gastknapp').onclick = () => { $('gast').showModal(); this.hamta(); };
    $('gaststang').onclick = () => $('gast').close();
    $('gastpa').onclick = () => this.andra({ pa: !this.d.pa });
    $('gastvia').onchange = e => this.andra({ via: e.target.value }, 'Länken är av tills du slår på den igen.');
    $('gastbygg').onchange = e => this.andra({ bygg: e.target.checked });
    $('gastnamn').onchange = e => this.andra({ namn: e.target.value });
    $('gastny').onclick = () => this.andra({ nylank: true }, 'Den gamla länken gäller inte längre.');
    $('gastkopiera').onclick = async () => { try { await navigator.clipboard.writeText($('gastlank').value); this.status('Kopierad'); } catch { $('gastlank').select(); this.status('Tryck Ctrl+C för att kopiera'); } };
  }
  status(t) { $('gaststatus').textContent = t; }
  async hamta() { try { this.rita(await hamta('/api/gast')); clearTimeout(this.tid); this.tid = setTimeout(() => { if ($('gast').open) this.hamta(); }, 3000); } catch (e) { this.status(e.message); } }
  async andra(nytt, text = '') { try { this.rita(await hamta('/api/gast', nytt)); this.varld.rev.gast = this.d.pa; this.status(text); } catch (e) { this.status(e.message); this.hamta(); } }
  async angra(id) { await this.andra({ angra: id }); if (this.d.kvar?.length) this.status(`Du har själv ändrat ${this.d.kvar.join(', ')} efteråt, så det är orört.`); }
  rita(d) {
    this.d = d; $('gastvia').value = d.via ?? 'hem'; $('gasthinder').hidden = !d.hinder; $('gasthinder').textContent = d.hinder ?? ''; $('gastpa').disabled = !d.pa && !!d.hinder;
    $('gastpa').textContent = d.pa ? 'Stäng av gästlänken' : 'Slå på gästlänken'; $('gastpa').classList.toggle('pa', !d.pa);
    $('gastlage').textContent = d.pa ? (d.inne ? `${d.namn} är inne nu.` : `Länken är på. ${d.namn} är inte inne.`) : 'Länken är av. Ingen annan kan nå världen.';
    $('gastdetaljer').hidden = !d.pa; $('gastlank').value = d.lank ?? ''; $('gastbygg').checked = d.bygg;
    if (document.activeElement !== $('gastnamn')) $('gastnamn').value = d.namn;
    const s = d.byggsvar; $('gastbyggsvar').textContent = s ? `${s.ja ? 'Ville bygga' : 'Vill inte bygga, eller svarade med egna ord'}${s.text ? `: ”${s.text}”` : ''} (${s.tid})` : `${d.namn} får frågan ”Vill du kunna bygga?” första gången. Ett ja slår på bygget.`;
    $('gastfraga').hidden = !s;
    $('gastbyggt').replaceChildren(...(d.byggt?.length ? [el('b', { textContent: `Byggt av ${d.namn} (${d.byggt.length})` }), ...d.byggt.toReversed().map(b => el('div', { className: 'rad' }, el('span', { textContent: `${b.tid}: ${b.gjort} ${b.namn}` }), el('button', { textContent: 'Ångra', onclick: () => this.angra(b.id) }))), el('button', { textContent: 'Ångra allt', onclick: () => this.angra(true) })] : []));
    const nyckel = JSON.stringify(d.samtal); if (nyckel === this.nyckel) return; this.nyckel = nyckel;
    $('gastsamtal').replaceChildren(...(d.samtal.length ? d.samtal.toReversed().map(s => el('p', {}, el('small', { textContent: s.tid }), el('br'), el('b', { textContent: s.dan }), el('br'), s.maklaren)) : [el('p', { className: 'svag', textContent: 'Inga frågor än.' })]));
  }
}

// Frågan som gästen får första gången. Svaret sparas hos Dan.
export function byggfraga(vidBygg) {
  const d = $('byggfraga'), text = $('byggtext'), status = $('byggstatus');
  const svara = async val => {
    if (val === 'egen' && !text.value.trim()) return text.focus();
    try { const r = await hamta('/api/byggsvar', { val, text: text.value.trim() }); d.close(); vidBygg(r.bygg, val); }
    catch (e) { status.textContent = e.message; }
  };
  $('byggja').onclick = () => svara('ja'); $('byggnej').onclick = () => svara('nej'); $('byggegen').onclick = () => svara('egen');
  document.exitPointerLock?.(); d.showModal();
}
