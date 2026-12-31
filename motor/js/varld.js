// Världen: bygger om varld.json till 3D-objekt och skickar ändringar till servern.
import * as THREE from 'three';
import { tolka } from './replik.js';
import { vinkel } from './vrede.js';
import { Materialen } from './material.js';
import { byggFigur } from './figur.js';
import { Modeller } from './modell.js';
import { BYGG_HISS } from './hiss.js';
import { BYGG_MARK, TYPER_MARK } from './mark.js';
import { BYGG_UNDER, SKARS, berorda, halen, skar } from './underjord.js';
import { bildspel } from './bildspel.js';

export const TYPER = {
  hus:   { namn: 'Hus', storlek: [12, 5, 10], farg: '#b8b8b8', skylt: true },
  block: { namn: 'Block', storlek: [2, 2, 2], farg: '#b8b8b8' },
  rum:   { namn: 'Rum under jord', storlek: [8, 3.2, 8], farg: '#8f8a80' },
  nedgang: { namn: 'Nedgång', storlek: [2.4, 3.6, 6], farg: '#8f8a80' },
  hiss:  { namn: 'Hiss', storlek: [2, 6, 2], farg: '#9fb4c4' },
  yta:   { namn: 'Mark', storlek: [10, 0.1, 10], farg: '#a9a9a9' },
  ...TYPER_MARK,
  skarm: { namn: 'Skärm', storlek: [6, 5, 0.3], farg: '#3a3a3a' },
  figur: { namn: 'Figur', storlek: [1, 1.8, 1], farg: '#4b6a9b' },
  scen:  { namn: 'Scen', storlek: [6, 0.1, 6], farg: '#ffd23f' },
  lykta: { namn: 'Lykta', storlek: [0.3, 4.8, 0.3], farg: '#33363b' },
  armatur: { namn: 'Lysrör', storlek: [3, 0.8, 0.35], farg: '#2b2d31' },
  trad:  { namn: 'Träd', storlek: [3.5, 6, 3.5], farg: '#5f7d4a' },
  bank:  { namn: 'Bänk', storlek: [2.2, 0.9, 0.7], farg: '#7a5a3c' },
  poster: { namn: 'Poster', storlek: [1, 1, 0.02], farg: '#efece4', katalog: true },   // väljs bland bilderna i chatten, se poster.js
  modell: { namn: 'Blender-objekt', storlek: [1, 1, 1], farg: '#b8b8b8', katalog: true },   // väljs i katalogen, se modell.js
};
export const FORMER = ['Låda', 'Cylinder', 'Klot', 'Kon', 'Bord', 'Stol', 'Trappa'];
export const TANDNING = ['Alltid', 'När det är mörkt', 'Släckt'];
export const TYPSNITT = ['Arial', 'Arial Black', 'Comic Sans MS', 'Courier New', 'Georgia', 'Impact',
  'Segoe Script', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
const SKARP = 120;   // bildpunkter per meter som en bild i ett bildspel behöver
const METER_PER_TEXTUR = 2;
const lika = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kopia = o => o == null ? null : structuredClone(o);

const tre = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
// Ett objekt utan plats eller storlek går inte att visa, och ska inte hindra resten av världen från att starta.
const hela = objekt => Object.fromEntries(Object.entries(objekt).filter(([id, o]) => {
  const ok = tre(o?.pos) && (tre(o.storlek) || (o.storlek == null && o.typ === 'modell')); if (!ok) console.warn(`${id} saknar plats eller storlek och hoppas över`); return ok;
}));

export const ljus = {   // förlagan för lyktornas glas, styrkan sätts av himlen
  lampa: new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffcf7a', emissiveIntensity: 0 }),
};

export async function hamta(url, data) {
  const svar = await fetch(url, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const json = await svar.json();
  if (!svar.ok) throw Object.assign(new Error(json.fel), { fransServern: true, kod: svar.status });
  return json;
}

export class Varld {
  constructor(scen, sagTill) {
    this.rot = new THREE.Group(); scen.add(this.rot);
    this.sagTill = sagTill;
    this.objekt = {}; this.grupper = new Map(); this.hinder = []; this.hal = []; this.skars = null; this.byggnr = 0;
    this.texturer = new Map(); this.material = new Materialen(n => this.textur(n)); this.modeller = new Modeller(this);
    this.historik = []; this.framtid = []; this.ko = []; this.skickar = false;
    this.media = {}; this.dialoger = {}; this.dialogtext = {};
    this.volym = {};   // vreden som spelaren har vridit på, gäller tills sidan laddas om
    this.vidAndring = () => {}; this.vidBygge = () => {};
  }

  async ladda() {
    await this.modeller.ladda().catch(e => console.warn(e));   // utan katalogen visas objekten som röda lådor
    const [v, rev, ex] = await Promise.all([hamta('/api/varld'), hamta('/api/rev'), hamta('/api/exempel')]);
    v.objekt = hela(v.objekt); this.data = v; this.rev = rev; this.media = ex.media; this.dialogtext = ex.dialoger; this.tolkaDialoger();
    this.hal = halen(v.objekt); for (const id in v.objekt) this.satt(id, v.objekt[id], false);
    setInterval(() => this.kollaFilen(), 2000);
  }

  tolkaDialoger() { this.dialoger = Object.fromEntries(Object.entries(this.dialogtext).map(([k, t]) => [k, tolka(t)])); }

  // Någon annan (till exempel Claude) har ändrat filerna: hämta bara det som skiljer.
  async kollaFilen() {
    if (this.ko.length || this.skickar || this.pausad) return;
    try {
      const rev = await hamta('/api/rev');
      for (const [namn, tid] of Object.entries(rev.texturer))
        if (this.rev.texturer[namn] !== tid) this.laddaOmTextur(namn, tid);
      this.rev.texturer = rev.texturer; this.rev.gast = rev.gast; this.rev.vader = rev.vader;
      if (rev.dialoger !== this.rev.dialoger) {
        this.dialogtext = (await hamta('/api/exempel')).dialoger; this.rev.dialoger = rev.dialoger; this.tolkaDialoger(); this.vidAndring();
      }
      if (rev.varld !== this.rev.varld) {
        const ny = hela((await hamta('/api/varld')).objekt);
        if (this.ko.length || this.skickar || this.pausad) return;
        this.rev.varld = rev.varld;
        let antal = 0;
        for (const id of new Set([...Object.keys(ny), ...Object.keys(this.objekt)]))
          if (!lika(ny[id], this.objekt[id])) { this.satt(id, ny[id] ?? null); antal++; }
        if (antal) { this.sagTill(`${antal} objekt uppdaterades från varld.json`); this.vidAndring(); }
      }
      if (this.fel) { this.fel = false; this.sagTill('Kontakt med servern igen'); }
    } catch (e) {
      if (!this.fel) this.sagTill(e.fransServern ? (this.gast ? e.message : `varld.json går inte att läsa: ${e.message}`) : 'Ingen kontakt med servern', 6000);
      this.fel = true;
    }
  }

  // andringar: [{id, efter}], där efter = null tar bort objektet
  andra(andringar, minns = true) {   // högst 200 steg går att ångra
    const steg = andringar.map(({ id, efter }) => ({ id, fore: kopia(this.objekt[id]), efter: kopia(efter) }))
      .filter(a => !lika(a.fore, a.efter));
    if (!steg.length) return;
    for (const a of steg) this.satt(a.id, a.efter);
    if (minns) { this.historik.push(steg); this.framtid = []; if (this.historik.length > 200) this.historik.shift(); }
    this.ko.push(...steg);
    this.vidAndring();
    this.skicka();
  }

  // hall -1 ångrar och 1 gör om. Ger tillbaka id på objektet som ändrades.
  angra(hall = -1) {
    const [fran, till] = hall < 0 ? [this.historik, this.framtid] : [this.framtid, this.historik], [nu, ny] = hall < 0 ? ['efter', 'fore'] : ['fore', 'efter'];
    const steg = fran.pop();
    if (!steg) return this.sagTill(hall < 0 ? 'Inget att ångra' : 'Inget att göra om');
    if (steg.some(a => !lika(this.objekt[a.id] ?? null, a[nu]))) return this.sagTill('Objektet har ändrats på annat håll sedan dess, så det steget hoppades över.', 5000);
    till.push(steg); this.andra(steg.map(a => ({ id: a.id, efter: a[ny] })), false);
    return steg[0].id;
  }

  async skicka() {
    if (this.skickar) return;
    this.skickar = true;
    while (this.ko.length) {
      const bit = this.ko.slice();
      try {
        const { konflikter, privata = [] } = await hamta('/api/andra', { andringar: bit });
        this.ko.splice(0, bit.length);
        for (const { id } of privata) this.blevPrivat(id);
        for (const k of konflikter) this.satt(k.id, k.nu);
        if (konflikter.length) {
          this.historik = []; this.framtid = [];
          this.sagTill('Objektet hade ändrats i filen samtidigt. Filens version visas nu.', 6000);
          this.vidAndring();
        }
      } catch (e) {
        if (e.kod >= 400 && e.kod < 500) { this.nekad(e.message); break; }   // servern säger nej, så det hjälper inte att försöka igen
        this.sagTill(`Inte sparat än: ${e.message}. Försöker igen.`, 3500);
        await new Promise(r => setTimeout(r, 3000));
      }
    }
    this.skickar = false;
  }

  // Tar tillbaka det som servern inte tog emot. Annars skulle världen sluta uppdateras medan det ligger kvar i kön.
  nekad(varfor) {
    for (const a of this.ko.splice(0).reverse()) this.satt(a.id, a.fore);
    this.historik = []; this.framtid = []; this.rev.varld = null;   // nästa koll jämför allt med filen
    this.sagTill(`Ändringen sparades inte: ${varfor}`, 6000); this.vidAndring();
  }

  // Servern har sparat objektet i den privata filen. Märk det även i historiken, så att Ctrl+Z fortsätter att stämma.
  blevPrivat(id) {
    if (this.objekt[id]) this.objekt[id].privat = true;
    for (const a of [...this.historik, ...this.framtid, this.ko].flat()) if (a.id === id) for (const o of [a.fore, a.efter]) if (o) o.privat = true;
    this.vidBygge(id);
  }

  // ---------------------------------------------------------------- texturer
  textur(namn) {
    if (!this.texturer.has(namn)) {
      const t = new THREE.Texture();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.SRGBColorSpace;
      t.magFilter = THREE.NearestFilter; t.anisotropy = 8;
      this.texturer.set(namn, t);
      this.laddaOmTextur(namn, this.rev?.texturer[namn] ?? 0);
    }
    return this.texturer.get(namn);
  }
  laddaOmTextur(namn, version) {
    const t = this.texturer.get(namn);
    if (!t) return;
    const bild = new Image();
    bild.onload = () => { t.dispose(); t.image = bild; t.needsUpdate = true; };
    bild.src = `/texturer/${encodeURIComponent(namn)}.png?v=${version}`;
  }
  // En egen textur med en bild ur chatten. Bildfilen hämtas bara en gång.
  posterbild(fil, vidLaddad = () => {}) {
    this.postrar ??= new Map(); let bild = this.postrar.get(fil);
    if (!bild) { bild = new Image(); bild.src = `/media/chatt/${encodeURIComponent(fil)}`; this.postrar.set(fil, bild); }
    const t = new THREE.Texture(bild); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const klar = () => { t.needsUpdate = true; vidLaddad(bild); };
    if (bild.complete && bild.naturalWidth) queueMicrotask(klar); else bild.addEventListener('load', klar, { once: true });
    return t;
  }
  mat(farg, textur) { return this.material.hamta(farg, textur); }
  matAv(o) { return this.material.hamta(o.farg || '#b8b8b8', o.textur, o); }   // med objektets egna egenskaper

  // ----------------------------------------------------------------- objekt
  satt(id, o, hal = true) {
    this.byggnr++;
    const gammal = this.grupper.get(id);
    if (gammal) {
      gammal.traverse(x => {
        x.geometry?.dispose();
        if (x.userData.egen) { x.material.map?.dispose(); x.material.dispose(); }
        if (x.userData.video) { x.userData.video.pause(); x.userData.video.removeAttribute('src'); x.userData.video.load(); }
      });
      this.rot.remove(gammal); this.grupper.delete(id);
      this.hinder = this.hinder.filter(h => h.id !== id);
    }
    if (!o) { delete this.objekt[id]; if (hal) this.nyaHal(id); return; }
    if (this.objekt[id]?.volym !== o.volym) delete this.volym[id];
    this.objekt[id] = kopia(o); if (hal) this.nyaHal(id);
    const g = new THREE.Group();
    g.userData.id = id;
    g.position.fromArray(o.pos); g.rotation.y = THREE.MathUtils.degToRad(o.rot || 0);
    this.skars = this.hal.length && SKARS.has(o.typ) ? { o, id } : null;
    try { (BYGG[o.typ] || BYGG.block).call(this, g, o, id); if (o.skylt) this.skylt(g, o); }
    catch (e) { console.warn(`${id} gick inte att bygga`, e); this.sagTill(`${o.namn} gick inte att bygga`); }   // ett trasigt objekt ska inte stoppa resten
    this.skars = null;
    this.rot.add(g); this.grupper.set(id, g);
    this.stallVrede(id, this.volym[id] ?? o.volym ?? 7);
    g.updateMatrixWorld(true);
  }

  // Räknar om hålen till rum under jord och bygger om den mark och de väggar som har fått eller blivit av med ett.
  nyaHal(id) {
    const fore = this.hal; this.hal = halen(this.objekt);
    for (const x of berorda(this.objekt, fore, this.hal)) if (x !== id && this.grupper.has(x)) this.satt(x, this.objekt[x], false);
  }

  // Bygger om objektet med ändrade värden utan att spara. Används medan man drar i ett reglage.
  prova(id, bit) {
    const o = this.objekt[id]; if (!o || o.typ === 'skarm') return;
    this.satt(id, { ...o, ...bit }); this.objekt[id] = o;
  }

  // En figur som inte hör till världsfilen och som man inte krockar med.
  losFigur(o) {
    const g = new THREE.Group(); BYGG.figur.call(this, g, o, 'los');
    this.hinder = this.hinder.filter(h => h.id !== 'los'); return g;
  }

  // En låda med botten i y. Är den fast går den inte att gå igenom.
  // uv flyttar texturen, så att mönstret går ihop när en vägg är delad i flera bitar.
  lada(g, id, material, [b, h, d], [x, y, z], fast = true, uv0 = null) {
    let m;
    for (const [[bb, bh, bd], [bx, by, bz]] of this.skars ? skar(this.skars.o, id, this.hal, [b, h, d], [x, y, z]) : [[[b, h, d], [x, y, z]]]) {
      const geo = new THREE.BoxGeometry(bb, bh, bd), uv = geo.attributes.uv, p = geo.attributes.position;
      for (let i = 0; i < 24; i++) {
        // Hörnets avstånd från hela lådans kant, så att mönstret går ihop även när lådan har ett hål.
        const px = p.getX(i) + bx - x + b / 2, py = p.getY(i) + by - y + bh / 2, pz = p.getZ(i) + bz - z + d / 2, bak = i >> 2 === 5;
        const [u, v] = [[d - pz, py], [pz, py], [px, d - pz], [px, pz], [px, py], [b - px, py]][i >> 2];
        uv.setXY(i, (u + (uv0 ? (bak ? uv0[2] - uv0[0] - b : uv0[0]) : 0)) / METER_PER_TEXTUR, (v + (uv0 ? uv0[1] : 0)) / METER_PER_TEXTUR);
      }
      m = new THREE.Mesh(geo, material);
      m.position.set(bx, by + bh / 2, bz); m.castShadow = h > 0.2; m.receiveShadow = true;
      g.add(m);
    }
    if (fast) this.hindra(g, id, [b, h, d], [x, y, z]);
    return m;
  }
  hindra(g, id, matt, plats) {   // det man krockar med
    const r = g.rotation.y;
    for (const [[b, h, d], [x, y, z]] of this.skars ? skar(this.skars.o, id, this.hal, matt, plats) : [[matt, plats]])
    this.hinder.push({ id, x, z, hx: b / 2, hz: d / 2, y0: g.position.y + y, y1: g.position.y + y + h,
      gx: g.position.x, gz: g.position.z, cos: Math.cos(r), sin: Math.sin(r), r2: (Math.hypot(b, d) / 2 + Math.hypot(x, z) + 1) ** 2 });
  }
  rund(g, id, material, form, [b, h, d]) {
    const geo = form === 'Klot' ? new THREE.SphereGeometry(0.5, 32, 20) : new THREE.CylinderGeometry(form === 'Kon' ? 0 : 0.5, 0.5, 1, 40), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(Math.PI * (b + d) / 2 / METER_PER_TEXTUR)), uv.getY(i) * h / METER_PER_TEXTUR);
    const m = new THREE.Mesh(geo, material); m.scale.set(b, h, d); m.position.y = h / 2; m.castShadow = m.receiveShadow = true; g.add(m);
    this.hindra(g, id, form === 'Cylinder' ? [b * 0.9, h, d * 0.9] : [b * 0.7, h, d * 0.7], [0, 0, 0]);
  }
  // En bit vägg med ett riktigt hål för fönstret, så att man ser in när glaset är genomskinligt.
  vaggMedFonster(g, id, m, bredd, h, t, x, z, glas) {
    const fb = Math.min(3, bredd * 0.55), fh = Math.min(1.5, h * 0.3), y0 = Math.min(1.7, h * 0.4) - fh / 2, kant = (bredd - fb) / 2, v = x - bredd / 2;
    const bit = (b, hh, dx, y) => this.lada(g, id, m, [b, hh, t], [v + dx + b / 2, y, z], false, [dx, y, bredd]);
    bit(bredd, y0, 0, 0); bit(bredd, h - y0 - fh, 0, y0 + fh); bit(kant, fh, 0, y0); bit(kant, fh, kant + fb, y0);
    this.hindra(g, id, [bredd, h, t], [x, 0, z]);
    const f = new THREE.Mesh(new THREE.BoxGeometry(fb, fh, glas.transparent ? 0.05 : t + 0.06), glas); f.position.set(x, y0 + fh / 2, z); g.add(f);
  }

  // Ett runt vrede på en liten stolpe vid skärmens högra sida.
  vrede(g, o, id) {
    const x = o.storlek[0] / 2 + 0.7, z = o.storlek[2] / 2 + 0.3, c = document.createElement('canvas'), p = c.getContext('2d');
    this.lada(g, id, this.mat('#3a3a3a'), [0.9, 1.75, 0.25], [x, 0, z]);
    c.width = c.height = 256; p.fillStyle = '#26282c'; p.fillRect(0, 0, 256, 256);
    p.fillStyle = '#fff'; p.font = '26px Arial'; p.textAlign = 'center'; p.textBaseline = 'middle';
    for (let i = 0; i <= 10; i++) { const v = vinkel(i) * Math.PI / 180; p.fillText(i, 128 + Math.sin(v) * 104, 128 - Math.cos(v) * 104); }
    p.fillText('Volym', 128, 236);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const yta = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), new THREE.MeshBasicMaterial({ map: t }));
    yta.position.set(x, 1.28, z + 0.13); yta.userData.egen = true; yta.name = 'vredesyta'; g.add(yta);
    const v = new THREE.Group(); v.name = 'vrede'; v.position.set(x, 1.28, z + 0.13); g.add(v);
    const knopp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.12, 32), this.mat('#d8d4c8')); knopp.rotation.x = Math.PI / 2; knopp.position.z = 0.06;
    const visare = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.17, 0.02), this.mat('#c0392b')); visare.position.set(0, 0.11, 0.13);
    v.add(knopp, visare);
  }
  stallVrede(id, styrka) { const v = this.grupper.get(id)?.getObjectByName('vrede'); if (v) v.rotation.z = -THREE.MathUtils.degToRad(vinkel(styrka)); }

  skylt(g, o) {
    const [b, h, d] = o.storlek, fri = o.typ === 'yta' || o.typ === 'flak';
    const c = document.createElement('canvas'), x = c.getContext('2d');
    const font = `64px "${o.typsnitt || 'Arial'}"`;
    x.font = font;
    c.width = Math.ceil(x.measureText(o.namn).width) + 60; c.height = 104;
    x.fillStyle = o.skyltbakgrund || '#26282c'; x.fillRect(0, 0, c.width, c.height);
    x.font = font; x.fillStyle = o.skyltfarg || '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(o.namn, c.width / 2, 56);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    let hojd = fri ? 1 : Math.min(1.5, Math.max(0.7, h * 0.24)), bredd = hojd * c.width / c.height;
    const max = fri ? 8 : b * 0.9;
    if (bredd > max) { hojd *= max / bredd; bredd = max; }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(bredd, hojd),
      new THREE.MeshLambertMaterial({ map: t, side: fri ? THREE.DoubleSide : THREE.FrontSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.35 }));
    m.userData.egen = true;
    if (fri) {
      const z = d / 2 - 1;
      m.position.set(0, h + 2, z + 0.07);
      this.lada(g, o.id, this.mat('#4a4a4a'), [0.12, 2.4, 0.12], [0, h, z], false);
    } else m.position.set(0, Math.min(h - hojd / 2 - 0.15, Math.min(2.6, h * 0.8) + 0.35 + hojd / 2), d / 2 + 0.06);
    g.add(m);
  }
}

const BYGG = {
  ...BYGG_UNDER, ...BYGG_HISS, ...BYGG_MARK,
  block(g, o, id) {
    const [b, h, d] = o.storlek, m = this.matAv(o), f = o.form || 'Låda';
    if (['Cylinder', 'Klot', 'Kon'].includes(f)) this.rund(g, id, m, f, o.storlek);
    else if (f === 'Bord' || f === 'Stol') {
      const sits = f === 'Bord' ? h : h * 0.5, skiva = Math.min(0.08, h * 0.15), ben = Math.min(0.1, b * 0.12, d * 0.12);
      this.lada(g, id, m, [b, skiva, d], [0, sits - skiva, 0]);
      for (const x of [-1, 1]) for (const z of [-1, 1]) this.lada(g, id, m, [ben, sits - skiva, ben], [x * (b - ben) / 2, 0, z * (d - ben) / 2]);
      if (f === 'Stol') this.lada(g, id, m, [b, h * 0.5, ben], [0, sits, -(d - ben) / 2]);
    } else if (f === 'Trappa') {
      const n = Math.max(1, Math.ceil(h / 0.25));
      for (let i = 0; i < n; i++) this.lada(g, id, m, [b, h * (i + 1) / n, d / n], [0, 0, d / 2 - d / n * (i + 0.5)]);
    } else this.lada(g, id, m, o.storlek, [0, 0, 0]);
    if (o.duk) { const ner = Math.min(0.3, h * 0.35); this.lada(g, id, this.mat(o.duk, o.duktextur), [b + 0.05, ner + 0.012, d + 0.05], [0, h - ner, 0], false); }
  },
  yta(g, o, id) { this.lada(g, id, this.matAv(o), o.storlek, [0, 0, 0]); },
  hus(g, o, id) {
    const [b, h, d] = o.storlek, t = 0.3, ute = this.matAv(o), glas = this.material.glasruta(o.fonster), golv = this.mat('#8d877c'), tak = this.mat('#5c5a58');
    const db = o.utandorr ? 0 : Math.min(2.4, b * 0.5), dh = Math.min(2.6, h * 0.8), sida = (b - db) / 2;
    // Utan egen insida ser väggarna likadana ut på båda sidor. Sidorna i en låda: höger, vänster, upp, ner, fram, bak.
    const inne = o.insida?.farg || o.insida?.textur ? this.mat(o.insida.farg || '#ffffff', o.insida.textur) : null;
    const vagg = sida => inne ? [0, 1, 2, 3, 4, 5].map(i => i === sida ? inne : ute) : ute, m = vagg(5);
    this.lada(g, id, golv, [b, 0.1, d], [0, 0, 0]);
    this.lada(g, id, vagg(4), [b, h, t], [0, 0, -d / 2 + t / 2]);
    for (const s of [-1, 1]) {
      this.lada(g, id, vagg(s < 0 ? 0 : 1), [t, h, d - 2 * t], [s * (b - t) / 2, 0, 0]);
      if (sida > 2.2) this.vaggMedFonster(g, id, m, sida, h, t, s * (db + sida) / 2, d / 2 - t / 2, glas);
      else this.lada(g, id, m, [sida, h, t], [s * (db + sida) / 2, 0, d / 2 - t / 2]);
    }
    if (db) this.lada(g, id, m, [db, h - dh, t], [0, dh, d / 2 - t / 2]);
    this.lada(g, id, tak, [b + 0.4, 0.25, d + 0.4], [0, h, 0]);
    if (o.insida?.list) {
      const l = this.mat(o.insida.list), lh = 0.14, lt = 0.03, z = d / 2 - t - lt / 2, x = b / 2 - t - lt / 2;
      this.lada(g, id, l, [b - 2 * t, lh, lt], [0, 0.1, -z], false);
      for (const s of [-1, 1]) {
        this.lada(g, id, l, [lt, lh, d - 2 * t], [s * x, 0.1, 0], false);
        this.lada(g, id, l, [sida - t, lh, lt], [s * (db + sida - t) / 2, 0.1, z], false);
      }
    }
  },
  lykta(g, o, id) {
    const [b, h] = o.storlek;
    this.lada(g, id, this.matAv(o), [b * 0.5, h, b * 0.5], [0, 0, 0]);
    this.lada(g, id, this.matAv(o), [b * 0.4, 0.1, 1.3], [0, h - 0.1, 0.6], false);
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.6), ljus.lampa);
    k.material = ljus.lampa.clone(); k.userData.egen = true;   // egen, så att varje lykta kan flimra för sig
    k.position.set(0, h - 0.2, 1.1); k.name = 'lampa'; g.add(k); g.userData.lampa = k;
  },
  trad(g, o, id) {
    const [b, h, d] = o.storlek;
    this.lada(g, id, this.mat('#6b5440'), [b * 0.12, h * 0.4, b * 0.12], [0, 0, 0]);
    this.lada(g, id, this.matAv(o), [b, h * 0.45, d], [0, h * 0.3, 0], false);
    this.lada(g, id, this.matAv(o), [b * 0.6, h * 0.25, d * 0.6], [0, h * 0.75, 0], false);
  },
  bank(g, o, id) {
    const [b, h, d] = o.storlek, m = this.matAv(o);
    this.lada(g, id, m, [b, h * 0.5, d], [0, 0, 0]);
    this.lada(g, id, m, [b, h * 0.5, d * 0.15], [0, h * 0.5, -d * 0.42]);
  },
  skarm(g, o, id) {
    const [b, h, d] = o.storlek, ben = Math.min(1.2, h * 0.25), hojd = h - ben, m = this.mat(o.farg);
    for (const s of [-1, 1]) this.lada(g, id, m, [0.2, ben, 0.2], [s * b * 0.35, 0, 0]);
    this.lada(g, id, m, [b, hojd, d], [0, ben, 0]);
    const material = new THREE.MeshBasicMaterial({ color: '#8d99a6' });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(b * 0.95, hojd * 0.93), material);
    p.position.set(0, ben + hojd / 2, d / 2 + 0.03); p.userData.egen = true; g.add(p);
    const sort = this.media[o.media], url = `/media/${encodeURIComponent(o.media)}`;
    const visa = (t, bredd, hojdPx) => {
      t.colorSpace = THREE.SRGBColorSpace; material.map = t; material.color.set('#ffffff'); material.needsUpdate = true;
      const f = (bredd / hojdPx) / ((b * 0.95) / (hojd * 0.93));   // behåll bildens proportioner
      // I ett bildspel visas en liten bild mindre, så att den inte blir suddig.
      const matt = o.bildspel ? Math.min(1, Math.max(bredd / (b * 0.95), hojdPx / (hojd * 0.93)) / SKARP) : 1; p.scale.set(Math.min(1, f) * matt, Math.min(1, 1 / f) * matt, 1);
    };
    if (o.bildspel) return bildspel(g, o, visa);
    if (sort === 'image') new THREE.TextureLoader().load(url, t => visa(t, t.image.width, t.image.height));
    if (sort === 'video') {
      const v = document.createElement('video');
      Object.assign(v, { src: url, loop: true, preload: 'auto', playsInline: true });
      v.addEventListener('loadeddata', () => { const t = new THREE.VideoTexture(v); t.needsUpdate = true; visa(t, v.videoWidth, v.videoHeight); }, { once: true });
      p.userData.video = v;
      this.vrede(g, o, id);
    }
  },
  // En bild ur chatten på en vägg. Den visas hel och i sina egna proportioner, hur objektet än dras ut.
  poster(g, o, id) {
    const [b, h, d] = o.storlek, t = this.posterbild(o.bild, bild => {
      const f = bild.naturalWidth / bild.naturalHeight / (b / h); for (const m of [bak, fram]) m.scale.set(Math.min(1, f), Math.min(1, 1 / f), 1);
    });
    const bak = this.lada(g, id, this.mat(o.farg), [b, h, d], [0, 0, 0], false), fram = new THREE.Mesh(new THREE.PlaneGeometry(b, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }));
    fram.position.set(0, h / 2, d / 2 + 0.002); fram.receiveShadow = true; fram.userData.egen = true; g.add(fram);
  },
  figur(g, o, id) { byggFigur(this, g, o, id); },
  modell(g, o, id) { this.modeller.bygg(g, o, id); },
  // Pendlad armatur. Höjden räknas från rörens underkant till taket, resten är vajer.
  armatur(g, o, id) {
    const [b, h, d] = o.storlek, m = this.matAv(o), rad = d * 0.13;
    this.lada(g, id, m, [b, 0.06, d], [0, 0.09, 0], false);
    for (const s of [-1, 1]) {
      if (h > 0.2) this.lada(g, id, m, [0.015, h - 0.15, 0.015], [s * b * 0.42, 0.15, 0], false);
      this.lada(g, id, m, [0.05, 0.09, d * 0.9], [s * (b / 2 - 0.025), 0, 0], false);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, b - 0.1, 14), new THREE.MeshStandardMaterial({ color: '#fdfaf2', emissive: o.ljusfarg || '#fff1d6', emissiveIntensity: 0 }));
      r.rotation.z = Math.PI / 2; r.position.set(0, 0.045, s * d * 0.24); r.userData.egen = true; r.name = 'ror'; g.add(r);
    }
    if (h > 0.2) this.lada(g, id, m, [b * 0.9, 0.03, 0.08], [0, h - 0.03, 0], false);
    g.userData.ror = g.children.filter(x => x.name === 'ror');
  },
  scen(g, o) {   // syns bara i byggläget
    const r = Math.max(...o.storlek.slice(0, 1), o.storlek[2]) / 2;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: o.farg }));
    m.rotation.x = Math.PI / 2; m.position.y = 0.1; m.userData.egen = true; m.name = 'byggmarke'; g.add(m);
    const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), m.material); k.position.y = 2.6; k.name = 'byggmarke'; g.add(k);
  },
};
