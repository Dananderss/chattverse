// Stadens ljud: vind, regn, vågor, måsar, hamnen och fabriken. Allt räknas fram här med Web Audio, så inga ljudfiler behövs.
//
//   const ljud = new Stadsljud(); ljud.uppdatera(dt, volym, lage);   varje bild, lage kommer från vader.js
//
// Allt som hörs utifrån går genom ett filter som stängs när man går in, så att bara det dova blir kvar. Regnet mot taket
// går en egen väg och hörs mest inomhus. Hela ljudbilden sänks när någon pratar.
const slump = (a, b) => a + Math.random() * (b - a), klamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export class Stadsljud {
  constructor(c = null) { this.c = c; this.nivaer = {}; this.nasta = { mas: slump(3, 8), lur: slump(25, 70), klang: slump(8, 20), anga: slump(6, 20), duns: 1, lina: 3 }; if (c) this.bygg(); }

  // ---------------------------------------------------------------- slingorna som alltid går
  brus(sek, gor) {
    const c = this.c, b = c.createBuffer(1, sek * c.sampleRate, c.sampleRate), d = b.getChannelData(0); gor(d, c.sampleRate);
    const n = Math.min(4000, d.length >> 2); for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * Math.sqrt(k) + d[d.length - n + i] * Math.sqrt(1 - k); }   // skarven hörs inte
    const kort = c.createBuffer(1, d.length - n, c.sampleRate); kort.copyToChannel(d.subarray(0, d.length - n), 0); return kort;
  }
  slinga(bild, start = 0, takt = 1) { const s = this.c.createBufferSource(); s.buffer = bild; s.loop = true; s.playbackRate.value = takt; s.start(0, start); return s; }
  filter(typ, f, q = 0.7) { const x = this.c.createBiquadFilter(); x.type = typ; x.frequency.value = f; x.Q.value = q; return x; }
  gain(v = 0) { const g = this.c.createGain(); g.gain.value = v; return g; }
  koppla(...delar) { delar.reduce((a, b) => a.connect(b)); return delar.at(-1); }

  bygg() {
    const c = this.c, vit = d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; };
    const rosa = d => { let a = 0, b = 0, e = 0; for (let i = 0; i < d.length; i++) { const v = Math.random() * 2 - 1; a = 0.997 * a + v * 0.03; b = 0.963 * b + v * 0.09; e = 0.57 * e + v * 0.3; d[i] = (a + b + e) * 0.62; } };
    this.vit = this.brus(5, vit); this.rosa = this.brus(7, rosa);
    // Enstaka droppar mot plåt: korta dova knäppar, tätt och slumpvis.
    const droppar = this.brus(6, (d, takt) => { for (let n = 0; n < 6 * 95; n++) { const i0 = Math.random() * (d.length - 2500) | 0, f = slump(350, 1500) * Math.PI * 2 / takt, a = slump(0.08, 0.5) * Math.random(), l = slump(150, 700); for (let i = 0; i < 2400; i++) d[i0 + i] += Math.sin(i * f) * a * Math.exp(-i / l); } });

    this.ut = this.gain(0); this.ut.connect(c.destination);
    this.ute = this.gain(1); this.dov = this.filter('lowpass', 18000, 0.5); this.koppla(this.ute, this.dov, this.ut);
    // Ett långt eko, så att måsar och signalhorn låter som om de är långt borta.
    const eko = c.createConvolver(), svans = c.createBuffer(2, 1.8 * c.sampleRate, c.sampleRate); for (let k = 0; k < 2; k++) { const d = svans.getChannelData(k); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3; }
    eko.buffer = svans; this.eko = this.gain(0.5); this.koppla(this.eko, this.filter('lowpass', 2600), eko, this.ute);

    const sida = v => { const p = c.createStereoPanner(); p.pan.value = v; return p; }, lager = (namn, kalla, ...delar) => { const g = this[namn] = this.gain(0); this.koppla(kalla, ...delar, g); return g; };
    lager('vind', this.slinga(this.rosa), this.vindton = this.filter('lowpass', 420, 0.8)).connect(this.ute);
    lager('vin', this.slinga(this.vit, 1), this.vinton = this.filter('bandpass', 620, 14)).connect(this.ute);   // viner runt knutarna
    for (const [n, t, p] of [['regnV', 0, -0.75], ['regnH', 2.3, 0.75]]) lager(n, this.slinga(this.vit, t), this.filter('highpass', 1100, 0.4), this.filter('lowpass', 7500, 0.4), sida(p)).connect(this.ute);
    lager('pafot', this.slinga(this.rosa, 3), this.filter('bandpass', 700, 0.5)).connect(this.ute);   // regnets dova botten
    lager('trumma', this.slinga(droppar)).connect(this.ut); lager('tak', this.slinga(this.rosa, 2), this.filter('lowpass', 900, 0.5)).connect(this.ut);
    this.havsida = sida(0); this.koppla(lager('vagor', this.slinga(this.rosa, 5, 0.8), this.filter('lowpass', 900, 0.4)), this.havsida, this.ute);
    this.fabriksida = sida(0); this.fabriksida.connect(this.ute); this.fabriksida.connect(this.gain(0.4)).connect(this.eko);
    this.brum = this.gain(0); this.brum.connect(this.fabriksida); const bl = this.filter('lowpass', 210, 1.2); bl.connect(this.brum);
    for (const [f, v] of [[49, 0.5], [49.4, 0.4], [98.3, 0.25], [147, 0.1]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const g = this.gain(v); o.connect(g).connect(bl); o.start(); }
    this.fabrik = this.gain(0); this.fabrik.connect(this.fabriksida); this.hamn = this.gain(0); this.hamn.connect(this.havsida); this.hamn.connect(this.eko);
  }

  // Mjuk ändring. Samma värde skickas inte två gånger, så ett lugnt väder kostar ingenting.
  mot(param, namn, varde, tid = 0.4) { const f = this.nivaer[namn]; if (f !== undefined && Math.abs(f - varde) <= Math.abs(f) * 0.015 + 1e-5) return; this.nivaer[namn] = varde; param.setTargetAtTime(varde, this.c.currentTime, tid); }

  // ---------------------------------------------------------------- ljud som kommer ibland
  // En ton med mjuk början och slut. kurva är [[tid, frekvens], ...]
  ton(mal, t0, langd, kurva, styrka, { form = 'triangle', dov = 4000, in: upp = 0.02, ut = 0.1 } = {}) {
    const c = this.c, o = c.createOscillator(), f = this.filter('lowpass', dov), g = this.gain(0); o.type = form;
    kurva.forEach(([t, hz], i) => i ? o.frequency.exponentialRampToValueAtTime(hz, t0 + t) : o.frequency.setValueAtTime(hz, t0));
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(styrka, t0 + upp); g.gain.setValueAtTime(styrka, Math.max(t0 + upp, t0 + langd - ut)); g.gain.linearRampToValueAtTime(0, t0 + langd);
    this.koppla(o, f, g, mal); o.start(t0); o.stop(t0 + langd + 0.02); return o;
  }
  // Slaget mot metall: några toner som inte stämmer med varandra och klingar ut.
  klang(mal, t0, toner, langd, styrka) { for (const [i, hz] of toner.entries()) { const o = this.c.createOscillator(), g = this.gain(0); o.frequency.value = hz; g.gain.setValueAtTime(styrka / (i + 1.4), t0); g.gain.exponentialRampToValueAtTime(1e-5, t0 + langd / (1 + i * 0.4)); this.koppla(o, g, mal); o.start(t0); o.stop(t0 + langd); } }
  puff(mal, t0, langd, typ, hz, styrka, upp = 0.01) { const s = this.c.createBufferSource(), g = this.gain(0); s.buffer = this.vit; s.loop = true; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(styrka, t0 + upp); g.gain.exponentialRampToValueAtTime(1e-5, t0 + langd); this.koppla(s, this.filter(typ, hz), g, mal); s.start(t0, Math.random() * 3); s.stop(t0 + langd); }

  mas(nara) {   // en mås: ett eller flera utdragna skrik, eller ett kacklande skratt
    const c = this.c, p = c.createStereoPanner(), torr = this.gain(0.3 + 0.5 * nara), styrka = slump(0.02, 0.05) * (0.45 + 0.55 * nara), hz = slump(780, 980); p.pan.value = slump(-0.9, 0.9);
    p.connect(torr).connect(this.ute); p.connect(this.eko); let t = c.currentTime + 0.05; const skratt = Math.random() < 0.45, n = skratt ? Math.round(slump(4, 9)) : Math.round(slump(1, 4));
    for (let i = 0; i < n; i++) {
      const l = skratt ? slump(0.13, 0.19) : slump(0.4, 0.75), h = hz * (skratt ? 1.12 - i * 0.025 : slump(0.95, 1.08)), v = styrka * (skratt ? 1 - i * 0.07 : 1);
      const kurva = [[0, h * 0.72], [l * 0.22, h * 1.32], [l * 0.55, h * 1.2], [l, h * 0.8]];
      this.ton(p, t, l, kurva, v, { form: 'sawtooth', dov: 3000, in: 0.03, ut: l * 0.45 }); this.ton(p, t, l, kurva.map(([a, b]) => [a, b * 2.01]), v * 0.45, { dov: 5000, in: 0.04, ut: l * 0.5 });
      t += l + (skratt ? slump(0.03, 0.06) : slump(0.12, 0.5));
    }
  }
  lur(dimma) {   // ett fartyg långt ute. I dimma två signaler, som man gör på riktigt.
    let t = this.c.currentTime + 0.05; const hz = slump(82, 104); for (let i = 0; i < (dimma > 0.4 ? 2 : 1); i++) { const l = slump(2.6, 4); for (const [f, v] of [[1, 1], [1.006, 0.8], [1.5, 0.35]]) this.ton(this.hamn, t, l, [[0, hz * f * 0.97], [0.35, hz * f], [l, hz * f * 0.985]], 0.085 * v, { form: 'sawtooth', dov: 430, in: 0.35, ut: 0.9 }); t += l + 1.8; }
  }

  // ---------------------------------------------------------------- varje bild
  // lage: moln, regn, dimma, vind, by, inne, tak, under, natt, vrid, prat, hav och fabrik { x, z, a }
  uppdatera(dt, volym, lage) {
    if (!this.c) { if (!volym) return; this.c = new AudioContext(); this.bygg(); }
    const c = this.c, tyst = volym <= 0;
    if (!tyst && c.state === 'suspended' && c.resume) c.resume().catch(() => {});
    if (tyst) { this.mot(this.ut.gain, 'ut', 0, 0.15); this.vilar = (this.vilar ?? 0) + dt; if (this.vilar > 1.5 && c.state === 'running' && c.suspend) c.suspend().catch(() => {}); return; }
    this.vilar = 0;
    const l = lage, ute = (1 - 0.72 * l.inne) * (1 - l.under), nara = (a, vidd) => 1 / (1 + (a / vidd) ** 2), dag = 1 - l.natt;
    const sida = m => m.a < 1 ? 0 : klamp((m.x * Math.cos(l.vrid) - m.z * Math.sin(l.vrid)) / m.a, -1, 1) * 0.75;
    const full = volym * volym * 1.5;   // dialogernas röster är svaga, så under dem finns ett tak som gäller även på högsta volymen
    this.mot(this.ut.gain, 'ut', full + (Math.min(full, 0.03) - full) * l.prat, l.prat > 0.5 ? 0.12 : 0.7);   // ner fort och upp sakta
    this.mot(this.ute.gain, 'ute', ute, 0.35); this.mot(this.dov.frequency, 'dov', 18000 * (420 / 18000) ** Math.max(l.inne, l.under), 0.25);

    this.mot(this.vind.gain, 'vind', 0.05 + 0.45 * l.by ** 1.5, 0.6); this.mot(this.vindton.frequency, 'vindton', 260 + 620 * l.by, 0.6);
    this.mot(this.vin.gain, 'vin', 0.5 * Math.max(0, l.by - 0.4) ** 1.6, 0.8); this.mot(this.vinton.frequency, 'vinton', 430 + 420 * l.by, 0.9);
    this.mot(this.regnV.gain, 'regnV', 0.075 * l.regn * (1 - 0.4 * l.tak)); this.mot(this.regnH.gain, 'regnH', 0.075 * l.regn * (1 - 0.4 * l.tak)); this.mot(this.pafot.gain, 'pafot', 0.14 * l.regn);
    const tak = l.regn * l.inne * (1 - l.under); this.mot(this.trumma.gain, 'trumma', 0.13 * tak); this.mot(this.tak.gain, 'tak', 0.12 * tak);
    const t = c.currentTime, hav = nara(l.hav.a, 45); this.mot(this.vagor.gain, 'vagor', (0.012 + 0.3 * hav * (0.6 + 0.6 * l.vind)) * (0.6 + 0.4 * Math.sin(t * 0.55) * Math.sin(t * 0.19 + 1)), 0.5); this.mot(this.havsida.pan, 'havsida', sida(l.hav), 0.2);
    const fabrik = nara(l.fabrik.a, 40); this.mot(this.brum.gain, 'brum', (0.022 + 0.13 * fabrik) * (0.55 + 0.45 * dag), 0.5); this.mot(this.fabrik.gain, 'fabrik', (0.16 + 0.84 * fabrik) * (0.4 + 0.6 * dag), 0.5); this.mot(this.fabriksida.pan, 'fabriksida', sida(l.fabrik), 0.2);
    this.mot(this.hamn.gain, 'hamn', 0.45 + 0.55 * nara(l.hav.a, 90), 0.5);

    if (l.under > 0.9) return;
    const n = this.nasta; for (const k in n) n[k] -= dt;
    if (n.mas <= 0) { const lust = dag * (1 - 0.75 * l.regn) * (1 - 0.35 * l.dimma); n.mas = slump(5, 22) / (0.4 + 0.6 * nara(l.hav.a, 90)); if (Math.random() < lust) this.mas(nara(l.hav.a, 70)); }
    if (n.lur <= 0) { n.lur = l.dimma > 0.4 ? slump(45, 90) : slump(150, 330); this.lur(l.dimma); }
    if (n.klang <= 0) { n.klang = slump(14, 45) * (1 + l.natt); const f = slump(150, 210); this.klang(this.hamn, t + 0.05, [f, f * 2.42, f * 3.97, f * 5.8], 2.2, 0.03); if (Math.random() < 0.4) this.klang(this.hamn, t + slump(0.4, 1.1), [f * 1.1, f * 2.6, f * 4.1], 1.6, 0.018); }
    if (n.anga <= 0) { n.anga = slump(16, 50) * (1 + l.natt); this.puff(this.fabrik, t + 0.05, slump(1.2, 2.6), 'highpass', 2200, 0.05, 0.12); }
    if (n.duns <= 0) { n.duns = 2.1; this.ton(this.fabrik, t + 0.02, 0.24, [[0, 88], [0.2, 40]], 0.16, { form: 'sine', in: 0.008, ut: 0.2 }); this.puff(this.fabrik, t + 1.05, 0.16, 'bandpass', 420, 0.05); }   // maskinen som går i takt
    if (n.lina <= 0) { n.lina = slump(0.25, 1.4) / Math.max(0.25, l.by); if (l.by > 0.45) this.klang(this.hamn, t + 0.02, [slump(1500, 1580), 2630, 3900], 0.35, 0.007 * l.by); }   // linor som slår mot master
  }
}
