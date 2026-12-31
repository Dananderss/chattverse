// Karaktärerna: alla figurer på ett ställe, med bild, lore, figur, ljud och kommentarer.
// Texterna är uppslagen av typen Karaktär i encyklopedin, så allt som ändras här syns där också.
import { hamta } from './varld.js';
import { levande } from './liv.js';
import { mini, original } from './poster.js';
import { anteckningarna, kallorna } from './uppslagslas.js';

const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
// Styckena i uppslagets text. Det som någon själv skriver om byter etikett, så att det inte längre står som Claudes förslag.
const DELAR = [['fakta', 'Vem är det?', null], ['utseende', 'Utseende', /^Utseende(?: enligt bilden)?:\s*/], ['beteende', 'Vad gör figuren?', /^(?:Claudes tolkning|Beteende):\s*/], ['ljud', 'Hur låter figuren?', /^(?:Ljud, Claudes förslag|Ljud):\s*/], ['bilder', 'Bilder i chatten', /^Bilder i chatten:\s*/]];
const ETIKETT = { utseende: 'Utseende: ', beteende: 'Beteende: ', ljud: 'Ljud: ', bilder: 'Bilder i chatten: ' };

export function delaUpp(text) {
  const ut = Object.fromEntries(DELAR.map(([k]) => [k, { etikett: ETIKETT[k] ?? '', text: '' }])); let nu = 'fakta';
  for (const stycke of text.split(/\n{2,}/)) {
    const d = DELAR.find(([, , m]) => m?.test(stycke)); let t = stycke;
    if (d) { nu = d[0]; ut[nu].etikett = stycke.match(d[2])[0]; t = stycke.replace(d[2], ''); }
    ut[nu].text += (ut[nu].text ? '\n\n' : '') + t;
  }
  return ut;
}
export const slaIhop = d => DELAR.map(([k]) => d[k].text.trim() && d[k].etikett + d[k].text.trim()).filter(Boolean).join('\n\n');
export function bildnummer(text) {   // "8005 till 8007, 17394 (affisch)"
  const ut = []; for (const m of text.replace(/\([^)]*\)/g, '').matchAll(/(\d+)(?:\s*(?:till|-)\s*(\d+))?/g)) for (let n = +m[1]; n <= Math.min(+(m[2] ?? m[1]), +m[1] + 30); n++) ut.push(n);
  return ut;
}

export class Karaktarer {
  constructor({ varld, bygg, uppslag, liv, spelare, arkiv, bara_las = false }) {
    Object.assign(this, { bara_las, varld, bygg, uppslag, liv, spelare, arkiv, vald: null, visar: 'alla', bilder: new Map() });
    this.sok = el('input', { type: 'search', placeholder: 'Sök figur', ariaLabel: 'Sök figur', oninput: () => this.lista() });
    this.flikar = el('div', { className: 'val' }); this.kort = el('nav', { ariaLabel: 'Figurer' }); this.sida = el('section'); this.status = el('p', { className: 'svag' }); this.status.setAttribute('role', 'status');
    this.ruta = el('dialog', { id: 'karaktarer' }, el('div', { className: 'rad' }, el('b', { textContent: 'Karaktärer' }), this.sok, this.status, ...(bara_las ? [] : [el('button', { textContent: 'Ny karaktär', onclick: () => this.ny('Ny karaktär') })]), el('button', { textContent: 'Stäng', onclick: () => this.ruta.close() })),
      el('div', { className: 'karaktarsdelar' }, el('div', { className: 'roster' }, this.flikar, this.kort), this.sida));
    document.body.append(this.ruta); this.ruta.addEventListener('close', () => this.vidStang?.());
    const forr = varld.vidAndring; varld.vidAndring = () => { forr(); if (this.ruta.open) { this.lista(); this.ritaFiguren(); } };
    uppslag.vidAndrat = () => { if (this.ruta.open) { this.lista(); this.rita(); } };
  }
  async visa(nyckel) {
    document.exitPointerLock?.(); if (!this.ruta.open) this.ruta.showModal(); this.sag('');
    const [, bilder] = await Promise.all([this.uppslag.hamta(), hamta('/api/bilder').catch(() => []), this.liv.rost.hamta()]); this.bilder = new Map(bilder.map(b => [b.nr, b.fil]));
    if (nyckel) this.vald = nyckel; const alla = this.alla(); if (!alla.some(f => f.nyckel === this.vald)) this.vald = alla[0]?.nyckel; if (nyckel) this.visar = 'alla';
    this.lista(); this.rita(); this.kort.querySelector('.pa')?.scrollIntoView({ block: 'nearest' });
  }
  visaObjekt(id) { return this.visa(this.alla().find(f => f.i.includes(id))?.nyckel).then(() => { const f = this.alla().find(f => f.i.includes(id)); if (f && f.nyckel !== this.vald) this.valj(f.nyckel); }); }
  // Öppnar ett uppslag från en länk, ?uppslag=namnet. Karaktärer visas här och resten i encyklopedin.
  async oppna(id) {
    await this.uppslag.hamta(); const p = this.uppslag.alla.find(x => x.id === id);
    if (!p) return this.varld.sagTill(`Uppslaget ${id} finns inte`, 6000);
    return p.typ === 'Karaktär' ? this.visa(`u:${id}`) : this.uppslag.visa(id);
  }
  sag(t) { this.status.textContent = t; }
  valj(nyckel) { this.vald = nyckel; this.lista(); this.rita(); this.sida.scrollTop = 0; }

  // Alla figurer: uppslagen först, sedan figurer i världen och modeller som inget uppslag hör till.
  alla() {
    const lever = Object.entries(this.varld.objekt).filter(([id, o]) => levande(o, id)), katalog = this.varld.modeller.katalog, tagna = new Set(), modeller = new Set();
    const ut = this.uppslag.alla.filter(p => p.typ === 'Karaktär').map(p => {
      const egna = p.modell.split(',').map(m => m.trim()).filter(Boolean);   // flera om uppslaget handlar om en grupp
      const i = lever.filter(([id, o]) => id === p.objekt || egna.includes(o.modell) || o.namn === p.namn).map(([id]) => id); i.forEach(id => tagna.add(id)); for (const m of [...egna, ...i.map(id => this.varld.objekt[id].modell)]) if (m) modeller.add(m);
      const d = delaUpp(p.text), finns = egna.filter(m => katalog[m]), modell = finns[0] ?? this.varld.objekt[i[0]]?.modell, nr = bildnummer(d.bilder.text), saknas = [!d.utseende.text && 'utseende', !d.beteende.text && 'beteende', !d.ljud.text && 'ljud', !nr.length && !d.bilder.text && 'bild'].filter(Boolean);
      return { nyckel: `u:${p.id}`, p, namn: p.namn, i, modell, grupp: finns.length > 1 ? finns : null, d, nr, saknas, fragor: p.anteckningar.filter(a => a.fraga && !a.klar).length };
    });
    for (const [id, o] of lever) if (!tagna.has(id)) { ut.push({ nyckel: `o:${id}`, namn: o.namn, i: [id], modell: o.modell, nr: [], saknas: [], fragor: 0 }); if (o.modell) modeller.add(o.modell); }
    for (const [m, k] of Object.entries(katalog)) if (k.kategori === 'Figurer' && !modeller.has(m)) ut.push({ nyckel: `m:${m}`, namn: k.namn, i: [], modell: m, nr: [], saknas: [], fragor: 0 });
    return ut;
  }
  get f() { return this.alla().find(f => f.nyckel === this.vald); }
  lage(f) { return f.i.length ? 'I världen' : f.modell ? 'Klar att ställa ut' : 'Ingen figur än'; }
  bild(f) { const k = this.varld.modeller.katalog[f.modell]; if (k) return `${k.mapp ?? '/objekt'}/bilder/${encodeURIComponent(f.modell)}.png`; const fil = this.bilder.get(f.nr.find(n => this.bilder.has(n))); return fil && mini(fil); }

  lista() {
    const alla = this.alla(), F = { alla: ['Alla', () => true], inne: ['I världen', f => f.i.length], klar: ['Klara att ställa ut', f => !f.i.length && f.modell], ingen: ['Ingen figur än', f => !f.i.length && !f.modell], saknas: ['Saknar underlag', f => f.saknas.length], fragor: ['Öppna frågor', f => f.fragor], utan: ['Utan uppslag', f => !f.p] };
    this.flikar.replaceChildren(...Object.entries(F).map(([k, [t, m]]) => el('button', { type: 'button', className: this.visar === k ? 'pa' : '', textContent: `${t} ${alla.filter(m).length}`, onclick: () => { this.visar = k; this.lista(); } })));
    const s = this.sok.value.trim().toLowerCase(), rad = alla.filter(f => F[this.visar][1](f) && (!s || `${f.namn} ${f.p ? [...f.p.alias, ...f.p.plats, ...f.p.tema, f.p.text].join(' ') : ''}`.toLowerCase().includes(s)));
    const topp = this.kort.scrollTop;
    this.kort.replaceChildren(...rad.map(f => { const src = this.bild(f); return el('button', { type: 'button', className: f.nyckel === this.vald ? 'pa' : '', onclick: () => this.valj(f.nyckel) },
      src ? el('img', { src, loading: 'lazy', alt: '' }) : el('span', { className: 'tom', textContent: f.namn[0] }), el('b', { textContent: f.namn }), el('small', { className: f.i.length ? 'inne' : f.modell ? 'klar' : '', textContent: this.lage(f) }), ...(f.fragor ? [el('small', { textContent: `${f.fragor} ${f.fragor > 1 ? 'öppna frågor' : 'öppen fråga'}` })] : [])); }),
      ...(rad.length ? [] : [el('p', { className: 'svag', textContent: 'Ingen figur passar.' })])); this.kort.scrollTop = topp;
  }

  rita() {
    const f = this.f; if (!f) return this.sida.replaceChildren();
    const { p } = f, src = this.bild(f), rad = (t, e) => el('label', {}, t, e);
    const spara = async (gor) => { const ok = await this.uppslag.andraMed(p.id, gor); this.sag(ok ? 'Sparat' : this.uppslag.status.textContent); return ok; };
    const falt = (k, tips = '') => el('input', { value: Array.isArray(p[k]) ? p[k].join(', ') : p[k], placeholder: tips, onchange: e => { const v = e.target.value, lista = Array.isArray(p[k]); if (k === 'namn' && !v.trim()) { e.target.value = p.namn; return; } spara(() => ({ [k]: lista ? v.split(',').map(x => x.trim()).filter(Boolean) : v.trim() })); } });
    // Bara stycket som ändrades skrivs om, så att det någon annan hunnit skriva i de andra står kvar.
    const stycke = ([k, rubrik]) => { const t = el('textarea', { value: f.d[k].text, rows: Math.min(12, Math.max(2, Math.ceil(f.d[k].text.length / 75) + f.d[k].text.split('\n').length - 1)), placeholder: 'Saknas än', onchange: () => spara(q => { const d = delaUpp(q.text); d[k] = { text: t.value.replace(/\n{3,}/g, '\n\n'), etikett: k === 'utseende' ? d[k].etikett : ETIKETT[k] ?? '' }; return { text: slaIhop(d) }; }) });
      return el('label', { className: 'stycke' }, el('span', {}, rubrik, ...(/Claude/.test(f.d[k].etikett) ? [el('small', { textContent: 'Claudes förslag' })] : [])), t); };
    this.figurdel = el('div', { className: 'figurdel' });
    this.sida.replaceChildren(
      el('div', { className: 'karaktarshuvud' }, src ? el('img', { src, alt: f.namn }) : el('span', { className: 'tom', textContent: f.namn[0] }),
        el('div', {}, el('h3', { textContent: f.namn }), el('p', { className: 'svag', textContent: [this.lage(f), ...(p ? [p.plats.join(', '), p.tema.join(', ')] : [])].filter(Boolean).join(' · ') }), ...(f.saknas.length ? [el('p', { textContent: `Saknar ${f.saknas.join(', ')}.` })] : []), this.knappar(f)),
        el('div', { className: 'forlagor' }, ...f.nr.filter(n => this.bilder.has(n)).map(n => el('a', { href: original(this.bilder.get(n)), target: '_blank', title: `Bild ${n}, öppna i full storlek` }, el('img', { src: mini(this.bilder.get(n)), loading: 'lazy', alt: `Förlaga, bild ${n}` }))))),
      ...(this.bara_las ? this.lassidan(f) : p ? [el('h4', { textContent: 'Kommentarer' }), this.uppslag.nyAnteckning(p, 'Vad ska ändras? Till exempel: längre hår och en mörkare rock.'), ...this.kommentarer(p),
        el('h4', { textContent: 'Lore' }), ...DELAR.map(stycke),
        // Bara uppslagets egna källor, som någon har valt ut. Här görs ingen egen sökning i chatten.
        el('h4', { textContent: `Omnämnd i chatten (${p.kallor.length})` }), ...p.kallor.map(k => el('div', { className: 'kalla' }, el('button', { type: 'button', textContent: k.tid || 'Utan tid', disabled: !k.tid, title: 'Läs i arkivet', onclick: () => this.arkiv.visaTid(k.tid) }), el('span', { textContent: k.text }))),
        ...(p.kallor.length ? [] : [el('p', { className: 'svag', textContent: 'Uppslaget har inga källor än.' })])] : [el('p', { className: 'svag', textContent: 'Figuren har inget uppslag än, så det finns ingen lore att läsa.' }), el('div', {}, el('button', { textContent: 'Skapa uppslag', onclick: () => this.ny(f.namn, f.modell) }))]),
      this.figurdel,
      ...(p && !this.bara_las ? [el('details', {}, el('summary', { textContent: 'Uppgifter' }), el('div', { className: 'uppslagsfalt' }, rad('Namn', falt('namn')), rad('Kallas även', falt('alias', 'Skilj med komma')), rad('Plats', falt('plats', 'Skilj med komma')), rad('Tema', falt('tema', 'Skilj med komma')), rad('Hör ihop med', falt('kopplat', 'Skilj med komma')),
        rad('Status', el('select', { onchange: e => spara(() => ({ status: e.target.value })) }, ...['Utkast', 'Klart'].map(x => el('option', { textContent: x, selected: p.status === x })))),
        rad('Modell', el('select', { onchange: e => spara(() => ({ modell: e.target.value })) }, el('option', { value: '', textContent: 'Ingen' }), ...(f.grupp ? [el('option', { value: p.modell, textContent: `${f.grupp.length} modeller`, selected: true })] : []), ...Object.entries(this.varld.modeller.katalog).filter(([m, k]) => /^(figurer|djur|skulpturer)$/i.test(k.kategori) || m === p.modell).map(([m, k]) => el('option', { value: m, textContent: k.namn, selected: m === p.modell }))))),
        el('div', {}, el('button', { textContent: 'Öppna i encyklopedin', onclick: () => { this.ruta.close(); this.uppslag.visa(p.id); } })))] : []));
    this.ritaFiguren();
  }
  lassidan({ p, d }) {
    if (!p) return [el('p', { className: 'svag', textContent: 'Figuren har inget uppslag än, så det finns ingen lore att läsa.' })];
    return [...DELAR.filter(([k]) => d[k].text.trim()).flatMap(([k, rubrik]) => [el('h4', { textContent: rubrik }), el('p', { className: 'lastext', textContent: d[k].text.trim() })]), ...kallorna(p, this.arkiv), ...anteckningarna(p)];
  }
  // Det som väntar på något visas direkt. Besvarade frågor och Claudes egna noteringar ligger hopvikta.
  kommentarer(p) {
    const alla = p.anteckningar.map((a, i) => [a, i]).reverse(), nu = alla.filter(([a]) => a.fraga ? !a.klar : a.vem !== 'Claude'), rest = alla.filter(x => !nu.includes(x)), kort = ([a, i]) => this.uppslag.anteckning(p, a, i);
    return [...nu.map(kort), ...(rest.length ? [el('details', {}, el('summary', { textContent: `Besvarade frågor och Claudes noteringar (${rest.length})` }), ...rest.map(kort))] : [])];
  }
  knappar(f) {
    const id = f.i[0], ljud = id && this.varld.objekt[id].liv?.ljud, filer = this.liv.rost.mapp({ id, o: this.varld.objekt[id] ?? { modell: f.modell }, liv: { ljud } }), rad = el('div', { className: 'val' });
    if (id) rad.append(el('button', { className: 'pa', textContent: 'Gå dit', onclick: () => { this.ruta.close(); this.hallen(id); } }), ...(this.bara_las ? [] : [el('button', { textContent: 'Öppna i byggläget', onclick: () => { this.ruta.close(); this.uppslag.gaTill(id); } })]));
    if (this.bara_las) { /* gästen ställer inte ut figurer */ }
    else if (f.grupp) for (const m of f.grupp.filter(m => !f.i.some(x => this.varld.objekt[x].modell === m))) rad.append(el('button', { textContent: `Ställ ut ${this.varld.modeller.katalog[m].namn}`, onclick: () => this.stallUt({ ...f, modell: m, namn: this.varld.modeller.katalog[m].namn }) }));
    else if (id) { /* den står redan i världen */ }
    else if (f.modell) rad.append(el('button', { className: 'pa', textContent: 'Ställ ut framför mig', onclick: () => this.stallUt(f) }));
    else rad.append(el('button', { textContent: 'Ställ ut en enkel figur', title: 'En klossfigur som du kan klä om, tills den riktiga är byggd', onclick: () => this.stallUt(f) }));
    if (id && (ljud || filer)) rad.append(el('button', { textContent: 'Lyssna', title: filer ? 'Inspelade läten' : 'Det inbyggda ljudet', onclick: () => this.liv.provlyssna(id) }));
    return rad;
  }
  // Utseende och liv för figuren som står i världen. Samma reglage som i byggläget.
  ritaFiguren() {
    const f = this.f, plats = this.figurdel; if (!f || !plats || this.bara_las) return; const id = f.i[0];
    if (!id) return plats.replaceChildren();
    if (plats.contains(document.activeElement) && document.activeElement.matches('input[type=range]')) return;
    const form = el('form', { className: 'figurform' }); this.bygg.falt(this.varld.objekt[id], id, form, ['Figur', 'Liv']);
    plats.replaceChildren(el('h4', { textContent: 'Figuren' }), ...(f.i.length > 1 ? [el('p', { className: 'svag', textContent: `Finns på ${f.i.length} ställen. Här ändras den första.` })] : []), ...(this.varld.data.forhandsvisning ? [el('p', { className: 'svag', textContent: 'I förhandsvisningen glöms ändringar av figuren när den stängs. Lore och kommentarer sparas på riktigt.' })] : []), form);
  }
  hallen(id, gaIn = true) {   // ställer spelaren en bit framför figuren, där det finns golv
    const s = this.liv.alla.get(id), g = this.varld.grupper.get(id), o = this.varld.objekt[id], p = g.position, m = this.liv.marken, y = s?.y ?? o.pos[1]; if (gaIn) this.vidGa?.(); m.fraga();
    const stor = Math.max(o.storlek[0], o.storlek[2]) > 4 ? o.storlek[2] / 2 : 0;   // framför fasaden på ett hus
    for (const a of [3, 2, 4.5].map(a => a + stor)) for (let i = 0; i < 12; i++) {
      const v = g.rotation.y + Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI / 6, x = p.x + Math.sin(v) * a, z = p.z + Math.cos(v) * a, r = m.ruta(Math.round(o.pos[1] * 10) / 10, x, z);
      if (r) return this.spelare.stallTill([x, r.y, z], v * 180 / Math.PI);
    }
    this.spelare.stallTill([p.x + Math.sin(g.rotation.y) * 2, y, p.z + Math.cos(g.rotation.y) * 2], g.rotation.y * 180 / Math.PI);
  }
  // Från en länk: ?ga=<modell, namn eller id>. Ger false om det inte finns i världen.
  gaTill(vad) {
    const s = vad.toLowerCase(), alla = Object.entries(this.varld.objekt), [id] = alla.find(([id, o]) => id === vad || o.modell === s) ?? alla.find(([, o]) => o.namn.toLowerCase() === s) ?? alla.find(([, o]) => o.namn.toLowerCase().includes(s)) ?? [];
    if (id) this.hallen(id, false); return !!id;
  }
  stallUt(f) {
    this.ruta.close(); this.vidBygg?.(); const m = this.varld.modeller, k = m.katalog[f.modell];
    this.bygg.ny(k ? 'modell' : 'figur', null, k ? m.mall(f.modell) : null); this.bygg.andra({ namn: f.namn, ...(f.p && { privat: true }) });
    this.varld.sagTill(`${f.namn} står framför dig. Dra i pilarna eller tryck G för att flytta.`, 6000);
  }
  async ny(namn, modell = '') {
    try { const p = await hamta('/api/uppslag', { post: { namn, typ: 'Karaktär', modell } }); this.uppslag.alla.push(p); this.visar = 'alla'; this.sok.value = ''; this.valj(`u:${p.id}`); this.kort.querySelector('.pa')?.scrollIntoView({ block: 'nearest' }); const d = this.sida.querySelector('details'); d.open = true; if (!modell) { const n = d.querySelector('input'); n.focus(); n.select(); } } catch (e) { this.sag(e.message); }
  }
}
