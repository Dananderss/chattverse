// Encyklopedin: bläddra bland karaktärer, platser, föremål och händelser, och ställ frågor till varandra om dem.
import { hamta } from './varld.js';
import { lasuppslag } from './uppslagslas.js';

const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const TYPER = ['Karaktär', 'Plats', 'Föremål', 'Händelse', 'Uttryck'], FLER = { Karaktär: 'Karaktärer', Plats: 'Platser', Föremål: 'Föremål', Händelse: 'Händelser', Uttryck: 'Uttryck' };
const TEMAN = ['Reklam', 'Obskyr', 'Esoteric', 'Lore', 'Musikvideo'];
const idag = () => new Date().toLocaleDateString('sv-SE');
const oppna = p => p.anteckningar.filter(a => a.fraga && !a.klar).length;

export class Uppslag {
  constructor({ varld, bygg, arkiv, namn, bara_las = false }) {
    Object.assign(this, { varld, bygg, arkiv, vem: namn, bara_las, alla: [], id: null });
    this.sok = el('input', { type: 'search', placeholder: 'Sök', ariaLabel: 'Sök i encyklopedin', oninput: () => this.lista() });
    this.bara = el('input', { type: 'checkbox', onchange: () => this.lista() });
    this.filter = Object.fromEntries([['plats', 'Alla platser'], ['tema', 'Alla teman']].map(([k, t]) => [k, el('select', { ariaLabel: t, title: t, onchange: () => this.lista() })]));
    this.rader = el('nav', { ariaLabel: 'Uppslag' }); this.sida = el('section'); this.status = el('p', { className: 'svag' }); this.status.setAttribute('role', 'status');
    this.ruta = el('dialog', { id: 'uppslag' }, el('div', { className: 'rad' }, el('b', { textContent: 'Encyklopedin' }), this.status, el('button', { textContent: 'Stäng', onclick: () => this.ruta.close() })),
      el('div', { className: 'uppslagsrad' }, el('div', { className: 'uppslagslista' }, this.sok, el('div', { className: 'uppslagsfilter' }, this.filter.plats, this.filter.tema), el('label', { className: 'kryss' }, this.bara, 'Bara med öppna frågor'), this.rader,
        ...(bara_las ? [] : [el('div', { className: 'val' }, ...TYPER.map(t => el('button', { textContent: `+ ${t}`, onclick: () => this.ny(t) })))])), this.sida));
    document.body.append(this.ruta); this.ruta.addEventListener('close', () => this.vidStang?.());
  }
  async visa(id) { document.exitPointerLock?.(); if (!this.ruta.open) this.ruta.showModal(); await this.hamta(); this.valj(id ?? this.id ?? this.alla[0]?.id); }
  async hamta() { try { this.alla = (await hamta('/api/uppslag')).map(p => ({ plats: [], tema: [], ...p })); this.sag(''); } catch (e) { this.sag(`Går inte att läsa: ${e.message}`); } }
  sag(t) { this.status.textContent = t; }
  get p() { return this.alla.find(p => p.id === this.id); }
  hitta(namn) { const n = namn.toLowerCase(); return this.alla.find(p => [p.namn, ...p.alias].some(x => x.toLowerCase() === n)); }
  valj(id) { this.id = id; this.lista(); this.rita(); this.sida.scrollTop = 0; }

  // Alla värden som finns i något uppslag, och för teman även förslagen.
  varden(k) { return [...new Set([...this.alla.flatMap(p => p[k]), ...(k === 'tema' ? TEMAN : [])])].sort((a, b) => a.localeCompare(b, 'sv')); }
  ritaFilter() {
    for (const [k, f] of Object.entries(this.filter)) {
      const v = f.value, finns = this.varden(k).filter(x => this.alla.some(p => p[k].includes(x)));
      f.replaceChildren(new Option(f.title, ''), ...finns.map(x => new Option(`${x} (${this.alla.filter(p => p[k].includes(x)).length})`, x)), ...(finns.length ? [new Option(k === 'plats' ? 'Utan plats' : 'Utan tema', '-')] : [])); f.value = v; if (f.selectedIndex < 0) f.value = '';
    }
  }
  lista() {
    this.ritaFilter(); const inom = p => Object.entries(this.filter).every(([k, f]) => !f.value || (f.value === '-' ? !p[k].length : p[k].includes(f.value)));
    const s = this.sok.value.trim().toLowerCase(), passar = this.alla.filter(p => inom(p) && (!this.bara.checked || oppna(p)) && (!s || JSON.stringify([p.namn, p.alias, p.plats, p.tema, p.text, p.kallor, p.anteckningar]).toLowerCase().includes(s)));
    this.rader.replaceChildren(...TYPER.flatMap(t => { const med = passar.filter(p => p.typ === t); return med.length ? [el('h4', { textContent: FLER[t] }), ...med.map(p => el('button', { className: p.id === this.id ? 'pa' : '', onclick: () => this.valj(p.id) }, p.namn, ...(oppna(p) ? [el('small', { textContent: `${oppna(p)} ?`, title: 'Öppna frågor' })] : [])))] : []; }),
      ...(passar.length ? [] : [el('p', { className: 'svag', textContent: this.alla.length ? 'Inget uppslag passar.' : 'Inga uppslag än.' })]));
  }
  async ny(typ) {
    try { const p = await hamta('/api/uppslag', { post: { namn: `${/^[FU]/.test(typ) ? 'Nytt' : 'Ny'} ${typ.toLowerCase()}`, typ, ...Object.fromEntries(Object.entries(this.filter).filter(([, f]) => f.value && f.value !== '-').map(([k, f]) => [k, [f.value]])) } }); this.alla.push(p); this.sok.value = ''; this.bara.checked = false; this.valj(p.id); this.sida.querySelector('input')?.select(); }
    catch (e) { this.sag(e.message); }
  }
  // Ändrar uppslaget och sparar. Hann någon annan före visas den versionen i stället, och texten som inte sparades står kvar i meddelandet.
  async andra(nytt, id = this.id) {
    const p = this.alla.find(x => x.id === id); if (!p) return false;
    try {
      const r = await hamta('/api/uppslag', { post: { ...p, ...nytt }, rev: p.rev }), ny = r.konflikt ?? r; this.alla[this.alla.indexOf(p)] = ny;
      this.sag(r.konflikt ? 'Uppslaget hade ändrats på annat håll. Den versionen visas nu, så gör om din ändring.' : 'Sparat'); this.lista(); if (this.id === id) this.rita(); this.vidAndrat?.(); return !r.konflikt;
    } catch (e) { this.sag(`Inte sparat: ${e.message}`); return false; }
  }
  // Som andra, men räknar om ändringen och försöker igen när någon annan hann före, så att bådas ändringar finns kvar.
  async andraMed(id, gor) {
    for (let i = 0; i < 4; i++) {
      const p = this.alla.find(x => x.id === id); if (!p) return false;
      try { const r = await hamta('/api/uppslag', { post: { id, ...gor(p) }, rev: p.rev }); this.alla[this.alla.indexOf(p)] = r.konflikt ?? r; if (r.konflikt) continue; this.sag('Sparat'); this.lista(); if (this.id === id) this.rita(); this.vidAndrat?.(); return true; }
      catch (e) { this.sag(`Inte sparat: ${e.message}`); return false; }
    }
    this.sag('Uppslaget ändras av någon annan just nu. Försök igen.'); return false;
  }
  async taBort() {
    const p = this.p; try { const r = await hamta('/api/uppslag', { bort: p.id, rev: p.rev }); if (r.konflikt) { await this.hamta(); return this.sag('Uppslaget hade ändrats, så det finns kvar.'); } this.alla = this.alla.filter(x => x !== p); this.valj(this.alla[0]?.id); this.sag(`${p.namn} ligger nu i mappen aldre`); } catch (e) { this.sag(e.message); }
  }

  rita() {
    const p = this.p; if (!p) return this.sida.replaceChildren();
    const rad = (t, e) => el('label', {}, t, e), falt = (k, v, mer = {}) => el('input', { value: v, onchange: e => this.andra({ [k]: mer.lista ? e.target.value.split(',').map(x => x.trim()).filter(Boolean) : e.target.value }), placeholder: mer.tips ?? '' });
    const val = (k, alla) => el('select', { onchange: e => this.andra({ [k]: e.target.value }) }, ...alla.map(x => el('option', { textContent: x, selected: p[k] === x })));
    const text = el('textarea', { value: p.text, rows: Math.min(16, Math.max(5, p.text.split('\n').length + p.text.length / 80)), placeholder: 'Beskriv uppslaget', ariaLabel: 'Beskrivning', onchange: e => this.andra({ text: e.target.value }) });
    const o = this.varld.objekt[p.objekt], ids = el('datalist', { id: 'uppslagsobjekt' }, ...Object.entries(this.varld.objekt).filter(([, x]) => !['trad', 'lykta'].includes(x.typ)).map(([i, x]) => el('option', { value: i, textContent: x.namn })));
    const objekt = falt('objekt', p.objekt, { tips: 'Inte byggd än' }); objekt.setAttribute('list', 'uppslagsobjekt');
    // Ett fält med förslag: det som väljs läggs till efter det som redan står där.
    const forslag = (t, k) => {
      const f = falt(k, p[k].join(', '), { lista: true, tips: 'Skilj med komma' }), lista = el('datalist', { id: `uppslag-${k}` }); f.setAttribute('list', lista.id);
      f.oninput = f.onfocus = () => { const fore = f.value.includes(',') ? `${f.value.slice(0, f.value.lastIndexOf(',') + 1)} ` : ''; lista.replaceChildren(...this.varden(k).filter(x => !fore.includes(x)).map(x => new Option('', fore + x))); };
      const r = rad(t, f); r.append(lista); return r;
    };
    const lankar = p.kopplat.map(n => { const h = this.hitta(n); return el('button', { textContent: n, disabled: !h, title: h ? '' : 'Uppslaget finns inte än', onclick: () => this.valj(h.id) }); });
    const hit = this.alla.filter(x => x !== p && x.kopplat.some(n => this.hitta(n) === p) && !p.kopplat.some(n => this.hitta(n) === x)).map(x => el('button', { textContent: x.namn, onclick: () => this.valj(x.id) }));
    if (this.bara_las) return this.sida.replaceChildren(...lasuppslag(p, this.arkiv, [...lankar.filter(b => !b.disabled), ...hit]));
    this.sida.replaceChildren(ids,
      el('div', { className: 'uppslagsfalt' }, rad('Namn', falt('namn', p.namn)), rad('Typ', val('typ', TYPER)), rad('Kallas även', falt('alias', p.alias.join(', '), { lista: true, tips: 'Skilj med komma' })), rad('Status', val('status', ['Utkast', 'Klart'])),
        rad('Hör ihop med', falt('kopplat', p.kopplat.join(', '), { lista: true, tips: 'Skilj med komma' })), forslag('Plats', 'plats'), forslag('Tema', 'tema'), rad('I världen', objekt)),
      el('div', { className: 'val' }, ...lankar, ...hit, ...(o ? [el('button', { textContent: `Gå till ${o.namn}`, onclick: () => { this.ruta.close(); this.gaTill(p.objekt); } })] : [])), text,
      el('h4', { textContent: `Källor i chatten (${p.kallor.length})` }), ...p.kallor.map((k, i) => el('div', { className: 'kalla' }, el('button', { textContent: k.tid || 'Utan tid', disabled: !k.tid, title: 'Läs i arkivet', onclick: () => this.arkiv.visaTid(k.tid) }), el('span', { textContent: k.text }), el('button', { textContent: '×', ariaLabel: 'Ta bort källan', onclick: () => this.andra({ kallor: p.kallor.toSpliced(i, 1) }) }))),
      el('div', {}, el('button', { textContent: 'Leta källor i arkivet', onclick: () => this.arkiv.samla(p.alias[0] && p.namn.includes(' ') ? p.alias[0] : p.namn, { namn: p.namn, lagg: k => this.laggKalla(p.id, k) }) })),
      el('h4', { textContent: 'Frågor och anteckningar' }), ...p.anteckningar.map((a, i) => this.anteckning(p, a, i)), this.nyAnteckning(p),
      el('div', { className: 'rad' }, el('span'), el('button', { textContent: 'Ta bort uppslaget', onclick: () => this.taBort() })));
  }
  laggKalla(id, k) { const p = this.alla.find(x => x.id === id); return p.kallor.some(x => x.tid === k.tid && x.text === k.text) ? true : this.andra({ kallor: [...p.kallor, k].sort((a, b) => a.tid.localeCompare(b.tid)) }, id); }
  anteckning(p, a, i) {
    const byt = ny => this.andra({ anteckningar: p.anteckningar.with(i, { ...a, ...ny }) }, p.id), svar = el('input', { placeholder: a.fraga ? 'Svara' : 'Kommentera', ariaLabel: 'Svar', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); const t = svar.value.trim(); if (t) byt({ svar: [...a.svar, { vem: this.vem, tid: idag(), text: t }], klar: a.fraga ? a.klar || a.vem !== this.vem : false }); } } });
    return el('article', { className: `kort${a.fraga && !a.klar ? ' oppen' : ''}` }, el('small', { textContent: `${a.vem} ${a.tid}${a.fraga ? a.klar ? ', besvarad fråga' : ', öppen fråga' : ''}` }), el('p', { textContent: a.text }),
      ...a.svar.map(s => el('p', { className: 'svaret' }, el('small', { textContent: `${s.vem} ${s.tid} ` }), s.text)), el('div', { className: 'rad' }, svar,
        ...(a.fraga ? [el('button', { textContent: a.klar ? 'Öppna igen' : 'Klar', onclick: () => byt({ klar: !a.klar }) })] : []), el('button', { textContent: 'Ta bort', onclick: () => this.andra({ anteckningar: p.anteckningar.toSpliced(i, 1) }, p.id) })));
  }
  nyAnteckning(p, tips = 'Skriv en fråga eller en anteckning. Claude läser den nästa gång ni arbetar med världen.') {
    const t = el('textarea', { rows: 2, placeholder: tips, ariaLabel: 'Ny fråga eller anteckning' });
    const lagg = fraga => { const text = t.value.trim(); if (!text) return t.focus(); this.andraMed(p.id, q => ({ anteckningar: [...q.anteckningar, { vem: this.vem, tid: idag(), text, fraga, klar: false, svar: [] }] })); };
    return el('div', { className: 'nyanteckning' }, t, el('div', { className: 'val' }, el('button', { textContent: 'Fråga Claude', onclick: () => lagg(true) }), el('button', { textContent: 'Spara anteckning', onclick: () => lagg(false) })));
  }
}
