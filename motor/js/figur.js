// Figurernas utseende. Utan egna val ser de ut som från början.
import * as THREE from 'three';

export const HUD = '#e3c4a4', HAR = '#33363f', BYXOR = '#33363f';
export const FRISYRER = ['Kort', 'Långt', 'Page', 'Tuppkam', 'Skallig'];
export const TILLBEHOR = {
  halsband: ['Halsband', '#e8b923'], glasogon: ['Glasögon', '#1d1d1f'], hatt: ['Hatt', '#4a3528'], keps: ['Keps', '#c0392b'], skagg: ['Skägg', '#4a3528'],
  mustasch: ['Mustasch', '#33363f'], halsduk: ['Halsduk', '#c0392b'], slips: ['Slips', '#8a1f2b'], forklade: ['Förkläde', '#f2efe6'], ryggsack: ['Ryggsäck', '#3d5a80'],
};

export function byggFigur(varld, g, o, id) {
  const [b, h] = o.storlek, m = varld.matAv(o), hud = varld.mat(o.hud || HUD), har = varld.mat(o.harfarg || HAR), byxor = varld.mat(o.byxfarg || BYXOR), ogon = varld.mat('#33363f');
  const kropp = (mat, matt, plats, fast = false) => varld.lada(g, id, mat, matt, plats, fast);
  for (const s of [-1, 1]) kropp(byxor, [b * 0.2, h * 0.3, b * 0.22], [s * b * 0.13, 0, 0]);
  kropp(m, [b * 0.55, h * 0.36, b * 0.34], [0, h * 0.3, 0], true);
  for (const s of [-1, 1]) kropp(m, [b * 0.14, h * 0.32, b * 0.2], [s * b * 0.36, h * 0.32, 0]);
  // Huvudet är klippt vid munnen, så att överdelen kan röra sig när figuren pratar.
  kropp(hud, [b * 0.44, h * 0.1, b * 0.4], [0, h * 0.67, 0]);
  const topp = new THREE.Group(); topp.name = 'huvud'; topp.position.y = h * 0.775; g.add(topp);
  const huvud = (mat, bb, hh, dd, x, y, z) => { const q = new THREE.Mesh(new THREE.BoxGeometry(bb, hh, dd), mat); q.position.set(x, y + hh / 2, z); q.castShadow = true; topp.add(q); };
  huvud(hud, b * 0.44, h * 0.16, b * 0.4, 0, 0, 0);
  for (const s of [-1, 1]) huvud(ogon, b * 0.05, h * 0.03, 0.02, s * b * 0.1, h * 0.07, b * 0.2);

  const f = o.frisyr || 'Kort', t = o.tillbehor || {}, fargen = k => t[k] && varld.mat(t[k]);
  if (f === 'Tuppkam') huvud(har, b * 0.09, h * 0.11, b * 0.42, 0, h * 0.14, 0);
  else if (f !== 'Skallig') huvud(har, b * 0.47, h * 0.06, b * 0.43, 0, h * 0.15, 0);
  if (f === 'Långt' || f === 'Page') {
    const ner = f === 'Långt' ? h * 0.2 : h * 0.07;
    huvud(har, b * 0.47, h * 0.16 + ner, b * 0.07, 0, -ner, -b * 0.21);
    for (const s of [-1, 1]) huvud(har, b * 0.05, h * 0.16 + ner, b * 0.24, s * b * 0.235, -ner, -b * 0.1);
  }
  let c;
  if ((c = fargen('hatt'))) { huvud(c, b * 0.78, h * 0.02, b * 0.74, 0, h * 0.18, 0); huvud(c, b * 0.49, h * 0.12, b * 0.45, 0, h * 0.18, 0); }
  if ((c = fargen('keps'))) { huvud(c, b * 0.49, h * 0.075, b * 0.45, 0, h * 0.145, 0); huvud(c, b * 0.4, h * 0.015, b * 0.24, 0, h * 0.145, b * 0.3); }
  if ((c = fargen('mustasch'))) huvud(c, b * 0.24, h * 0.02, b * 0.04, 0, h * 0.008, b * 0.205);
  if ((c = fargen('glasogon'))) {
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(b * 0.065, b * 0.011, 6, 20), c); r.position.set(s * b * 0.1, h * 0.085, b * 0.225); topp.add(r); huvud(c, b * 0.012, h * 0.01, b * 0.24, s * b * 0.224, h * 0.085, b * 0.1); }
    huvud(c, b * 0.07, h * 0.008, b * 0.012, 0, h * 0.087, b * 0.225);
    for (const s of [-1, 1]) huvud(c, b * 0.06, h * 0.008, b * 0.012, s * b * 0.195, h * 0.087, b * 0.22);
  }
  if ((c = fargen('skagg'))) { kropp(c, [b * 0.46, h * 0.075, b * 0.1], [0, h * 0.655, b * 0.17]); kropp(c, [b * 0.26, h * 0.05, b * 0.08], [0, h * 0.615, b * 0.17]); }
  if ((c = fargen('halsduk'))) { kropp(c, [b * 0.5, h * 0.045, b * 0.46], [0, h * 0.64, 0]); kropp(c, [b * 0.11, h * 0.2, b * 0.05], [b * 0.12, h * 0.45, b * 0.195]); }
  if ((c = fargen('slips'))) { kropp(c, [b * 0.07, h * 0.035, b * 0.03], [0, h * 0.62, b * 0.175]); kropp(c, [b * 0.09, h * 0.19, b * 0.02], [0, h * 0.43, b * 0.175]); }
  if ((c = fargen('forklade'))) kropp(c, [b * 0.46, h * 0.36, b * 0.02], [0, h * 0.2, b * 0.18]);
  if ((c = fargen('ryggsack'))) kropp(c, [b * 0.4, h * 0.27, b * 0.18], [0, h * 0.36, -b * 0.26]);
  if ((c = fargen('halsband'))) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(b * 0.17, b * 0.014, 8, 32), c); r.rotation.x = -0.75; r.position.set(0, h * 0.655, b * 0.085); g.add(r);
    const p = new THREE.Mesh(new THREE.SphereGeometry(b * 0.035, 12, 8), c); p.position.set(0, h * 0.655 - b * 0.14, b * 0.215); g.add(p);
  }
}
