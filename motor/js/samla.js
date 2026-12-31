// Ritar allt som står stilla i några få stora buntar i stället för del för del, så att en hel stad går att rita snabbt.
//
// Objekten finns kvar som vanligt i varld.rot, och krockar, strålar, markering och redigering använder dem precis som förut.
// Samlaren gömmer bara deras delar och ritar kopior av dem i buntar, en bunt för varje sorts material. Den jämför med
// varld.grupper före varje bild, så ingen annan kod behöver säga till när något har ändrats.
//
// Ritas som vanligt, utanför buntarna: figurer, skärmar, hissar, scener, luckor och skyltar, och det som är markerat i
// byggläget. Flyttas en grupp av annan kod släpps den ur bunten tills den stått still i två sekunder. Sätt
// g.userData.los = true på en grupp som aldrig ska samlas.
//
// Detaljerade modeller får enklare former på avstånd. En enklare form används först när felet är mindre än en tredjedels pixel.
import * as THREE from 'three';
import { MeshoptSimplifier } from '../lib/meshopt_simplifier.module.js';
import { SKARS } from './underjord.js';

const LOSA = new Set(['figur', 'skarm', 'hiss', 'scen']);
const FEL = [0.006, 0.015, 0.03, 0.06, 0.16, 0.5];   // hur många meter varje enklare form högst får avvika
const SKUGGFEL = 0.06;                  // skuggkartans rutor är sju centimeter, så skuggan behöver inte vara noggrannare
const PIXLAR = 0.35;                    // så stort får felet högst bli på skärmen
const MINST = 200;                      // färre trianglar än så är det inte lönt att förenkla
const GLOD = 8;                         // emission sparas som 0-1, så den delas med det här
const VILA = 2000;                      // millisekunder som något ska ha stått still innan det samlas igen
const VIT = new THREE.Color(1, 1, 1), M = new THREE.Matrix4(), N = new THREE.Matrix3(), V = new THREE.Vector3(), F = new THREE.Color();

// ---------------------------------------------------------------- material
// Färg, roughness, metallic, emission och spegling ligger i hörnen, så att alla ytor kan dela material.
function delatMaterial(varld, map, alpha) {
  const m = varld.material.blank({ color: '#ffffff', map }, { roughness: 1, metallic: 0, alpha, emission: 0 }), fore = m.onBeforeCompile;
  m.opacity = 1; m.vertexColors = true; m.userData.spegling = 1; m.envMapIntensity = 1 - 0.9 * (varld.material.morkt ?? 0);
  m.onBeforeCompile = (s, r) => {
    fore.call(m, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', 'attribute vec4 egna;\nvarying vec4 vEgna;\n#include <common>').replace('#include <color_vertex>', '#include <color_vertex>\nvEgna = egna;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec4 vEgna;\n#include <common>')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vEgna.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vEgna.y;')
      .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = diffuseColor.rgb * vEgna.z * ${GLOD.toFixed(1)};`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replaceAll('envMapIntensity', '(envMapIntensity * vEgna.w)'));
  };
  m.customProgramCacheKey = () => alpha < 1 ? 'samlat glas' : 'samlat';
  return m;
}
// Lyktor och lysrör. Instansens färg är ljuset, som himlen ändrar hela tiden.
function lysMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', 'varying vec3 vLys;\n#include <common>')
      .replace('#include <color_vertex>', 'vColor = color;\nvLys = getBatchingColor(getIndirectIndex(gl_DrawID)).rgb;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', 'varying vec3 vLys;\n#include <common>').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vLys;');
  };
  m.customProgramCacheKey = () => 'samlat ljus';
  return m;
}

// ---------------------------------------------------------------- buntar
class Bunt extends THREE.BatchedMesh {
  constructor(material, kastar, tar) {
    super(64, 4096, 8192, material);
    this.frustumCulled = false; this.castShadow = kastar; this.receiveShadow = tar; this.skuggform = []; this.skrap = 0; this.ritat = [0, 0];
  }
  laggForm(geo) {
    const h = geo.attributes.position.count, i = geo.index.count;
    if (h > this.unusedVertexCount || i > this.unusedIndexCount) {
      if (this.skrap > this._maxVertexCount / 3) { this.optimize(); this.skrap = 0; }
      if (h > this.unusedVertexCount || i > this.unusedIndexCount) {
        const mer = (max, nasta, n) => Math.max(max, Math.ceil((nasta + n) * 1.5));
        this.setGeometrySize(mer(this._maxVertexCount, this._nextVertexStart, h), mer(this._maxIndexCount, this._nextIndexStart, i));
      }
    }
    return this.addGeometry(geo);
  }
  bortForm(id) { this.skrap += this.getGeometryRangeAt(id).reservedVertexCount; this.deleteGeometry(id); }
  lagg(form, matris, farg) {
    if (this.instanceCount >= this.maxInstanceCount) this.setInstanceCount(this.maxInstanceCount * 2);
    const n = this.addInstance(form); this.setMatrixAt(n, matris); this.setColorAt(n, farg); this.skuggform[n] = form; return n;
  }
  onBeforeRender(...a) { super.onBeforeRender(...a); this.ritat[0] = this._multiDrawCount; }
  onBeforeShadow(...a) {   // skuggan ritas med sina egna, enklare former
    const alla = this._instanceInfo, s = this.skuggform, minns = this.minns ??= [];
    for (let i = 0; i < alla.length; i++) { minns[i] = alla[i].geometryIndex; if (alla[i].active) alla[i].geometryIndex = s[i]; }
    super.onBeforeShadow(...a); this.ritat[1] = this._multiDrawCount;
    for (let i = 0; i < alla.length; i++) alla[i].geometryIndex = minns[i];
  }
}

// ---------------------------------------------------------------- former
// Slår ihop delar till en geometri. En del är { geo, start, antal, matris, farg, egna, smuts }. Smuts är hörnfärger som mörkar delens färg.
function slaIhop(delar, medUv, medFarg) {
  let nh = 0, ni = 0; for (const d of delar) { d.hornen = new Map(); const ix = d.geo.index; for (let i = d.start; i < d.start + d.antal; i++) { const h = ix ? ix.getX(i) : i; if (!d.hornen.has(h)) d.hornen.set(h, nh++); } ni += d.antal; }
  const pos = new Float32Array(nh * 3), nor = new Int16Array(nh * 4), uv = medUv && new Float32Array(nh * 2), farg = medFarg && new Uint16Array(nh * 4), egna = medFarg && new Uint16Array(nh * 4), index = new Uint32Array(ni);
  let k = 0;
  for (const d of delar) {
    const { position: p, normal: n, uv: u, color: c } = d.geo.attributes, ix = d.geo.index; N.getNormalMatrix(d.matris);
    const f = medFarg && [d.farg.r, d.farg.g, d.farg.b, d.alpha].map(x => Math.round(Math.min(1, x) * 65535)), e = medFarg && d.egna.map(x => Math.round(Math.min(1, Math.max(0, x)) * 65535));
    for (const [fran, till] of d.hornen) {
      V.fromBufferAttribute(p, fran).applyMatrix4(d.matris).toArray(pos, till * 3);
      V.fromBufferAttribute(n, fran).applyNormalMatrix(N); nor[till * 4] = Math.round(V.x * 32767); nor[till * 4 + 1] = Math.round(V.y * 32767); nor[till * 4 + 2] = Math.round(V.z * 32767);
      if (medUv && u) { uv[till * 2] = u.getX(fran); uv[till * 2 + 1] = u.getY(fran); }
      if (medFarg) { farg.set(f, till * 4); if (d.smuts && c) { farg[till * 4] *= c.getX(fran); farg[till * 4 + 1] *= c.getY(fran); farg[till * 4 + 2] *= c.getZ(fran); } egna.set(e, till * 4); }
    }
    for (let i = d.start; i < d.start + d.antal; i++) index[k++] = d.hornen.get(ix ? ix.getX(i) : i);
    delete d.hornen;
  }
  return geometri({ position: [pos, 3], normal: [nor, 4, true], ...(medUv && { uv: [uv, 2] }), ...(medFarg && { color: [farg, 4, true], egna: [egna, 4, true] }) }, index);
}
function geometri(attribut, index) {
  const g = new THREE.BufferGeometry(); for (const [k, [a, n, norm]] of Object.entries(attribut)) g.setAttribute(k, new THREE.BufferAttribute(a, n, !!norm));
  g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
// Enklare varianter av en geometri, { geo, fel } från noggrann till grov. En i taget, för de tar några millisekunder var.
function* forenkla(geo) {
  const S = MeshoptSimplifier, p = geo.attributes.position, matt = S.getScale(p.array, 3), { normal: n, color: c, uv } = geo.attributes, bredd = 3 + (c ? 3 : 0) + (uv ? 2 : 0);
  const mer = new Float32Array(p.count * bredd);
  for (let i = 0; i < p.count; i++) { let k = i * bredd; mer[k++] = n.getX(i); mer[k++] = n.getY(i); mer[k++] = n.getZ(i); if (c) { mer[k++] = c.getX(i); mer[k++] = c.getY(i); mer[k++] = c.getZ(i); } if (uv) { mer[k++] = uv.getX(i); mer[k++] = uv.getY(i); } }
  // Vikterna säger hur många meters fel som en helt annan riktning, färg eller plats i texturen motsvarar.
  const vikt = [0.1, 0.1, 0.1, ...(c ? [0.3, 0.3, 0.3] : []), ...(uv ? [1, 1] : [])].map(x => x / matt); let fore = geo.index.count;
  for (const fel of FEL) {
    const [ix] = S.simplifyWithAttributes(geo.index.array, p.array, 3, mer, bredd, vikt, null, 0, fel, ['ErrorAbsolute', 'Prune', 'Permissive']);
    if (ix.length > fore * 0.75) continue;
    if (!ix.length) break;   // hela formen är mindre än felet
    fore = ix.length;
    // Ett hörn som har fått vara med från en annan sida behåller sin normal, och då skuggas ytan fel. Där används ytans egen.
    const nya = new Map(), fran = [], egen = [], ut = new Uint32Array(ix.length);
    for (let i = 0; i < ix.length; i += 3) {
      const [a, b, d] = [ix[i], ix[i + 1], ix[i + 2]].map(h => new THREE.Vector3().fromBufferAttribute(p, h)), yta = b.sub(a).cross(d.sub(a)).normalize(), sned = [yta.x, yta.y, yta.z].map(x => Math.round(x * 32767));
      for (let j = 0; j < 3; j++) {
        const h = ix[i + j], ratt = V.fromBufferAttribute(n, h).dot(yta) > 0.85, nyckel = ratt ? h : `${h}|${sned}`;
        if (!nya.has(nyckel)) { nya.set(nyckel, fran.length); fran.push(h); egen.push(ratt ? null : sned); }
        ut[i + j] = nya.get(nyckel);
      }
    }
    const attribut = Object.fromEntries(Object.entries(geo.attributes).map(([k, a]) => {
      const t = new a.array.constructor(fran.length * a.itemSize); for (let i = 0; i < fran.length; i++) for (let j = 0; j < a.itemSize; j++) t[i * a.itemSize + j] = k === 'normal' && egen[i] && j < 3 ? egen[i][j] : a.array[fran[i] * a.itemSize + j];
      return [k, [t, a.itemSize, a.normalized]];
    }));
    yield { fel, geo: geometri(attribut, ut) };
  }
}

export class Samlare {
  constructor(scen, varld, bygg, kamera) {
    Object.assign(this, { varld, bygg, kamera, pa: true, enklare: true });
    this.rot = new THREE.Group(); this.rot.name = 'buntar'; scen.add(this.rot);
    this.buntar = new Map(); this.former = new Map(); this.poster = new Map(); this.vilar = new Map(); this.ko = []; this.fran = new THREE.Vector3(Infinity); this.nummer = 0;
    MeshoptSimplifier.ready.then(() => { this.kanForenkla = MeshoptSimplifier.supported; }).catch(e => console.warn('Inga enklare former:', e));
  }

  // Körs före varje bild.
  uppdatera() {
    if (!this.pa) return;
    const { grupper, objekt } = this.varld, vald = this.bygg.pa ? this.bygg.id : null, nu = performance.now(); let nytt = false;
    for (const [id, p] of this.poster) {
      const g = p.g; if (grupper.get(id) !== g || id === vald || g.children.length !== p.antal) { this.slapp(id); nytt = true; }
      else if (!g.position.equals(p.plats) || !g.quaternion.equals(p.vridning) || !g.scale.equals(p.skala)) { this.slapp(id); this.vilar.set(id, nu + VILA); nytt = true; }
    }
    if (this.poster.size < grupper.size) for (const [id, g] of grupper) {
      if (this.poster.has(id) || id === vald || g.userData.los || LOSA.has(objekt[id].typ) || objekt[id].lucka) continue;
      if (this.vilar.has(id)) { if (this.vilar.get(id) > nu) continue; this.vilar.delete(id); }
      this.samla(id, g, objekt[id]); nytt = true;
    }
    for (const l of this.lysande ?? []) if (l.styrka !== l.material.emissiveIntensity) l.bunt.setColorAt(l.n, F.copy(l.material.emissive).multiplyScalar(l.styrka = l.material.emissiveIntensity));
    if (this.kanForenkla && this.ko.length) { do this.gorEnklare(); while (this.ko.length && performance.now() - nu < 8); nytt = true; }   // lite per bild, så att det inte hackar
    if (nytt || this.fran.distanceToSquared(this.kamera.position) > 0.04 || this.hojd !== innerHeight) this.valjFormer();
  }

  // Av och på, för att jämföra. Av ritar motorn del för del som förut.
  slaPa(pa) { this.pa = pa; if (!pa) for (const id of [...this.poster.keys()]) this.slapp(id); }

  sort(m, kastar, tar) {
    const mat = this.varld.material, slut = `|${+kastar}${+tar}`;
    if (Array.isArray(m) || m.side !== THREE.FrontSide) return null;
    if (mat.fonster.has(m)) return { nyckel: `m${m.uuid}${slut}`, material: () => m };
    if (m.isMeshLambertMaterial) return { nyckel: `matt|${m.map?.uuid ?? ''}${slut}`, farg: true, uv: !!m.map, material: () => new THREE.MeshLambertMaterial({ map: m.map, vertexColors: true }) };
    if (mat.blanka.has(m)) return { nyckel: `${m.transparent ? 'glas' : 'blank'}|${m.map?.uuid ?? ''}${slut}`, farg: true, uv: !!m.map, material: () => delatMaterial(this.varld, m.map, m.transparent ? 0.5 : 1) };
    if (m.vertexColors) return null;
    return { nyckel: `m${m.uuid}${slut}`, material: () => m };   // till exempel en modell med en egen bild i filen
  }

  samla(id, g, o) {
    const modell = o.typ === 'modell' && g.children.find(x => x.isGroup), grund = modell || g, bitar = new Map(), gomda = [], lysen = g.userData.lampa ? [g.userData.lampa] : g.userData.ror ?? [];
    let kvar = 0;
    g.updateMatrixWorld(true); const tillbaka = M.copy(grund.matrixWorld).invert().clone(), filen = modell && this.varld.modeller.klara.get(o.modell);
    const lagg = (sort, sarskild, d) => { const k = `${sort.nyckel}${sarskild ? '|egen' : ''}`; if (!bitar.has(k)) bitar.set(k, { sort, delar: [], farg: VIT }); const b = bitar.get(k); b.delar.push(d); if (sarskild) { b.farg = d.farg; d.farg = VIT; } return b; };
    g.traverse(x => {
      if (x === g || x.isGroup) return;
      const lys = lysen.includes(x);
      if (!x.isMesh || !x.geometry.attributes.normal || x.name === 'byggmarke' || (x.userData.egen && !lys)) { kvar++; return; }
      const material = [x.material].flat(), sorter = lys ? [{ nyckel: 'ljus', farg: true, material: lysMaterial }] : material.map(m => this.sort(m, x.castShadow, x.receiveShadow));
      if (sorter.includes(null)) { kvar++; return; }
      const matris = new THREE.Matrix4().multiplyMatrices(tillbaka, x.matrixWorld), alla = x.geometry.index?.count ?? x.geometry.attributes.position.count;
      const nr = filen && x.parent === grund ? grund.children.indexOf(x) : -1, egenFarg = nr >= 0 && filen[nr]?.mat.name === 'Farg' && !!sorter[0].farg;
      for (const [i, s] of (material.length > 1 ? x.geometry.groups : [{ start: 0, count: alla, materialIndex: 0 }]).entries()) {
        const m = material[s.materialIndex], del = { geo: x.geometry, start: s.start, antal: s.count, matris, smuts: m.vertexColors, farg: m.color, alpha: m.opacity,
          egna: [m.roughness ?? 1, m.metalness ?? 0, (m.emissive?.getHex() ? m.emissiveIntensity : 0) / GLOD, m.userData.spegling ?? 0] };
        const b = lagg(sorter[s.materialIndex], egenFarg, del); if (lys) b.lyser = m;
      }
      gomda.push(x);
    });
    // Föremål som ser likadana ut delar form. Hus och mark kan ha egna hål, så de får alltid en egen.
    const { pos, rot, namn, kategori, last, privat, ...utseende } = o, lika = modell || SKARS.has(o.typ) || o.skylt ? null : JSON.stringify(utseende), delar = [];
    for (const [k, b] of bitar) {
      let bunt = this.buntar.get(b.sort.nyckel);
      if (!bunt) { bunt = new Bunt(b.sort.material(), !b.lyser && b.sort.nyckel.at(-2) === '1', !b.lyser && b.sort.nyckel.at(-1) === '1'); bunt.name = b.sort.nyckel; this.buntar.set(b.sort.nyckel, bunt); this.rot.add(bunt); }
      const nyckel = modell ? `${k}|${b.delar.map(d => [d.geo.uuid, d.farg.getHexString(), d.alpha, ...d.egna].join()).join(';')}` : lika ? `${k}|${lika}` : `${k}|${id}|${++this.nummer}`;
      let form = this.former.get(nyckel);
      if (!form) {
        const geo = slaIhop(b.delar, !!b.sort.uv || !b.sort.farg, !!b.sort.farg);
        form = { nyckel, bunt, anvands: 0, spara: !!modell, mitt: geo.boundingSphere.center.clone(), radie: geo.boundingSphere.radius, nivaer: [{ fel: 0, id: bunt.laggForm(geo) }] };
        if (geo.index.count / 3 > MINST && !b.lyser) { form.geo = geo; this.ko.push(form); }
        this.former.set(nyckel, form);
      }
      form.anvands++;
      const n = bunt.lagg(form.nivaer[0].id, grund.matrixWorld, b.farg), skala = grund.matrixWorld.getMaxScaleOnAxis();
      const d = { bunt, form, n, mitt: form.mitt.clone().applyMatrix4(grund.matrixWorld), radie: form.radie * skala, skala, niva: 0 };
      if (b.lyser) { d.lys = { bunt, n, material: b.lyser, styrka: null }; (this.lysande ??= new Set()).add(d.lys); }
      delar.push(d);
    }
    if (kvar) for (const x of gomda) x.visible = false; else if (gomda.length) g.visible = false;
    // Det som står still behöver inte räknas om varje bild. Den som ändrar något ber om det med true.
    g.updateMatrixWorld = function (tvinga) { if (tvinga) THREE.Object3D.prototype.updateMatrixWorld.call(this, true); };
    this.poster.set(id, { g, delar, gomda, antal: g.children.length, plats: g.position.clone(), vridning: g.quaternion.clone(), skala: g.scale.clone() });
  }

  slapp(id) {
    const p = this.poster.get(id); this.poster.delete(id);
    for (const { bunt, form, n, lys } of p.delar) {
      bunt.deleteInstance(n); if (lys) this.lysande.delete(lys);
      if (--form.anvands || form.spara) continue;
      for (const v of form.nivaer) bunt.bortForm(v.id);
      form.geo = form.arbete = null; this.former.delete(form.nyckel);
    }
    for (const x of p.gomda) x.visible = true;
    p.g.visible = true; delete p.g.updateMatrixWorld;
  }

  gorEnklare() {
    const form = this.ko[0], ny = form.geo && (form.arbete ??= forenkla(form.geo)).next().value;
    if (ny) form.nivaer.push({ fel: ny.fel, id: form.bunt.laggForm(ny.geo) }); else { form.geo = form.arbete = null; this.ko.shift(); }   // klar, eller borttagen under tiden
  }

  // Väljer form efter avstånd, och hoppar över det som är mindre än ett par pixlar.
  valjFormer() {
    const k = this.kamera, skarpa = innerHeight / 2 / Math.tan(THREE.MathUtils.degToRad(k.fov / 2)); this.fran.copy(k.position); this.hojd = innerHeight;
    for (const p of this.poster.values()) for (const d of p.delar) {
      const pixlar = skarpa / Math.max(0.1, k.position.distanceTo(d.mitt) - d.radie), alla = d.form.nivaer; let i = 0, s = 0;
      if (this.enklare) while (i + 1 < alla.length && alla[i + 1].fel * d.skala * pixlar < (i + 1 <= d.niva ? PIXLAR * 1.1 : PIXLAR)) i++;
      while (this.enklare && s + 1 < alla.length && alla[s + 1].fel * d.skala <= SKUGGFEL) s++;
      d.niva = i; d.bunt.setGeometryIdAt(d.n, alla[i].id); d.bunt.skuggform[d.n] = alla[Math.max(i, s)].id;
      d.bunt.setVisibleAt(d.n, !this.enklare || d.radie * pixlar > 1);
    }
  }

  // Vad den senaste bilden bestod av: delritningar är styckena inne i buntarna, som grafikkortet får i en enda begäran.
  matt() { let delritningar = 0; for (const b of this.buntar.values()) delritningar += b.ritat[0] + (b.castShadow ? b.ritat[1] : 0); return { buntar: this.buntar.size, delritningar, former: this.former.size, vantar: this.ko.length }; }
}
