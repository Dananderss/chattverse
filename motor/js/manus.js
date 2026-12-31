// Redigerar dialoger i byggläget. Varje dialog är en egen textfil i privat/dialoger.
import { hamta } from './varld.js';
import { HUMOR, tolka, skriv } from './replik.js';

const $ = id => document.getElementById(id);
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export class Manus {
  constructor(varld, dialog) {
    Object.assign(this, { varld, dialog, namn: null, d: null, sparad: '' });
    $('dialogval').onchange = e => this.byt(() => this.oppna(e.target.value));
    $('dialogtitel').oninput = e => { this.d.titel = e.target.value; this.status(); };
    $('replikny').onclick = () => { const f = this.d.repliker.at(-1), vem = Object.keys(this.d.roller); this.d.repliker.push({ vem: vem.find(v => v !== f?.vem) || vem[0] || '', humor: 'lugn', text: '' }); this.rita(this.d.repliker.length - 1); };
    $('rollny').onclick = () => this.nyRoll();
    $('dialogny').onclick = () => this.byt(() => this.ny());
    $('dialogspara').onclick = () => this.spara();
    $('dialogprova').onclick = () => this.prova(0);
    $('dialogstang').onclick = () => this.byt(() => $('manus').close());
    $('dialogkasta').onclick = () => { this.d = tolka(this.sparad); const v = this.vidare; this.fraga(null); v(); };
    $('dialogbehall').onclick = () => this.fraga(null);
    $('dialogsparaoch').onclick = async () => { const v = this.vidare; if (await this.spara()) { this.fraga(null); v(); } };
    $('manus').addEventListener('cancel', e => { e.preventDefault(); this.byt(() => $('manus').close()); });
  }
  get andrad() { return !!this.d && skriv(this.d) !== skriv(tolka(this.sparad)); }
  byt(vidare) { if (this.andrad) this.fraga(vidare); else vidare(); }
  fraga(vidare) { this.vidare = vidare; $('dialogfraga').hidden = !vidare; if (!vidare) $('dialogval').value = this.namn ?? ''; else $('dialogsparaoch').focus(); }

  visa(namn) {
    const alla = Object.keys(this.varld.dialogtext);
    $('manus').showModal();
    if (namn && alla.includes(namn)) this.oppna(namn); else if (alla.length) this.oppna(alla[0]); else this.ny();
  }
  oppna(namn) {
    this.namn = namn; this.sparad = this.varld.dialogtext[namn]; this.d = tolka(this.sparad);
    this.fraga(null); this.rita();
  }
  ny() {
    let n = 1; while (this.varld.dialogtext[`dialog-${n}`] !== undefined) n++;
    this.namn = `dialog-${n}`; this.sparad = ''; this.d = tolka(''); this.d.titel = 'Ny dialog';
    this.fraga(null); this.rita();
  }
  nyRoll() {
    let n = 1; while (this.d.roller[`Roll ${n}`] !== undefined) n++;
    this.d.roller[`Roll ${n}`] = ''; this.rita();
  }
  status() { $('dialogstatus').textContent = this.andrad ? 'Inte sparat' : 'Sparat'; }

  rita(fokus) {
    const d = this.d, val = $('dialogval'), namnen = [...new Set([...Object.keys(this.varld.dialogtext), this.namn])];
    val.replaceChildren(...namnen.map(n => new Option(n, n))); val.value = this.namn;
    $('dialogtitel').value = d.titel;
    const figurer = Object.entries(this.varld.objekt).filter(([, o]) => o.typ === 'figur');
    $('roller').replaceChildren(...Object.entries(d.roller).map(([vem, id]) => {
      const f = el('select', { ariaLabel: `Figur för ${vem}`, onchange: e => { d.roller[vem] = e.target.value; this.status(); } }, new Option('Ingen figur', ''), ...figurer.map(([i, o]) => new Option(`${o.namn} (${i})`, i)));
      f.value = id;
      const namn = el('input', { value: vem, ariaLabel: 'Rollens namn', onchange: e => {
        const nytt = e.target.value.replace(/[:()]/g, '').trim();
        if (!nytt || (nytt !== vem && nytt in d.roller)) { e.target.value = vem; return; }
        d.roller = Object.fromEntries(Object.entries(d.roller).map(([k, v]) => [k === vem ? nytt : k, v]));
        for (const r of d.repliker) if (r.vem === vem) r.vem = nytt;
        this.rita();
      } });
      return el('div', { className: 'roll' }, namn, f, el('button', { textContent: 'Ta bort', disabled: d.repliker.some(r => r.vem === vem), title: 'Går när rollen inte har några repliker', onclick: () => { delete d.roller[vem]; this.rita(); } }));
    }));
    const vilka = [...new Set([...Object.keys(d.roller), ...d.repliker.map(r => r.vem)])];
    const rader = d.repliker.map((r, i) => {
      const vem = el('select', { ariaLabel: 'Vem', onchange: e => { r.vem = e.target.value; this.status(); } }, ...vilka.map(v => new Option(v, v))); vem.value = r.vem;
      const humor = el('select', { ariaLabel: 'Humör', onchange: e => { r.humor = e.target.value; this.status(); } }, ...Object.entries(HUMOR).map(([k, h]) => new Option(h.namn, k))); humor.value = r.humor;
      const text = el('textarea', { rows: 1, value: r.text, ariaLabel: 'Replik', oninput: e => { r.text = e.target.value; this.status(); } });
      const flytta = s => { [d.repliker[i], d.repliker[i + s]] = [d.repliker[i + s], d.repliker[i]]; this.rita(); };
      return el('div', { className: 'replikrad' }, vem, humor, text,
        el('button', { textContent: '▶', title: 'Spela härifrån', onclick: () => this.prova(i) }),
        el('button', { textContent: '↑', title: 'Flytta upp', disabled: !i, onclick: () => flytta(-1) }),
        el('button', { textContent: '↓', title: 'Flytta ner', disabled: i === d.repliker.length - 1, onclick: () => flytta(1) }),
        el('button', { textContent: '✕', title: 'Ta bort repliken', onclick: () => { d.repliker.splice(i, 1); this.rita(); } }));
    });
    $('repliker').replaceChildren(...rader);
    $('replikny').disabled = !vilka.length;
    if (fokus !== undefined) rader[fokus].querySelector('textarea').focus();
    this.status();
  }

  // Spelar upp utan att spara. Rutan göms så länge och kommer tillbaka när dialogen är slut.
  prova(i) {
    if (!this.d.repliker.length) return;
    $('manus').close(); this.dialog.spela(tolka(skriv(this.d)), null, i); this.vantar = true;
  }
  uppdatera() { if (this.vantar && !this.dialog.nu) { this.vantar = false; $('manus').showModal(); } }

  async spara() {
    const text = skriv(this.d), namn = this.namn;
    try {
      const svar = await hamta('/api/dialog', { namn, text, fore: this.sparad });
      if (svar.konflikt !== undefined) {
        this.varld.dialogtext[namn] = svar.konflikt; this.varld.tolkaDialoger();
        $('dialogstatus').textContent = 'Filen har ändrats på annat håll. Spara igen för att ersätta den, eller välj Kasta ändringarna.';
        this.sparad = svar.konflikt; return false;
      }
      this.sparad = this.varld.dialogtext[namn] = text; this.varld.tolkaDialoger(); this.varld.vidAndring(); this.status();
      return true;
    } catch (e) { $('dialogstatus').textContent = `Kunde inte spara: ${e.message}`; return false; }
  }
}
