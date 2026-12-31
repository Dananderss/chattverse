// Kartan: rita staden i 2D. Allt sparas av sig självt i privat/karta/karta.json, och inget i världen ändras.
import { forenkla, mitten, mjuk, ruta } from './form.js';

const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const svg = (namn, attr = {}, ...barn) => { const e = document.createElementNS(NS, namn); for (const [k, v] of Object.entries(attr)) if (v != null) e.setAttribute(k, v); e.append(...barn); return e; };
const hel = x => Math.round(x * 10) / 10;

// linje: en öppen kurva med bredd. rund: hörnen blir mjuka från början.
const TYPER = {
  park:    { namn: 'Park', farg: '#9cc27c', kant: '#6f9a50', rund: true },
  torg:    { namn: 'Torg', farg: '#dccfae', kant: '#b3a173', rund: true },
  vatten:  { namn: 'Vatten', farg: '#8fbdd3', kant: '#5f93ad', rund: true },
  gata:    { namn: 'Gata', farg: '#8b8e95', kant: '#fff', linje: true, bredd: 8, rund: true },
  gangvag: { namn: 'Gångväg', farg: '#e6d6b4', kant: '#a08f66', linje: true, bredd: 2.5, rund: true },
  kvarter: { namn: 'Husrad', farg: '#c98d73', kant: '#8d5b45' },
  plats:   { namn: 'Plats', farg: '#f2c14e', kant: '#8a6410' },
  penna:   { namn: 'Penna', farg: '#d0342c', linje: true, bredd: 1, rund: true },
  text:    { namn: 'Anteckning', farg: '#fff6c9', kant: '#c9a800' },
};
const ORDNING = Object.keys(TYPER);
const NIVA = { mark: 'Ovan jord', under: 'Under jord', luft: 'I luften' };
const HJALP = {
  valj: 'Dra i en form för att flytta den. Dra i det tomma för att flytta kartan, och zooma med hjulet.',
  gata: 'Rita gatan med musen nedtryckt. Kurvan blir mjuk när du släpper.', gangvag: 'Rita gångvägen med musen nedtryckt.',
  torg: 'Rita runt torget med musen nedtryckt.', park: 'Rita runt parken med musen nedtryckt.', vatten: 'Rita runt vattnet med musen nedtryckt.',
  kvarter: 'Rita runt husen med musen nedtryckt.', penna: 'Rita fritt, till exempel en pil eller en ring.', text: 'Klicka där anteckningen ska stå.',
};

let k, rev, valt = null, verktyg = 'valj', vy = { x: 0, z: -40, s: 2 }, historik = [], framtid = [], nu = {}, sparas = null, osparat = false, stopp = false, toastTid;
const duk = $('karta');
const saga = (text, ms = 3500) => { $('toast').textContent = text; $('toast').classList.add('syns'); clearTimeout(toastTid); toastTid = setTimeout(() => $('toast').classList.remove('syns'), ms); };
const form = id => k.former.find(f => f.id === id);

async function hamta(url, data) {
  const r = await fetch(url, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }), j = await r.json();
  if (!r.ok) throw new Error(j.fel); return j;
}

// ------------------------------------------------------------------ spara och ångra
const bild = () => JSON.stringify([k.former, k.lista]);
let senast;
function andrat(nyckel = null) {   // samma nyckel i följd, till exempel när man skriver ett namn, blir ett enda steg
  const b = bild(); if (b === senast) return;
  if (!nyckel || nyckel !== andrat.nyckel) historik.push(senast);
  andrat.nyckel = nyckel; if (historik.length > 200) historik.shift();
  framtid = []; senast = b; k.klar = null; spara();
}
function angra(fran, till) {
  if (!fran.length) return; andrat.nyckel = null;
  till.push(senast); senast = fran.pop(); [k.former, k.lista] = JSON.parse(senast); k.klar = null;
  if (!form(valt)) valt = null; spara(); rita(); falt(); lista();
}
function spara() { osparat = true; $('sparat').textContent = 'Sparar'; clearTimeout(sparas); sparas = setTimeout(skicka, 500); knappar(); }
async function skicka() {
  if (stopp || !osparat) return; if (skicka.igang) { sparas = setTimeout(skicka, 300); return; }
  skicka.igang = true; osparat = false;
  try {
    const r = await hamta('/api/karta', { karta: k, rev });
    if (r.konflikt) { stopp = true; $('sparat').replaceChildren('Kartan har ändrats i en annan flik eller av Claude, så din senaste ändring är inte sparad. ', el('button', { textContent: 'Hämta den nya kartan', onclick: () => location.reload() })); }
    else { rev = r.rev; if (!osparat) $('sparat').textContent = 'Allt är sparat'; }
  } catch (e) { osparat = true; $('sparat').textContent = `Inte sparat än: ${e instanceof TypeError ? 'ingen kontakt med servern' : e.message}. Försöker igen.`; sparas = setTimeout(skicka, 3000); }
  skicka.igang = false;
}
addEventListener('beforeunload', e => { if (osparat || skicka.igang) e.preventDefault(); });
// Claude kan ha lagt in något nytt medan sidan är öppen.
setInterval(async () => {
  if (osparat || skicka.igang || stopp || drag) return;
  try { const d = await hamta('/api/karta'); if (d.rev !== rev && !osparat && !skicka.igang && !drag) { k = d.karta; rev = d.rev; senast = bild(); historik = []; framtid = []; if (!form(valt)) valt = null; allt(); saga('Kartan har uppdaterats'); } } catch { /* försöker igen nästa gång */ }
}, 5000);

// ------------------------------------------------------------------ rita ut kartan
const path = (p, sluten) => p.length ? 'M' + p.map(q => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join('L') + (sluten ? 'Z' : '') : '';
const linje = f => !!TYPER[f.typ].linje;
const kurva = f => (f.rund ?? TYPER[f.typ].rund) ? mjuk(f.punkter, !linje(f)) : f.punkter;
const lager = f => (f.niva === 'under' ? 100 : f.niva === 'luft' ? 200 : 0) + ORDNING.indexOf(f.typ);
const ordnade = () => k.former.map((f, i) => [f, i]).sort((a, b) => lager(a[0]) - lager(b[0]) || a[1] - b[1]).map(a => a[0]);

function rita() {
  const px = 1 / vy.s, r = duk.getBoundingClientRect(), g = svg('g', { transform: `translate(${r.width / 2 - vy.x * vy.s} ${r.height / 2 - vy.z * vy.s}) scale(${vy.s})` });
  const b = k.bakgrund;
  if (nu.granser) { const { x0, x1, z0, z1 } = nu.granser; g.append(svg('rect', { x: x0, y: z0, width: x1 - x0, height: z1 - z0, fill: '#d3dcc0', stroke: '#1d1d1f', 'stroke-width': 1.5 * px, 'stroke-dasharray': `${8 * px} ${5 * px}` })); }
  if (nu.bild && b.syns) g.append(svg('image', { href: '/api/karta/bild', x: b.x, y: b.z, width: b.bredd, opacity: b.styrka }));
  const namn = svg('g'), alla = ordnade().filter(f => f.niva !== 'under' || $('vunder').checked);
  // Namnen får inte ligga på varandra. Det viktigaste ritas först, och det som inte får plats syns när man zoomar in.
  const texter = [], text = (t, x, z, stor = 13, fet = false, vikt = 1) => texter.push({ t, x, z, stor, fet, vikt });
  const skrivUt = () => {
    const tagna = [];
    for (const { t, x, z, stor, fet, vikt } of texter.sort((a, b) => b.vikt - a.vikt)) {
      const b = t.length * stor * 0.29 + 3, h = stor * 0.65, fri = dy => !tagna.some(q => Math.abs(q[0] - x * vy.s) < q[2] + b && Math.abs(q[1] - z * vy.s - dy) < q[3] + h);
      const dy = vikt > 9 ? 0 : [0, 15, -15, 28, -28].find(fri); if (dy == null) continue;
      tagna.push([x * vy.s, z * vy.s + dy, b, h]); namn.append(svg('text', { 'font-size': stor, 'stroke-width': 3, 'font-weight': fet ? 600 : null, transform: `translate(${x} ${z}) scale(${px}) translate(0 ${dy})` }, t));
    }
  };
  // Gatornas kanter först, så att korsningarna går ihop.
  for (const f of alla) if (f.typ === 'gata' && f.niva !== 'under') g.append(svg('path', { d: path(kurva(f)), fill: 'none', stroke: '#fff', 'stroke-width': f.bredd + 3, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.85 }));
  for (const f of alla) {
    const t = TYPER[f.typ], under = f.niva === 'under', farg = under ? '#7a4fb5' : f.niva === 'luft' ? '#2f9fc4' : t.farg, vald = f.id === valt, d = path(kurva(f), !linje(f));
    if (f.typ === 'text') {
      const [x, z] = f.punkter[0], e = svg('g', { class: 'form', transform: `translate(${x} ${z}) scale(${px})` }, svg('circle', { r: vald ? 9 : 7, fill: '#ffd84a', stroke: vald ? '#2459c4' : '#7a6200', 'stroke-width': vald ? 3 : 1.5 }));
      e.dataset.id = f.id; g.append(e); if (f.namn) text(f.namn, x, z + 20 * px, 13, false, vald ? 10 : 4); continue;
    }
    const e = linje(f)
      ? svg('path', { d, fill: 'none', stroke: farg, 'stroke-width': f.typ === 'penna' ? 3 * px : f.bredd, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': under ? `${5 * px} ${5 * px}` : null, opacity: under ? 0.75 : 0.93 })
      : svg('path', { d, fill: farg, 'fill-opacity': under ? 0.25 : f.niva === 'luft' ? 0.4 : 0.82, stroke: under ? '#5b3491' : f.niva === 'luft' ? '#176a87' : t.kant, 'stroke-width': 1.5 * px, 'stroke-dasharray': under ? `${6 * px} ${4 * px}` : null });
    e.classList.add('form'); e.dataset.id = f.id; g.append(e);
    if (linje(f)) { const traff = svg('path', { d, fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(f.bredd, 12 * px), class: 'form' }); traff.dataset.id = f.id; g.append(traff); }
    if (vald) g.append(svg('path', { d, fill: 'none', stroke: '#2459c4', 'stroke-width': 2.5 * px, 'pointer-events': 'none' }));
    if (f.namn && ($('vnamn').checked || vald)) {
      const p = linje(f) ? kurva(f) : null, [x, z] = p ? p[p.length >> 1] : mitten(f.punkter);
      text(f.namn + (f.notis ? ' *' : ''), x, z, f.typ === 'plats' ? 13 : 12, f.typ === 'plats', vald ? 10 : f.niva !== 'mark' ? 1 : linje(f) ? 2 : f.typ === 'plats' ? 5 : 6);
    }
  }
  if ($('vnu').checked) for (const o of nu.objekt ?? []) {
    const [bb, , d] = o.storlek; g.append(svg('rect', { x: -bb / 2, y: -d / 2, width: bb, height: d, transform: `translate(${o.pos[0]} ${o.pos[2]}) rotate(${-(o.rot || 0)})`, fill: 'none', stroke: '#c2185b', 'stroke-width': 1.5 * px, 'pointer-events': 'none' }));
    if (o.skylt || o.typ === 'hus') text(o.namn, o.pos[0], o.pos[2] + d / 2 + 8 * px, 11, false, 0);
  }
  skrivUt(); g.append(namn);
  const f = form(valt); if (f && verktyg === 'valj') handtag(g, f, px);
  if (drag?.ny) g.append(svg('path', { d: path(drag.ny, !TYPER[verktyg].linje && drag.ny.length > 2), fill: TYPER[verktyg].linje ? 'none' : TYPER[verktyg].farg, 'fill-opacity': 0.5, stroke: TYPER[verktyg].linje ? TYPER[verktyg].farg : '#2459c4', 'stroke-width': TYPER[verktyg].linje && verktyg !== 'penna' ? TYPER[verktyg].bredd : 2.5 * px, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
  duk.replaceChildren(g);
  const m = [5, 10, 20, 50, 100, 200].find(n => n * vy.s > 70) ?? 200; $('skala').firstChild.style.width = `${m * vy.s}px`; $('skala').firstChild.textContent = `${m} meter`;
}
function handtag(g, f, px) {
  if (f.typ === 'text') return;
  const p = f.punkter, n = p.length, sluten = !linje(f);
  const prick = (x, z, r, klass, data, titel) => { const c = svg('circle', { cx: x, cy: z, r: r * px, 'stroke-width': 2 * px, class: klass }, svg('title', {}, titel)); Object.assign(c.dataset, data); g.append(c); };
  for (let i = 0; i < (sluten ? n : n - 1); i++) { const q = p[(i + 1) % n]; if (Math.hypot(q[0] - p[i][0], q[1] - p[i][1]) > 26 * px) prick((p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2, 4, 'mitt', { mitt: i }, 'Dra för att lägga till en punkt'); }
  p.forEach((q, i) => prick(q[0], q[1], 6, 'tagg', { punkt: i }, 'Dra för att flytta punkten. Dubbelklicka för att ta bort den.'));
  if (f.typ === 'penna') return;
  const [x0, z0, x1] = ruta(p), y = z0 - 26 * px, m = (x0 + x1) / 2;
  for (const [dx, tecken, vad, titel] of [[-14, '⟳', 'vrid', 'Dra för att vrida'], [14, '⤢', 'storlek', 'Dra för att ändra storleken']]) {
    prick(m + dx * px, y, 11, 'tagg', { vad }, titel);
    g.append(svg('text', { 'font-size': 15, 'stroke-width': 0, transform: `translate(${m + dx * px} ${y}) scale(${px})` }, tecken));
  }
}

// ------------------------------------------------------------------ musen
let drag = null, rort = false;   // rort: har man själv flyttat eller zoomat kartan?
const plats = e => { const r = duk.getBoundingClientRect(); return [vy.x + (e.clientX - r.left - r.width / 2) / vy.s, vy.z + (e.clientY - r.top - r.height / 2) / vy.s]; };
const nyttId = typ => { let i = 1; while (form(`${typ}-${i}`)) i++; return `${typ}-${i}`; };
function lagg(f) { const ny = { id: nyttId(f.typ), namn: '', notis: '', niva: 'mark', ...f }; k.former.push(ny); valt = ny.id; return ny; }

duk.addEventListener('pointerdown', e => {
  rort = true; duk.focus(); if (document.activeElement !== duk) document.activeElement?.blur(); duk.setPointerCapture(e.pointerId);
  const p = plats(e), d = e.target.dataset, bas = { p, sx: e.clientX, sy: e.clientY, vy: { ...vy } };
  if (e.button || e.altKey) { drag = { ...bas, vad: 'panorera' }; return; }
  if (verktyg === 'text') { lagg({ typ: 'text', punkter: [p.map(hel)] }); andrat(); valj('valj'); falt(); rita(); $('falt').querySelector('input,textarea')?.focus(); e.preventDefault(); return; }
  if (verktyg !== 'valj') { drag = { ...bas, vad: 'rita', ny: [p] }; return; }
  const f = form(valt), fore = f && structuredClone(f.punkter);
  if (f && d.punkt != null) drag = { ...bas, vad: 'punkt', i: +d.punkt, f, fore };
  else if (f && d.mitt != null) { f.punkter.splice(+d.mitt + 1, 0, p.map(hel)); drag = { ...bas, vad: 'punkt', i: +d.mitt + 1, f, fore: structuredClone(f.punkter) }; }
  else if (f && d.vad) drag = { ...bas, vad: d.vad, f, fore, m: mitten(fore) };
  else if (d.id) { if (valt !== d.id) { valt = d.id; falt(); lista(); } const n = form(d.id); drag = { ...bas, vad: 'flytta', f: n, fore: structuredClone(n.punkter) }; }
  else drag = { ...bas, vad: 'panorera', slapp: true };
  rita();
});
duk.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = plats(e), { f, fore, m } = drag, dx = p[0] - drag.p[0], dz = p[1] - drag.p[1];
  if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.rort = true;
  if (drag.vad === 'panorera') { vy.x = drag.vy.x - (e.clientX - drag.sx) / vy.s; vy.z = drag.vy.z - (e.clientY - drag.sy) / vy.s; }
  else if (drag.vad === 'rita') { const s = drag.ny.at(-1); if (Math.hypot(p[0] - s[0], p[1] - s[1]) * vy.s > 3) drag.ny.push(p); }
  else if (!drag.rort) return;
  else if (drag.vad === 'punkt') f.punkter[drag.i] = p.map(hel);
  else if (drag.vad === 'flytta') f.punkter = fore.map(q => [hel(q[0] + dx), hel(q[1] + dz)]);
  else if (drag.vad === 'vrid') {
    let v = Math.atan2(p[1] - m[1], p[0] - m[0]) - Math.atan2(drag.p[1] - m[1], drag.p[0] - m[0]); if (e.shiftKey) v = Math.round(v / (Math.PI / 12)) * (Math.PI / 12);
    f.punkter = fore.map(([x, z]) => [hel(m[0] + (x - m[0]) * Math.cos(v) - (z - m[1]) * Math.sin(v)), hel(m[1] + (x - m[0]) * Math.sin(v) + (z - m[1]) * Math.cos(v))]);
  } else if (drag.vad === 'storlek') {
    const s = Math.max(0.1, Math.hypot(p[0] - m[0], p[1] - m[1]) / Math.max(0.1, Math.hypot(drag.p[0] - m[0], drag.p[1] - m[1]))); f.punkter = fore.map(q => [hel(m[0] + (q[0] - m[0]) * s), hel(m[1] + (q[1] - m[1]) * s)]);
  }
  rita();
});
function slapp() {
  if (!drag) return; const d = drag; drag = null;
  if (d.vad === 'rita') {
    const t = TYPER[verktyg], p = forenkla(d.ny, Math.max(1.2, 3 / vy.s)).map(q => q.map(hel)), [x0, z0, x1, z1] = ruta(d.ny);
    if (Math.max(x1 - x0, z1 - z0) * vy.s < 12 || (!t.linje && p.length < 3)) saga('Håll ner musknappen och dra för att rita.');
    else {
      if (!t.linje && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 12 / vy.s) p.pop();
      lagg({ typ: verktyg, punkter: p, ...(t.linje && { bredd: t.bredd }) }); andrat(); if (verktyg !== 'penna') valj('valj'); falt();
    }
  } else if (d.vad === 'panorera') { if (d.slapp && !d.rort && valt) { valt = null; falt(); lista(); } } else { andrat(); falt(); }
  rita();
}
duk.addEventListener('pointerup', slapp); duk.addEventListener('pointercancel', slapp);
duk.addEventListener('contextmenu', e => e.preventDefault());
duk.addEventListener('dblclick', e => {
  const i = e.target.dataset.punkt, f = form(valt); if (i == null || !f) return;
  if (f.punkter.length <= (linje(f) ? 2 : 3)) return saga('Formen behöver de punkter som är kvar.');
  f.punkter.splice(+i, 1); andrat(); rita();
});
duk.addEventListener('wheel', e => {
  e.preventDefault(); rort = true; const p = plats(e), s = Math.min(24, Math.max(0.6, vy.s * Math.exp(-e.deltaY * 0.0014)));
  vy.x = p[0] - (p[0] - vy.x) * vy.s / s; vy.z = p[1] - (p[1] - vy.z) * vy.s / s; vy.s = s; rita();
}, { passive: false });
addEventListener('resize', () => k && (rort ? rita() : visaAllt()));
addEventListener('keydown', e => {
  const skriver = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !['checkbox', 'range'].includes(document.activeElement.type);
  if (skriver) return;
  if (e.ctrlKey && e.code === 'KeyZ') { e.preventDefault(); e.shiftKey ? angra(framtid, historik) : angra(historik, framtid); }
  else if (e.ctrlKey && e.code === 'KeyY') { e.preventDefault(); angra(framtid, historik); }
  else if (e.ctrlKey && e.code === 'KeyD' && form(valt)) { e.preventDefault(); kopiera(); }
  else if (e.code === 'Delete' || e.code === 'Backspace') taBort();
  else if (e.code === 'Escape') { drag = null; if (verktyg !== 'valj') valj('valj'); else { valt = null; falt(); lista(); } rita(); }
});
function taBort() { if (!form(valt)) return; k.former = k.former.filter(f => f.id !== valt); valt = null; andrat(); rita(); falt(); lista(); saga('Borttaget. Ctrl+Z ångrar.'); }
function kopiera() { const f = structuredClone(form(valt)); delete f.id; if (f.fran) f.fran = ''; f.punkter = f.punkter.map(q => [hel(q[0] + 8), hel(q[1] + 8)]); lagg(f); andrat(); rita(); falt(); lista(); }

// ------------------------------------------------------------------ paneler
function valj(v) { verktyg = v; duk.classList.toggle('ritar', v !== 'valj'); for (const b of $('verktyg').children) { b.classList.toggle('pa', b.value === v); b.ariaPressed = b.value === v; } $('hjalp').textContent = HJALP[v]; if (k) rita(); }
for (const v of ['valj', 'gata', 'gangvag', 'torg', 'park', 'vatten', 'kvarter', 'penna', 'text']) {
  const b = el('button', { value: v, onclick: () => valj(v) }); if (v !== 'valj') { const i = el('i'); i.style.background = TYPER[v].farg; b.append(i); } b.append(v === 'valj' ? 'Välj och flytta' : TYPER[v].namn); if (v === 'valj') b.style.gridColumn = '1/-1'; $('verktyg').append(b);
}
function knappar() {
  $('angra').disabled = !historik.length; $('gorom').disabled = !framtid.length;
  $('klar').classList.toggle('klar', !!k.klar); $('klar').textContent = k.klar ? 'Markerad som klar' : 'Klar för bygge';
  $('klartext').textContent = k.klar ? 'Skriv till Claude i projektet, så börjar bygget efter kartan. Ändrar du något här måste du trycka på knappen igen.' : 'Tryck när du är nöjd. Inget i staden flyttas innan dess.';
}
$('klar').onclick = () => { k.klar = k.klar ? null : new Date().toLocaleString('sv-SE').slice(0, 16); spara(); };
$('angra').onclick = () => angra(historik, framtid); $('gorom').onclick = () => angra(framtid, historik);

function lista() {
  const grupper = new Map(); for (const l of k.lista) grupper.set(l.grupp || 'Platser', [...(grupper.get(l.grupp || 'Platser') ?? []), l]);
  const oppna = new Set([...$('lista').querySelectorAll('details')].filter(d => d.open).map(d => d.dataset.grupp)), forsta = !$('lista').children.length;
  $('lista').replaceChildren(...[...grupper].map(([namn, alla]) => {
    const d = el('details', { open: forsta ? [...grupper.keys()][0] === namn : oppna.has(namn) }, el('summary', {}, namn, el('small', { textContent: `${alla.filter(ute).length} av ${alla.length} på kartan` })));
    d.dataset.grupp = namn;
    for (const l of alla) { const f = ute(l), b = el('button', { type: 'button', textContent: l.namn, title: f ? 'Visa på kartan' : 'Dra ut på kartan', className: `${f ? 'ute' : ''} ${f && f.id === valt ? 'pa' : ''}` }); b.onpointerdown = e => f ? null : draUt(e, l); b.onclick = () => { if (f) { valt = f.id; [vy.x, vy.z] = mitten(f.punkter); rita(); falt(); lista(); } }; b.onkeydown = e => { if (e.key === 'Enter' && !f) stallUt(l, [vy.x, vy.z]); }; d.append(b); }
    return d;
  }));
}
const ute = l => k.former.find(f => (f.fran ?? f.namn) === l.namn && f.typ   // fran är namnet i listan, så att platsen går att döpa om
   !== 'penna' && f.typ !== 'text');
function stallUt(l, [x, z]) {
  const [b, d] = l.storlek ?? [20, 14], typ = l.typ ?? 'plats', rund = TYPER[typ].rund;
  const p = rund ? [...Array(8)].map((_, i) => [x + Math.cos(i * Math.PI / 4) * b / 2, z + Math.sin(i * Math.PI / 4) * d / 2]) : [[x - b / 2, z - d / 2], [x + b / 2, z - d / 2], [x + b / 2, z + d / 2], [x - b / 2, z + d / 2]];
  lagg({ typ, namn: l.namn, fran: l.namn, notis: l.notis ?? '', niva: l.niva ?? 'mark', punkter: p.map(q => q.map(hel)) }); andrat(); valj('valj'); falt(); lista();
}
function draUt(e, l) {
  e.preventDefault(); const lapp = el('div', { id: 'drag', textContent: l.namn }); document.body.append(lapp);
  const flytta = e => { lapp.style.left = `${e.clientX}px`; lapp.style.top = `${e.clientY}px`; }; flytta(e);
  addEventListener('pointermove', flytta);
  const slut = u => {
    removeEventListener('pointermove', flytta); removeEventListener('pointerup', slut); removeEventListener('pointercancel', slut); lapp.remove();
    const r = duk.getBoundingClientRect(); if (u.type === 'pointerup' && u.clientX > r.left && u.clientX < r.right && u.clientY > r.top && u.clientY < r.bottom) stallUt(l, plats(u)); else saga('Dra ut platsen på kartan.');
  };
  addEventListener('pointerup', slut); addEventListener('pointercancel', slut);
}
$('nyplats').onsubmit = e => { e.preventDefault(); const namn = $('nynamn').value.trim(); if (!namn) return; if (k.lista.some(l => l.namn === namn)) return saga('Den finns redan i listan.'); k.lista.push({ namn, grupp: 'Egna' }); $('nynamn').value = ''; stallUt(k.lista.at(-1), [vy.x, vy.z]); };

function falt() {
  const f = form(valt), t = f && TYPER[f.typ];
  if (!f) { $('falt').replaceChildren(el('p', { className: 'svag', textContent: 'Klicka på något på kartan för att döpa om det eller skriva en anteckning.' })); return; }
  const rad = (namn, e) => el('label', {}, namn, e), nar = (nyckel, efter) => v => { f[nyckel] = v; andrat(`${f.id}.${nyckel}`); rita(); efter?.(); };
  const namn = el('input', { value: f.namn, maxLength: 80, oninput: e => nar('namn')(e.target.value) });
  const barn = [rad(f.typ === 'text' ? 'Text' : 'Namn', namn), el('label', { className: 'hog' }, 'Anteckning till Claude', el('textarea', { rows: 4, value: f.notis, placeholder: 'Hur ska det se ut? Vad händer här?', oninput: e => nar('notis')(e.target.value) }))];
  if (f.typ !== 'text' && f.typ !== 'penna') {
    if (!t.linje) barn.push(rad('Sort', val(Object.fromEntries(ORDNING.filter(n => !TYPER[n].linje && n !== 'text').map(n => [n, TYPER[n].namn])), f.typ, v => { f.typ = v; andrat(); rita(); lista(); })));
    barn.push(rad('Nivå', val(NIVA, f.niva, v => { f.niva = v; andrat(); rita(); })));
    if (t.linje) barn.push(rad('Bredd', el('input', { type: 'range', min: 1, max: 20, step: 0.5, value: f.bredd, oninput: e => nar('bredd')(+e.target.value) })));
    barn.push(el('label', { className: 'kryss' }, el('input', { type: 'checkbox', checked: f.rund ?? !!t.rund, onchange: e => { f.rund = e.target.checked; andrat(); rita(); } }), t.linje ? 'Mjuka svängar' : 'Mjuka hörn'));
    const [a, b, c, d] = ruta(f.punkter); barn.push(el('p', { className: 'svag', textContent: t.linje ? `${Math.round(kurva(f).reduce((s, q, i, p) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0))} meter lång` : `${Math.round(c - a)} × ${Math.round(d - b)} meter` }));
  }
  barn.push(el('div', { className: 'rad verktyg' }, el('button', { type: 'button', textContent: 'Kopiera', title: 'Ctrl+D', onclick: kopiera }), el('button', { type: 'button', textContent: 'Ta bort', title: 'Delete', onclick: taBort })));
  $('falt').replaceChildren(...barn);
}
$('falt').onsubmit = e => e.preventDefault();
function val(alla, nu, nar) { const s = el('select', { onchange: () => nar(s.value) }, ...Object.entries(alla).map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = nu; return s; }

for (const id of ['vunder', 'vnamn', 'vnu']) $(id).onchange = rita;
$('vbild').onchange = () => { k.bakgrund.syns = $('vbild').checked; rita(); };   // följer med nästa gång kartan sparas
$('vstyrka').oninput = () => { k.bakgrund.styrka = +$('vstyrka').value; rita(); };
function visaAllt() {
  const [x0, z0, x1, z1] = ruta(k.former.length ? k.former.flatMap(f => f.punkter) : [[-245, -245], [245, 222]]), r = duk.getBoundingClientRect();
  vy = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: Math.min(r.width / (x1 - x0 + 20), r.height / (z1 - z0 + 20)) }; rita();
}
$('allt').onclick = () => { rort = false; visaAllt(); };
function allt() { $('vbild').checked = k.bakgrund.syns; $('vstyrka').value = k.bakgrund.styrka; lista(); falt(); knappar(); rita(); }

try {
  const [d, v] = await Promise.all([hamta('/api/karta'), hamta('/api/varld')]);
  k = d.karta; rev = d.rev; nu = { bild: d.bild, granser: v.granser, objekt: Object.values(v.objekt).filter(o => (o.typ === 'hus' || o.typ === 'yta') && Math.max(...o.storlek) < 200) };
  senast = bild(); valj('valj'); visaAllt(); allt(); $('sparat').textContent = 'Allt sparas av sig självt';
  window.kartan = { get k() { return k; }, get valt() { return valt; }, get vy() { return vy; }, plats, rita };   // för felsökning i konsolen
} catch (e) { saga(`Kartan gick inte att öppna: ${e.message}`, 1e9); }
