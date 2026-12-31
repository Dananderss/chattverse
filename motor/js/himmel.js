// Himmel, sol och gatlyktor. Ett dygn tar 24 minuter: en timme i världen är en minut.
import * as THREE from 'three';
import { ljus } from './varld.js';
import { underJord } from './underjord.js';

const F = (...x) => x.map(c => new THREE.Color(c));
//            solhöjd  topp       horisont   ljusfärg   solstyrka  himmelsljus
const LAGEN = [
  [-0.30, ...F('#070b1c', '#141b33', '#8fa3d8'), 0.55, 0.85],
  [-0.05, ...F('#1d2a55', '#7a5a78', '#9a8fc0'), 0.45, 0.95],
  [ 0.08, ...F('#4a72b0', '#f0a878', '#ffbd8a'), 1.30, 1.10],
  [ 0.35, ...F('#4d8fd6', '#cfe0ea', '#fff3df'), 2.60, 1.60],
];

// Varje lykta har ett eget liv: styrkan driver långsamt, och ibland blinkar, flimrar eller dämpas den.
// Ungefär var tolfte har glappkontakt och gör det oftare. Går inte att ställa in, det är bara så lyktor är.
class Lampliv {
  constructor(id) {
    let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    this.fas = h % 628 / 100; this.snitt = h % 12 === 5 ? 35 : 240; this.tid = 0; this.vantan();
  }
  vantan() { this.nasta = -Math.log(1 - Math.random() * 0.98) * this.snitt + 4; this.typ = null; }
  steg(dt, lugn) {
    this.tid += dt; this.nasta -= dt;
    const drift = 0.97 + 0.03 * Math.sin(this.tid * 0.7 + this.fas) * Math.sin(this.tid * 0.23 + this.fas * 2);
    if (this.nasta > 0) return drift;
    if (!this.typ) { const s = Math.random(); this.typ = lugn || s > 0.7 ? 'dampas' : s > 0.35 ? 'flimrar' : 'blinkar'; this.langd = { dampas: 5, flimrar: 1.6, blinkar: 0.45 }[this.typ] * (0.7 + Math.random() * 0.8); this.t = 0; this.niva = 1; this.byte = 0; }
    if ((this.t += dt) > this.langd) { this.vantan(); return drift; }
    if (this.typ === 'dampas') return drift * (1 - 0.35 * Math.sin(this.t / this.langd * Math.PI));
    if ((this.byte -= dt) <= 0) { this.byte = 0.05 + Math.random() * 0.14; this.niva = this.typ === 'blinkar' ? (this.niva < 0.6 ? 1 : 0.4) : 0.55 + Math.random() * 0.45; }
    return drift * this.niva;
  }
}

export class Himmel {
  constructor(scen, varld, rit) {
    this.varld = varld; this.liv = new Map(); this.lugn = matchMedia('(prefers-reduced-motion: reduce)'); this.tid = 12; this.stopp = false;
    this.u = { topp: { value: new THREE.Color() }, horisont: { value: new THREE.Color() }, solRiktning: { value: new THREE.Vector3() }, natt: { value: 0 } };
    this.dom = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 20), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 r; void main(){ r=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 r; uniform vec3 topp,horisont,solRiktning; uniform float natt;
        float slump(vec3 p){ return fract(sin(dot(p,vec3(12.99,78.23,37.72)))*43758.55); }
        void main(){ vec3 d=normalize(r);
          vec3 f=mix(horisont,topp,pow(clamp(d.y,0.,1.),.55));
          float s=dot(d,solRiktning);
          f+=vec3(1.,.8,.5)*(smoothstep(.9985,.9992,s)+.25*pow(max(s,0.),60.)*(1.-natt));
          f+=vec3(.75,.8,.9)*smoothstep(.9989,.9993,-s)*natt;
          f+=step(.9993,slump(floor(d*380.)))*natt*smoothstep(.02,.25,d.y)*.8;
          gl_FragColor=vec4(f,1.);
          #include <colorspace_fragment>
        }` }));
    this.dom.renderOrder = -1; scen.add(this.dom);
    this.pmrem = new THREE.PMREMGenerator(rit); this.spegelscen = new THREE.Scene(); this.spegelscen.add(new THREE.Mesh(this.dom.geometry, this.dom.material)); this.speglad = null;
    this.himmelsljus = new THREE.HemisphereLight('#fff', '#8a8272', 1); scen.add(this.himmelsljus);
    this.sol = new THREE.DirectionalLight('#fff', 2); this.sol.castShadow = true;
    this.sol.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sol.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 });
    this.sol.shadow.bias = -0.0006; this.sol.shadow.normalBias = 0.06;
    scen.add(this.sol, this.sol.target);
    scen.fog = this.dimma = new THREE.Fog('#fff', 120, 520);
    // Åtta riktiga ljuskällor flyttas till de närmaste lyktorna. Fler gör motorn långsam.
    this.lampor = Array.from({ length: 8 }, () => { const l = new THREE.PointLight('#ffc983', 0, 22, 1.4); scen.add(l); return l; });
    this.nasta = 0;
  }

  // Lyktorna är tända 18.30-08.00. Halvtimmen före och efter flimrar de igång och tonar ut.
  lyktstyrka(t) {
    if (t >= 18.5 || t < 8) return 1;
    if (t >= 8.5 && t < 18) return 0;
    if (t < 8.5) return 1 - (t - 8) / 0.5;
    const k = (t - 18) / 0.5;
    return Math.sin(t * 900) + Math.sin(t * 2170) > 1.4 - 3 * k ? k : k * 0.15;
  }

  // Himlen som blanka ytor speglar. Görs om när klockan har gått några minuter.
  spegla() {
    if (this.speglad !== null && Math.abs(this.tid - this.speglad) < 0.12) return;
    this.speglad = this.tid; const ny = this.pmrem.fromScene(this.spegelscen, 0, 1, 1000);
    this.varld.material.nyOmgivning(ny.texture); this.spegelbild?.dispose(); this.spegelbild = ny;
  }

  armaturstyrka(o, natt) { if (o.pos[1] < -1) natt = 1; return (o.ljusstyrka ?? 5) * (o.tand === 'Släckt' ? 0 : o.tand === 'När det är mörkt' ? natt : 1); }

  uppdatera(dt, kamera) {
    if (!this.stopp) this.tid = (this.tid + dt * 24 / ((this.varld.data.dygn_minuter || 24) * 60)) % 24;
    const v = (this.tid - 7) / 12 * Math.PI, h = Math.sin(v);   // upp 07, ner 19
    const riktning = this.u.solRiktning.value.set(Math.cos(v), h, 0.35).normalize();
    let i = 0; while (i < LAGEN.length - 2 && h > LAGEN[i + 1][0]) i++;
    const a = LAGEN[i], b = LAGEN[i + 1], k = THREE.MathUtils.clamp((h - a[0]) / (b[0] - a[0]), 0, 1);
    this.u.topp.value.lerpColors(a[1], b[1], k); this.u.horisont.value.lerpColors(a[2], b[2], k);
    this.dimma.color.copy(this.u.horisont.value);
    this.sol.color.lerpColors(a[3], b[3], k);
    this.himmelsljus.color.lerpColors(a[3], b[3], k).lerp(new THREE.Color('#fff'), 0.4);
    this.himmelsljus.intensity = a[5] + (b[5] - a[5]) * k;
    this.u.natt.value = THREE.MathUtils.smoothstep(-h, -0.05, 0.25);
    const nedgang = THREE.MathUtils.smoothstep(Math.abs(h), 0, 0.08);   // mjuk växling mellan sol och måne
    this.sol.intensity = (a[4] + (b[4] - a[4]) * k) * nedgang;
    // Under jord når varken sol eller himmel. I byggläget finns ett svagt arbetsljus, så att man ser vad man gör.
    const under = underJord(kamera.position.y); this.sol.intensity *= 1 - under; this.himmelsljus.intensity *= 1 - under * (this.arbetsljus ? 0.35 : 0.95); this.varld.material.skymning(under);
    this.vader?.farga(this, under);   // moln, regn och dimma, se vader.js
    this.dom.position.copy(kamera.position);
    const vidd = kamera.position.y > 40 ? 230 : 70, c = this.sol.shadow.camera; if (c.right !== vidd) { Object.assign(c, { left: -vidd, right: vidd, top: vidd, bottom: -vidd, far: vidd > 70 ? 600 : 320 }); c.updateProjectionMatrix(); }   // högt upp ser man hela staden
    // Skuggkameran flyttas i steg, så att skuggorna inte darrar när man går.
    const m = this.sol.target.position.set(Math.round(kamera.position.x / 4) * 4, 0, Math.round(kamera.position.z / 4) * 4);
    this.sol.position.copy(riktning).multiplyScalar(h < 0 ? -1 : 1).setY(Math.max(0.12, Math.abs(riktning.y))).multiplyScalar(vidd > 70 ? 300 : 150).add(m);

    const styrka = Math.max(this.lyktstyrka(this.tid), this.vader?.lyktor ?? 0);
    for (const [id, g] of this.varld.grupper) if (g.userData.lampa) {
      if (!this.liv.has(id)) this.liv.set(id, new Lampliv(id));
      const l = this.liv.get(id); l.nu = l.steg(dt, this.lugn.matches); g.userData.lampa.material.emissiveIntensity = styrka * 2.2 * l.nu;
    }
    for (const m of this.varld.material.fonster) m.emissiveIntensity = styrka * 0.9;
    this.spegla();
    for (const [id, g] of this.varld.grupper) if (g.userData.ror) { const s = this.armaturstyrka(this.varld.objekt[id], styrka); for (const r of g.userData.ror) r.material.emissiveIntensity = Math.min(1.6, 0.3 * s); }
    if ((this.nasta -= dt) <= 0) {
      this.nasta = 0.25;
      const p = new THREE.Vector3(), lista = [], armaturer = [...this.varld.grupper].filter(([, g]) => g.userData.ror);
      for (const [id, g] of this.varld.grupper) if (this.varld.objekt[id].typ === 'lykta' || this.varld.objekt[id].typ === 'hus' || g.userData.ror || (g.userData.hiss && !this.varld.objekt[id].osynlig)) {
        const o = this.varld.objekt[id];   // hus har en lampa i taket, tills man sätter upp en egen armatur
        if (o.typ === 'hus' && armaturer.some(([, a]) => { const l = g.worldToLocal(a.position.clone()); return Math.abs(l.x) < o.storlek[0] / 2 && Math.abs(l.z) < o.storlek[2] / 2 && l.y > 0 && l.y < o.storlek[1]; })) continue;
        if (g.userData.ror) { lista.push([o.tand === 'Släckt' ? Infinity : g.position.distanceToSquared(kamera.position), g.position.clone(), 5, id, o.ljusfarg || '#fff1d6']); continue; }
        if (g.userData.hiss) { p.copy(g.position).y += g.userData.hiss.y + 2.2; lista.push([p.distanceToSquared(kamera.position), p.clone(), 1.6, id, o.ljusfarg || '#fff1d6']); continue; }
        if (o.typ === 'hus') p.set(o.pos[0], o.pos[1] + o.storlek[1] - 0.8, o.pos[2]);
        else g.getObjectByName('lampa').getWorldPosition(p);
        lista.push([p.distanceToSquared(kamera.position), p.clone(), o.typ === 'hus' ? 40 : 85, id]);
      }
      // Marken stoppar inte ljuset, så lampor på andra sidan den räknas sist.
      const y = kamera.position.y; if (y < -1.2 || y > 1) for (const x of lista) if ((x[1].y < 0) !== (y < 0)) x[0] += 1e7;
      lista.sort((x, y) => x[0] - y[0]);
      this.lampor.forEach((l, n) => { l.userData.pa = lista[n]?.[0] < 1e7; if (lista[n]) { l.userData.max = lista[n][2]; l.userData.id = lista[n][3]; l.color.set(lista[n][4] || '#ffc983'); l.position.copy(lista[n][1]).y -= 0.3; } });
    }
    for (const l of this.lampor) { const o = this.varld.objekt[l.userData.id]; l.intensity = !l.userData.pa || !o ? 0 : o.typ === 'armatur' || o.typ === 'hiss' ? l.userData.max * this.armaturstyrka(o, styrka) : styrka * l.userData.max * (this.liv.get(l.userData.id)?.nu ?? 1); }
  }
}
