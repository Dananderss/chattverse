// Volymvredet 0-10: som reglage i panelen och som mätare när man siktar på det i världen.
export const vinkel = v => (v - 5) * 27;   // grader från rakt upp

export function vrede(varde, vidAndring, vidKlar = () => {}) {
  const e = document.createElement('div');
  e.className = 'vrede'; e.tabIndex = 0;
  for (const [k, v] of Object.entries({ role: 'slider', 'aria-label': 'Volym', 'aria-valuemin': 0, 'aria-valuemax': 10 })) e.setAttribute(k, v);
  const pkt = (v, r) => { const a = vinkel(v) * Math.PI / 180; return [50 + Math.sin(a) * r, 50 - Math.cos(a) * r].map(x => x.toFixed(1)); };
  e.innerHTML = `<svg viewBox="0 0 100 100">${Array.from({ length: 11 }, (_, i) => `<text x="${pkt(i, 43)[0]}" y="${pkt(i, 43)[1]}">${i}</text>`).join('')}
    <circle cx="50" cy="50" r="32"/><g><path d="M50 46V22"/></g></svg>`;
  const visare = e.querySelector('g');
  e.satt = v => { varde = Math.round(Math.min(10, Math.max(0, v)) * 10) / 10; visare.setAttribute('transform', `rotate(${vinkel(varde)} 50 50)`); e.setAttribute('aria-valuenow', varde); };
  const andra = v => { const f = varde; e.satt(v); if (varde !== f) vidAndring(varde); };
  let y = null, klarTid;
  e.onpointerdown = p => { y = p.clientY - p.clientX; e.setPointerCapture(p.pointerId); };
  e.onpointermove = p => { if (y === null) return; const n = p.clientY - p.clientX; andra(varde + (y - n) / 18); if (Math.abs(y - n) >= 1.8) y = n; };
  e.onpointerup = e.onpointercancel = () => { if (y !== null) { y = null; vidKlar(varde); } };
  const klar = () => { clearTimeout(klarTid); klarTid = setTimeout(() => vidKlar(varde), 500); };
  e.addEventListener('wheel', w => { w.preventDefault(); andra(varde - Math.sign(w.deltaY) * 0.5); klar(); }, { passive: false });
  e.onkeydown = k => {
    const s = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[k.key];
    if (s) { k.preventDefault(); k.stopPropagation(); andra(varde + s); klar(); }
  };
  e.satt(varde); return e;
}
