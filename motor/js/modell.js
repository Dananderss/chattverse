// Objekt från Blender: glb-filerna i /objekt, byggda av blender/bygg_objekt.py.
//   const modeller = new Modeller(varld); await modeller.ladda();
//   modeller.bygg(g, o, id)   där o har typ 'modell' och modell, till exempel 'skrivbord'
// Materialet "Farg" följer objektets färg, textur och reglage. "Bild", "Bild 1" och så vidare kan få en
// egen textur genom o.bilder = { 'Bild 1': 'texturnamn' }.
// En modell med "leder" i katalogen har delar som kan röra sig, till exempel huvud och arm-v. De ligger i
// g.userData.leder = { huvud: grupp }, och varje grupp vrids kring sin led: leder.huvud.rotation.x = 0.2.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';

const METER_PER_TEXTUR = 2;

// Lägger ut texturen i meter, från det håll som ytan är vänd mot.
function laggUt(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i));
    const [u, v] = y >= x && y >= z ? [p.getX(i), p.getZ(i)] : x > z ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / METER_PER_TEXTUR; uv[i * 2 + 1] = v / METER_PER_TEXTUR;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

export class Modeller {
  constructor(varld, mapp = '/objekt') { this.varld = varld; this.mapp = mapp; this.katalog = {}; this.filer = new Map(); this.klara = new Map(); this.material = new Map(); this.smutsiga = new Map(); }

  async ladda() {
    const svar = await fetch(`${this.mapp}/objekt.json`);
    if (!svar.ok) throw new Error('objekt.json gick inte att läsa');
    this.katalog = await svar.json();
    // Modeller som bara finns på Dans dator, i privat/objekt. Objekt som använder dem blir privata.
    const egna = await fetch('/privatobjekt/objekt.json').then(s => s.ok ? s.json() : {}).catch(() => ({}));
    for (const [k, v] of Object.entries(egna)) this.katalog[k] = { ...v, mapp: '/privatobjekt', privat: true };
  }

  // Ett nytt objekt till "Lägg till".
  mall(modell) { const k = this.katalog[modell]; return { typ: 'modell', modell, namn: k.namn, kategori: k.kategori, storlek: [...k.storlek], farg: k.farg, ...(k.textur && { textur: k.textur }), ...(k.privat && { privat: true }) }; }

  // Hur blank objektets egen färg är från början, för reglaget i redigeraren.
  grov(modell) { const m = this.klara.get(modell)?.find(d => d.mat.name === 'Farg'); return m ? Math.round(m.mat.roughness * 100) / 100 : 1; }

  hamta(modell) {
    if (!this.filer.has(modell)) {
      const fil = new GLTFLoader().loadAsync(`${this.katalog[modell]?.mapp ?? this.mapp}/${encodeURIComponent(modell)}.glb`).then(({ scene }) => {
        scene.updateMatrixWorld(true);
        const delar = [], leder = this.katalog[modell]?.leder ?? {};
        scene.traverse(m => {
          if (!m.isMesh) return;
          const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
          if (m.material.map) { /* har en egen bild i filen, till exempel en pixelfigur */ }
          else if (!m.material.name.startsWith('Bild')) laggUt(geo);
          else { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }   // glb räknar uppifrån, motorns texturer nerifrån
          let led = m; while (led && !leder[led.name]) led = led.parent;
          if (led) geo.translate(...leder[led.name].map(v => -v));
          delar.push({ geo, mat: m.material, led: led?.name });
        });
        this.klara.set(modell, delar); return delar;
      });
      fil.catch(() => this.filer.delete(modell));   // så att det går att försöka igen
      this.filer.set(modell, fil);
    }
    return this.filer.get(modell);
  }

  materialFor(o, m) {
    const alla = this.varld.material, bild = o.bilder?.[m.name];
    if (m.map && !bild) return m;
    if (bild) return alla.hamta('#ffffff', bild, { roughness: 0.7 });
    if (m.name === 'Farg') return alla.hamta(o.farg || this.katalog[o.modell].farg, o.textur,
      { roughness: o.roughness ?? m.roughness, metallic: o.metallic ?? m.metalness, alpha: o.alpha, emission: o.emission });
    const lyser = m.emissive.getHex() ? m.emissiveIntensity : 0, nyckel = [m.name, m.color.getHex(), m.roughness, m.metalness, m.opacity, lyser].join('|');
    if (!this.material.has(nyckel))
      this.material.set(nyckel, alla.blank({ color: `#${m.color.getHexString()}` }, { roughness: m.roughness, metallic: m.metalness, alpha: m.opacity, emission: lyser }));
    return this.material.get(nyckel);
  }

  // Delar med smuts har hörnfärger, som mörkar materialets färg.
  smutsig(m) {
    if (m.transparent || m.emissiveIntensity && m.emissive?.getHex()) return m;
    if (!this.smutsiga.has(m)) {
      const s = m.clone(); s.vertexColors = true; this.smutsiga.set(m, s);
      if (this.varld.material.blanka.has(m)) this.varld.material.blanka.add(s);
    }
    return this.smutsiga.get(m);
  }

  bygg(g, o, id) {
    const k = this.katalog[o.modell];
    if (!k) { this.varld.lada(g, id, this.varld.mat('#c0392b'), o.storlek || [1, 1, 1], [0, 0, 0]); return; }   // saknas i katalogen
    const skala = k.storlek.map((s, i) => (o.storlek?.[i] ?? s) / s), [a, b, c] = skala;
    for (const [bredd, hojd, djup, x, y, z] of k.hinder ?? [[...k.storlek, 0, 0, 0]])
      this.varld.hindra(g, id, [bredd * a, hojd * b, djup * c], [x * a, y * b, z * c]);
    const satt = delar => {
      const grupp = new THREE.Group(), leder = {}; grupp.scale.set(a, b, c);
      for (const [namn, punkt] of Object.entries(k.leder ?? {})) { const l = leder[namn] = new THREE.Group(); l.position.set(...punkt); grupp.add(l); }
      for (const d of delar) {
        const mat = this.materialFor(o, d.mat), m = new THREE.Mesh(d.geo, d.geo.attributes.color ? this.smutsig(mat) : mat);
        m.castShadow = !m.material.transparent; m.receiveShadow = true; (leder[d.led] ?? grupp).add(m);
      }
      if (k.leder) g.userData.leder = leder;
      g.add(grupp); g.updateMatrixWorld(true);
    };
    if (this.klara.has(o.modell)) return satt(this.klara.get(o.modell));
    // Första gången hämtas filen. Har objektet hunnit byggas om sedan dess visas inte det här.
    this.hamta(o.modell).then(delar => { if (this.varld.grupper.get(id) === g) { satt(delar); this.varld.vidBygge(id); } })
      .catch(() => this.varld.sagTill(`${k.namn} gick inte att hämta`));
  }
}
