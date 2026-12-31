// Sifferfält som i Blender: dra i sidled för att ändra, Shift för precision, Ctrl för jämna steg.
// Klicka för att skriva. Med både min och max visas fältet som ett reglage med fyllning.
export const visaTal = (x, dec = 2) => String(Math.round(x * 10 ** dec) / 10 ** dec).replace('.', ',');
export const lasTal = t => { const s = t.trim().replace(',', '.'); return s === '' ? NaN : Number(s); };

export function tal({ varde, namn = '', titel = namn, perPixel = 0.02, jamnt = 0.5, min = -Infinity, max = Infinity, dec = 2, enhet = '', vidDrag = () => {}, vidSlut = () => {}, vidKlar }) {
  const ruta = document.createElement('div'), inp = document.createElement('input'), etikett = document.createElement('span');
  const reglage = Number.isFinite(min) && Number.isFinite(max);
  ruta.className = reglage ? 'tal reglage' : 'tal'; etikett.textContent = namn; ruta.title = `${titel}: dra för att ändra, Shift för precision, klicka för att skriva`;
  inp.type = 'text'; inp.inputMode = 'decimal'; inp.setAttribute('aria-label', titel); inp.autocomplete = 'off'; ruta.append(etikett, inp);
  const ram = x => Math.round(Math.min(max, Math.max(min, x)) * 10 ** dec) / 10 ** dec;
  const rita = x => { inp.value = visaTal(x, dec) + enhet; if (reglage) ruta.style.setProperty('--del', `${(x - min) / (max - min) * 100}%`); };
  let drag = null, skriver = false;
  const klar = x => { x = ram(x); rita(x); if (x !== varde) { varde = x; vidKlar(x); } };

  ruta.addEventListener('pointerdown', e => {
    if (e.button || skriver) return;
    e.preventDefault(); ruta.setPointerCapture(e.pointerId); drag = { x: varde, langd: 0, nu: varde };
  });
  ruta.addEventListener('pointermove', e => {
    if (!drag) return;
    drag.langd += Math.abs(e.movementX);
    if (drag.langd < 3) return;
    if (!drag.last) { drag.last = true; document.activeElement?.blur(); try { ruta.requestPointerLock?.()?.catch?.(() => {}); } catch { /* går bra ändå */ } }
    const steg = reglage ? (max - min) / ruta.clientWidth : perPixel;
    drag.x = Math.min(max, Math.max(min, drag.x + e.movementX * steg * (e.shiftKey ? 0.1 : 1)));
    const nytt = ram(e.ctrlKey ? Math.round(drag.x / jamnt) * jamnt : drag.x);
    if (nytt !== drag.nu) { drag.nu = nytt; rita(nytt); vidDrag(nytt); }
  });
  const slut = avbruten => {
    if (!drag) return;
    const d = drag; drag = null; removeEventListener('keydown', esc, true);
    if (document.pointerLockElement === ruta) document.exitPointerLock();
    if (d.last) vidSlut();
    if (!d.last) { if (!avbruten) skriv(); } else if (avbruten) { rita(varde); vidDrag(varde); } else if (d.nu === varde) vidDrag(varde); else klar(d.nu);
  };
  const esc = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); slut(true); } };
  ruta.addEventListener('pointerdown', () => { if (drag) addEventListener('keydown', esc, true); });
  ruta.addEventListener('pointerup', () => slut(false));
  ruta.addEventListener('pointercancel', () => slut(true));

  function skriv() { inp.focus(); }
  inp.onfocus = () => { skriver = true; ruta.classList.add('skriver'); inp.value = visaTal(varde, dec); inp.select(); };
  inp.onblur = () => {
    if (!skriver) return;
    skriver = false; ruta.classList.remove('skriver');
    const x = lasTal(inp.value); if (Number.isFinite(x)) klar(x); else rita(varde);
  };
  inp.onkeydown = e => {
    if (e.key === 'Enter') { e.preventDefault(); inp.blur(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); inp.value = ''; inp.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); const x = lasTal(inp.value);
      inp.value = visaTal(ram((Number.isFinite(x) ? x : varde) + (e.key === 'ArrowUp' ? 1 : -1) * jamnt * (e.shiftKey ? 0.1 : 1)), dec);
    }
  };
  rita(varde); return ruta;
}
