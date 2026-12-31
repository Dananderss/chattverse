import * as THREE from 'three';
import { Varld, hamta } from './varld.js';
import { Himmel } from './himmel.js';
import { Spelare, skriver } from './spelare.js';
import { Dialog } from './dialog.js';
import { Bygg } from './bygg.js';
import { Byggpanel } from './byggpanel.js';
import { Maklare, Foto } from './maklare.js';
import { Manus } from './manus.js';
import { Rita } from './rita.js';
import { Jag } from './jag.js';
import { Arkiv } from './arkiv.js';
import { Uppslag } from './uppslag.js';
import { Karaktarer } from './karaktarer.js';
import { Poster } from './poster.js';
import { Suggan } from './suggan.js';
import { Lappar } from './lapp.js';
import { Hissar } from './hiss.js';
import { Liv } from './liv.js';
import { Andra, Gastruta, byggfraga } from './gast.js';
import { Samlare } from './samla.js';
import { Vader } from './vader.js';
import { Pek } from './pek.js';
import { Vikkarta } from './vikkarta.js';
import { Anteckna } from './anteckna.js';

const $ = id => document.getElementById(id), duk = $('duk');
let toastTid;
function sagTill(text, ms = 3000) { $('toast').textContent = text; $('toast').classList.add('syns'); clearTimeout(toastTid); toastTid = setTimeout(() => $('toast').classList.remove('syns'), ms); }

const rit = new THREE.WebGLRenderer({ canvas: duk, antialias: true });
rit.setPixelRatio(Math.min(devicePixelRatio, 2)); rit.shadowMap.enabled = true; rit.shadowMap.type = THREE.PCFShadowMap;
const scen = new THREE.Scene(), kamera = new THREE.PerspectiveCamera(70, 1, 0.15, 1000);
const storlek = () => { rit.setSize(innerWidth, innerHeight, false); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
addEventListener('resize', storlek); storlek();

const varld = new Varld(scen, sagTill);
try { await varld.ladda(); } catch (e) { sagTill(`Kunde inte läsa världen: ${e.message}`, 1e9); throw e; }
const himmel = new Himmel(scen, varld, rit), spelare = new Spelare(kamera, duk, varld), dialog = new Dialog(varld, kamera, duk, spelare);
const bygg = new Bygg(scen, kamera, duk, varld, spelare, himmel); new Rita(varld, bygg); const samla = new Samlare(scen, varld, bygg, kamera);
const manus = new Manus(varld, dialog); Object.assign(bygg, { manus, dialog }); dialog.byggtext = () => bygg.modal.text;
const foto = new Foto(rit, scen, kamera, bygg), maklare = new Maklare({ scen, kamera, varld, spelare, himmel, dialog, bygg, foto });
foto.maklare = bygg.maklare = maklare;
himmel.tid = varld.data.klockan ?? 12;
spelare.stallTill(varld.data.start.pos, varld.data.start.vrid);
bygg.vaxla(false);
const jag = new Jag({ scen, kamera, duk, varld, spelare, jag: await hamta('/api/jag').catch(() => ({ namn: 'Dan', figur: {} })) });


// Gästen ser samma värld, men får bara bygga när Dan har sagt ja.
let igang = false;
const arkiv = new Arkiv(), farBygga = () => !jag.gast || jag.bygg;
const andra = new Andra({ scen, varld, spelare, jag, vidBygg: far => { if (far === jag.bygg) return; jag.bygg = far; $('tabrad').hidden = !far; sagTill(far ? pek.pa ? 'Du får bygga nu, men det kräver tangentbord och mus.' : 'Du får bygga nu. Tryck Tab.' : 'Bygget är stängt för gäster.', 5000); if (!far && spelare.flyger) byggLage(false); } });
document.body.classList.toggle('gast', !!jag.gast); maklare.gast = varld.gast = jag.gast;
if (jag.gast) { $('tabrad').hidden = !jag.bygg; $('gastnot').hidden = false; $('gastnot').textContent = `Välkommen, ${jag.namn}. Det du skriver till Mäklaren sparas på Dans dator, och Dan kan läsa det.`; } else new Gastruta(varld);
$('kartknapp').hidden = !varld.rev.karta; $('kartknapp').onclick = () => open('/karta.html', 'karta');
$('arkivknapp').onclick = () => arkiv.visa();
const uppslag = new Uppslag({ varld, bygg, arkiv, namn: jag.namn, bara_las: !!jag.gast }); $('uppslagknapp').onclick = () => uppslag.visa();
maklare.vidStang = dialog.klipp.vidStang = arkiv.vidStang = uppslag.vidStang = () => { if (igang && !document.querySelector('dialog[open]') && !spelare.flyger && !jag.redigerar) las(); };

const anvand = () => { if (igang && !spelare.flyger && !skriver() && !hissar.tryck() && !lappar.tryck() && !suggan.tryck()) dialog.tryck(); }, taMed = () => { if (igang && !spelare.flyger && !skriver()) suggan.taMed(); };
const liv = new Liv({ scen, varld, spelare, dialog, bygg }); varld.liv = liv;
const vader = new Vader({ scen, varld, himmel, spelare, kamera, dialog, liv });
const hissar = new Hissar(varld, spelare); hissar.vidStang = maklare.vidStang;
const poster = bygg.poster = new Poster({ scen, varld, bygg, duk }), karaktarer = bygg.karaktarer = new Karaktarer({ varld, bygg, uppslag, liv, spelare, arkiv, bara_las: !!jag.gast });
const suggan = new Suggan({ scen, varld, spelare, liv, poster, farBygga: () => farBygga() && !pek.pa }), lappar = new Lappar({ varld, spelare, kamera, liv, suggan, vidStang: maklare.vidStang });
poster.vidBygg = karaktarer.vidBygg = () => { if (!spelare.flyger) byggLage(true); };
karaktarer.vidGa = () => { if (spelare.flyger || !igang) byggLage(false); }; karaktarer.vidStang = maklare.vidStang;
$('posterknapp').onclick = () => poster.visa(); $('karaktarsknapp').onclick = () => karaktarer.visa();
const pek = new Pek({ duk, kamera, rit, himmel, varld, spelare, dialog, gor: { E: anvand, T: taMed, Q: () => dialog.pausa() }, volym: { las: () => vader.egna.volym, satt: volym => vader.minns({ volym }) }, val: [
  ['Mäklaren', () => maklare.oppna(true)], ['Läs och sök i chatten', () => arkiv.visa()], ['Encyklopedin', () => uppslag.visa()], ['Karaktärer', () => karaktarer.visa()],
  ['Ändra din figur', () => jag.redigera(true)], ['Se dig själv bakifrån, av och på', () => { jag.tredje = !jag.tredje; }]] });
const las = () => { if (pek.pa) return; const p = duk.requestPointerLock?.(); p?.catch?.(() => {}); };
function gaIn() { igang = andra.igang = spelare.aktiv = true; $('start').hidden = true; las(); }
function byggLage(pa) {
  if (pa && !farBygga()) return sagTill('Bara Dan kan bygga just nu.');
  jag.redigera(false); igang = andra.igang = true; $('start').hidden = true; spelare.aktiv = true; dialog.avbryt(); spelare.flyger = pa; spelare.fart = 0; spelare.hast.set(0, 0, 0); bygg.vaxla(pa); maklare.byggLage(pa);
  if (pa) document.exitPointerLock?.(); else { spelare.pos.y = Math.min(spelare.pos.y, 60); las(); }
}
new Byggpanel(bygg);   // efter gästkollen, så att panelen vet vem som bygger
const vikkarta = new Vikkarta({ varld, spelare, jag, sagTill, bygg });   // efter panelen, som ordnar om redigeraren
if (!jag.gast) new Anteckna({ foto, maklare, varld, bygg, dialog, kamera, sagTill, igang: () => igang, vidStang: maklare.vidStang });
$('ga').onclick = () => {
  gaIn(); if (!jag.fraga || pek.pa) return;   // på pekskärm går det inte att bygga, så frågan väntar till en dator
  jag.fraga = false; byggfraga((far, val) => { if (far) andra.vidBygg(true); else if (val === 'egen') sagTill('Dan får se ditt svar.', 5000); });
};
$('stang').onclick = () => byggLage(false);
$('jagknapp').onclick = () => jag.redigera(true);
duk.addEventListener('click', () => { if (igang && !spelare.flyger && !jag.redigerar && document.pointerLockElement !== duk) las(); });
addEventListener('keydown', e => {
  if (skriver()) return;
  if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && igang) { jag.redigera(!jag.redigerar); if (!jag.redigerar && !spelare.flyger) las(); }
  if (e.code === 'KeyL' && !e.repeat && !e.ctrlKey && igang) { e.preventDefault(); arkiv.visa(); }
  if (e.code === 'KeyU' && !e.repeat && !e.ctrlKey && igang) { e.preventDefault(); uppslag.visa(); }
  if (e.code === 'KeyK' && !e.repeat && !e.ctrlKey && igang) { e.preventDefault(); karaktarer.visa(); }
  if (e.code === 'KeyN' && !e.repeat && !e.ctrlKey && igang && !spelare.flyger) vikkarta.tangent();
  if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && igang) jag.tredje = !jag.tredje;
  if (e.code === 'Tab' && !(e.shiftKey && spelare.flyger)) { e.preventDefault(); byggLage(!spelare.flyger); }
  if (e.code === 'Space' && igang) e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat) anvand();
  if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey) taMed();
  if (e.code === 'KeyQ' && !e.repeat && igang) dialog.pausa();
});

let forra = performance.now();
function steg(dt) {
  hissar.uppdatera(dt, igang); spelare.uppdatera(dt); jag.uppdatera(dt, igang); andra.uppdatera(dt); liv.uppdatera(dt, igang); suggan.uppdatera(dt, igang); vader.uppdatera(dt, igang); himmel.uppdatera(dt, kamera); kamera.updateMatrixWorld(); lappar.uppdatera(igang); vikkarta.uppdatera(dt, igang);
  dialog.uppdatera(dt, spelare.pos, igang && !spelare.flyger); manus.uppdatera(); const tips = hissar.tips || lappar.tips || suggan.tips; if (tips && !dialog.nu) $('tips').textContent = tips;
  const t = himmel.tid; $('klocka').textContent = `${String(t | 0).padStart(2, '0')}.${String(t % 1 * 60 | 0).padStart(2, '0')}`;
  if (bygg.pa && document.activeElement !== $('tid')) $('tid').value = t;
  pek.uppdatera(dt, igang);
  samla.uppdatera(); rit.render(scen, kamera);
}
rit.setAnimationLoop(() => { const nu = performance.now(), dt = Math.min(0.05, (nu - forra) / 1000); forra = nu; steg(dt); });
uppslag.gaTill = id => { if (farBygga()) { if (!spelare.flyger) byggLage(true); bygg.markera(id); bygg.flygTill(id); } };
window.verse = { pek, vikkarta, suggan, lappar, jag, andra, arkiv, uppslag, hissar, THREE, varld, himmel, spelare, dialog, bygg, vader, manus, maklare, foto, kamera, rit, scen, samla, steg };   // för felsökning i konsolen
window.verse.pek?.knapp('Karta', () => vikkarta.vaxla());
const fraga = new URLSearchParams(location.search);
if (fraga.get('uppslag')) karaktarer.oppna(fraga.get('uppslag'));   // en länk till ett uppslag
if (fraga.get('ga')) sagTill(karaktarer.gaTill(fraga.get('ga')) ? 'Du står framför det du letade efter. Klicka på Gå in.' : `Hittar inte ${fraga.get('ga')} i den här världen.`, 8000);
if (fraga.get('sta')) { const [x, y, z, vrid, lut] = fraga.get('sta').split(',').map(Number); if ([x, y, z].every(Number.isFinite)) { spelare.stallTill([x, y, z], vrid || 0); spelare.lut = THREE.MathUtils.degToRad(lut || 0); } }   // dit en anteckning gjordes
if (fraga.has('mat')) import('./mat.js').then(m => m.visa(window.verse));   // mäter hur snabbt motorn ritar
