// Vädret: moln, regn, dimma och blåst ovanpå himlen i himmel.js. Ljuden ligger i stadsljud.js.
//
// Vädret är samma för alla. Det räknas ut ur serverns klocka, så ingen behöver skicka något till de andra, och det som Dan
// väljer i byggläget sparas på servern (vader.py) och följer med i /api/rev. Dygnets klocka går till på samma sätt. Volym och av/på gäller bara den egna datorn.
//
// Regnet kostar nästan inget på processorn: dropparna räknas ut på grafikkortet. En liten höjdkarta runt spelaren säger var
// det finns tak, så att det inte regnar inomhus.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { underJord } from './underjord.js';
import { Stadsljud } from './stadsljud.js';

//                 moln        regn     dimma      vind, allt från 0 till 1
const VADER = {
  klart: { namn: 'Klart', moln: 0.36, regn: 0, dimma: 0, vind: 0.2 },
  mulet: { namn: 'Mulet', moln: 0.9, regn: 0, dimma: 0.1, vind: 0.35 },
  regn: { namn: 'Regn', moln: 1, regn: 0.85, dimma: 0.25, vind: 0.5 },
  dimma: { namn: 'Dimma', moln: 0.75, regn: 0, dimma: 1, vind: 0.06 },
  blast: { namn: 'Blåst', moln: 0.72, regn: 0, dimma: 0, vind: 1 },
};
const DELAR = ['moln', 'regn', 'dimma', 'vind'], INGET = { moln: 0, regn: 0, dimma: 0, vind: 0 };
const LOTTER = { klart: 22, mulet: 30, regn: 18, dimma: 12, blast: 18 };   // hur ofta de kommer. Mest grått, som i en hamnstad.
const PASS = 300, SKIFTE = 90;   // sekunder: hur länge ett väder varar, och hur lång tid det tar att växla
const RUTOR = 64, RUTA = 0.5, LADA = 26, LADHOJD = 15, FALL = 11;   // höjdkartan, lådan med regn runt spelaren och dropparnas fart
const MARK = 0.09, DROPPAR = 6000, STANK = 700, SKRAP = 110;
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

// Samma nummer ger samma väder på alla datorer.
function lotta(pass) {
  let h = Math.imul(pass ^ 0x5bd1e995, 0x9e3779b1); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); h = (h ^ h >>> 16) >>> 0;
  let n = h / 2 ** 32 * Object.values(LOTTER).reduce((a, b) => a + b); for (const [k, v] of Object.entries(LOTTER)) if ((n -= v) < 0) return k;
  return 'mulet';
}
// Det växlande vädret vid en viss tid: { val, ...delarna }
export function vaxlande(sek) {
  const pass = Math.floor(sek / PASS), nu = VADER[lotta(pass)], fore = VADER[lotta(pass - 1)], k = smoothstep(sek - pass * PASS, 0, SKIFTE);
  return { val: lotta(pass), ...Object.fromEntries(DELAR.map(d => [d, lerp(fore[d], nu[d], k)])) };
}

// ---------------------------------------------------------------- var det finns tak
// En modells ovansida, en ruta i taget, räknad ur dess trianglar.
function ovansida(delar) {
  const b = new THREE.Box3(), a = new THREE.Vector3(); for (const d of delar) { d.geo.computeBoundingBox(); b.union(d.geo.boundingBox); }
  const nx = Math.ceil((b.max.x - b.min.x) / RUTA) || 1, nz = Math.ceil((b.max.z - b.min.z) / RUTA) || 1, h = new Float32Array(nx * nz).fill(-Infinity);
  for (const { geo } of delar) {
    const p = geo.attributes.position, ix = geo.index, n = ix ? ix.count : p.count, t = [[], [], []];
    for (let i = 0; i < n; i += 3) {
      for (let j = 0; j < 3; j++) { a.fromBufferAttribute(p, ix ? ix.getX(i + j) : i + j); t[j] = [(a.x - b.min.x) / RUTA - 0.5, a.y, (a.z - b.min.z) / RUTA - 0.5]; }
      const [q, r, s] = t, yta = (r[0] - q[0]) * (s[2] - q[2]) - (s[0] - q[0]) * (r[2] - q[2]); if (Math.abs(yta) < 1e-6) continue;
      const x1 = Math.min(nx - 1, Math.floor(Math.max(q[0], r[0], s[0]))), z1 = Math.min(nz - 1, Math.floor(Math.max(q[2], r[2], s[2])));
      for (let z = Math.max(0, Math.ceil(Math.min(q[2], r[2], s[2]))); z <= z1; z++) for (let x = Math.max(0, Math.ceil(Math.min(q[0], r[0], s[0]))); x <= x1; x++) {
        const u = ((x - q[0]) * (s[2] - q[2]) - (s[0] - q[0]) * (z - q[2])) / yta, v = ((r[0] - q[0]) * (z - q[2]) - (x - q[0]) * (r[2] - q[2])) / yta;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
        const y = q[1] + u * (r[1] - q[1]) + v * (s[1] - q[1]); if (y > h[z * nx + x]) h[z * nx + x] = y;
      }
    }
  }
  return { x0: b.min.x, z0: b.min.z, nx, nz, h };
}

class Takkarta {
  constructor(varld) {
    this.varld = varld; this.modeller = new Map(); this.mitt = new THREE.Vector2(Infinity, Infinity); this.nyckel = '';
    this.h = new Float32Array(RUTOR * RUTOR); this.bild = new THREE.DataTexture(this.h, RUTOR, RUTOR, THREE.RedFormat, THREE.FloatType);
    this.u = { hojder: { value: this.bild }, mitt: { value: this.mitt } };
  }
  uppdatera(p) {
    const { varld } = this, nyckel = `${varld.byggnr}|${varld.modeller.klara.size}`;
    if (nyckel === this.nyckel && Math.abs(p.x - this.mitt.x) < 2 && Math.abs(p.z - this.mitt.y) < 2) return;
    this.nyckel = nyckel; this.mitt.set(Math.round(p.x / RUTA) * RUTA, Math.round(p.z / RUTA) * RUTA); this.h.fill(MARK); let nya = 0;
    const halva = RUTOR * RUTA / 2;
    for (const h of varld.hinder) {   // allt som inte är en modell: det man krockar med
      if (h.inom || h.y1 <= MARK || h.y0 < -1e3) continue;
      const o = varld.objekt[h.id]; if (!o || o.typ === 'figur' || o.typ === 'hiss' || o.typ === 'modell' && varld.modeller.klara.has(o.modell)) continue;
      const x = h.gx + h.x * h.cos + h.z * h.sin, z = h.gz - h.x * h.sin + h.z * h.cos;
      this.stampla(x, z, h.hx * Math.abs(h.cos) + h.hz * Math.abs(h.sin), h.hx * Math.abs(h.sin) + h.hz * Math.abs(h.cos), halva,
        (wx, wz) => { const dx = wx - x, dz = wz - z; return Math.abs(dx * h.cos - dz * h.sin) <= h.hx + 0.1 && Math.abs(dx * h.sin + dz * h.cos) <= h.hz + 0.1 ? h.y1 : -Infinity; });
    }
    for (const [id, g] of varld.grupper) {
      const o = varld.objekt[id]; if (o.typ !== 'modell' || g.userData.los) continue;
      const r = Math.hypot(o.storlek[0], o.storlek[2]) / 2 + 1; if (Math.abs(g.position.x - this.mitt.x) > halva + r || Math.abs(g.position.z - this.mitt.y) > halva + r) continue;
      const delar = varld.modeller.klara.get(o.modell); if (!delar) continue;
      if (!this.modeller.has(o.modell)) { if (nya++) { this.nyckel = ''; continue; } this.modeller.set(o.modell, ovansida(delar.filter(d => !d.led))); }   // en ny modell per bild, så att det inte hackar
      const t = this.modeller.get(o.modell), k = varld.modeller.katalog[o.modell].storlek, s = k.map((v, i) => (o.storlek?.[i] ?? v) / v), c = Math.cos(g.rotation.y), n = Math.sin(g.rotation.y);
      this.stampla(g.position.x, g.position.z, r, r, halva, (wx, wz) => {
        const dx = wx - g.position.x, dz = wz - g.position.z, x = Math.floor(((dx * c - dz * n) / s[0] - t.x0) / RUTA), z = Math.floor(((dx * n + dz * c) / s[2] - t.z0) / RUTA);
        return x < 0 || z < 0 || x >= t.nx || z >= t.nz ? -Infinity : g.position.y + t.h[z * t.nx + x] * s[1];
      });
    }
    this.bild.needsUpdate = true;
  }
  stampla(x, z, rx, rz, halva, hojd) {
    const fran = (v, m) => Math.max(0, Math.floor((v - m + halva) / RUTA)), till = (v, m) => Math.min(RUTOR - 1, Math.floor((v - m + halva) / RUTA));
    for (let j = fran(z - rz, this.mitt.y), j1 = till(z + rz, this.mitt.y); j <= j1; j++) for (let i = fran(x - rx, this.mitt.x), i1 = till(x + rx, this.mitt.x); i <= i1; i++) {
      const y = hojd(this.mitt.x - halva + (i + 0.5) * RUTA, this.mitt.y - halva + (j + 0.5) * RUTA); if (y > this.h[j * RUTOR + i]) this.h[j * RUTOR + i] = y;
    }
  }
  hojd(x, z) { const i = Math.floor((x - this.mitt.x) / RUTA + RUTOR / 2), j = Math.floor((z - this.mitt.y) / RUTA + RUTOR / 2); return i < 0 || j < 0 || i >= RUTOR || j >= RUTOR ? MARK : this.h[j * RUTOR + i]; }
}

// ---------------------------------------------------------------- det som syns
const HOJD_GLSL = `uniform sampler2D hojder; uniform vec2 mitt;
  float taket(vec2 p){ return texture2D(hojder,(p-mitt)/${(RUTOR * RUTA).toFixed(1)}+.5).r; }
  vec4 borta(){ return vec4(2.,2.,2.,1.); }`;
const SLUMP_GLSL = 'float slump(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }';

// Många små rektanglar i ett enda ritanrop. fro är fyra slumptal för var och en.
function svarm(antal, vertexShader, fragmentShader, uniforms, material = {}) {
  const g = new THREE.InstancedBufferGeometry(), fro = new Float32Array(antal * 4).map(() => Math.random());
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('fro', new THREE.InstancedBufferAttribute(fro, 4)); g.instanceCount = 0;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms, vertexShader, fragmentShader, ...material }));
  m.frustumCulled = false; m.visible = false; m.raycast = () => {}; m.antal = antal; return m;
}

function molnbild() {   // mjukt brus som går ihop i kanterna
  const n = 128, data = new Uint8Array(n * n * 4), lager = [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]].map(([r, s]) => ({ r, s, v: Array.from({ length: r * r }, Math.random) }));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0;
    for (const { r, s, v } of lager) {
      const u = x / n * r, w = y / n * r, i = u | 0, j = w | 0, a = smoothstep(u - i, 0, 1), b = smoothstep(w - j, 0, 1), vid = (p, q) => v[(q % r) * r + p % r];
      sum += s * lerp(lerp(vid(i, j), vid(i + 1, j), a), lerp(vid(i, j + 1), vid(i + 1, j + 1), a), b);
    }
    data.fill(sum * 255, (y * n + x) * 4, (y * n + x) * 4 + 4);
  }
  const t = new THREE.DataTexture(data, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class Vader {
  constructor({ scen, varld, himmel, spelare, kamera, dialog, liv }) {
    Object.assign(this, { varld, himmel, spelare, kamera, dialog, liv }); himmel.vader = this;
    this.nu = null; this.lyktor = 0; this.spegel = -1; this.inne = this.tak = 0; this.nasta = 0; this.skillnad = 0;
    this.egna = { volym: 6, av: false }; try { Object.assign(this.egna, JSON.parse(localStorage.getItem('chattverse-vader'))); } catch { /* första gången */ }
    this.takkarta = new Takkarta(varld); this.ljud = new Stadsljud();
    const u = this.u = { ...this.takkarta.u, kam: { value: new THREE.Vector3() }, driv: { value: new THREE.Vector2() }, fall: { value: 0 }, vind: { value: new THREE.Vector2() }, tid: { value: 0 }, ljus: { value: new THREE.Color() }, syns: { value: 0 } };

    // Molnen ligger som ett tunt skal innanför himlen.
    this.um = { karta: { value: molnbild() }, moln: { value: 0 }, dis: { value: 0 }, flyt: { value: new THREE.Vector2() }, ljusa: { value: new THREE.Color() }, morka: { value: new THREE.Color() }, disfarg: { value: new THREE.Color() } };
    const skal = this.moln = new THREE.Mesh(new THREE.SphereGeometry(680, 24, 12), new THREE.ShaderMaterial({
      side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, uniforms: this.um,
      vertexShader: 'varying vec3 r; void main(){ r=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 r; uniform sampler2D karta; uniform float moln,dis; uniform vec2 flyt; uniform vec3 ljusa,morka,disfarg;
        void main(){ vec3 d=normalize(r); float y=max(d.y,0.); vec2 p=d.xz/(y+.22);
          float n=texture2D(karta,p*.11+flyt).r*.66+texture2D(karta,p*.31+flyt*1.7).r*.34;
          float t=smoothstep(.86-moln*.72,1.02-moln*.52,n)*smoothstep(.0,.16,d.y);
          float hog=max(t,smoothstep(.8,1.,moln)*.96);
          vec3 f=mix(ljusa,morka,smoothstep(.3,.75,n));
          float lagt=1.-smoothstep(.0,.3,d.y); f=mix(f,disfarg,max(lagt*.85,dis));
          gl_FragColor=vec4(f,max(hog,dis));
          #include <colorspace_fragment>
        }` }));
    skal.renderOrder = -1; skal.raycast = () => {}; skal.frustumCulled = false; himmel.spegelscen.add(new THREE.Mesh(skal.geometry, skal.material));

    this.regn = svarm(DROPPAR, `attribute vec4 fro; uniform vec3 kam; uniform vec2 driv,vind; uniform float fall; varying float a; ${HOJD_GLSL}
      void main(){ vec2 h=fro.xy*${LADA.toFixed(1)}+driv; vec2 p=mod(h-kam.xz,${LADA.toFixed(1)})-${(LADA / 2).toFixed(1)}+kam.xz;
        float y=mod(fro.z*${LADHOJD.toFixed(1)}-fall-kam.y,${LADHOJD.toFixed(1)})-${(LADHOJD * 0.4).toFixed(1)}+kam.y;
        float langd=.35+fro.w*.4; vec3 topp=vec3(-vind.x,${FALL.toFixed(1)},-vind.y)/${FALL.toFixed(1)}*langd;
        float avst=distance(p,kam.xz); a=(1.-smoothstep(6.,${(LADA / 2).toFixed(1)},avst))*smoothstep(1.2,4.,avst);
        vec3 v=vec3(p.x,y,p.y); vec3 sida=normalize(cross(topp,v-kam))*(.0022+avst*.0007);
        gl_Position=y<taket(p)||a<=0.?borta():projectionMatrix*viewMatrix*vec4(v+topp*position.y+sida*position.x*2.,1.); }`,
    'uniform vec3 ljus; uniform float syns; varying float a; void main(){ gl_FragColor=vec4(ljus,a*syns*.4);\n#include <colorspace_fragment>\n}', u);

    this.stank = svarm(STANK, `attribute vec4 fro; uniform vec3 kam; uniform float tid; varying vec2 k; varying float a; ${HOJD_GLSL} ${SLUMP_GLSL}
      void main(){ float t=tid*(1.6+fro.z)+fro.w*9.; float varv=floor(t), del=fract(t)*2.2;
        vec2 h=vec2(slump(vec2(fro.x*917.,varv)),slump(vec2(varv,fro.y*733.)))*18.; vec2 p=mod(h-kam.xz,18.)-9.+kam.xz;
        k=vec2(position.x,position.y-.5)*2.; a=max(0.,1.-del)*(1.-smoothstep(4.,9.,distance(p,kam.xz))); vec2 q=p+k*(.02+del*.1);
        gl_Position=a<=0.?borta():projectionMatrix*viewMatrix*vec4(q.x,taket(p)+.015,q.y,1.); }`,
    'uniform vec3 ljus; uniform float syns; varying vec2 k; varying float a; void main(){ float r=length(k); gl_FragColor=vec4(ljus,a*syns*smoothstep(.55,.8,r)*(1.-smoothstep(.85,1.,r)));\n#include <colorspace_fragment>\n}', u);

    // Löv och papper som far längs gatorna när det blåser.
    this.skrap = svarm(SKRAP, `attribute vec4 fro; uniform vec3 kam; uniform vec2 driv; uniform float tid; varying vec3 f; varying float a; ${HOJD_GLSL}
      void main(){ vec2 h=fro.xy*30.+driv*(.45+fro.z*.5)+vec2(sin(tid*1.3+fro.w*40.),cos(tid*1.1+fro.w*30.))*.7; vec2 p=mod(h-kam.xz,30.)-15.+kam.xz;
        float s=tid*(3.+fro.w*5.)+fro.x*30., mark=taket(p), y=mark+.06+pow(abs(sin(tid*(.5+fro.z)+fro.y*20.)),3.)*(.3+fro.w*1.5);
        bool papper=fro.w>.72; f=papper?vec3(.78,.77,.72):mix(vec3(.36,.2,.07),vec3(.5,.36,.12),fro.z); vec2 k=vec2(position.x,position.y-.5)*(papper?.26:.13);
        a=1.-smoothstep(11.,15.,distance(p,kam.xz)); vec3 e1=vec3(cos(s),sin(s*.7)*.6,sin(s)), e2=vec3(-sin(s)*.5,cos(s*.9),cos(s)*.6);
        gl_Position=mark>2.2||a<=0.?borta():projectionMatrix*viewMatrix*vec4(vec3(p.x,y,p.y)+e1*k.x+e2*k.y,1.); }`,
    'uniform vec3 ljus; varying vec3 f; varying float a; void main(){ gl_FragColor=vec4(f*ljus,a);\n#include <colorspace_fragment>\n}', u);

    // Ljusgårdar runt de närmaste lyktorna när luften är fuktig.
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(24), 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('styrka', new THREE.BufferAttribute(new Float32Array(8), 1).setUsage(THREE.DynamicDrawUsage));
    this.gardar = new THREE.Points(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { hojd: { value: 1 } },
      vertexShader: 'attribute float styrka; uniform float hojd; varying float s; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); s=styrka*(1.-smoothstep(25.,75.,-p.z)); gl_PointSize=clamp(hojd*5./max(.5,-p.z),1.,hojd*.8); p.xyz*=max(.2,1.-1.2/length(p.xyz)); gl_Position=projectionMatrix*p; }',
      fragmentShader: 'varying float s; void main(){ float r=length(gl_PointCoord-.5)*2.; float k=max(0.,1.-r); gl_FragColor=vec4(vec3(1.,.72,.4)*(k*k*k*s),1.);\n#include <colorspace_fragment>\n}' }));
    this.gardar.frustumCulled = false; this.gardar.visible = false; this.gardar.raycast = () => {};
    scen.add(this.moln, this.regn, this.stank, this.skrap, this.gardar); this.panel();
  }

  // ---------------------------------------------------------------- val i byggläget
  panel() {
    const val = this.valj = el('select', { ariaLabel: 'Väder', onchange: () => this.satt(val.value) }, el('option', { value: 'auto', textContent: 'Växlar av sig självt' }), ...Object.entries(VADER).map(([k, v]) => el('option', { value: k, textContent: v.namn })));
    const volym = el('input', { type: 'range', min: 0, max: 10, step: 0.5, value: this.egna.volym, oninput: () => this.minns({ volym: +volym.value }) });
    const av = el('input', { type: 'checkbox', checked: this.egna.av, onchange: () => this.minns({ av: av.checked }) });
    // Fälten ligger i samma ruta som klockan, så att de följer med vart panelen än flyttar den.
    const ruta = el('div', { id: 'vaderval', style: 'display:flex;flex-direction:column;gap:7px;padding-top:7px' },
      el('label', { className: 'bara-dan', title: 'Gäller för alla som är inne' }, 'Väder ', val), el('label', {}, 'Ljudets volym ', volym), el('label', { className: 'kryss', title: 'Gäller bara den här datorn' }, av, ' Stäng av väder och ljud'));
    const klockan = document.getElementById('tid')?.closest('details'); if (!klockan) return document.getElementById('panel')?.append(ruta);
    klockan.querySelector('summary').textContent = 'Klocka, väder och stadsljud'; klockan.append(ruta);
    this.stoppruta = document.getElementById('tidstopp'); for (const x of [document.getElementById('tid'), this.stoppruta.closest('label')]) { x.classList.add('bara-dan'); x.title = 'Gäller för alla som är inne'; }
  }
  minns(nytt) { Object.assign(this.egna, nytt); try { localStorage.setItem('chattverse-vader', JSON.stringify(this.egna)); } catch { /* utan lagring gäller det tills sidan laddas om */ } }
  async satt(val) {
    this.eget = val;   // syns direkt här. Servern skickar det vidare till de andra.
    try { this.varld.rev.vader = this.svar = await hamta('/api/vader', { val }); this.eget = null; } catch { this.varld.sagTill('Vädret gick inte att spara, så det gäller bara här tills sidan laddas om.', 5000); }
  }

  // Ställer klockan för alla. Medan man drar i reglaget syns det direkt här, och det sparas när man har stannat.
  stallKlockan(tid, stopp) {
    const min = this.egenKlocka = { tid, vid: Date.now() / 1000 + this.skillnad, stopp }; clearTimeout(this.klocktid);
    this.klocktid = setTimeout(async () => {
      try { this.varld.rev.vader = this.svar = await hamta('/api/klocka', { tid: this.tiden(min), stopp }); if (this.egenKlocka === min) this.egenKlocka = null; }
      catch { this.varld.sagTill('Klockan gick inte att spara, så den gäller bara här tills sidan laddas om.', 5000); }
    }, 250);
  }
  tiden(k) { const { klockan = 12, dygn_minuter } = this.varld.data, sek = Date.now() / 1000 + this.skillnad; return ((k.tid ?? klockan) + (k.stopp ? 0 : (sek - k.vid) * 24 / ((dygn_minuter || 24) * 60)) + 24) % 24; }

  // ---------------------------------------------------------------- varje bild
  uppdatera(dt, igang) {
    const s = this.spelare, himmel = this.himmel, u = this.u; let rev = this.varld.rev.vader;
    if (rev && rev !== this.rev && rev.nu >= (this.svar?.nu ?? 0)) {   // ett svar som skickades före det senaste valet räknas inte
      const d = rev.nu - Date.now() / 1000; if (!this.rev || Math.abs(d - this.skillnad) > 0.3) this.skillnad = d;
      this.rev = rev; if (this.stoppruta && !this.egenKlocka) this.stoppruta.checked = !!rev.klocka?.stopp;
    }
    rev = this.rev; const klocka = this.egenKlocka ?? rev?.klocka; if (klocka && !himmel.stopp) himmel.tid = this.tiden(klocka);   // himmel.stopp fryser bara den egna, när man mäter
    const sek = Date.now() / 1000 + this.skillnad, val = this.eget ?? rev?.val ?? 'auto', auto = vaxlande(sek), mal = this.egna.av ? INGET : VADER[val] ?? auto;
    if (document.activeElement !== this.valj) this.valj.value = val;
    const text = `Växlar av sig självt (nu ${VADER[auto.val].namn.toLowerCase()})`; if (this.valj.options[0].textContent !== text) this.valj.options[0].textContent = text;
    if (!this.nu) this.nu = Object.fromEntries(DELAR.map(d => [d, mal[d]]));
    const k = 1 - Math.exp(-dt / (this.egna.av ? 0.3 : 4)), nu = this.nu; for (const d of DELAR) { nu[d] += (mal[d] - nu[d]) * k; if (Math.abs(nu[d] - mal[d]) < 1e-3) nu[d] = mal[d]; }

    // Vindbyarna kommer samtidigt hos alla. Det blåser från havet, in över staden.
    const by = this.by = nu.vind * (0.62 + 0.24 * Math.sin(sek * 0.37) * Math.sin(sek * 0.11) + 0.14 * Math.sin(sek * 0.9 + Math.sin(sek * 0.23) * 3)), fart = by * 7, p = this.kamera.position;
    u.vind.value.set(fart * 0.55, -fart * 0.83); this.um.flyt.value.addScaledVector(u.vind.value, -dt * 0.0007).addScalar(-dt * 0.0006);
    u.tid.value = (u.tid.value + dt) % 3600; u.fall.value = (u.fall.value + dt * FALL) % LADHOJD; u.driv.value.addScaledVector(u.vind.value, dt); u.driv.value.set(u.driv.value.x % (LADA * 600), u.driv.value.y % (LADA * 600)); u.kam.value.copy(p); u.syns.value = Math.min(1, 0.45 + nu.regn * 0.6);

    const ute = p.y > -1.5, regnar = ute && nu.regn > 0.01, blaser = ute && nu.vind > 0.55 && !himmel.lugn.matches;
    if (!this.egna.av && ute) this.takkarta.uppdatera(p);
    this.regn.visible = regnar; this.regn.geometry.instanceCount = Math.ceil(this.regn.antal * nu.regn);
    this.stank.visible = regnar && p.y < 14 && !himmel.lugn.matches; this.stank.geometry.instanceCount = Math.ceil(this.stank.antal * nu.regn);
    this.skrap.visible = blaser && p.y < 20; this.skrap.geometry.instanceCount = Math.ceil(this.skrap.antal * smoothstep(nu.vind, 0.55, 1));
    this.moln.visible = nu.moln > 0.02 || nu.dimma > 0.02; this.moln.position.copy(p);

    if ((this.nasta -= dt) <= 0) { this.nasta = 0.2; this.kannAv(p); }
    this.ljud.uppdatera(dt, this.egna.av || !igang || document.hidden ? 0 : this.egna.volym / 10, {
      ...nu, by, inne: this.inne, tak: this.tak, under: underJord(p.y), natt: himmel.u.natt.value, vrid: s.vrid, hav: this.hav, fabrik: this.fabrik, prat: this.pratar() });
  }

  // Hur instängt det är runt spelaren, och var havet och fabriken ligger.
  kannAv(p) {
    const { varld } = this, t = this.takkarta; this.tak = !this.egna.av && p.y > -1.5 && t.hojd(p.x, p.z) > p.y + 0.25 ? 1 : 0; this.inne = 0;
    if (this.tak) {   // väggar åt åtta håll. Under en markis eller ett träd hör man allt som vanligt.
      const nara = varld.hinder.filter(h => !h.inom && h.y1 > p.y && h.y0 < p.y && (h.gx - p.x) ** 2 + (h.gz - p.z) ** 2 < (Math.sqrt(h.r2) + 26) ** 2); let vaggar = 0;
      for (let i = 0; i < 8; i++) for (let a = 0.4; a < 26; a += 0.25) {
        const x = p.x + Math.sin(i * Math.PI / 4) * a, z = p.z + Math.cos(i * Math.PI / 4) * a;
        if (nara.some(h => { const dx = x - h.gx, dz = z - h.gz; return Math.abs(dx * h.cos - dz * h.sin - h.x) < h.hx + 0.13 && Math.abs(dx * h.sin + dz * h.cos - h.z) < h.hz + 0.13; })) { vaggar++; break; }
      }
      this.inne = smoothstep(vaggar / 8, 0.35, 0.85);
    }
    if (this.nyckel !== varld.byggnr) {
      this.nyckel = varld.byggnr; const alla = Object.values(varld.objekt), hav = alla.filter(o => (o.typ === 'yta' || o.typ === 'flak') && /^(havet|hamnen|hamnbass)/i.test(o.namn ?? ''));
      this.vatten = hav; this.fabriker = alla.filter(o => o.modell === 'fabrik');
    }
    const narmast = (lista, reserv) => lista.map(o => {   // kortaste vägen till objektets kant
      const v = (o.rot || 0) * Math.PI / 180, snurrat = Math.abs(Math.sin(v)) > 0.7, [b, , d] = o.storlek, hx = (snurrat ? d : b) / 2, hz = (snurrat ? b : d) / 2;
      const x = clamp(p.x, o.pos[0] - hx, o.pos[0] + hx) - p.x, z = clamp(p.z, o.pos[2] - hz, o.pos[2] + hz) - p.z; return { x, z, a: Math.hypot(x, z) };
    }).sort((a, b) => a.a - b.a)[0] ?? reserv;
    this.hav = narmast(this.vatten, { x: 0, z: 200, a: 200 }); this.fabrik = narmast(this.fabriker, { x: -120, z: -120, a: 170 });   // finns de inte hörs de ändå långt borta
  }
  // Rösterna går alltid före: 1 när någon pratar, lite mindre när en figur nära låter eller en ruta är öppen.
  pratar() {
    if (this.dialog.nu && !this.dialog.paus) return 1;
    if (document.querySelector('dialog[open]')) return 0.8;
    let hogst = 0; for (const s of this.liv.alla.values()) if (s.nod) hogst = Math.max(hogst, s.nod.v.gain.value);
    return clamp(hogst * 5, 0, 0.75);
  }

  // Anropas av himlen när den har räknat ut dygnets färger.
  farga(himmel, under) {
    const nu = this.nu; if (!nu) return;
    const { topp, horisont, natt } = himmel.u, um = this.um, gra = smoothstep(nu.moln, 0.45, 1), dis = nu.dimma * (this.spelare.flyger ? 0.25 : 1), lum = c => c.r * 0.25 + c.g * 0.6 + c.b * 0.15;
    const mot = (c, mal, k) => c.lerp(GRA.setRGB(mal * 0.95, mal * 1.0, mal * 1.05), k), dag = 1 - natt.value;
    const t0 = lum(topp.value), h0 = lum(horisont.value), ljust = (t0 * 0.45 + h0 * 0.55) * (1 - 0.3 * nu.regn - 0.12 * gra);
    mot(topp.value, ljust * 0.92, gra * 0.9); mot(horisont.value, ljust, gra * 0.85);
    if (nu.dimma > 0) { mot(horisont.value, lum(horisont.value) * (1 - 0.1 * dag) + 0.012, nu.dimma * 0.7); topp.value.lerp(horisont.value, nu.dimma * 0.9); }
    um.moln.value = nu.moln; um.dis.value = smoothstep(nu.dimma, 0.15, 0.9); um.disfarg.value.copy(horisont.value);
    const l = lum(horisont.value); um.ljusa.value.copy(horisont.value).lerp(GRA.setScalar(l * 1.12 + 0.05 * dag), 0.6); um.morka.value.copy(um.ljusa.value).multiplyScalar(0.72 - 0.1 * nu.regn);
    himmel.dimma.color.copy(horisont.value);
    const skugga = Math.max(gra, nu.dimma * 0.9); himmel.sol.intensity *= 1 - 0.82 * skugga; himmel.himmelsljus.intensity *= 1 - 0.16 * gra * dag - 0.14 * nu.regn; himmel.himmelsljus.color.lerp(GRA.set('#e6ecf2'), 0.6 * skugga);
    // Dimman tätnar jämnt för ögat om avståndet räknas i logaritmer. Under jord finns ingen.
    const d = dis * (1 - under), r = nu.regn * (1 - under) * (this.spelare.flyger ? 0.3 : 1), g = gra * 0.35 * (1 - under), inne = this.inne * (1 - under);
    himmel.dimma.near = lerp(120 * (1 - 0.55 * r - 0.3 * g), 2 + 9 * inne, Math.min(1, d * 1.15)); himmel.dimma.far = 520 * (72 / 520) ** d * (1 - 0.35 * r - 0.25 * g);
    this.lyktor = smoothstep(Math.max(nu.dimma, nu.regn * 0.8) + natt.value * 0.2, 0.6, 0.9) * 0.9;   // lyktorna tänds när det blir skumt
    this.u.ljus.value.copy(horisont.value).multiplyScalar(0.9).addScalar(0.035 + 0.14 * dag);
    const fukt = clamp(nu.dimma + nu.regn * 0.45, 0, 1) * (1 - under); this.gardar.visible = fukt > 0.05;
    if (this.gardar.visible) {
      const { position: p, styrka: s } = this.gardar.geometry.attributes; this.gardar.material.uniforms.hojd.value = innerHeight * Math.min(devicePixelRatio, 2);
      himmel.lampor.forEach((x, i) => { p.setXYZ(i, ...x.position); s.setX(i, himmel.varld.objekt[x.userData.id]?.typ === 'lykta' ? x.intensity / 85 * fukt * 0.24 : 0); }); p.needsUpdate = s.needsUpdate = true;
    }
    const spegel = nu.moln + nu.dimma + nu.regn; if (Math.abs(spegel - this.spegel) > 0.15) { this.spegel = spegel; himmel.speglad = null; }   // det blanka ska spegla den nya himlen
  }
}
const GRA = new THREE.Color();
