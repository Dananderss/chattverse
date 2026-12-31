// Material med samma egenskaper som i Blenders Principled BSDF: roughness, metallic, alpha och emission.
import * as THREE from 'three';

export const STANDARD = { roughness: 1, metallic: 0, alpha: 1, emission: 0 };
export const FONSTER = { farg: '#5a6c7c', roughness: 0.3, metallic: 0, alpha: 1 };
export const FORVAL = {
  Matt: {}, Halvblank: { roughness: 0.5 }, Plast: { roughness: 0.25 }, Lack: { roughness: 0.08 }, Metall: { roughness: 0.35, metallic: 1 },
  Krom: { roughness: 0.03, metallic: 1 }, Glas: { roughness: 0.05, alpha: 0.25 }, Neon: { emission: 2.5 },
};

// Genomskinliga ytor tonar bara bort färgen. Reflexerna behåller full styrka, som på riktigt glas.
function klararGlas(m) {
  m.transparent = true; m.depthWrite = false; m.premultipliedAlpha = true;
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader
      .replace('#include <opaque_fragment>', 'outgoingLight = (totalDiffuse + totalEmissiveRadiance) * diffuseColor.a + totalSpecular;\n#include <opaque_fragment>')
      .replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, smoothstep(fogNear, fogFar, vFogDepth));\n#endif')
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.customProgramCacheKey = () => 'glas';
}

export class Materialen {
  constructor(textur) { this.textur = textur; this.alla = new Map(); this.blanka = new Set(); this.fonster = new Set(); this.omgivning = null; }

  hamta(farg, textur, e = {}) {
    const v = Object.fromEntries(Object.entries(STANDARD).map(([k, s]) => [k, e[k] ?? s]));
    const nyckel = [farg, textur || '', ...Object.values(v)].join('|');
    if (!this.alla.has(nyckel)) {
      const enkel = Object.entries(STANDARD).every(([k, s]) => v[k] === s), map = textur ? this.textur(textur) : null;
      this.alla.set(nyckel, enkel ? new THREE.MeshLambertMaterial({ color: farg, map }) : this.blank({ color: farg, map }, v));
    }
    return this.alla.get(nyckel);
  }
  glasruta(e = {}) {
    const v = { ...FONSTER, ...e }, nyckel = `fonster|${Object.values(v).join('|')}`;
    if (!this.alla.has(nyckel)) { const m = this.blank({ color: v.farg }, { ...v, emission: 0 }); m.emissive.set('#ffc873'); this.fonster.add(m); this.alla.set(nyckel, m); }
    return this.alla.get(nyckel);
  }
  blank(bas, v) {
    const m = new THREE.MeshStandardMaterial({ ...bas, roughness: v.roughness, metalness: v.metallic, opacity: v.alpha, emissive: v.emission ? bas.color : '#000000', emissiveMap: v.emission ? bas.map ?? null : null, emissiveIntensity: v.emission,
      envMap: this.omgivning, envMapIntensity: Math.max(v.metallic, 1 - v.roughness) });
    if (v.alpha < 1) klararGlas(m);
    m.userData.spegling = m.envMapIntensity; m.envMapIntensity *= 1 - 0.9 * (this.morkt ?? 0); this.blanka.add(m); return m;
  }
  // Under jord speglas nästan ingen himmel.
  skymning(k) { if (k === this.morkt) return; this.morkt = k; for (const m of this.blanka) m.envMapIntensity = m.userData.spegling * (1 - 0.9 * k); }
  // Himlen speglas i allt som är blankt.
  nyOmgivning(t) { const forsta = !this.omgivning; this.omgivning = t; for (const m of this.blanka) { if (!m.envMap || forsta) m.needsUpdate = true; m.envMap = t; } }
}
