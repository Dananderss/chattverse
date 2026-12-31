// Högerklicksmenyn i byggläget. Den visar det man oftast vill göra med det man pekar på.
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Meny {
  constructor() {
    this.ruta = el('div', { id: 'meny', hidden: true, role: 'menu' }); document.body.append(this.ruta);
    addEventListener('pointerdown', e => { if (!this.ruta.contains(e.target)) this.stang(); }, true);
    addEventListener('blur', () => this.stang());
    addEventListener('wheel', e => { if (!this.ruta.contains(e.target)) this.stang(); }, true);
    this.ruta.oncontextmenu = e => e.preventDefault();
    this.ruta.onkeydown = e => {
      const alla = [...this.ruta.querySelectorAll('button:not(:disabled)')], i = alla.indexOf(document.activeElement), steg = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      if (steg) alla.at((i + steg) % alla.length).focus(); else if (e.key === 'Escape') this.stang(); else if (e.key !== 'Enter') { if (e.key !== 'Shift') this.stang(); return; }
      e.stopPropagation(); if (steg) e.preventDefault();
    };
  }
  get oppen() { return !this.ruta.hidden; }
  stang() { if (this.oppen) { this.ruta.hidden = true; this.ruta.replaceChildren(); } }
  // val: [text, tangent, funktion, avstängd], '-' för en linje eller { knappar: [...] } för en rad med korta val
  visa(x, y, rubrik, val) {
    const knapp = ([text, tangent, gor, av]) => el('button', { type: 'button', role: 'menuitem', disabled: !!av, onclick: () => { this.stang(); gor(); } }, text, ...(tangent ? [el('kbd', { textContent: tangent })] : []));
    this.ruta.replaceChildren(el('b', { textContent: rubrik }), ...val.filter(Boolean).map(v => v === '-' ? el('hr') : v.knappar ? el('div', { className: 'menyrad' }, ...v.knappar.map(knapp)) : knapp(v)));
    this.ruta.hidden = false;
    const b = this.ruta.offsetWidth, h = this.ruta.offsetHeight;
    this.ruta.style.left = `${Math.max(4, Math.min(x, innerWidth - b - 4))}px`; this.ruta.style.top = `${Math.max(4, Math.min(y, innerHeight - h - 4))}px`;
    this.ruta.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
  }
}
