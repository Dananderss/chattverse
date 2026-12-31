// Kartan i spelet: en vikt papperskarta som ritas ur världen som den är just nu, med dimma över det man inte har utforskat.
// Den ligger bredvid spelet och täcker inte hela bilden. Inget skickas till servern: det utforskade sparas i spelarens
// egen webbläsare, i rutor om 4 meter. Kartan man ritar staden på är en annan sak, se karta.js.
//
// Det som är hemligt ritas aldrig förrän spelaren själv har varit där: rum under jord, nedgångar med lucka eller inne i
// hus, och allt med karta: 'hemlig'. Hissar, skulpturer, figurer och saker inne i hus ritas inte alls.
//   karta: 'hemlig' | 'aldrig' | 'namn'           hur objektet självt visas. 'namn' ger en byggnad utan skylt sitt namn på kartan
//   ledtrad: { till: id, sort: 'ungefar', text }  objektet tipsar om en plats när man står nära. Utan sort visas bara riktningen.
import { gatudel, mittlinje, paYtan } from './mark.js';
import { iRummet } from './underjord.js';
import { kategori } from './kategori.js';

const RUTA = 4, SIKT = 15, NARA = 5, LASAVST = 4.5, MINST = 3, ARK = 60, DJUPT = -1.5;   // meter
const BRED = 4096;   // rutor på bredden i numreringen, så att en ruta behåller sitt nummer när staden växer
const PAPPER = '#cfc7b4', BLACK = '#37352f', PENNA = '#a8322a';
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const klamma = (x, a, b) => Math.max(a, Math.min(b, x));
const nr = (x, z) => (Math.floor(z / RUTA) + BRED / 2) * BRED + Math.floor(x / RUTA) + BRED / 2;
const ledtrad = o => o.ledtrad && typeof o.ledtrad === 'object' && typeof o.ledtrad.till === 'string' ? o.ledtrad : null;

// ------------------------------------------------------------ mått, sett uppifrån
const lokalt = (o, x, z) => { const v = (o.rot || 0) * Math.PI / 180, a = x - o.pos[0], b = z - o.pos[2]; return [a * Math.cos(v) - b * Math.sin(v), a * Math.sin(v) + b * Math.cos(v)]; };
const ut = (o, x, z) => { const v = (o.rot || 0) * Math.PI / 180; return [o.pos[0] + x * Math.cos(v) + z * Math.sin(v), o.pos[2] - x * Math.sin(v) + z * Math.cos(v)]; };
const horn = o => { const [b, , d] = o.storlek; return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => ut(o, x * b / 2, z * d / 2)); };
const narmast = (o, x, z) => { const [a, b] = lokalt(o, x, z); return ut(o, klamma(a, -o.storlek[0] / 2, o.storlek[0] / 2), klamma(b, -o.storlek[2] / 2, o.storlek[2] / 2)); };
const avstand = (o, x, z) => { const [a, b] = narmast(o, x, z); return Math.hypot(a - x, b - z); };
// Samma slump varje gång för samma text, så att en ledtråd inte flyttar sig.
const slump = t => { let h = 2166136261; for (const c of t) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h = Math.imul(h ^ h >>> 15, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296; };

// ------------------------------------------------------------ vad som får synas
const djupt = o => o.pos[1] < DJUPT;
// Gör om världen till det som kartan känner till. Det som inte räknas upp här syns inte.
export function lasVarlden(objekt, katalog = {}) {
  const alla = Object.entries(objekt).filter(([, o]) => Array.isArray(o.pos) && Array.isArray(o.storlek) && o.karta !== 'aldrig');
  const hus = alla.filter(([, o]) => o.typ === 'hus' && !djupt(o)), svar = { mark: [], byggnader: [], trad: [], rum: [], trappor: [], platser: new Map(), ledtradar: [] };
  const inne = (id, o) => hus.some(([h, x]) => h !== id && x.storlek[0] * x.storlek[2] > o.storlek[0] * o.storlek[2] && avstand(x, o.pos[0], o.pos[2]) === 0 && o.pos[1] < x.pos[1] + x.storlek[1]);
  for (const [id, o] of alla) {
    const [b, h, d] = o.storlek, ar = o.typ, l = ledtrad(o); if (l && l.till !== id && objekt[l.till]) svar.ledtradar.push({ id, o, ...l });
    const under = ar === 'rum' || (ar === 'hus' && djupt(o)), kat = o.kategori || katalog[o.modell]?.kategori;
    let hemlig = o.karta === 'hemlig' || under;
    if (under) svar.rum.push({ id, o });
    else if (ar === 'nedgang') { hemlig ||= !!o.lucka || !!o.hemlig || djupt(o) || inne(id, o); svar.trappor.push({ id, o, hemlig }); }
    else if (djupt(o)) continue;
    else if (ar === 'yta' || ar === 'vag' || ar === 'flak') { if (inne(id, o)) continue; svar.mark.push({ id, o, hemlig, topp: o.pos[1] + h }); }
    else if (ar === 'trad') { svar.trad.push({ id, o, hemlig }); continue; }
    else if (ar === 'hus' || (ar === 'modell' && (kat === 'Hus' || kat === 'Torget')) || ar === 'block') {
      if (Math.min(b, d) < MINST || h < 2 || o.pos[1] > 2 || inne(id, o)) { if (ar !== 'hus') continue; } else svar.byggnader.push({ id, o, hemlig, rund: o.form === 'Cylinder' || kat === 'Torget' });
    } else if (!o.skylt && o.karta !== 'hemlig') continue;
    const gata = ar === 'vag' || (ar === 'yta' && kategori(o, id) === 'Gator');
    if (gata ? !/trottoar/i.test(o.namn) : o.skylt || o.karta === 'namn' || id === 'torget' || hemlig || svar.trappor.at(-1)?.id === id) svar.platser.set(id, { id, o, hemlig, gata, under });
  }
  // Det som en ledtråd pekar på går alltid att hitta, även om det inte har någon skylt.
  for (const { till } of svar.ledtradar) if (!svar.platser.has(till) && objekt[till].karta !== 'aldrig') { const o = objekt[till]; svar.platser.set(till, { id: till, o, hemlig: false, gata: false, under: djupt(o) }); }
  svar.mark.sort((a, b) => a.topp - b.topp);
  return svar;
}
// Har spelaren hittat platsen, när den står på p?
export function hittad({ o, hemlig, gata, under }, p) {
  if (o.typ === 'nedgang') return iRummet({ ...o, pos: [o.pos[0], o.pos[1] - o.storlek[1], o.pos[2]] }, p) && (!hemlig || p.y < o.pos[1] - 0.6);
  if (under) return iRummet(o, p);
  if (p.y < DJUPT) return false;
  if (o.typ === 'vag') return !!gatudel(o, p.x, p.z);
  if (o.typ === 'flak' && !paYtan(o, p.x, p.z)) return false;
  const nara = gata ? 0 : !hemlig ? NARA : ['hus', 'yta', 'flak'].includes(o.typ) ? 0 : 2;
  return avstand(o, p.x, p.z) <= nara && (!hemlig || Math.abs(p.y - o.pos[1]) < o.storlek[1] + 3);
}
// Var frågetecknet hamnar. Det pekar åt rätt håll, men aldrig precis på platsen.
export function tipsplats(id, o, l, mal) {
  const dx = mal.pos[0] - o.pos[0], dz = mal.pos[2] - o.pos[2], langd = Math.hypot(dx, dz), a = slump(`${id}>${l.till}`), b = slump(`${l.till}<${id}`);
  if (l.sort === 'ungefar') { const v = a * Math.PI * 2, r = 10 + b * 10; return { x: mal.pos[0] + Math.cos(v) * r, z: mal.pos[2] + Math.sin(v) * r, r: 24 }; }
  const v = Math.atan2(dz, dx) + (a - 0.5) * 0.3, r = Math.min(45, langd * 0.6); return { x: o.pos[0] + Math.cos(v) * r, z: o.pos[2] + Math.sin(v) * r, r: 0 };
}

// ------------------------------------------------------------ det utforskade, i webbläsaren
const packa = rutor => { const s = [...rutor].sort((a, b) => a - b), ut = []; for (let i = 0; i < s.length;) { let n = 1; while (s[i + n] === s[i] + n) n++; ut.push(`${s[i].toString(36)}.${n.toString(36)}`); i += n; } return ut.join(' '); };
const packaUpp = t => { const ut = new Set(); for (const d of String(t || '').split(' ')) { const [a, n] = d.split('.').map(x => parseInt(x, 36)); if (a >= 0 && n > 0 && n <= BRED) for (let i = 0; i < n; i++) ut.add(a + i); } return ut; };
class Minnet {
  constructor(nyckel) {
    let d = {}; try { d = JSON.parse(localStorage.getItem(nyckel)) || {}; } catch { /* börjar om */ }
    Object.assign(this, { nyckel, rutor: packaUpp(d.rutor), platser: new Map(Array.isArray(d.platser) ? d.platser : []), tips: new Set(Array.isArray(d.tips) ? d.tips : []), osparat: false });
  }
  spara() {
    if (!this.osparat) return; this.osparat = false;
    try { localStorage.setItem(this.nyckel, JSON.stringify({ rutor: packa(this.rutor), platser: [...this.platser], tips: [...this.tips] })); } catch { /* går bra ändå, till nästa gång sidan laddas */ }
  }
  glom() { this.rutor.clear(); this.platser.clear(); this.tips.clear(); this.osparat = true; this.spara(); }
}

// ------------------------------------------------------------ ritningen
// Objektets egen färg, urblekt mot papperet.
function blek(farg, del) {
  const t = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = /^#[0-9a-f]{6}$/i.test(farg) ? t(farg) : [150, 150, 145], p = t(PAPPER), gra = a[0] * 0.3 + a[1] * 0.59 + a[2] * 0.11;
  return `rgb(${a.map((x, i) => Math.round((x * 0.6 + gra * 0.4) * del + p[i] * (1 - del))).join()})`;
}
// Papperets fläckar och dimmans moln: slumpade prickar i några storlekar som suddas ut när de förstoras.
function moln(b, h, fro, prick) {
  const c = el('canvas', { width: b, height: h }), x = c.getContext('2d'); let n = 0; x.imageSmoothingQuality = 'high';
  for (const k of [3, 6, 13, 31]) {
    const l = el('canvas', { width: k, height: k }), y = l.getContext('2d'), d = y.createImageData(k, k);
    for (let i = 0; i < k * k; i++) d.data.set(prick(slump(`${fro}${k}.${i}.${n++}`)), i * 4);
    y.putImageData(d, 0, 0); x.drawImage(l, 0, 0, b, h);
  }
  return c;
}

export class Vikkarta {
  constructor({ varld, spelare, jag, sagTill, bygg }) {
    Object.assign(this, { varld, spelare, sagTill, lage: '', nasta: 0, sparatid: 0, nr: 0, lager: {} });
    this.minne = new Minnet(jag.gast ? 'vikkarta-gast' : 'vikkarta');
    this.duk = el('canvas'); this.jag = el('div', { className: 'vikjag' }); this.jag.innerHTML = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-10 7 8 0 4-7 8z"/></svg>';
    this.titel = el('b'); this.byt = el('button', { type: 'button', onclick: () => this.visa(this.lage === 'nara' ? 'hela' : 'nara') });
    this.blad = el('div', { className: 'vikblad' }, this.duk, this.jag);
    this.ruta = el('aside', { id: 'vikkarta', hidden: true, ariaLabel: 'Karta över det du har utforskat' }, this.blad,
      el('footer', {}, this.titel, el('span', {}, this.byt, el('button', { type: 'button', textContent: 'Vik ihop', onclick: () => this.visa('') }))));
    document.body.append(this.ruta);
    this.knapp = el('button', { type: 'button', id: 'vikknapp', textContent: 'Karta', onclick: () => this.vaxla() }); document.body.append(this.knapp);   // bara på pekskärm, om pekstyrningen inte har en egen
    addEventListener('pagehide', () => this.minne.spara()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.minne.spara(); });
    addEventListener('resize', () => { if (this.lage) this.rita(); });
    this.iBygget(bygg);
  }

  // ------------------------------------------------------------ öppna och stänga
  // Tangenten N går runt: närmast dig, hela staden, ihopvikt.
  tangent() { this.visa({ '': 'nara', nara: 'hela', hela: '' }[this.lage]); }
  vaxla() { this.visa(this.lage ? '' : 'nara'); }
  visa(lage) {
    this.lage = lage; this.ruta.hidden = !lage; if (!lage) { this.lager = {}; this.duk.width = this.duk.height = 0; return; }   // släpper minnet
    this.byt.textContent = lage === 'nara' ? 'Hela staden' : 'Närmare'; this.ark = null; this.rita(); this.flyttaJag();
  }

  // ------------------------------------------------------------ medan man går
  uppdatera(dt, igang) {
    const s = this.spelare; if (igang && !s.flyger && (this.nasta -= dt) <= 0) { this.nasta = 0.25; this.kann(s.pos); }
    if ((this.sparatid -= dt) <= 0) { this.sparatid = 5; this.minne.spara(); }
    if (!this.lage || s.flyger) return;
    if (this.ritad !== this.nyckel() && performance.now() - this.nr > 250) this.rita();
    this.flyttaJag();
  }
  data() {
    if (this.byggnr !== this.varld.byggnr) { this.byggnr = this.varld.byggnr; this.varlden = lasVarlden(this.varld.objekt, this.varld.modeller.katalog); }
    return this.varlden;
  }
  kann(p) {
    const m = this.minne, v = this.data(), fore = m.rutor.size + m.platser.size + m.tips.size;
    if (p.y > DJUPT) {   // under jord lättar inte dimman på gatan ovanför
      const n = Math.ceil(SIKT / RUTA); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) if (Math.hypot(i, j) * RUTA <= SIKT) m.rutor.add(nr(p.x + i * RUTA, p.z + j * RUTA));
    }
    for (const [id, plats] of v.platser) if (!m.platser.has(id) && hittad(plats, p)) {
      m.platser.set(id, narmast(plats.o, p.x, p.z).map(Math.round));
      if (plats.o.typ === 'hus' && !plats.under) { const [b, , d] = plats.o.storlek; for (let i = -b / 2; i <= b / 2; i += 2) for (let j = -d / 2; j <= d / 2; j += 2) m.rutor.add(nr(...ut(plats.o, i, j))); }   // hela huset, inte bara hörnet man såg
      if (plats.hemlig || v.ledtradar.some(l => l.till === id && m.tips.has(l.id))) this.sagTill(`Du hittade ${plats.o.namn}. Det finns på kartan nu.`, 4500);
    }
    for (const l of v.ledtradar) if (!m.tips.has(l.id) && !m.platser.has(l.till) && avstand(l.o, p.x, p.z) < LASAVST && p.y > l.o.pos[1] - 3 && p.y < l.o.pos[1] + l.o.storlek[1] + 1) {
      m.tips.add(l.id); this.sagTill(this.lage ? 'Du ritade in en ledtråd på kartan.' : `Du ritade in en ledtråd på kartan.${document.body.classList.contains('pek') ? '' : ' Tryck N.'}`, 4500);
    }
    if (m.rutor.size + m.platser.size + m.tips.size !== fore) { this.andrad = (this.andrad ?? 0) + 1; m.osparat = true; }
  }
  sett(x, z) { return this.minne.rutor.has(nr(x, z)); }

  // ------------------------------------------------------------ vyn
  under() { return this.spelare.pos.y < DJUPT; }
  // I den nära vyn ligger bladet stilla och byts när man kommer mot kanten, som på en riktig karta.
  vy() {
    const g = this.varld.data.granser, b = this.blad.clientWidth, h = this.blad.clientHeight, p = this.spelare.pos;
    if (this.lage === 'hela') { const kant = 14, s = Math.min(b / (g.x1 - g.x0 + kant * 2), h / (g.z1 - g.z0 + kant * 2)); return { x: (g.x0 + g.x1) / 2, z: (g.z0 + g.z1) / 2, s, b, h }; }
    const s = Math.min(b, h) / 165, rx = b / s / 2 - 22, rz = h / s / 2 - 22, a = this.ark;
    if (!a || Math.abs(p.x - a[0]) > rx || Math.abs(p.z - a[1]) > rz) this.ark = [p.x, p.z].map(q => Math.round(q / ARK) * ARK);
    return { x: this.ark[0], z: this.ark[1], s, b, h };
  }
  nyckel() { const v = this.vy(); return [this.lage, v.x, v.z, v.b, v.h, this.varld.byggnr, this.andrad, this.under()].join(); }
  flyttaJag() {
    const v = this.nu, p = this.spelare.pos; if (!v) return;
    this.jag.style.transform = `translate(${((p.x - v.x) * v.s + v.b / 2).toFixed(1)}px,${((p.z - v.z) * v.s + v.h / 2).toFixed(1)}px) rotate(${(-this.spelare.vrid).toFixed(3)}rad)`;
  }

  rita() {
    const v = this.nu = this.vy(), under = this.under(); this.ritad = this.nyckel(); this.nr = performance.now(); if (!v.b || !v.h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2), B = Math.round(v.b * dpr), H = Math.round(v.h * dpr), x = this.duk.getContext('2d');
    if (this.duk.width !== B || this.duk.height !== H) { this.duk.width = B; this.duk.height = H; this.lager = {}; }
    const L = this.lager; L.dimma ??= this.dimman(B, H); L.stad ??= el('canvas', { width: B, height: H }); L.mask ??= el('canvas');
    this.stall = c => c.setTransform(v.s * dpr, 0, 0, v.s * dpr, B / 2 - v.x * v.s * dpr, H / 2 - v.z * v.s * dpr);
    const s = L.stad.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.fillStyle = PAPPER; s.fillRect(0, 0, B, H);
    this.stall(s); this.staden(s, v); this.masken(s, v, L.mask);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(L.dimma, 0, 0);
    if (under) x.globalAlpha = 0.3; x.drawImage(L.stad, 0, 0); x.globalAlpha = 1;
    this.stall(x); if (under) this.rummen(x, v);
    this.trappor(x, v); this.tipsen(x, v); this.namnen(x, v, under, dpr);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); this.vecken(x, v);
    this.titel.textContent = under ? 'Under jord' : this.lage === 'nara' ? 'Där du är' : 'Hela staden';
  }

  dimman(B, H) {
    const c = el('canvas', { width: B, height: H }), x = c.getContext('2d'); x.fillStyle = '#aeaa9e'; x.fillRect(0, 0, B, H);
    x.drawImage(moln(256, 256, 'dimma', s => s > 0.5 ? [214, 212, 204, (s - 0.5) * 170] : [104, 103, 98, (0.5 - s) * 110]), 0, 0, B, H); return c;
  }
  // Dimman ligger över hela rutor. Kanten blir mjuk av att den lilla bilden förstoras.
  masken(s, v, m) {
    const x0 = Math.floor((v.x - v.b / v.s / 2) / RUTA) - 1, z0 = Math.floor((v.z - v.h / v.s / 2) / RUTA) - 1, b = Math.ceil(v.b / v.s / RUTA) + 3, h = Math.ceil(v.h / v.s / RUTA) + 3;
    m.width = b; m.height = h; const y = m.getContext('2d'), d = y.createImageData(b, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < b; i++) if (this.minne.rutor.has((z0 + j + BRED / 2) * BRED + x0 + i + BRED / 2)) d.data[(j * b + i) * 4 + 3] = 255;
    y.putImageData(d, 0, 0); s.imageSmoothingEnabled = true; s.imageSmoothingQuality = 'high'; s.globalCompositeOperation = 'destination-in'; s.drawImage(m, x0 * RUTA, z0 * RUTA, b * RUTA, h * RUTA); s.globalCompositeOperation = 'source-over';
  }
  far(d) { return !d.hemlig || this.minne.platser.has(d.id); }
  bana(x, p, sluten = true) { x.beginPath(); p.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); if (sluten) x.closePath(); }
  staden(x, v) {
    const d = this.data(), px = 1 / v.s; x.lineJoin = 'round';
    for (const m of d.mark) {
      if (!this.far(m)) continue; const { o } = m;
      if (o.typ === 'vag') { x.lineCap = 'butt'; const p = mittlinje(o), b = o.bredd ?? 6, t = o.trottoar ?? 0; for (const [bredd, f] of [[b + 2 * t + 2 * px, blek('#55534e', 0.7)], [b + 2 * t, blek(o.trottoarfarg || '#a9a9a9', 0.45)], [b, blek(o.farg, 0.6)]]) { this.bana(x, p, false); x.lineWidth = bredd; x.strokeStyle = f; x.stroke(); } continue; }
      this.bana(x, o.typ === 'flak' ? mittlinje(o) : horn(o)); x.fillStyle = blek(o.farg, 0.5); x.fill(); if (o.storlek[0] * o.storlek[2] < 2e4) { x.lineWidth = 0.6 * px; x.strokeStyle = '#37352f55'; x.stroke(); }
    }
    x.lineWidth = 0.8 * px; x.strokeStyle = '#4c553f99'; x.fillStyle = '#7f866c55';
    for (const t of d.trad) if (this.far(t)) { x.beginPath(); x.arc(t.o.pos[0], t.o.pos[2], Math.max(1.2, t.o.storlek[0] * 0.42), 0, 7); x.fill(); x.stroke(); }
    for (const h of d.byggnader) {   // hus med streckad skugga, som på en gammal stadsplan
      if (!this.far(h)) continue; const p = horn(h.o); if (h.rund) { x.beginPath(); x.ellipse(h.o.pos[0], h.o.pos[2], h.o.storlek[0] / 2, h.o.storlek[2] / 2, -(h.o.rot || 0) * Math.PI / 180, 0, 7); } else this.bana(x, p);
      x.fillStyle = blek(h.o.farg, 0.45); x.fill(); x.save(); x.clip(); x.beginPath(); const r = Math.hypot(h.o.storlek[0], h.o.storlek[2]) / 2, [a, , b] = h.o.pos;
      for (let i = -r * 2; i < r * 2; i += Math.max(2.2, 4 * px)) { x.moveTo(a + i, b - r); x.lineTo(a + i - r, b + r); } x.lineWidth = 0.6 * px; x.strokeStyle = '#37352f66'; x.stroke(); x.restore();
      if (h.rund) { x.beginPath(); x.ellipse(h.o.pos[0], h.o.pos[2], h.o.storlek[0] / 2, h.o.storlek[2] / 2, -(h.o.rot || 0) * Math.PI / 180, 0, 7); } else this.bana(x, p); x.lineWidth = 1.5 * px; x.strokeStyle = BLACK; x.stroke();
    }
  }
  rummen(x, v) {
    for (const { id, o } of this.data().rum) if (this.minne.platser.has(id)) { this.bana(x, horn(o)); x.fillStyle = '#d9d1be'; x.fill(); x.lineWidth = 1.6 / v.s; x.strokeStyle = BLACK; x.stroke(); }
  }
  trappor(x, v) {
    for (const t of this.data().trappor) {
      if (!this.far(t) || (!t.hemlig && !this.sett(t.o.pos[0], t.o.pos[2]))) continue; const [b, , d] = t.o.storlek, k = Math.max(1, 9 / v.s / Math.max(b, d));
      const o = { ...t.o, storlek: [b * k, 1, d * k] }; this.bana(x, horn(o)); x.fillStyle = PAPPER; x.fill(); x.beginPath(); for (let i = 0; i <= 4; i++) { const z = (i / 4 - 0.5) * d * k; x.moveTo(...ut(o, -b * k / 2, z)); x.lineTo(...ut(o, b * k / 2, z)); } x.lineWidth = 1.1 / v.s; x.strokeStyle = BLACK; x.stroke();
    }
  }
  // Ledtrådarna ritas för hand med röd penna, ovanpå dimman.
  tipsen(x, v) {
    const d = this.data(), px = 1 / v.s; x.strokeStyle = x.fillStyle = PENNA; x.lineCap = 'round'; this.rutade = [];
    for (const l of d.ledtradar) {
      if (!this.minne.tips.has(l.id) || this.minne.platser.has(l.till)) continue;
      const t = tipsplats(l.id, l.o, l, this.varld.objekt[l.till]), a = Math.atan2(t.z - l.o.pos[2], t.x - l.o.pos[0]), r = Math.max(t.r * 0.6, 11 * px), L = Math.hypot(t.z - l.o.pos[2], t.x - l.o.pos[0]);
      if (L > r + 6 * px) { x.setLineDash([4 * px, 4 * px]); x.lineWidth = 1.5 * px; x.beginPath(); x.moveTo(l.o.pos[0], l.o.pos[2]); x.lineTo(t.x - Math.cos(a) * r, t.z - Math.sin(a) * r); x.stroke(); x.setLineDash([]); }
      x.lineWidth = 1.8 * px; x.beginPath(); for (let i = 0; i <= 40; i++) { const w = a + i / 40 * 6.9, k = r * (1 + 0.05 * Math.sin(i * 0.7) + i * 0.002); x[i ? 'lineTo' : 'moveTo'](t.x + Math.cos(w) * k, t.z + Math.sin(w) * k * 0.92); } x.stroke();
      x.font = `700 ${17 * px}px "Segoe Print","Bradley Hand",Georgia,cursive`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('?', t.x, t.z + px);
      if (l.text && this.lage === 'nara') this.rutade.push([String(l.text).slice(0, 60), t.x, t.z + r + 9 * px]);
    }
  }
  // Namnen kommer först när man har varit vid platsen, och bara där dimman har lättat. Ryms två inte vinner den viktigaste.
  namnen(x, v, under, dpr) {
    const m = this.minne, upptaget = [], alla = [], S = v.s * dpr; x.setTransform(1, 0, 0, 1, 0, 0); x.textAlign = 'center'; x.textBaseline = 'middle';
    const tillPx = (a, b) => [(a - v.x) * S + v.b * dpr / 2, (b - v.z) * S + v.h * dpr / 2];
    for (const p of this.data().platser.values()) {
      if (!m.platser.has(p.id) || p.under !== under || (p.gata && this.lage !== 'nara')) continue; const { o } = p;
      let var_ = [o.pos[0], o.pos[2]]; if (!under && (p.gata || !this.sett(...var_))) { const sedd = narmast(o, ...m.platser.get(p.id)); var_ = this.sett(...sedd) ? sedd : null; } if (!var_) continue;
      const langs = p.gata && o.typ === 'yta' ? ((o.rot || 0) + (o.storlek[2] > o.storlek[0] ? 90 : 0)) % 180 : 0;
      alla.push({ t: o.namn, var_, gata: p.gata, rot: -(langs > 90 ? langs - 180 : langs) * Math.PI / 180, vikt: p.gata ? 0 : p.hemlig ? 3 : o.typ === 'hus' ? 2 : 1 });
    }
    for (const n of alla.sort((a, b) => b.vikt - a.vikt)) {
      const [a, b] = tillPx(...n.var_), h = (n.gata ? 10.5 : this.lage === 'nara' ? 13 : 11.5) * dpr; x.font = n.gata ? `italic ${h}px Georgia,serif` : `700 ${h}px "Bahnschrift","Arial Narrow",Arial,sans-serif`;
      const w = x.measureText(n.gata ? n.t : n.t.toUpperCase()).width, [bw, bh] = Math.abs(Math.sin(n.rot)) > 0.7 ? [h, w] : [w, h], cx = klamma(a, bw / 2 + 6 * dpr, v.b * dpr - bw / 2 - 6 * dpr); if (Math.abs(cx - a) > 60 * dpr || b < 0 || b > v.h * dpr) continue;
      const plats = [0, 1.25, -1.25].map(k => [cx - bw / 2, b + k * h * !n.gata - bh / 2, cx + bw / 2, b + k * h * !n.gata + bh / 2]).find(r => !upptaget.some(u => r[0] < u[2] + 3 && r[2] > u[0] - 3 && r[1] < u[3] + 1 && r[3] > u[1] - 1)); if (!plats) continue;
      upptaget.push(plats); x.save(); x.translate((plats[0] + plats[2]) / 2, (plats[1] + plats[3]) / 2); x.rotate(n.rot); x.lineWidth = 3 * dpr; x.lineJoin = 'round'; x.strokeStyle = '#d6cfbdcc'; x.fillStyle = BLACK; const t = n.gata ? n.t : n.t.toUpperCase(); x.strokeText(t, 0, 0); x.fillText(t, 0, 0); x.restore();
    }
    x.fillStyle = PENNA; x.font = `${11.5 * dpr}px "Segoe Print","Bradley Hand",Georgia,cursive`; for (const [t, a, b] of this.rutade) { const [q, r] = tillPx(a, b), w = x.measureText(t).width / 2, plats = [t, klamma(q, w + 6 * dpr, v.b * dpr - w - 6 * dpr), r]; x.lineWidth = 3 * dpr; x.strokeStyle = '#d6cfbdcc'; x.strokeText(...plats); x.fillText(...plats); }
  }
  // Vecken, slitaget och kompassen ligger överst och följer papperet, inte staden.
  vecken(x, { b, h }) {
    for (const [lodrat, k] of [[true, 1 / 3], [true, 2 / 3], [false, 0.5]]) {
      const q = Math.round((lodrat ? b : h) * k), g = lodrat ? x.createLinearGradient(q - 14, 0, q + 14, 0) : x.createLinearGradient(0, q - 14, 0, q + 14);
      g.addColorStop(0, '#0000'); g.addColorStop(0.48, '#2b28202e'); g.addColorStop(0.5, '#fffbe866'); g.addColorStop(0.56, '#fffbe81c'); g.addColorStop(1, '#0000'); x.fillStyle = g; lodrat ? x.fillRect(q - 14, 0, 28, h) : x.fillRect(0, q - 14, b, 28);
    }
    for (const kx of [1 / 3, 2 / 3]) { const g = x.createRadialGradient(b * kx, h / 2, 0, b * kx, h / 2, 9); g.addColorStop(0, '#f1ead8b0'); g.addColorStop(1, '#f1ead800'); x.fillStyle = g; x.fillRect(b * kx - 9, h / 2 - 9, 18, 18); }   // nött där vecken möts
    const g = x.createRadialGradient(b / 2, h / 2, Math.min(b, h) * 0.42, b / 2, h / 2, Math.hypot(b, h) / 2); g.addColorStop(0, '#3a302000'); g.addColorStop(1, '#3a302066'); x.fillStyle = g; x.fillRect(0, 0, b, h);
    x.save(); x.translate(b - 24, 34); x.fillStyle = x.strokeStyle = BLACK; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, -12); x.lineTo(5, 9); x.lineTo(0, 5); x.lineTo(-5, 9); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(0, -12); x.lineTo(0, 5); x.lineTo(-5, 9); x.fill(); x.font = '700 11px Georgia,serif'; x.textAlign = 'center'; x.fillText('N', 0, -16); x.restore();
  }

  // ------------------------------------------------------------ i byggläget
  // Avsnittet Kartan i redigeraren, och knappen under Mer som lägger tillbaka dimman.
  iBygget(bygg) {
    const forr = bygg.falt.bind(bygg);
    bygg.falt = (o, id = bygg.id, form = document.getElementById('valt'), bara = null) => { forr(o, id, form, bara); if (o && !bara) this.avsnittet(bygg, o, id, form); };
    let saker = 0; const knapp = el('button', { type: 'button', textContent: 'Lägg tillbaka dimman', title: 'Din egen karta i spelet börjar om från början', onclick: () => {
      if (Date.now() - saker > 4000) { saker = Date.now(); knapp.textContent = 'Säkert? Tryck igen'; setTimeout(() => { knapp.textContent = 'Lägg tillbaka dimman'; }, 4000); return; }
      saker = 0; knapp.textContent = 'Lägg tillbaka dimman'; this.minne.glom(); this.andrad = (this.andrad ?? 0) + 1; this.sagTill('Din karta är tom igen.');
    } });
    (document.getElementById('kartknapp')?.parentElement ?? document.getElementById('panel')).append(knapp);
  }
  avsnittet(bygg, o, id, form) {
    const l = ledtrad(o), satt = bit => bygg.andra(bit, id), rad = (t, e) => el('label', {}, t, e);
    const val = (lista, nu, gor) => { const s = el('select', { onchange: () => gor(s.value) }, ...lista.map(([v, t]) => el('option', { value: v, textContent: t }))); s.value = nu; return s; };
    const mal = Object.entries(this.varld.objekt).filter(([i, x]) => i !== id && (i === l?.till || x.karta === 'hemlig' || ['hus', 'rum', 'nedgang'].includes(x.typ) || (x.skylt && kategori(x, i) !== 'Gator') || i === 'torget')).map(([i, x]) => [i, x.namn]).sort((a, b) => a[1].localeCompare(b[1], 'sv', { numeric: true }));
    const antal = {}; for (const [, n] of mal) antal[n] = (antal[n] || 0) + 1; for (const m of mal) if (antal[m[1]] > 1) m[1] += ` (${m[0]})`;
    const d = el('details', { open: !!bygg.avsnitt.Kartan }, el('summary', { textContent: 'Kartan' }), el('div', {},
      rad('På kartan', val([['', 'Som vanligt'], ['namn', 'Med namn, även utan skylt'], ['hemlig', 'Hemlig tills man hittar den'], ['aldrig', 'Visas aldrig']], o.karta ?? '', v => satt({ karta: v }))),
      rad('Tipsar om', val([['', 'Ingenting'], ...mal], l?.till ?? '', v => satt({ ledtrad: v ? { ...l, till: v } : null }))),
      ...(l ? [rad('Tipset visar', val([['', 'Bara riktningen'], ['ungefar', 'Ungefär var']], l.sort ?? '', v => { const n = { ...l, sort: v }; if (!v) delete n.sort; satt({ ledtrad: n }); })),
        rad('Anteckning', el('input', { value: l.text ?? '', maxLength: 60, placeholder: 'Till exempel: hördes musik', onchange: e => { const n = { ...l, text: e.target.value.trim() }; if (!n.text) delete n.text; satt({ ledtrad: n }); } }))] : []),
      el('p', { className: 'svag', textContent: 'Den som går nära får ett rött frågetecken på kartan (N). Platsens namn syns inte förrän man har hittat den.' })));
    d.dataset.namn = 'Kartan'; d.ontoggle = () => { bygg.avsnitt.Kartan = d.open; };
    const efter = form.querySelector(':scope>details[data-namn="Skylt och kategori"]'); if (efter) efter.after(d); else form.append(d);
  }
}
