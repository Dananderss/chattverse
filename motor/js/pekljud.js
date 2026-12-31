// Ljud på iPhone och iPad. Safari släpper bara fram ljud som startas inne i en tryckning, och låter inte sidan ställa
// volymen på en video. Därför väcks allt som väntar vid varje tryckning, och videornas ljud går genom en egen volym.
const alla = new Set(), Vanlig = window.AudioContext;

if (Vanlig && matchMedia('(any-pointer: coarse)').matches) window.AudioContext = class extends Vanlig {
  constructor(...a) { super(...a); alla.add(this); }
  suspend() { this.vilar = true; return super.suspend(); }   // pausat med flit, till exempel en dialog
  resume() { this.vilar = false; return super.resume(); }
  close() { alla.delete(this); return super.close(); }
};

let kontext = null;
const lasteVolym = (() => { const v = document.createElement('video'); v.volume = 0.5; return v.volume !== 0.5; })();

// Skärmarna i staden visar bild direkt men är tysta tills man har tryckt på skärmen en gång.
export function skarmljud(varld) {
  if (!lasteVolym) return;
  const gammal = varld.vrede; varld.vrede = function (g, o, id) { g.traverse(x => { if (x.userData.video) forbered(x.userData.video); }); return gammal.call(this, g, o, id); };
  for (const g of varld.grupper.values()) g.traverse(x => { if (x.userData.video) forbered(x.userData.video); });
}
function forbered(v) {
  if (v.niva) return; v.niva = { varde: 0, nod: null }; v.muted = true;
  Object.defineProperty(v, 'volume', { configurable: true, get: () => v.niva.varde, set: x => { v.niva.varde = x; if (v.niva.nod) v.niva.nod.gain.value = x; } });
}
// Anropas inne i en tryckning.
export function lasUppLjud(varld) {
  for (const c of alla) if (!c.vilar && c.state !== 'running') c.resume().catch(() => {});
  if (!lasteVolym) return;
  for (const g of varld.grupper.values()) g.traverse(x => {
    const v = x.userData.video; if (!v?.niva || v.niva.nod) return;
    kontext ??= new window.AudioContext(); const n = v.niva.nod = kontext.createGain(); n.gain.value = v.niva.varde;
    kontext.createMediaElementSource(v).connect(n).connect(kontext.destination); v.muted = false; const spelade = !v.paused; v.play().then(() => { if (!spelade) v.pause(); }).catch(() => {});
  });
}
