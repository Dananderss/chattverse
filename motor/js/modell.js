// Objekt från Blender: glb-filerna i /objekt, byggda av blender/bygg_objekt.py.
//   const modeller = new Modeller(varld); await modeller.ladda();
//   modeller.bygg(g, o, id)   där o har typ 'modell' och modell, till exempel 'skrivbord'
// Materialet "Farg" följer objektets färg, textur och reglage. "Bild", "Bild 1" och så vidare kan få en
// egen textur genom o.bilder = { 'Bild 1': 'texturnamn' }.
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
  constructor(varld, mapp = '/objekt') { this.varld = varld; this.mapp = mapp; this.katalog = {}; this.filer = new Map(); this.material = new Map(); }

  async ladda() {
    const svar = await fetch(`${this.mapp}/objekt.json`);
    if (!svar.ok) throw new Error('objekt.json gick inte att läsa');
    this.katalog = await svar.json();
  }

  // Ett nytt objekt till "Lägg till".
  mall(modell) { const k = this.katalog[modell]; return { typ: 'modell', modell, namn: k.namn, kategori: k.kategori, storlek: [...k.storlek], farg: k.farg }; }

  hamta(modell) {
    if (!this.filer.has(modell)) {
      const fil = new GLTFLoader().loadAsync(`${this.mapp}/${encodeURIComponent(modell)}.glb`).then(({ scene }) => {
        scene.updateMatrixWorld(true);
        const delar = [];
        scene.traverse(m => {
          if (!m.isMesh) return;
          const geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
          if (!m.material.name.startsWith('Bild')) laggUt(geo);
          delar.push({ geo, mat: m.material });
        });
        return delar;
      });
      fil.catch(() => this.filer.delete(modell));   // så att det går att försöka igen
      this.filer.set(modell, fil);
    }
    return this.filer.get(modell);
  }

  materialFor(o, m) {
    const alla = this.varld.material, bild = o.bilder?.[m.name];
    if (bild) return alla.hamta('#ffffff', bild, { roughness: 0.7 });
    if (m.name === 'Farg') return alla.hamta(o.farg || this.katalog[o.modell].farg, o.textur,
      { roughness: o.roughness ?? m.roughness, metallic: o.metallic ?? m.metalness, alpha: o.alpha, emission: o.emission });
    const lyser = m.emissive.getHex() ? m.emissiveIntensity : 0, nyckel = [m.name, m.color.getHex(), m.roughness, m.metalness, m.opacity, lyser].join('|');
    if (!this.material.has(nyckel))
      this.material.set(nyckel, alla.blank({ color: `#${m.color.getHexString()}` }, { roughness: m.roughness, metallic: m.metalness, alpha: m.opacity, emission: lyser }));
    return this.material.get(nyckel);
  }

  bygg(g, o, id) {
    const k = this.katalog[o.modell];
    if (!k) { this.varld.lada(g, id, this.varld.mat('#c0392b'), o.storlek || [1, 1, 1], [0, 0, 0]); return Promise.resolve(); }   // saknas i katalogen
    const skala = k.storlek.map((s, i) => (o.storlek?.[i] ?? s) / s), [a, b, c] = skala;
    for (const [bredd, hojd, djup, x, y, z] of k.hinder ?? [[...k.storlek, 0, 0, 0]])
      this.varld.hindra(g, id, [bredd * a, hojd * b, djup * c], [x * a, y * b, z * c]);
    return this.hamta(o.modell).then(delar => {
      const grupp = new THREE.Group(); grupp.scale.set(a, b, c);
      for (const d of delar) {
        const m = new THREE.Mesh(d.geo, this.materialFor(o, d.mat));
        m.castShadow = !m.material.transparent; m.receiveShadow = true; grupp.add(m);
      }
      g.add(grupp); g.updateMatrixWorld(true);
    });
  }
}
