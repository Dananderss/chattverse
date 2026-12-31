// Mätaren, som visas med ?mat i adressen. Visar bildfrekvens, ritanrop och trianglar, och jämför med och utan samla.js.

const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const tal = x => Math.round(x).toLocaleString('sv-SE'), tiondel = x => x.toLocaleString('sv-SE', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const SEKUNDER = +new URLSearchParams(location.search).get('mat') || 12;   // ?mat=30 mäter längre

export function visa(verse) {
  const { rit, samla, spelare, varld, himmel } = verse, gl = rit.getContext(), tidtagning = gl.getExtension('EXT_disjoint_timer_query_webgl2'), kort = gl.getExtension('WEBGL_debug_renderer_info');
  const text = el('pre', { style: 'margin:0 0 8px;font:12px/1.5 Consolas,monospace;white-space:pre-wrap' }), knapp = el('button', { textContent: 'Mät', style: 'color:inherit' }), byt = el('button', { textContent: 'Av och på', style: 'color:inherit' }), kopiera = el('button', { textContent: 'Kopiera', style: 'color:inherit', hidden: true });
  document.body.append(el('div', { style: 'position:fixed;left:12px;top:60px;z-index:50;max-width:430px;padding:10px;border-radius:8px;background:#16181ce6;color:#fff' }, text, el('div', { style: 'display:flex;gap:6px;color:#16181c' }, knapp, byt, kopiera)));
  let bilder = [], fragor = [], matning = null, resultat = '';

  // Grafikkortets tid mäts för sig, eftersom bildfrekvensen aldrig blir högre än skärmens.
  const rita = rit.render.bind(rit);
  rit.render = (scen, kamera) => {
    if (rit.getRenderTarget()) return rita(scen, kamera);
    const f = tidtagning && fragor.length < 8 ? gl.createQuery() : null, t = performance.now();
    if (f) gl.beginQuery(tidtagning.TIME_ELAPSED_EXT, f);
    rita(scen, kamera);
    if (f) { gl.endQuery(tidtagning.TIME_ELAPSED_EXT); fragor.push(f); }
    nu.rit = performance.now() - t; nu.anrop = rit.info.render.calls; nu.trianglar = rit.info.render.triangles;
  };
  const nu = { rit: 0, anrop: 0, trianglar: 0, gpu: null }; let forra = performance.now(), visad = 0;
  const varv = t => {
    requestAnimationFrame(varv);
    while (fragor.length && gl.getQueryParameter(fragor[0], gl.QUERY_RESULT_AVAILABLE)) { const f = fragor.shift(); if (!gl.getParameter(tidtagning.GPU_DISJOINT_EXT)) { nu.gpu = gl.getQueryParameter(f, gl.QUERY_RESULT) / 1e6; matning?.gpu.push(nu.gpu); } gl.deleteQuery(f); }
    const dt = t - forra; forra = t; if (dt <= 0) return; bilder.push(dt); if (bilder.length > 60) bilder.shift();
    if (matning) { matning.dt.push(dt); for (const k of ['rit', 'anrop', 'trianglar']) matning[k].push(nu[k]); }
    if (t - visad < 300) return; visad = t;
    const m = samla.matt(), snitt = bilder.reduce((a, b) => a + b, 0) / bilder.length;
    text.textContent = `${tal(1000 / snitt)} bilder/s   processor ${tiondel(nu.rit)} ms   grafikkort ${nu.gpu == null ? 'mäts inte här' : `${tiondel(nu.gpu)} ms`}\n${tal(nu.anrop)} ritanrop   ${tal(nu.trianglar)} trianglar   ${Object.keys(varld.objekt).length} objekt\nBuntar ${samla.pa ? `på, ${tal(m.delritningar)} delritningar${m.vantar ? `, förbereder ${m.vantar} former` : ''}` : 'av'}${resultat ? `\n\n${resultat}` : ''}`;
  };
  requestAnimationFrame(varv);

  // Samma väg varje gång: ett varv genom staden i ögonhöjd och sedan ett ovanför den.
  const vag = k => {
    const g = Object.values(varld.objekt).filter(o => o.typ !== 'yta'), r = Math.min(90, Math.max(20, ...g.map(o => Math.abs(o.pos[0])))) * 0.6, v = k * 4 * Math.PI, hogt = k > 0.5;
    spelare.pos.set(Math.sin(v) * r, hogt ? 25 : 0.2, Math.cos(v) * r); spelare.vrid = v + (hogt ? 0 : 0.6); spelare.lut = hogt ? -0.35 : 0; spelare.hast.set(0, 0, 0);
  };
  const vanta = ms => new Promise(r => setTimeout(r, ms));
  async function prov(pa) {
    samla.slaPa(pa); vag(0); await vanta(1500); while (pa && samla.ko.length) await vanta(100);
    matning = { dt: [], gpu: [], rit: [], anrop: [], trianglar: [] };
    const start = performance.now(); await new Promise(klar => { const steg = () => { const k = (performance.now() - start) / 1000 / SEKUNDER; if (k >= 1) return klar(); vag(k); requestAnimationFrame(steg); }; steg(); });
    const m = matning; matning = null; const snitt = l => l.reduce((a, b) => a + b, 0) / l.length, samst = [...m.dt].sort((a, b) => b - a).slice(0, Math.max(1, m.dt.length / 100 | 0));
    return { fps: 1000 / snitt(m.dt), lagst: 1000 / snitt(samst), rit: snitt(m.rit), gpu: m.gpu.length ? snitt(m.gpu) : null, anrop: snitt(m.anrop), trianglar: snitt(m.trianglar) };
  }
  knapp.onclick = async () => {
    knapp.disabled = byt.disabled = true; const minns = [spelare.flyger, spelare.pos.clone(), spelare.vrid, spelare.lut, himmel.stopp, samla.pa];
    spelare.flyger = true; himmel.stopp = true; document.getElementById('start').hidden = true;
    resultat = 'Mäter utan buntar ...'; const utan = await prov(false); resultat = 'Mäter med buntar ...'; const med = await prov(true);
    const rad = (namn, k, f) => `${namn.padEnd(24)}${(utan[k] == null ? '-' : f(utan[k])).padStart(11)}${(med[k] == null ? '-' : f(med[k])).padStart(11)}`;
    resultat = [`${Object.keys(varld.objekt).length} objekt, ${rit.domElement.width} x ${rit.domElement.height}, klockan ${tal(himmel.tid)}`, kort ? gl.getParameter(kort.UNMASKED_RENDERER_WEBGL) : '', `${''.padEnd(24)}${'utan'.padStart(11)}${'med'.padStart(11)}`,
      rad('Bilder per sekund', 'fps', tal), rad('De långsammaste 1 %', 'lagst', tal), rad('Processor, ms', 'rit', tiondel), rad('Grafikkort, ms', 'gpu', tiondel), rad('Ritanrop', 'anrop', tal), rad('Trianglar', 'trianglar', tal)].join('\n');
    [spelare.flyger, , spelare.vrid, spelare.lut, himmel.stopp] = minns; spelare.pos.copy(minns[1]); samla.slaPa(minns[5]);
    kopiera.hidden = false; knapp.disabled = byt.disabled = false; verse.matresultat = { utan, med };
  };
  byt.onclick = () => samla.slaPa(!samla.pa);
  kopiera.onclick = () => navigator.clipboard.writeText(resultat);
}
