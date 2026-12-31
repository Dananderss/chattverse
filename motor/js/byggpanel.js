// Panelen i byggläget: fyra flikar, en gemensam sökning, senast använda, och inställningar som visas när något är markerat.
// Knapparna och fälten finns i index.html och sköts av bygg.js. Här ordnas de bara i grupper. En ny knapp i index.html
// som inte räknas upp här hamnar under Mer, så att inget försvinner.
import { TYPER } from './varld.js';
import { kategori } from './kategori.js';

const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const FLIKAR = { lagg: 'Lägg till', hitta: 'Hitta', andra: 'Ändra', mer: 'Mer' };
const GRUNDER = { 'Hus och under jord': ['hus', 'rum', 'nedgang', 'hiss'], 'Mark och natur': ['yta', 'vag', 'flak', 'trad'], 'Saker och ljus': ['block', 'bank', 'lykta', 'armatur'], 'Liv och berättelse': ['figur', 'scen', 'skarm'] };
const IKON = {
  hus: 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6', rum: 'M2 6h20M5 6v14h14V6M9 20v-6h6v6', nedgang: 'M3 5h5v5h4v5h4v5h5M17 4v7m-3-3 3 3 3-3', hiss: 'M5 3h14v18H5zM12 3v18M7.5 11 8.5 9l1 2M14.500 13l1 2 1-2',
  yta: 'M2 14 12 8l10 6-10 6z', vag: 'M5 21C5 13 15 13 14 3M12 21c0-7 9-8 7-18', flak: 'M4 13c0-6 6-3 9-6s8 0 7 6-5 4-8 5-8 1-8-5z', trad: 'M12 21v-7M12 3a5.500 5.500 0 0 1 3 10H9a5.500 5.500 0 0 1 3-10z',
  block: 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10', bank: 'M4 12h16M4 7h16M6 12v6M18 12v6M4 7v5M20 7v5', lykta: 'M9 21V4h8M14 4h6l-1 4h-4zM6 21h6', armatur: 'M7 3v5M17 3v5M3 8h18v4H3zM7 15l-1 3M12 15v3M17 15l1 3',
  figur: 'M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM7 21v-7a5 5 0 0 1 10 0v7', scen: 'M4 5h16v10h-9l-4 4v-4H4zM8 9h8M8 12h5', skarm: 'M3 5h18v11H3zM8 20h8M12 16v4', poster: 'M5 3h14v18H5zM8 15l3-4 2 2 2-3 1 5zM8 7h3', ovrigt: 'M12 5v14M5 12h14',
};
// Avsnitten som är stängda tills man öppnar dem. bygg.js minns sedan vad man har valt.
const STANGDA = ['Insidan', 'Fönster', 'Tygets material'];
const FINJUSTERA = ['Roughness', 'Metallic', 'Opacitet', 'Emission'];
const text = e => e.firstChild?.nodeType === 3 ? e.firstChild.data.trim() : '';

// Minnet ligger i webbläsaren, eftersom det bara gäller den som sitter vid datorn.
const las = k => { try { const v = JSON.parse(localStorage.getItem(k)); return Array.isArray(v) ? v : []; } catch { return []; } };
const spara = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* går bra ändå */ } };
const forst = (k, v, max) => { const ny = [v, ...las(k).filter(x => x !== v)].slice(0, max); spara(k, ny); return ny; };

const ikon = typ => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', IKON[typ] ?? IKON.ovrigt); s.append(p); return s;
};

export class Byggpanel {
  constructor(bygg) {
    this.bygg = bygg; this.varld = bygg.varld; this.flik = 'lagg'; this.forra = 'lagg';
    this.ordna(); this.koppla(); this.senaste(); this.valda(); this.visa('lagg');
  }

  // ------------------------------------------------------------ flytta in det som finns i flikar
  ordna() {
    const panel = $('panel'), rad = id => $(id).closest('.rad');
    const verktyg = panel.querySelector('[data-lage]').closest('.rad'), fast = rad('rutnat'), klocka = $('tid').closest('details'), hitta = $('lista').closest('details'), lagg = $('nya').closest('details');
    const stegrad = rad('angra'), steg = el('span', { className: 'stegknappar' }, $('angra'), $('gorom')), huvud = panel.querySelector('header'); stegrad.remove(); huvud.insertBefore(steg, $('stang'));
    for (const [knapp, t] of [['translate', 'G'], ['rotate', 'R'], ['scale', 'F']]) verktyg.querySelector(`[data-lage=${knapp}]`).append(el('kbd', { textContent: t }));

    this.falt = $('sok'); this.falt.placeholder = 'Sök allt i byggläget'; this.falt.title = 'Ctrl+F'; this.falt.setAttribute('aria-label', 'Sök saker att lägga till, objekt i världen, inställningar och verktyg');
    this.knappar = Object.fromEntries(Object.entries(FLIKAR).map(([k, namn]) => { const b = el('button', { type: 'button', textContent: namn, onclick: () => this.visa(k) }); b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', `flik-${k}`); return [k, b]; }));
    this.sidor = Object.fromEntries(Object.keys(FLIKAR).map(k => { const s = el('section', { id: `flik-${k}`, className: 'byggflik', ariaLabel: FLIKAR[k] }); s.setAttribute('role', 'tabpanel'); return [k, s]; }));
    const flikrad = el('div', { className: 'byggflikar' }, ...Object.values(this.knappar)); flikrad.setAttribute('role', 'tablist');
    this.valt = el('button', { type: 'button', className: 'valtremsa', title: 'Visa inställningarna', onclick: () => this.visa('andra') });
    this.traffar = el('section', { className: 'byggflik', id: 'byggtraffar', ariaLabel: 'Sökträffar', hidden: true });

    // Lägg till
    this.senastdel = el('div'); this.grunder = $('nya'); this.grunder.replaceChildren(...this.grundgrupper());
    this.sidor.lagg.append(this.senastdel, this.grunder, el('h4', { textContent: 'Färdiga föremål' }), $('modeller')); lagg.remove();
    // Hitta
    this.valdadel = el('div'); this.lista = $('lista'); this.sidor.hitta.append(this.valdadel, el('h4', { textContent: 'Allt i världen' }), $('lista')); hitta.remove();
    // Ändra
    this.tomt = el('p', { className: 'svag', textContent: 'Inget är markerat. Klicka på något i världen, eller välj det under Hitta.' });
    this.verktyg = el('div', { className: 'byggverktyg' }, verktyg, fast); this.sidor.andra.append(this.tomt, this.verktyg, $('valt'));
    // Mer
    const grupp = (namn, ...id) => el('div', { className: 'genvagar' }, el('h4', { textContent: namn }), ...id.map($).filter(Boolean));
    for (const id of ['karaktarsknapp', 'posterknapp']) $(id).classList.add('bara-dan');
    const gamla = [rad('karaktarsknapp'), panel.querySelector(':scope>.genvagar')];
    this.sidor.mer.append(grupp('Berättelsen', 'karaktarsknapp', 'manusknapp', 'uppslagknapp', 'arkivknapp'), grupp('Skapa och planera', 'posterknapp', 'rita', 'kartknapp', 'maklarknapp'), grupp('Du och gästen', 'jagknapp', 'gastknapp'));
    for (const b of this.sidor.mer.querySelectorAll('button[title]')) if (/^[A-ZÅÄÖ]$/.test(b.title)) b.append(el('kbd', { textContent: b.title }));
    klocka.open = true; this.sidor.mer.append(klocka, this.tangenter());
    const ovrigt = gamla.flatMap(g => [...g.children]); gamla.forEach(g => g.remove()); if (ovrigt.length) klocka.before(el('div', { className: 'genvagar' }, ...ovrigt));
    const kvar = [...panel.children].filter(e => e !== huvud && e.tagName !== 'DATALIST'); this.sidor.mer.append(...kvar);
    huvud.after(this.falt, flikrad, this.valt, this.traffar, ...Object.values(this.sidor));
  }
  grundgrupper() {
    const kanda = Object.values(GRUNDER).flat(), ovriga = Object.keys(TYPER).filter(t => !TYPER[t].katalog && !kanda.includes(t));
    return Object.entries({ ...GRUNDER, ...(ovriga.length && { 'Övrigt': ovriga }) }).map(([namn, typer]) => el('div', {}, el('h4', { textContent: namn }),
      el('div', { className: 'brickor' }, ...typer.filter(t => TYPER[t]).map(t => this.bricka(`t:${t}`)), ...(namn === 'Liv och berättelse' ? [this.posterbricka()] : []))));
  }
  posterbricka() { return el('button', { type: 'button', className: 'bricka bara-dan', title: 'Placera en bild ur chatten på en vägg', onclick: () => $('posterknapp').click() }, ikon('poster'), 'Poster'); }
  tangenter() {
    const rader = [['W A S D', 'flyg'], ['Space / X', 'upp / ner'], ['Shift', 'snabbt'], ['Mushjul', 'håll ner och titta'], ['G / R / F', 'flytta, vrid, storlek'], ['X Y Z', 'lås en axel under G och F'], ['1 / 2 / 3', 'visa pilarna'], ['Shift+Tab', 'fäst mot ytor'], ['End / Home', 'ytan under / över'], ['Ctrl+C / X / V', 'kopiera, klipp ut, klistra in'], ['Ctrl+D', 'dubblera'], ['Delete', 'ta bort'], ['Ctrl+Z / Y', 'ångra / gör om'], ['Ctrl+F', 'sök i byggläget'], ['Num ,', 'flyg till det markerade'], ['Högerklick', 'meny för det du pekar på'], ['Tab', 'tillbaka till spelet']];
    return el('details', { className: 'del' }, el('summary', { textContent: 'Tangenter' }), el('dl', { className: 'tangenter' }, ...rader.flatMap(([k, t]) => [el('dt', { textContent: k }), el('dd', { textContent: t })])));
  }

  // ------------------------------------------------------------ hänga på det som bygg.js gör
  koppla() {
    const b = this.bygg, pa = (namn, efter) => { const forr = b[namn].bind(b); b[namn] = (...a) => { const svar = forr(...a); efter(...a); return svar; }; };
    for (const n of STANGDA) b.avsnitt[n] ??= false;
    let forraId = b.id;
    pa('markera', id => {
      this.remsan(); if (id === forraId) return;
      forraId = id; if (id && this.varld.objekt[id]) { forst('bygg-valda', id, 12); this.valda(); }
      if (this.stanna) return;
      if (id) this.visa('andra', true); else if (this.flik === 'andra' && !this.soker) this.visa(this.forra);
    });
    pa('falt', (o, id, form = $('valt')) => { if (form === $('valt') && o) this.formen(form); });
    pa('ny', (typ, plats, mall) => { if (mall && !this.varld.gast && mall.kategori === 'Figurer') return; forst('bygg-senaste', mall ? `m:${mall.modell}` : `t:${typ}`, 8); this.senaste(); });
    pa('stegen', () => { for (const [k, lista, t, s] of [['angra', 'historik', 'Ångra', 'Ctrl+Z'], ['gorom', 'framtid', 'Gör om', 'Ctrl+Shift+Z eller Ctrl+Y']]) { const a = this.varld[lista].at(-1)?.[0], n = (a?.efter ?? a?.fore)?.namn; $(k).title = `${t}${n ? ` ändringen av ${n}` : ''}, ${s}`; } });
    pa('vaxla', p => { if (!p) this.rensa(); });
    // Den som letar i listan får bläddra vidare. Inställningarna ligger ett klick bort, på remsan.
    for (const s of [this.sidor.hitta, this.traffar]) s.addEventListener('click', () => { this.stanna = true; setTimeout(() => { this.stanna = false; }); }, true);

    this.falt.oninput = () => this.sok();
    this.falt.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); this.falt.blur(); (this.traffar.querySelector('#lista button') ?? this.traffar.querySelector('button'))?.click(); }   // helst något som redan finns, så att Enter inte ställer ut saker av misstag
      if (e.key === 'Escape') { this.rensa(); this.falt.blur(); }
    };
    addEventListener('keydown', e => { if (b.pa && !b.modal.nu && e.ctrlKey && !e.shiftKey && !e.altKey && e.code === 'KeyF' && !document.querySelector('dialog[open]')) { e.preventDefault(); this.falt.focus(); this.falt.select(); } });
  }

  visa(flik, uppifran = false) {
    this.rensa(); if (flik !== 'andra') this.forra = flik; this.flik = flik;
    for (const k in FLIKAR) { this.sidor[k].hidden = k !== flik; this.markeraFlik(k, k === flik); }
    if (uppifran) this.sidor[flik].scrollTop = 0; this.remsan();
  }
  markeraFlik(k, pa) { this.knappar[k].classList.toggle('pa', pa); this.knappar[k].setAttribute('aria-selected', pa); }
  remsan() {
    const o = this.varld.objekt[this.bygg.id]; this.tomt.hidden = !!o; this.verktyg.hidden = !o || !!o.last;
    this.valt.hidden = !o || (this.flik === 'andra' && !this.soker); if (o) this.valt.replaceChildren(el('span', {}, 'Markerat: ', el('b', { textContent: o.namn })), el('span', { textContent: 'Ändra ›' }));
  }

  // ------------------------------------------------------------ inställningarna för det markerade
  // Det man gör oftast ligger överst, och det man sällan rör ligger i stängda avsnitt längst ner.
  formen(form) {
    const avsnitt = n => form.querySelector(`:scope>details[data-namn="${n}"]`), namn = form.querySelector(':scope>label'), knappar = form.querySelector(':scope>.rad:last-child');
    if (knappar) { knappar.classList.add('verktyg'); namn?.after(knappar); }
    const sist = avsnitt('Skylt och kategori'), aterstall = avsnitt('Återställ'); if (sist && aterstall) sist.after(aterstall);
    for (const n of ['Material', 'Tygets material', 'Fönster']) {
      const inne = avsnitt(n)?.lastElementChild, rader = inne ? [...inne.children].filter(r => FINJUSTERA.includes(text(r))) : []; if (rader.length < 2) continue;
      const nyckel = `${n}, finjustera`, d = el('details', { className: 'finjustera', open: !!this.bygg.avsnitt[nyckel] }, el('summary', { textContent: 'Finjustera ytan' }), el('div', {}, ...rader)); d.ontoggle = () => { this.bygg.avsnitt[nyckel] = d.open; }; inne.append(d);
    }
  }

  // ------------------------------------------------------------ senast använda
  // nyckel: t:hus för en grundtyp, m:byst för ett objekt från Blender
  bricka(nyckel) {
    const [, sort, id] = nyckel.match(/^(.):(.+)$/), m = this.varld.modeller, x = sort === 'm' ? m.katalog[id] : TYPER[id]; if (!x || (sort === 't' && x.katalog)) return null;
    return el('button', { type: 'button', className: 'bricka', title: `Lägg till ${x.namn}`, onclick: () => sort === 'm' ? this.bygg.ny('modell', null, m.mall(id)) : this.bygg.ny(id) },
      sort === 'm' ? el('img', { src: `${x.mapp ?? m.mapp}/bilder/${encodeURIComponent(id)}.png`, loading: 'lazy', alt: '' }) : ikon(id), x.namn);
  }
  senaste() {
    const b = las('bygg-senaste').map(k => typeof k === 'string' && /^.:./.test(k) && this.bricka(k)).filter(Boolean).slice(0, 4);
    this.senastdel.replaceChildren(...(b.length ? [el('h4', { textContent: 'Senast använda' }), el('div', { className: 'brickor' }, ...b)] : []));
  }
  valda() {
    const v = las('bygg-valda').filter(id => this.varld.objekt[id]).slice(0, 5);
    this.valdadel.replaceChildren(...(v.length ? [el('h4', { textContent: 'Senast markerade' }), el('div', { className: 'radlista' }, ...v.map(id => { const o = this.varld.objekt[id]; return this.rad(o.namn, kategori(o, id), () => { this.bygg.markera(id); this.bygg.flygTill(id); }); }))] : []));
  }
  rad(namn, svagt, gor) { return el('button', { type: 'button', onclick: gor }, el('span', { textContent: namn }), el('small', { textContent: svagt })); }

  // ------------------------------------------------------------ sökningen
  get soker() { return !this.traffar.hidden; }
  rensa() {
    if (!this.soker) return;
    this.falt.value = ''; this.traffar.hidden = true; this.sidor.hitta.append(this.lista); this.traffar.replaceChildren(); this.bygg.lista(true);
    this.sidor[this.flik].hidden = false; this.markeraFlik(this.flik, true); this.remsan();
  }
  sok() {
    const s = this.falt.value.trim().toLowerCase(); if (!s) return this.rensa();
    const har = t => t.toLowerCase().includes(s), m = this.varld.modeller, grupp = (namn, klass, barn) => barn.length ? [el('h4', { textContent: namn }), el('div', { className: klass }, ...barn)] : [];
    const syns = b => !b.disabled && getComputedStyle(b).display !== 'none';   // gästen har färre knappar
    const typer = Object.entries(TYPER).filter(([k, t]) => !t.katalog && har(`${t.namn} ${Object.keys(GRUNDER).find(g => GRUNDER[g].includes(k)) ?? ''}`)).map(([k]) => this.bricka(`t:${k}`));
    // Karaktärerna ställs ut från sitt eget fönster, så att de får rätt namn och uppslag.
    const modeller = Object.entries(m.katalog).filter(([, k]) => har(`${k.namn} ${k.kategori}`)), figurer = this.varld.gast ? [] : modeller.filter(([, k]) => k.kategori === 'Figurer');
    const saker = [...typer, ...modeller.filter(x => !figurer.includes(x)).map(([k]) => this.bricka(`m:${k}`)), ...(har('Poster bild') && !this.varld.gast ? [this.posterbricka()] : [])];
    const karaktarer = figurer.map(([k, x]) => this.rad(x.namn, 'Öppna', async () => { const r = this.bygg.karaktarer; await r?.visa(); const f = r?.alla().find(f => f.modell === k || f.grupp?.includes(k)); if (f) r.valj(f.nyckel); }));
    const falt = this.bygg.id ? [...$('valt').querySelectorAll('label,summary')].filter(e => { const t = text(e) || e.textContent; return t && har(t); }) : [];
    const installningar = falt.map(e => this.rad(text(e) || e.textContent.trim(), 'Visa', () => this.hoppaTill(e)));
    const verktyg = [...this.sidor.mer.querySelectorAll('.genvagar button')].filter(b => syns(b) && har(text(b))).map(b => this.rad(text(b), b.querySelector('kbd')?.textContent ?? '', () => b.click()));
    this.traffar.hidden = false; for (const k in FLIKAR) { this.sidor[k].hidden = true; this.markeraFlik(k, false); }
    this.bygg.lista(true); const finns = !!$('lista').querySelector('button');
    this.traffar.replaceChildren(...grupp('Lägg till', 'brickor', saker), ...grupp('Karaktärer', 'radlista', karaktarer),
      ...grupp(`Inställningar för ${this.varld.objekt[this.bygg.id]?.namn ?? ''}`, 'radlista', installningar), ...grupp('Verktyg', 'radlista', verktyg), ...(finns ? [el('h4', { textContent: 'I världen' }), $('lista')] : []));
    if (!this.traffar.children.length) this.traffar.append(el('p', { className: 'svag', textContent: 'Inget passar. Prova ett annat ord.' }));
    if (!finns) this.sidor.hitta.append(this.lista);
    this.traffar.scrollTop = 0; this.remsan();
  }
  hoppaTill(e) {
    this.visa('andra'); for (let d = e.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
    e.scrollIntoView({ block: 'center' }); e.classList.add('funnen'); setTimeout(() => e.classList.remove('funnen'), 1600);
  }
}
