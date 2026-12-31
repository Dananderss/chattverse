// Världen: bygger om varld.json till 3D-objekt och skickar ändringar till servern.
import * as THREE from 'three';
import { tolka } from './replik.js';
import { vinkel } from './vrede.js';

export const TYPER = {
  hus:   { namn: 'Hus', storlek: [12, 5, 10], farg: '#b8b8b8', skylt: true },
  block: { namn: 'Block', storlek: [2, 2, 2], farg: '#b8b8b8' },
  yta:   { namn: 'Mark', storlek: [10, 0.1, 10], farg: '#a9a9a9' },
  skarm: { namn: 'Skärm', storlek: [6, 5, 0.3], farg: '#3a3a3a' },
  figur: { namn: 'Figur', storlek: [1, 1.8, 1], farg: '#4b6a9b' },
  scen:  { namn: 'Scen', storlek: [6, 0.1, 6], farg: '#ffd23f' },
  lykta: { namn: 'Lykta', storlek: [0.3, 4.8, 0.3], farg: '#33363b' },
  trad:  { namn: 'Träd', storlek: [3.5, 6, 3.5], farg: '#5f7d4a' },
  bank:  { namn: 'Bänk', storlek: [2.2, 0.9, 0.7], farg: '#7a5a3c' },
};
export const TYPSNITT = ['Arial', 'Arial Black', 'Comic Sans MS', 'Courier New', 'Georgia', 'Impact',
  'Segoe Script', 'Times New Roman', 'Trebuchet MS', 'Verdana'];
const METER_PER_TEXTUR = 2;
const lika = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const kopia = o => o == null ? null : structuredClone(o);

export const ljus = {   // delas av alla lyktor och fönster, styrs av himlen
  lampa: new THREE.MeshStandardMaterial({ color: '#fff3d0', emissive: '#ffcf7a', emissiveIntensity: 0 }),
  fonster: new THREE.MeshStandardMaterial({ color: '#5a6c7c', emissive: '#ffc873', emissiveIntensity: 0, roughness: 0.3 }),
};

export async function hamta(url, data) {
  const svar = await fetch(url, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  const json = await svar.json();
  if (!svar.ok) throw Object.assign(new Error(json.fel), { fransServern: true });
  return json;
}

export class Varld {
  constructor(scen, sagTill) {
    this.rot = new THREE.Group(); scen.add(this.rot);
    this.sagTill = sagTill;
    this.objekt = {}; this.grupper = new Map(); this.hinder = [];
    this.texturer = new Map(); this.material = new Map();
    this.historik = []; this.framtid = []; this.ko = []; this.skickar = false;
    this.media = {}; this.dialoger = {}; this.dialogtext = {};
    this.volym = {};   // vreden som spelaren har vridit på, gäller tills sidan laddas om
    this.vidAndring = () => {};
  }

  async ladda() {
    const [v, rev, ex] = await Promise.all([hamta('/api/varld'), hamta('/api/rev'), hamta('/api/exempel')]);
    this.data = v; this.rev = rev; this.media = ex.media; this.dialogtext = ex.dialoger; this.tolkaDialoger();
    for (const id in v.objekt) this.satt(id, v.objekt[id]);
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
      this.rev.texturer = rev.texturer;
      if (rev.dialoger !== this.rev.dialoger) {
        this.dialogtext = (await hamta('/api/exempel')).dialoger; this.rev.dialoger = rev.dialoger; this.tolkaDialoger(); this.vidAndring();
      }
      if (rev.varld !== this.rev.varld) {
        const ny = (await hamta('/api/varld')).objekt;
        if (this.ko.length || this.skickar || this.pausad) return;
        this.rev.varld = rev.varld;
        let antal = 0;
        for (const id of new Set([...Object.keys(ny), ...Object.keys(this.objekt)]))
          if (!lika(ny[id], this.objekt[id])) { this.satt(id, ny[id] ?? null); antal++; }
        if (antal) { this.sagTill(`${antal} objekt uppdaterades från varld.json`); this.vidAndring(); }
      }
      if (this.fel) { this.fel = false; this.sagTill('Kontakt med servern igen'); }
    } catch (e) {
      if (!this.fel) this.sagTill(e.fransServern ? `varld.json går inte att läsa: ${e.message}` : 'Ingen kontakt med servern', 6000);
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
        const { konflikter } = await hamta('/api/andra', { andringar: bit });
        this.ko.splice(0, bit.length);
        for (const k of konflikter) this.satt(k.id, k.nu);
        if (konflikter.length) {
          this.historik = []; this.framtid = [];
          this.sagTill('Objektet hade ändrats i filen samtidigt. Filens version visas nu.', 6000);
          this.vidAndring();
        }
      } catch (e) {
        this.sagTill(`Inte sparat än: ${e.message}. Försöker igen.`, 3500);
        await new Promise(r => setTimeout(r, 3000));
      }
    }
    this.skickar = false;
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
  mat(farg, textur) {
    const nyckel = `${farg}|${textur || ''}`;
    if (!this.material.has(nyckel)) this.material.set(nyckel, new THREE.MeshLambertMaterial({
      color: farg, map: textur ? this.textur(textur) : null }));
    return this.material.get(nyckel);
  }

  // ----------------------------------------------------------------- objekt
  satt(id, o) {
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
    if (!o) { delete this.objekt[id]; return; }
    if (this.objekt[id]?.volym !== o.volym) delete this.volym[id];
    this.objekt[id] = kopia(o);
    const g = new THREE.Group();
    g.userData.id = id;
    g.position.fromArray(o.pos); g.rotation.y = THREE.MathUtils.degToRad(o.rot || 0);
    (BYGG[o.typ] || BYGG.block).call(this, g, o, id);
    if (o.skylt) this.skylt(g, o);
    this.rot.add(g); this.grupper.set(id, g);
    this.stallVrede(id, this.volym[id] ?? o.volym ?? 7);
    g.updateMatrixWorld(true);
  }

  // En figur som inte hör till världsfilen och som man inte krockar med.
  losFigur(o) {
    const g = new THREE.Group(); BYGG.figur.call(this, g, o, 'los');
    this.hinder = this.hinder.filter(h => h.id !== 'los'); return g;
  }

  // En låda med botten i y. Är den fast går den inte att gå igenom.
  lada(g, id, material, [b, h, d], [x, y, z], fast = true) {
    const geo = new THREE.BoxGeometry(b, h, d), uv = geo.attributes.uv;
    const matt = [[d, h], [d, h], [b, d], [b, d], [b, h], [b, h]];
    for (let i = 0; i < 24; i++) {
      const [u, v] = matt[i >> 2];
      uv.setXY(i, uv.getX(i) * u / METER_PER_TEXTUR, uv.getY(i) * v / METER_PER_TEXTUR);
    }
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y + h / 2, z); m.castShadow = h > 0.2; m.receiveShadow = true;
    g.add(m);
    if (fast) {
      const r = g.rotation.y;
      this.hinder.push({ id, x, z, hx: b / 2, hz: d / 2, y0: g.position.y + y, y1: g.position.y + y + h,
        gx: g.position.x, gz: g.position.z, cos: Math.cos(r), sin: Math.sin(r), r2: (Math.hypot(b, d) / 2 + Math.hypot(x, z) + 1) ** 2 });
    }
    return m;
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
    const [b, h, d] = o.storlek, fri = o.typ === 'yta';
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
  block(g, o, id) { this.lada(g, id, this.mat(o.farg, o.textur), o.storlek, [0, 0, 0]); },
  yta(g, o, id) { this.lada(g, id, this.mat(o.farg, o.textur), o.storlek, [0, 0, 0]); },
  hus(g, o, id) {
    const [b, h, d] = o.storlek, t = 0.3, m = this.mat(o.farg, o.textur), golv = this.mat('#8d877c'), tak = this.mat('#5c5a58');
    const db = Math.min(2.4, b * 0.5), dh = Math.min(2.6, h * 0.8), sida = (b - db) / 2;
    this.lada(g, id, golv, [b, 0.1, d], [0, 0, 0]);
    this.lada(g, id, m, [b, h, t], [0, 0, -d / 2 + t / 2]);
    for (const s of [-1, 1]) {
      this.lada(g, id, m, [t, h, d - 2 * t], [s * (b - t) / 2, 0, 0]);
      this.lada(g, id, m, [sida, h, t], [s * (db + sida) / 2, 0, d / 2 - t / 2]);
      if (sida > 2.2) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(Math.min(3, sida * 0.55), Math.min(1.5, h * 0.3), t + 0.06), ljus.fonster);
        f.position.set(s * (db + sida) / 2, Math.min(1.7, h * 0.4), d / 2 - t / 2);
        g.add(f);
      }
    }
    this.lada(g, id, m, [db, h - dh, t], [0, dh, d / 2 - t / 2]);
    this.lada(g, id, tak, [b + 0.4, 0.25, d + 0.4], [0, h, 0]);
  },
  lykta(g, o, id) {
    const [b, h] = o.storlek;
    this.lada(g, id, this.mat(o.farg), [b * 0.5, h, b * 0.5], [0, 0, 0]);
    this.lada(g, id, this.mat(o.farg), [b * 0.4, 0.1, 1.3], [0, h - 0.1, 0.6], false);
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.6), ljus.lampa);
    k.material = ljus.lampa.clone(); k.userData.egen = true;   // egen, så att varje lykta kan flimra för sig
    k.position.set(0, h - 0.2, 1.1); k.name = 'lampa'; g.add(k); g.userData.lampa = k;
  },
  trad(g, o, id) {
    const [b, h, d] = o.storlek;
    this.lada(g, id, this.mat('#6b5440'), [b * 0.12, h * 0.4, b * 0.12], [0, 0, 0]);
    this.lada(g, id, this.mat(o.farg, o.textur), [b, h * 0.45, d], [0, h * 0.3, 0], false);
    this.lada(g, id, this.mat(o.farg, o.textur), [b * 0.6, h * 0.25, d * 0.6], [0, h * 0.75, 0], false);
  },
  bank(g, o, id) {
    const [b, h, d] = o.storlek, m = this.mat(o.farg, o.textur);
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
      p.scale.set(Math.min(1, f), Math.min(1, 1 / f), 1);
    };
    if (sort === 'image') new THREE.TextureLoader().load(url, t => visa(t, t.image.width, t.image.height));
    if (sort === 'video') {
      const v = document.createElement('video');
      Object.assign(v, { src: url, loop: true, preload: 'auto', playsInline: true });
      v.addEventListener('loadeddata', () => { const t = new THREE.VideoTexture(v); t.needsUpdate = true; visa(t, v.videoWidth, v.videoHeight); }, { once: true });
      p.userData.video = v;
      this.vrede(g, o, id);
    }
  },
  figur(g, o, id) {
    const [b, h] = o.storlek, m = this.mat(o.farg, o.textur), hud = this.mat('#e3c4a4'), mork = this.mat('#33363f');
    for (const s of [-1, 1]) this.lada(g, id, mork, [b * 0.2, h * 0.3, b * 0.22], [s * b * 0.13, 0, 0], false);
    this.lada(g, id, m, [b * 0.55, h * 0.36, b * 0.34], [0, h * 0.3, 0]);
    for (const s of [-1, 1]) this.lada(g, id, m, [b * 0.14, h * 0.32, b * 0.2], [s * b * 0.36, h * 0.32, 0], false);
    // Huvudet är klippt vid munnen, så att överdelen kan röra sig när figuren pratar.
    this.lada(g, id, hud, [b * 0.44, h * 0.1, b * 0.4], [0, h * 0.67, 0], false);
    const topp = new THREE.Group(); topp.name = 'huvud'; topp.position.y = h * 0.775; g.add(topp);
    const lada = (mat, bb, hh, dd, x, y, z) => {
      const q = new THREE.Mesh(new THREE.BoxGeometry(bb, hh, dd), mat); q.position.set(x, y + hh / 2, z); q.castShadow = true; topp.add(q);
    };
    lada(hud, b * 0.44, h * 0.16, b * 0.4, 0, 0, 0);
    lada(mork, b * 0.47, h * 0.06, b * 0.43, 0, h * 0.15, 0);
    for (const s of [-1, 1]) lada(mork, b * 0.05, h * 0.03, 0.02, s * b * 0.1, h * 0.07, b * 0.2);
  },
  scen(g, o) {   // syns bara i byggläget
    const r = Math.max(...o.storlek.slice(0, 1), o.storlek[2]) / 2;
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: o.farg }));
    m.rotation.x = Math.PI / 2; m.position.y = 0.1; m.userData.egen = true; m.name = 'byggmarke'; g.add(m);
    const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), m.material); k.position.y = 2.6; k.name = 'byggmarke'; g.add(k);
  },
};
