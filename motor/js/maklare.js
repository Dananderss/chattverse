// Mäklaren: medhjälparen i byggläget. Pratar med Gemma via den lokala servern.
import * as THREE from 'three';
import { hamta } from './varld.js';
import { HUMOR } from './replik.js';
import { skriver } from './spelare.js';
import { rader as chattrader } from './arkiv.js';
import { Skapa } from './skapa.js';
import { tolkaFlytt } from './plats.js';

const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };
const VAL = { godkant: 'Godkänn', ja_och: 'Ja, och…', nej_men: 'Nej, men…', kanske: 'Kanske senare', ratat: 'Rata' };
const SVARAT = { godkant: 'Godkänt', ja_och: 'Ja, och', nej_men: 'Nej, men', kanske: 'Kanske senare', ratat: 'Ratat', last: 'Läst', tillbaka: 'Tillbakadraget' };
const avSpelare = p => p.typ === 'meddelande' && p.fran !== 'Claude';   // skrivet av Dan eller en gäst
const sist = p => p.svar.at(-1);

const LAGE_NU = { vantar: 'Väntar', pagar: 'Pågår', byggt: 'Byggt', nej: 'Blir inte av' };
export class Maklare {
  constructor({ scen, kamera, varld, spelare, himmel, dialog, bygg, foto }) {
    Object.assign(this, { scen, kamera, varld, spelare, himmel, dialog, bygg, foto, poster: [], historik: [], oppen: false, star: false });
    this.figur = varld.losFigur({ typ: 'figur', namn: 'Mäklaren', pos: [0, 0, 0], storlek: [1, 1.8, 1], farg: '#2e5d4b' });
    this.figur.visible = false; scen.add(this.figur);
    $('maklarknapp').onclick = () => this.oppna(!this.oppen);
    $('mstang').onclick = () => this.oppna(false);
    $('mforslag').onclick = () => this.fraga({ forslag: true });
    $('mfoto').onclick = () => this.foto.ta();
    $('mhamta').onclick = () => { this.star = false; this.stallHar(); };
    $('mform').onsubmit = e => { e.preventDefault(); const t = $('mtext').value.trim(); if (t && !this.tanker) { $('mtext').value = ''; this.fraga({ text: t }); } };
    $('mtext').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('mform').requestSubmit(); } };
    $('mclaude').onclick = () => { const t = $('mtext').value.trim(); if (!t) { $('mtext').focus(); return this.varld.sagTill('Skriv först vad Claude ska få veta'); } this.tillClaude(t).then(ok => { if (ok) $('mtext').value = ''; }); };
    document.querySelectorAll('[data-flik]').forEach(b => { b.onclick = () => this.flik(b.dataset.flik); });
    $('minnestext').oninput = () => this.ritaMinne(); $('minnesspara').onclick = () => this.sparaMinne();
    $('mfilter').onchange = () => this.ritaLista();
    addEventListener('keydown', e => {
      if (!spelare.aktiv || skriver() || e.ctrlKey || e.repeat) return;
      if (e.code === 'KeyM') { e.preventDefault(); this.oppna(!this.oppen); }
      if (e.code === 'KeyP' && bygg.pa && !this.gast) { e.preventDefault(); this.foto.ta(); }
    });
    this.skapa = new Skapa(this); this.flik('samtal'); this.hamtaPoster();
  }

  get ovantade() { return this.poster.filter(p => !p.svar.length && !avSpelare(p)); }
  async hamtaPoster() {
    try { const d = await hamta('/api/medhjalpare'); this.poster = d.poster; this.status = d.status;
      if (this.minne === undefined || $('minnestext').value === this.minne) $('minnestext').value = this.minne = d.minne;   // osparade ändringar får ligga kvar
      if (!this.harSamtal) {   // fortsätt där förra samtalet slutade
        this.harSamtal = true;
        if (d.samtal.length) { for (const s of d.samtal) { this.inlagg('dan', s.dan); this.inlagg('maklaren', s.maklaren); } this.inlagg('notis', `Senast ni sågs: ${d.samtal.at(-1).tid}`); }
        this.historik = d.samtal.slice(-3).flatMap(s => [{ fran: 'dan', text: s.dan }, { fran: 'maklaren', text: s.maklaren }]);
      }
      this.ritaMinne(); }
    catch (e) { this.status = { lage: 'av', text: `Loggen går inte att läsa: ${e.message}` }; }
    this.ritaStatus(); this.ritaLista();
  }
  ritaStatus() {
    const n = this.ovantade.length;
    $('maklarknapp').textContent = n ? `Mäklaren (${n})` : 'Mäklaren';
    document.querySelector('[data-flik=forslag]').textContent = n ? `Förslag (${n})` : 'Förslag';
    const s = this.status, redo = s?.lage === 'redo';
    $('mstatus').textContent = this.tanker ? $('mstatus').textContent : redo ? '' : s?.lage === 'ritar' ? s.text : s?.lage === 'startar' ? 'Gemma startar. Loggen och bilderna fungerar ändå.' : `Gemma är inte igång: ${s?.text ?? ''} Loggen och bilderna fungerar ändå.`;
    $('mforslag').disabled = $('mfraga').disabled = !redo || !!this.tanker;
    clearTimeout(this.statusTid); if (['startar', 'ritar'].includes(s?.lage)) this.statusTid = setTimeout(() => this.hamtaPoster(), 2000);
  }

  // Körs när byggläget slås på eller av. Finns obesvarade frågor dyker Mäklaren upp en gång per besök.
  async byggLage(pa) {
    if (!pa) { this.oppna(false); return; }
    await this.hamtaPoster(); if (!this.gast) this.skapa.hamta();
    if (this.bygg.pa && this.ovantade.length && !this.harHalsat) {
      this.harHalsat = true; this.oppna(true); this.flik('forslag');
      this.sag(`Välkommen åter. ${this.ovantade.length === 1 ? 'Ett ärende' : `${this.ovantade.length} ärenden`} väntar på ditt utlåtande.`, 'glad');
    }
  }
  oppna(pa) {
    if (this.oppen === pa) return;
    this.oppen = pa; $('maklare').hidden = !pa; this.figur.visible = pa;
    if (pa) document.exitPointerLock?.(); else if (!this.bygg.pa) this.vidStang?.();
    if (pa) { if (!this.star || this.figur.position.distanceTo(this.kamera.position) > 30) { this.star = false; this.stallHar(); } this.galler(); this.hamtaPoster(); $('mtext').focus(); }
    else if (this.dialog.nu?.d.figur) this.dialog.avbryt();
  }
  flik(f) {
    document.querySelectorAll('[data-flik]').forEach(b => b.classList.toggle('pa', b.dataset.flik === f));
    $('msamtal').hidden = f !== 'samtal'; $('mlista').hidden = f !== 'forslag'; $('mminne').hidden = f !== 'minne';
    $('mskapa').hidden = f !== 'skapa'; $('mform').hidden = $('mknappar').hidden = $('mstatus').hidden = f === 'skapa';
    if (f === 'skapa') this.skapa.hamta();
  }
  // Ställer Mäklaren på marken framför kameran, vänd mot Dan.
  stallHar() {
    const s = new THREE.Raycaster(), k = this.kamera.position; this.kamera.updateMatrixWorld();
    s.setFromCamera(new THREE.Vector2(0.12, -0.35), this.kamera);
    const t = s.intersectObject(this.varld.rot, true)[0], p = new THREE.Vector3();
    if (t && t.distance < 45) s.ray.at(Math.max(1.5, t.distance - 0.6), p); else s.ray.at(5, p);
    s.set(p.clone().setY(p.y + 0.5), new THREE.Vector3(0, -1, 0));
    const mark = s.intersectObject(this.varld.rot, true)[0]; if (mark && mark.distance < 4) p.y = mark.point.y;   // finns ingen mark nära får han sväva
    this.figur.position.copy(p); this.figur.rotation.y = Math.atan2(k.x - p.x, k.z - p.z); this.figur.updateMatrixWorld(true);
  }
  ritaMinne() { const andrat = $('minnestext').value !== this.minne; $('minnesstatus').textContent = andrat ? 'Inte sparat' : 'Finns i MINNE.md'; $('minnesspara').disabled = !andrat; }
  async sparaMinne() {
    try {
      const r = await hamta('/api/minne', { text: $('minnestext').value, fore: this.minne });
      if (r.konflikt !== undefined) { this.minne = r.konflikt; this.ritaMinne(); $('minnesstatus').textContent = 'Minnet har ändrats på annat håll. Spara igen för att ersätta det.'; return; }
      this.minne = $('minnestext').value = r.minne; this.ritaMinne();
    } catch (e) { $('minnesstatus').textContent = `Inte sparat: ${e.message}`; }
  }
  // Dra Mäklaren dit den ska stå. Den landar på det som finns under pekaren, till exempel ett bord eller golvet.
  taTag(e) {
    if (!this.oppen) return false;
    const s = this.bygg.straleFran(e), t = s.intersectObject(this.figur, true)[0], skymd = s.intersectObject(this.varld.rot, true).find(x => x.object.name !== 'byggmarke');
    if (!t || (skymd && skymd.distance < t.distance)) return false;
    e.preventDefault(); let langd = 0, forr = [e.clientX, e.clientY];
    const flytta = m => {
      langd += Math.hypot(m.clientX - forr[0], m.clientY - forr[1]); forr = [m.clientX, m.clientY];
      if (langd > 5) { document.body.classList.add('drar'); this.placera(m); }
    };
    const slapp = () => { for (const h of ['pointerup', 'pointercancel']) removeEventListener(h, slapp); removeEventListener('pointermove', flytta); document.body.classList.remove('drar'); if (langd <= 5) $('mtext').focus({ preventScroll: true }); };
    addEventListener('pointermove', flytta); addEventListener('pointerup', slapp); addEventListener('pointercancel', slapp);
    return true;
  }
  placera(e) {
    const t = this.bygg.straleFran(e).intersectObject(this.varld.rot, true).find(x => x.object.name !== 'byggmarke' && x.distance < 150); if (!t?.face) return;
    const n = t.face.normal.clone().transformDirection(t.object.matrixWorld), p = t.point.clone();
    if (n.y < 0.5) { p.addScaledVector(n, 0.45); const y = this.bygg.ytaUnder(p.x, p.z, p.y); if (y === null) return; p.y = y; }   // en vägg eller ett tak: ner till golvet
    const k = this.kamera.position; this.star = true;
    this.figur.position.copy(p); this.figur.rotation.y = Math.atan2(k.x - p.x, k.z - p.z); this.figur.updateMatrixWorld(true);
  }
  galler() { const o = this.varld.objekt[this.bygg.id]; $('mgaller').hidden = !o; $('mgaller').textContent = o ? `Markerat: ${o.namn}` : ''; this.skapa?.galler(); }
  sag(text, humor = 'lugn') {
    const p = this.figur.localToWorld(new THREE.Vector3(0, 1.4, 0)), avst = p.distanceTo(this.kamera.position); p.project(this.kamera);
    if (!this.star && (p.z > 1 || Math.abs(p.x) > 0.45 || Math.abs(p.y) > 0.9 || avst > 45)) this.stallHar();   // syns han inte får han komma fram
    const bitar = (text.match(/[^.!?]+[.!?]*\s*/g) || [text]).reduce((a, m) => { if (a.length && a.at(-1).length + m.length < 110) a[a.length - 1] += m; else a.push(m); return a; }, []);
    this.dialog.spela({ figur: this.figur, roller: { Mäklaren: '' }, repliker: bitar.map(t => ({ vem: 'Mäklaren', humor: HUMOR[humor] ? humor : 'lugn', text: t.trim() })) });
  }

  lage() {
    const p = this.spelare.pos, r = x => Math.round(x * 10) / 10, o = this.varld.objekt, id = this.bygg.id;
    const nara = Object.entries(o).filter(([, x]) => !['trad', 'lykta'].includes(x.typ) && !x.last).map(([i, x]) => [Math.hypot(x.pos[0] - p.x, x.pos[2] - p.z), i, x.namn]).sort((a, b) => a[0] - b[0]).slice(0, 8);
    const skyltar = [...new Set(Object.values(o).filter(x => x.skylt).map(x => x.namn))];
    return { plats: $('plats').textContent, klockan: $('klocka').textContent, kamera: p.toArray().map(r), vridning: r(THREE.MathUtils.radToDeg(this.spelare.vrid)), lutning: r(THREE.MathUtils.radToDeg(this.spelare.lut)),
      markerat: id ? `${o[id].namn} (${id})` : null, objekt: id ? { id, ...o[id] } : null, i_narheten: nara.map(([a, i, n]) => `${n} (${i}), ${Math.round(a)} m`), platser: skyltar };
  }

  async fraga({ text = '', forslag = false, bild = null }) {
    if (this.tanker) return;
    this.oppna(true); this.flik('samtal');
    if (text && !bild && this.flytt(text)) return;
    this.inlagg('dan', text || (forslag ? 'Föreslå något.' : 'Titta på den här bilden.'), bild && `data:image/png;base64,${bild}`);
    const start = Date.now(); this.tanker = setInterval(() => { $('mstatus').textContent = `Mäklaren tänker, ${Math.round((Date.now() - start) / 1000)} s`; }, 250);
    $('mstatus').textContent = 'Mäklaren tänker'; this.ritaStatus();
    try {
      const r = await hamta('/api/fraga', { text, forslag, bild, lage: this.lage(), historik: this.historik });
      this.historik.push({ fran: 'dan', text: text || 'Föreslå något.' }, { fran: 'maklaren', text: r.svar }); this.historik = this.historik.slice(-6);
      const ruta = this.inlagg('maklaren', r.svar);
      if (r.kallor.length) ruta.append(this.kallor(r.kallor));
      for (const m of r.minns) {
        const rad = el('p', { className: 'svag', textContent: `Lägger på minnet: ${m.slice(2).replace(/ \([\d-]+\)$/, '')} ` });
        rad.append(el('button', { textContent: 'Glöm', onclick: async () => { try { await hamta('/api/glom', { rad: m }); rad.textContent = 'Glömt.'; this.hamtaPoster(); } catch (f) { this.varld.sagTill(f.message, 6000); } } })); ruta.append(rad);
      }
      if (r.onskemal) {
        const p = r.onskemal, rad = el('p', { className: 'svag', textContent: `Sparat till Claude som ${p.id}${p.objekt ? `, om ${p.objekt.namn}` : ''}: ${p.rubrik} ` });
        rad.append(el('button', { textContent: 'Ta tillbaka', onclick: async e => { e.target.disabled = true; try { await hamta('/api/svar', { id: p.id, val: 'tillbaka' }); rad.textContent = `${p.id} är tillbakadraget.`; this.hamtaPoster(); } catch (f) { e.target.disabled = false; this.varld.sagTill(f.message, 6000); } } }));
        ruta.append(rad);
      }
      if (r.post) { this.poster.push(r.post); ruta.append(this.kort(r.post)); this.ritaLista(); }
      if (this.oppen) this.sag(r.svar, r.humor);
    } catch (e) { this.inlagg('fel', e.message); }
    clearInterval(this.tanker); this.tanker = null; $('mstatus').textContent = ''; await this.hamtaPoster();
    $('msamtal').scrollTop = 1e9;
  }
  // "Placera detta i Gruvan" görs direkt med det som är markerat. Allt som är mer invecklat får Gemma läsa.
  flytt(text) {
    const m = this.bygg.pa && tolkaFlytt(text, this.varld); if (!m) return false;
    const id = this.bygg.id, o = this.varld.objekt[id]; this.inlagg('dan', text);
    const svar = !o ? 'Markera föremålet först, så vet jag vad som ska flyttas.' : this.bygg.flyttaTill(m.plats) ? `${o.namn} har fått tillträde till ${m.namn}. Ångra med Ctrl+Z om läget inte passar.` : `Jag får tyvärr inte in ${o.namn} i ${m.namn}. Det är fullt, eller så är föremålet för stort.`;
    this.inlagg('maklaren', svar); if (o) this.star = false; this.sag(svar, 'glad'); return true;
  }
  async tillClaude(text, bild = null, tyst = false) {
    try {
      const { platser, ...lage } = this.lage();
      const p = await hamta('/api/till-claude', { text, bild, lage });
      this.poster.push(p); this.ritaLista();
      if (tyst) return p;
      this.oppna(true); this.flik('samtal');
      this.inlagg('dan', text || 'Bild till Claude', bild && `data:image/png;base64,${bild}`);
      this.inlagg('notis', `Sparat som ${p.id}. Claude läser loggen när ${this.gast ? 'Dan' : 'du'} skriver i projekttråden.`);
      return true;
    } catch (e) { this.varld.sagTill(`Inte sparat: ${e.message}`, 6000); return false; }
  }

  inlagg(vem, text, bild) {
    const r = el('div', { className: `inlagg ${vem}` }, el('p', { textContent: text }));
    if (bild) r.append(el('img', { src: bild, alt: 'Bilden du skickade' }));
    $('msamtal').append(r); $('msamtal').scrollTop = 1e9; return r;
  }
  kallor(kallor) {
    return el('details', { className: 'kallor' }, el('summary', { textContent: `Ur chatten (${kallor.length})` }), ...kallor.map(rader => el('div', {},
      el('b', { textContent: rader[0].tid }), ...chattrader(rader))));
  }
  kort(p) {
    const k = el('article', { className: 'kort' });
    const rita = andra => {
      k.replaceChildren(el('b', { textContent: `${p.id} ${p.rubrik}` }), el('p', { textContent: p.text }));
      if (p.objekt) k.append(el('p', { className: 'svag', textContent: `Gäller ${p.objekt.namn} (${p.objekt.id})` }));
      const lage = LAGE_NU[p.lage_nu];   // vad Claude har gjort med posten
      if (lage || p.claude) k.append(el('p', { className: 'svaret', textContent: `Claude: ${[lage?.toLowerCase(), p.claude].filter(Boolean).join('. ')}` }));
      else if (p.hanterat) k.append(el('p', { className: 'svaret', textContent: `Klart: ${p.hanterat}` }));
      if (p.varfor) k.append(el('p', { className: 'svag', textContent: p.varfor }));
      if (p.bild) k.append(el('img', { src: `/media/bilder/${encodeURIComponent(p.bild)}`, loading: 'lazy', alt: 'Bild från motorn' }));
      k.append(el('p', { className: 'svag', textContent: `${p.fran}, ${p.tid}` }));
      if (avSpelare(p)) { if (sist(p)) k.append(el('p', { className: 'svaret', textContent: SVARAT[sist(p).val] })); return; }
      const s = sist(p);
      if (s && !andra) {
        k.append(el('p', { className: 'svaret', textContent: `${SVARAT[s.val]}${s.kommentar ? `: ${s.kommentar}` : ''}` }));
        if (p.typ === 'forslag') k.append(el('button', { textContent: 'Ändra svaret', onclick: () => rita(true) }));
        return;
      }
      const svara = async (val, kommentar) => {
        try { Object.assign(p, await hamta('/api/svar', { id: p.id, val, kommentar })); rita(false); const i = this.poster.findIndex(x => x.id === p.id); if (i >= 0) this.poster[i] = p; this.hamtaPoster(); if (!$('msamtal').hidden) this.ritaLista(); }
        catch (e) { this.varld.sagTill(`Svaret sparades inte: ${e.message}`, 6000); }
      };
      if (p.typ !== 'forslag') { k.append(el('button', { textContent: 'Markera som läst', onclick: () => svara('last', '') })); return; }
      const t = el('textarea', { rows: 1, placeholder: 'Kommentar, om du vill', ariaLabel: 'Kommentar', value: s?.kommentar ?? '' });
      k.append(t, el('div', { className: 'val' }, ...Object.entries(VAL).map(([v, namn]) => el('button', { textContent: namn, onclick: () => {
        if ((v === 'ja_och' || v === 'nej_men') && !t.value.trim()) { t.placeholder = v === 'ja_och' ? 'Ja, och vad mer?' : 'Nej, men vad i stället?'; return t.focus(); }
        svara(v, t.value);
      } }))));
    };
    rita(false); return k;
  }
  ritaLista() {
    // Filtren för Claudes status visas först när någon post har en.
    if (!$('mfilter').querySelector('optgroup') && this.poster.some(p => LAGE_NU[p.lage_nu]))
      $('mfilter').append(el('optgroup', { label: 'Hos Claude' }, ...Object.entries(LAGE_NU).map(([v, namn]) => new Option(namn, `nu:${v}`))));
    const f = $('mfilter').value, passar = p => f === 'alla' || (f.startsWith('nu:') ? p.lage_nu === f.slice(3) : false) || (f === 'vantar' ? !p.svar.length && !avSpelare(p) : f === 'dan' ? avSpelare(p) : sist(p)?.val === f);
    const v = this.poster.filter(passar).reverse();
    $('mkort').replaceChildren(...(v.length ? v.map(p => this.kort(p)) : [el('p', { className: 'svag', textContent: 'Inget här än.' })]));
  }
}

// ---------------------------------------------------------------- bilder

export class Foto {
  constructor(rit, scen, kamera, bygg) {
    Object.assign(this, { rit, scen, kamera, bygg, minne: [], v: 'penna', farg: '#ff2d2d' });
    const c = this.c = $('fotoduk'), x = this.x = c.getContext('2d', { willReadFrequently: true });
    document.querySelectorAll('[data-foto]').forEach(b => { b.onclick = () => this.valj(b.dataset.foto); });
    $('fotofarg').oninput = e => { this.farg = e.target.value; };
    const punkt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height]; };
    c.onpointerdown = e => {
      const p = punkt(e); this.minne.push(x.getImageData(0, 0, c.width, c.height)); if (this.minne.length > 20) this.minne.shift();
      Object.assign(x, { strokeStyle: this.farg, fillStyle: this.farg, lineWidth: 6, lineCap: 'round', lineJoin: 'round' });
      if (this.v === 'text') { x.font = 'bold 34px Arial'; x.textBaseline = 'middle'; x.fillText($('fototext').value, ...p); return; }
      this.start = this.forra = p; c.setPointerCapture(e.pointerId);
    };
    c.onpointermove = e => {
      if (!this.start) return;
      const p = punkt(e), [a, b] = this.start;
      if (this.v === 'penna') { x.beginPath(); x.moveTo(...this.forra); x.lineTo(...p); x.stroke(); this.forra = p; return; }
      x.putImageData(this.minne.at(-1), 0, 0); x.beginPath();
      if (this.v === 'ring') x.ellipse((a + p[0]) / 2, (b + p[1]) / 2, Math.abs(p[0] - a) / 2, Math.abs(p[1] - b) / 2, 0, 0, 7);
      else { const v = Math.atan2(p[1] - b, p[0] - a); x.moveTo(a, b); x.lineTo(...p); for (const s of [-1, 1]) { x.moveTo(...p); x.lineTo(p[0] - Math.cos(v + s * 0.5) * 26, p[1] - Math.sin(v + s * 0.5) * 26); } }
      x.stroke();
    };
    c.onpointerup = c.onpointercancel = () => { this.start = null; };
    $('fotoangra').onclick = () => { const b = this.minne.pop(); if (b) x.putImageData(b, 0, 0); };
    $('fotostang').onclick = () => $('foto').close();
    const png = () => c.toDataURL('image/png').split(',')[1];
    $('fotofraga').onclick = () => { $('foto').close(); this.maklare.fraga({ text: $('fotonotis').value.trim(), bild: png() }); };
    $('fotoclaude').onclick = async () => { if (await this.maklare.tillClaude($('fotonotis').value.trim(), png())) $('foto').close(); };
    this.valj('penna');
  }
  valj(v) { this.v = v; document.querySelectorAll('[data-foto]').forEach(b => b.classList.toggle('pa', b.dataset.foto === v)); $('fototextrad').hidden = v !== 'text'; }
  ta(anteckning = false) {   // bilden tas utan markeringar och paneler
    $('foto').classList.toggle('anteckning', anteckning); $('fotostatus').textContent = '';
    const { hjalp, ram } = this.bygg, f = [hjalp.visible, ram.visible]; hjalp.visible = ram.visible = false;
    this.rit.render(this.scen, this.kamera);
    const d = this.rit.domElement, k = Math.min(1, 1280 / d.width); this.c.width = Math.round(d.width * k); this.c.height = Math.round(d.height * k);
    this.x.drawImage(d, 0, 0, this.c.width, this.c.height); [hjalp.visible, ram.visible] = f;
    this.minne = []; $('fotonotis').value = ''; $('fotofraga').disabled = this.maklare.status?.lage !== 'redo' || !!this.maklare.tanker;
    $('foto').showModal();
  }
}
