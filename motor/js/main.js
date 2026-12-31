import * as THREE from 'three';
import { Varld, hamta } from './varld.js';
import { Himmel } from './himmel.js';
import { Spelare, skriver } from './spelare.js';
import { Dialog } from './dialog.js';
import { Bygg } from './bygg.js';
import { Maklare, Foto } from './maklare.js';
import { Manus } from './manus.js';
import { Rita } from './rita.js';
import { Jag } from './jag.js';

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
const bygg = new Bygg(scen, kamera, duk, varld, spelare, himmel); new Rita(varld, bygg);
const manus = new Manus(varld, dialog); Object.assign(bygg, { manus, dialog }); dialog.byggtext = () => bygg.modal.text;
const foto = new Foto(rit, scen, kamera, bygg), maklare = new Maklare({ scen, kamera, varld, spelare, himmel, dialog, bygg, foto });
foto.maklare = bygg.maklare = maklare;
himmel.tid = varld.data.klockan ?? 12;
spelare.stallTill(varld.data.start.pos, varld.data.start.vrid);
bygg.vaxla(false);
const jag = new Jag({ scen, kamera, duk, varld, spelare, jag: await hamta('/api/jag').catch(() => ({ namn: 'Dan', figur: {} })) });

let igang = false;
const las = () => { const p = duk.requestPointerLock?.(); p?.catch?.(() => {}); };
function gaIn() { igang = spelare.aktiv = true; $('start').hidden = true; las(); }
function byggLage(pa) {
  jag.redigera(false); igang = true; $('start').hidden = true; spelare.aktiv = true; dialog.avbryt(); spelare.flyger = pa; spelare.fart = 0; spelare.hast.set(0, 0, 0); bygg.vaxla(pa); maklare.byggLage(pa);
  if (pa) document.exitPointerLock?.(); else { spelare.pos.y = Math.min(spelare.pos.y, 60); las(); }
}
$('ga').onclick = gaIn;
$('stang').onclick = () => byggLage(false);
$('jagknapp').onclick = () => jag.redigera(true);
duk.addEventListener('click', () => { if (igang && !spelare.flyger && !jag.redigerar && document.pointerLockElement !== duk) las(); });
addEventListener('keydown', e => {
  if (skriver()) return;
  if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && igang) { jag.redigera(!jag.redigerar); if (!jag.redigerar && !spelare.flyger) las(); }
  if (e.code === 'KeyV' && !e.repeat && !e.ctrlKey && igang) jag.tredje = !jag.tredje;
  if (e.code === 'Tab' && !(e.shiftKey && spelare.flyger)) { e.preventDefault(); byggLage(!spelare.flyger); }
  if (e.code === 'Space' && igang) e.preventDefault();
  if (e.code === 'KeyE' && !e.repeat && igang && !spelare.flyger) dialog.tryck();
  if (e.code === 'KeyQ' && !e.repeat && igang) dialog.pausa();
});

let forra = performance.now();
function steg(dt) {
  spelare.uppdatera(dt); jag.uppdatera(dt, igang); himmel.uppdatera(dt, kamera); kamera.updateMatrixWorld();
  dialog.uppdatera(dt, spelare.pos, igang && !spelare.flyger); manus.uppdatera();
  const t = himmel.tid; $('klocka').textContent = `${String(t | 0).padStart(2, '0')}.${String(t % 1 * 60 | 0).padStart(2, '0')}`;
  if (bygg.pa && document.activeElement !== $('tid')) $('tid').value = t;
  rit.render(scen, kamera);
}
rit.setAnimationLoop(() => { const nu = performance.now(), dt = Math.min(0.05, (nu - forra) / 1000); forra = nu; steg(dt); });
window.verse = { jag, THREE, varld, himmel, spelare, dialog, bygg, manus, maklare, foto, kamera, rit, steg };   // för felsökning i konsolen
