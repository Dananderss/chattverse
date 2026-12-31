// Suggan, storprintern som skriver ut slumpade bilder ur arkivet. Läget kommer från servern (suggan.py), så att alla ser samma sak.
// Vilket objekt som helst blir en sådan printer med fältet apparat: 'storprinter'. Katalogen kan säga var pappret kommer ut:
// "papper": [x, y, z, bredd] i meter. När den strular ber man en figur att ringa teknikern. Vilka de är står i privat/suggan.json.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { sving } from './liv.js';

const LUTAR = new THREE.Vector3(1, 0, 0);
// Skärmen och lamporna på modellen suggan: mitt, lutning, storlek och de tre lamporna uppifrån.
const PA_MODELL = { suggan: { skarm: [-0.62, 1.319, 0.02], lut: -0.316, matt: [0.3, 0.182], lampor: [[0.93, 1.174, -0.22], [0.93, 1.132, -0.22], [0.93, 1.09, -0.22]] } };
const HORBART = 16, lerp = THREE.MathUtils.lerp;
const ut = (g, x, y, z) => g.localToWorld(new THREE.Vector3(x, y, z));

// Texten i rader som får plats på bredden.
function rader(x, text, bredd) {
  const ut = ['']; for (const o of text.split(' ')) { const r = `${ut.at(-1)} ${o}`.trim(); if (x.measureText(r).width > bredd && ut.at(-1)) ut.push(o); else ut[ut.length - 1] = r; } return ut;
}
function pratbubbla(text) {
  const c = document.createElement('canvas'), x = c.getContext('2d'), typ = '600 36px Segoe UI, Arial'; c.width = 640; x.font = typ;
  const alla = rader(x, text, 560), h = alla.length * 46 + 40; c.height = h + 8; x.font = typ;
  const b = Math.max(...alla.map(r => x.measureText(r).width)) + 56; x.fillStyle = '#fff'; x.strokeStyle = '#1d1f23'; x.lineWidth = 4; x.beginPath(); x.roundRect(320 - b / 2, 4, b, h, 28); x.fill(); x.stroke();
  x.fillStyle = '#1d1f23'; x.textAlign = 'center'; x.textBaseline = 'middle'; alla.forEach((r, i) => x.fillText(r, 320, 47 + i * 46));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false })); s.scale.set(1.5, 1.5 * c.height / 640, 1); s.center.set(0.5, 0); return s;
}

export class Suggan {
  constructor({ scen, varld, spelare, liv, poster, farBygga }) {
    Object.assign(this, { scen, varld, spelare, liv, poster, farBygga, tips: '', nara: null, lage: null, vantar: 0, ljud: { ton: 70, liv: {} }, rost: { ton: 105, liv: {} }, prat: { ton: 105, liv: {} } });
    this.papper = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0), new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide })); this.papper.castShadow = true;
    this.lampa = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.044, 14), new THREE.MeshBasicMaterial());
    const c = document.createElement('canvas'); c.width = 480; c.height = 291; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.skarm = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }));
    for (const m of [this.papper, this.lampa, this.skarm]) { m.visible = false; scen.add(m); }
  }
  printern() {
    if (this.nr !== this.varld.byggnr) { this.nr = this.varld.byggnr; this.id = Object.keys(this.varld.objekt).find(id => this.varld.objekt[id].apparat === 'storprinter'); }
    return this.id && this.varld.grupper.get(this.id);
  }
  hjalpen() { const m = this.lage?.vem.hjalp?.modell; for (const s of m ? this.liv.alla.values() : []) if (s.o.modell === m) return s; return null; }

  async fraga(gor) {
    if (this.fragar) { this.sen = gor ?? this.sen; return; }   // ett tryck medan läget hämtas görs strax efter
    this.fragar = true;
    try { this.ta(await hamta('/api/suggan', gor ? { gor } : undefined)); } catch (e) { if (gor) this.varld.sagTill(e.message); } finally { this.fragar = false; this.vantar = 1.2; }
    if (this.sen) { const n = this.sen; this.sen = null; this.fraga(n); }
  }
  ta(l) {
    const nu = performance.now() / 1000, fore = this.lage, ny = fore?.nr !== l.nr;
    l.t0 = !ny ? fore.t0 : nu - l.alder; if (l.tekniker) l.tekniker.t0 = fore?.tekniker?.t0 ?? nu - l.tekniker.alder;
    this.lage = l;
    if (l.fil !== this.fil) {
      this.fil = l.fil; const m = this.papper.material; m.map?.dispose(); this.kvot = null; m.map = null;
      if (l.fil) { m.map = this.varld.posterbild(l.fil, b => { if (this.fil === l.fil) this.kvot = b.naturalWidth / b.naturalHeight; }); }
      m.needsUpdate = true;
    }
    if (ny && fore && l.trasig) { this.brumma(true); this.varld.sagTill(this.hjalpen() ? `Suggan strular. Be ${l.vem.hjalp.namn} kontakta ${l.vem.tekniker.namn}.` : `Suggan strular. ${l.vem.tekniker.namn} behöver komma.`, 6000); }
    else if (ny && fore && l.fil) this.brumma(false);
  }
  visaText(text, fel) {   // Suggans egen lilla skärm
    if (text === this.skarmtext) return; this.skarmtext = text; const t = this.skarm.material.map, x = t.image.getContext('2d');
    x.fillStyle = fel ? '#5c1712' : '#123a2c'; x.fillRect(0, 0, 480, 291); x.font = '600 50px Segoe UI, Arial'; x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    const alla = rader(x, text, 440); alla.forEach((r, i) => x.fillText(r, 240, 146 + (i - (alla.length - 1) / 2) * 60)); t.needsUpdate = true;
  }
  brumma(trasig) {   // motorn och valsarna, eller ett papper som fastnar
    const r = this.liv.rost, s = this.ljud, n = trasig ? 4 : 11;
    for (let i = 0; i < n; i++) r.ton(s, [i * 0.52, trasig ? 0.3 : 0.44, trasig ? 160 - i * 25 : i % 2 ? 92 : 118, trasig ? 60 : i % 2 ? 98 : 110, trasig ? 0.5 : 0.22], { dov: trasig ? 1400 : 700, rassel: trasig ? 31 : 47 });
  }

  uppdatera(dt, igang) {
    this.tips = ''; this.nara = null; const g = this.printern(), p = this.spelare.pos;
    const avst = g ? g.position.distanceTo(p) : Infinity;
    if (!g || avst > 60) { this.papper.visible = this.lampa.visible = this.skarm.visible = false; if (this.fixare) this.fixare.g.visible = false; if (this.bubbla) this.bubbla.visible = false; return; }
    if (igang && (this.vantar -= dt) <= 0) this.fraga();
    const l = this.lage; if (!l) return;
    const o = this.varld.objekt[this.id], nu = performance.now() / 1000, [b, h, d] = o.storlek, k = this.varld.modeller.katalog[o.modell];
    const [x, y, z, bredd] = k?.papper ?? [0, h * 0.8, d / 2 + 0.02, b * 0.68], [utmatad, lagad, gatt, vantan] = l.tider, ute = Math.min(1, (nu - l.t0) / utmatad);
    const pa = this.papper; pa.visible = !!(l.fil && this.kvot && ute > 0.01);
    if (pa.visible) {   // nederkanten kommer ut först
      const w = Math.min(bredd * 0.95, (y - 0.06) * this.kvot), langd = w / this.kvot; pa.position.copy(ut(g, x, y, z)); pa.quaternion.copy(g.quaternion); pa.scale.set(w, langd * ute, 1); pa.material.map.repeat.set(1, ute);
    }
    const skriver = ute < 1 && l.fil, pm = PA_MODELL[o.modell];
    this.lampa.visible = true; this.lampa.position.copy(ut(g, ...(pm?.lampor[l.trasig ? 2 : skriver ? 1 : 0] ?? [b * 0.42, h + 0.03, 0])));
    this.lampa.material.color.set(l.trasig ? (nu % 0.8 < 0.4 ? '#ff2a1a' : '#5a0f0a') : skriver ? '#ffc21a' : '#35d04a');
    this.skarm.visible = true; this.skarm.position.copy(ut(g, ...(pm?.skarm ?? [-b * 0.3, h + 0.17, 0]))); this.skarm.scale.set(...(pm?.matt ?? [0.4, 0.243]), 1); this.skarm.quaternion.copy(g.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(LUTAR, pm?.lut ?? -0.3));
    this.visaText(l.trasig ? l.fel : skriver ? 'Skriver ut' : 'Redo', l.trasig);
    this.liv.rost.stall(this.ljud, Math.max(0, 1 - avst / HORBART) ** 2 * 0.5, 0);
    this.tekniker(g, l, nu - vantan, dt, lagad, gatt, d);
    if (this.bubbla && nu > this.bubbla.slut) this.tysta();
    this.samtalet(l, nu, lagad + vantan); this.prata(nu);
    if (this.bubbla) { this.bubbla.visible = true; this.bubbla.position.copy(this.bubbla.vid.position).add(new THREE.Vector3(0, this.bubbla.hojd, 0)); }
    if (!igang || this.spelare.flyger) return;
    const namn = l.vem.tekniker.namn, s = l.trasig && !l.tekniker && this.hjalpen();
    if (s && s.g.position.distanceTo(p) < 3.2) { this.nara = 'ring'; this.tips = `E: be ${l.vem.hjalp.namn} kontakta ${namn}`; return; }
    if (ut(g, 0, 0, d / 2 + 0.8).distanceTo(p) > 2.4) return;
    if (l.tekniker && l.trasig) this.tips = nu - l.tekniker.t0 < vantan ? `${l.vem.hjalp.namn} ringer ${namn}` : nu - l.tekniker.t0 - vantan > 8 ? `${namn} lagar Suggan` : `${namn} är på väg`;
    else if (l.trasig) { this.tips = this.hjalpen() ? `Suggan strular. Be ${l.vem.hjalp.namn} kontakta ${namn}` : `E: ring ${namn}`; if (!this.hjalpen()) this.nara = 'ring'; }
    else if (l.fil && ute < 1) this.tips = 'Suggan skriver ut';
    else { this.nara = 'print'; this.kanTa = !!(l.fil && this.kvot && this.farBygga()); this.tips = this.kanTa ? 'E: skriv ut en ny bild, T: sätt upp den här som poster' : 'E: skriv ut'; }
  }
  // Ger true om E användes här.
  tryck() {
    if (!this.nara) return false; const n = this.nara; this.fraga(n);
    return true;
  }
  taMed() {
    if (this.nara !== 'print' || !this.kanTa) return false;
    Object.assign(this.poster, { byt: null, kvot: this.kvot, bild: { fil: this.lage.fil, text: 'Utskrift från Suggan', tid: '', nr: '' } }); this.poster.klar(); return true;
  }

  // Vad figuren säger i telefonen, och när hon är lagad. Följer teknikerns tid, så att alla ser samma replik.
  samtalet(l, nu, lagad) {
    if (l.tekniker) { const s = this.hjalpen(); if (s) s.tystTill = nu + 1; }   // inget småprat medan figuren ringer och väntar
    const t = l.tekniker && nu - l.tekniker.t0, start = n => l.samtal.slice(0, n).reduce((a, r) => a + r.tid, 0), i = t == null ? -1 : t > lagad + 2.5 && t < lagad + 5 ? 9 : t < lagad ? l.samtal.findIndex((r, n) => t < start(n + 1)) : -1; if (i === this.replik) return; this.replik = i;
    const s = this.hjalpen(), r = i === 9 ? l.tack : l.samtal[i], fran = i === 9 ? lagad + 2.5 : start(i); if (s && r?.text) this.sag(s.g, r.text, 2.05, i === 9 ? 2.5 : r.tid - 0.1 - (t - fran), r.ljud && t - fran < 1.5 ? r.ljud : null);
  }
  // ljud är [mapp, fil] i privat/ljud. Finns filen inte visas bara bubblan.
  sag(vid, text, hojd, tid, ljud) {
    this.tysta(); const nu = performance.now() / 1000, r = this.liv.rost; this.kvar = null; if (ljud && r.filer[ljud[0]]?.includes(ljud[1])) { this.prat.nasta = ljud[1]; this.kvar = { mapp: ljud[0], senast: nu + 1.5 }; }
    this.bubbla = Object.assign(pratbubbla(text), { vid, hojd, slut: performance.now() / 1000 + tid }); this.scen.add(this.bubbla);
  }
  // Rösten till bubblan. Den hörs från figuren, som inte småpratar under tiden.
  prata(nu) {
    const r = this.liv.rost, s = this.prat, k = this.kvar; if (this.bubbla) this.pratvid = this.bubbla.vid;
    if (this.pratvid) r.stall(s, document.hidden ? 0 : Math.max(0, 1 - this.pratvid.position.distanceTo(this.spelare.pos) / HORBART) ** 2 * 0.6, 0);
    if (!k) return; if (nu > k.senast) { this.kvar = null; return; }
    const l = r.spela(s, k.mapp); if (l === 0) return; this.kvar = null; if (!l) return;
    if (this.bubbla) this.bubbla.slut = Math.max(this.bubbla.slut, nu + l + 0.3);
    for (const f of this.liv.alla.values()) if (f.g === this.pratvid) f.tystTill = nu + l + 1;
  }
  tysta() { if (!this.bubbla) return; this.bubbla.material.map.dispose(); this.bubbla.material.dispose(); this.bubbla.removeFromParent(); this.bubbla = null; }

  // ---------------------------------------------------------------- teknikern
  bygg() {
    const m = this.varld.modeller, modell = this.lage.vem.tekniker.modell, g = new THREE.Group(), klar = f => { g.add(f); this.scen.add(g); };
    this.fixare = { g, f: null };
    const enkel = () => { this.fixare.f = this.varld.losFigur({ typ: 'figur', namn: 'Teknikern', pos: [0, 0, 0], storlek: [1, 1.8, 1], farg: '#d98a1f', byxfarg: '#2f3a4a', harfarg: '#4a3a2a', hud: '#dcb491' }); klar(this.fixare.f); };
    if (!m.katalog[modell]) return enkel();
    m.hamta(modell).then(() => { const f = new THREE.Group(); m.bygg(f, m.mall(modell), 'los'); this.varld.hinder = this.varld.hinder.filter(h => h.id !== 'los'); this.fixare.f = f; klar(f); }, enkel);
  }
  // Vägen från gatan, in genom dörren och fram till maskinen. Den beror bara på tiden, så alla ser teknikern på samma ställe.
  vagen(g, d) {
    const p = g.position, mal = ut(g, 0.75, 0, d / 2 + 0.75), hus = Object.entries(this.varld.objekt).find(([, o]) => {
      if (o.typ !== 'hus') return false; const v = -THREE.MathUtils.degToRad(o.rot || 0), a = p.x - o.pos[0], c = p.z - o.pos[2];
      return Math.abs(a * Math.cos(v) + c * Math.sin(v)) < o.storlek[0] / 2 && Math.abs(-a * Math.sin(v) + c * Math.cos(v)) < o.storlek[2] / 2;
    }), hg = hus && this.varld.grupper.get(hus[0]), hd = hus?.[1].storlek[2] / 2;
    // Bor teknikern i byggnaden kommer den därifrån. Annars från gatan.
    const hem = Object.keys(this.varld.objekt).find(id => this.varld.objekt[id].apparat === 'teknikerhem'), h = hem && this.varld.grupper.get(hem);
    if (h) { const f = this.varld.objekt[hem].storlek[2] / 2; return [ut(h, 0, 0, 0), ut(h, 0, 0, f + 0.9), mal]; }
    return hg ? [ut(hg, 5, 0, hd + 7), ut(hg, 0, 0, hd + 1.2), ut(hg, 0, 0, hd - 1.5), mal] : [ut(g, 3, 0, d / 2 + 12), mal];
  }
  tekniker(g, l, nu, dt, lagad, gatt, d) {
    const t = l.tekniker && nu - l.tekniker.t0; if (t == null || t > gatt) { if (this.fixare) this.fixare.g.visible = false; this.sagt = false; return; }
    if (!this.fixare) this.bygg(); const { g: dg, f } = this.fixare; if (!f) return; dg.visible = true;
    const gang = 8, v = this.vagen(g, d), langder = v.slice(1).map((q, i) => q.distanceTo(v[i])), hel = langder.reduce((a, c) => a + c, 0);
    const hem = t > lagad + 1, andel = hem ? 1 - (t - lagad - 1) / (gatt - lagad - 1) : Math.min(1, t / gang); let kvar = THREE.MathUtils.clamp(andel, 0, 1) * hel, i = 0;
    while (i < langder.length - 1 && kvar > langder[i]) kvar -= langder[i++];
    const a = v[i], c = v[i + 1], gar = hem || t < gang; dg.position.lerpVectors(a, c, kvar / langder[i]);
    const m = this.liv.marken; m.fraga(); dg.position.y = m.ruta(Math.round(g.position.y * 10) / 10, dg.position.x, dg.position.z)?.y ?? g.position.y;
    const mot = gar ? Math.atan2(c.x - a.x, c.z - a.z) + (hem ? Math.PI : 0) : t > lagad - 0.4 ? Math.atan2(this.spelare.pos.x - dg.position.x, this.spelare.pos.z - dg.position.z) : g.rotation.y + Math.PI, skillnad = Math.atan2(Math.sin(mot - dg.rotation.y), Math.cos(mot - dg.rotation.y));
    dg.rotation.y += skillnad * Math.min(1, dt * 8);
    sving(f, gar ? Math.sin(t * 8) * 0.5 : 0); const led = f.userData.leder, jobb = !gar && t < lagad;
    f.rotation.x = lerp(f.rotation.x, jobb ? 0.22 : 0, Math.min(1, dt * 5)); if (jobb && led) for (const [n, w] of [['arm-v', 0], ['arm-h', 2]]) if (led[n]) led[n].rotation.x = -1.1 + Math.sin(t * 9 + w) * 0.3;
    if (jobb && Math.floor(t * 1.6) !== this.slag) { this.slag = Math.floor(t * 1.6); this.liv.rost.ton(this.ljud, [0, 0.08, 900, 500, 0.35], { form: 'square', dov: 2600 }); }
    const r = this.liv.rost, s = this.rost; r.stall(s, Math.max(0, 1 - dg.position.distanceTo(this.spelare.pos) / HORBART) ** 2 * 0.5, 0);
    if (t >= lagad && t < lagad + 2 && this.sagt !== true) {
      if (!this.sagt) { this.sag(dg, `${l.tekniker.ord}!`, 2.15, 3); this.sagt = 'bubbla'; }
      const rost = l.vem.tekniker.modell, fil = r.filer[rost]?.find(x => x.startsWith(l.tekniker.ord === 'Lagat' ? 'lagat' : 'fardigt')); if (!fil) { r.grymt(s); this.sagt = true; }
      else { s.nasta = fil; if (r.spela(s, rost) !== 0) this.sagt = true; }
    }
  }
}
