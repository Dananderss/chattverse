// Himmel, sol och gatlyktor. Ett dygn tar 24 minuter: en timme i världen är en minut.
import * as THREE from 'three';
import { ljus } from './varld.js';

const F = (...x) => x.map(c => new THREE.Color(c));
//            solhöjd  topp       horisont   ljusfärg   solstyrka  himmelsljus
const LAGEN = [
  [-0.30, ...F('#070b1c', '#141b33', '#8fa3d8'), 0.55, 0.85],
  [-0.05, ...F('#1d2a55', '#7a5a78', '#9a8fc0'), 0.45, 0.95],
  [ 0.08, ...F('#4a72b0', '#f0a878', '#ffbd8a'), 1.30, 1.10],
  [ 0.35, ...F('#4d8fd6', '#cfe0ea', '#fff3df'), 2.60, 1.60],
];

export class Himmel {
  constructor(scen, varld) {
    this.varld = varld; this.tid = 12; this.stopp = false;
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
    this.dom.position.copy(kamera.position);
    // Skuggkameran flyttas i steg, så att skuggorna inte darrar när man går.
    const m = this.sol.target.position.set(Math.round(kamera.position.x / 4) * 4, 0, Math.round(kamera.position.z / 4) * 4);
    this.sol.position.copy(riktning).multiplyScalar(h < 0 ? -1 : 1).setY(Math.max(0.12, Math.abs(riktning.y))).multiplyScalar(150).add(m);

    const styrka = this.lyktstyrka(this.tid);
    ljus.lampa.emissiveIntensity = styrka * 2.2;
    ljus.fonster.emissiveIntensity = styrka * 0.9;
    if ((this.nasta -= dt) <= 0) {
      this.nasta = 0.25;
      const p = new THREE.Vector3(), lista = [];
      for (const [id, g] of this.varld.grupper) if (this.varld.objekt[id].typ === 'lykta' || this.varld.objekt[id].typ === 'hus') {
        const o = this.varld.objekt[id];   // hus har en lampa i taket
        if (o.typ === 'hus') p.set(o.pos[0], o.pos[1] + o.storlek[1] - 0.8, o.pos[2]);
        else g.getObjectByName('lampa').getWorldPosition(p);
        lista.push([p.distanceToSquared(kamera.position), p.clone(), o.typ === 'hus' ? 40 : 85]);
      }
      lista.sort((x, y) => x[0] - y[0]);
      this.lampor.forEach((l, n) => { l.userData.pa = !!lista[n]; if (lista[n]) { l.userData.max = lista[n][2]; l.position.copy(lista[n][1]).y -= 0.3; } });
    }
    for (const l of this.lampor) l.intensity = l.userData.pa ? styrka * l.userData.max : 0;
  }
}
