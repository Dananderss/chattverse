// Mjuka linjer och ytor ur några få punkter. Används både av kartan och av världen. Punkter är [x, z] i meter.

// En kurva genom alla punkter. sluten knyter ihop ändarna.
export function mjuk(p, sluten = false, steg = 6) {
  if (p.length < 3) return p.map(q => [...q]);
  const n = p.length, vid = i => sluten ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))], ut = [];
  for (let i = 0; i < (sluten ? n : n - 1); i++) {
    const [a, b, c, d] = [vid(i - 1), vid(i), vid(i + 1), vid(i + 2)];
    // Tangenterna kortas efter bitens längd, så att ojämnt utspridda punkter inte ger öglor.
    const l = Math.hypot(c[0] - b[0], c[1] - b[1]), t = (u, v) => { const x = v[0] - u[0], z = v[1] - u[1], m = Math.hypot(x, z) || 1; return [x / m * l, z / m * l]; }, t0 = t(a, c), t1 = t(b, d);
    for (let s = 0; s < steg; s++) {
      const u = s / steg, u2 = u * u, u3 = u2 * u, h = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2];
      ut.push([0, 1].map(k => h[0] * b[k] + h[1] * t0[k] + h[2] * c[k] + h[3] * t1[k]));
    }
  }
  if (!sluten) ut.push([...p[n - 1]]);
  return ut;
}

// Tar bort punkter som inte gör någon skillnad större än tolerans (Ramer-Douglas-Peucker).
export function forenkla(p, tolerans) {
  if (p.length < 3) return p;
  const [a, b] = [p[0], p.at(-1)]; let langst = 0, vid = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = avstand(p[i], a, b); if (d > langst) { langst = d; vid = i; } }
  return langst <= tolerans ? [a, b] : [...forenkla(p.slice(0, vid + 1), tolerans).slice(0, -1), ...forenkla(p.slice(vid), tolerans)];
}
export function avstand([x, z], [ax, az], [bx, bz]) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)) : 0;
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}

export function inuti([x, z], p) {
  let ja = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ja = !ja;
  return ja;
}
export function ruta(p) { const x = p.map(q => q[0]), z = p.map(q => q[1]); return [Math.min(...x), Math.min(...z), Math.max(...x), Math.max(...z)]; }
export function mitten(p) { const [a, b, c, d] = ruta(p); return [(a + c) / 2, (b + d) / 2]; }
export function ytan(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; }
