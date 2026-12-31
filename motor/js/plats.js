// Platserna i staden: vilka som finns, var det är ledigt på dem och vad "placera detta i Gruvan" betyder.
import * as THREE from 'three';
import { paYtan } from './mark.js';

const MARGINAL = 0.35, HOJD = 0.25;   // lägre saker än så, till exempel mattor, går att ställa något på
const grad = THREE.MathUtils.degToRad;

// [[id, namn]] i bokstavsordning: hus och områden med skylt, och torget.
export function platser(varld) {
  return Object.entries(varld.objekt).filter(([id, o]) => o.typ === 'rum' || ['hus', 'yta', 'flak'].includes(o.typ) && (o.skylt || id === 'torget'))
    .map(([id, o]) => [id, o.namn]).sort((a, b) => a[1].localeCompare(b[1], 'sv', { numeric: true }));
}

// Första lediga stället för objektet o på platsen, räknat från mitten. Ger [x, y, z] eller null om det är fullt.
export function ledigt(varld, o, platsId, utom = null) {
  const p = varld.objekt[platsId], [pb, ph, pd] = p.storlek, hus = p.typ === 'hus' || p.typ === 'rum', golv = p.pos[1] + (hus ? 0.1 : ph);
  const v = grad(p.rot || 0), cos = Math.cos(v), sin = Math.sin(v), ut = (x, z) => [p.pos[0] + x * cos + z * sin, p.pos[2] - x * sin + z * cos];
  const halv = r => { const c = Math.abs(Math.cos(r)), s = Math.abs(Math.sin(r)), [b, , d] = o.storlek; return [(b * c + d * s) / 2, (b * s + d * c) / 2]; };
  const [lx, lz] = halv(grad(o.rot || 0) - v), [hx, hz] = halv(grad(o.rot || 0)), kant = hus ? 0.45 : 0.3;
  const mx = pb / 2 - kant - lx, mz = pd / 2 - kant - lz;
  if (mx < 0 || mz < 0 || (hus && o.storlek[1] > ph)) return null;
  const vagen = [];
  for (const [id, g] of varld.grupper) {
    if (id === utom || id === platsId || varld.objekt[id].typ === 'scen') continue;
    const b = new THREE.Box3().setFromObject(g);
    if (b.isEmpty()) { const [w, h, d] = varld.objekt[id].storlek, r = Math.hypot(w, d) / 2; b.set(new THREE.Vector3(-r, 0, -r).add(g.position), new THREE.Vector3(r, h, r).add(g.position)); }   // modellen är inte hämtad än
    if (b.max.y > golv + HOJD && b.min.y < golv + o.storlek[1]) vagen.push(b);
  }
  const prov = [];
  const led = m => { const n = Math.floor(m / 0.5), ut = []; for (let i = -n; i <= n; i++) ut.push(i * 0.5); return ut; };
  for (const x of led(mx)) for (const z of led(mz)) if (!(hus && z + lz > pd / 2 - 2.2 && Math.abs(x) - lx < 1.4)) prov.push([Math.hypot(x, z), x, z]);   // dörren hålls fri
  for (const [, x, z] of prov.sort((a, b) => a[0] - b[0])) {
    const [wx, wz] = ut(x, z); if (p.typ === 'flak' && ![[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => paYtan(p, wx + a * hx, wz + b * hz))) continue;
    if (vagen.some(b => b.min.x < wx + hx + MARGINAL && b.max.x > wx - hx - MARGINAL && b.min.z < wz + hz + MARGINAL && b.max.z > wz - hz - MARGINAL)) continue;
    const s = new THREE.Raycaster(new THREE.Vector3(wx, golv + HOJD + 0.05, wz), new THREE.Vector3(0, -1, 0));
    const y = s.intersectObjects([...varld.grupper].filter(([id]) => id !== utom && varld.objekt[id].typ !== 'scen').map(([, g]) => g), true)[0]?.point.y ?? golv;
    return [wx, y, wz].map(n => Math.round(n * 100) / 100);
  }
  return null;
}

// "placera detta i Gruvan" ger { plats: id }. Vet man inte vart ger det null, och då får Mäklaren tolka i stället.
const VERB = /^(?:kan du |snälla )?(?:placera|flytta|ställ|sätt|lägg)\s+(?:in\s+)?(?:(?:detta|det|den|de)(?:\s+här)?(?:\s+(?:föremålet|föremål|objektet|objekt|saken))?|föremålet|objektet)\s+(?:in\s+)?(?:i|på|till|vid|hos)\s+(.+?)(?:,?\s+tack)?[\s.!]*$/i;
export function tolkaFlytt(text, varld) {
  const m = text.trim().match(VERB); if (!m) return null;
  const mal = m[1].toLowerCase().replace(/^["”]|["”]$/g, ''), alla = platser(varld);
  const traff = alla.find(([, n]) => n.toLowerCase() === mal) ?? alla.find(([, n]) => { const p = n.toLowerCase(); return ['en', 'et', 'n', 't'].some(s => p + s === mal) || p.replace(/er$/, 'ret') === mal; });
  return traff ? { plats: traff[0], namn: traff[1] } : null;
}
