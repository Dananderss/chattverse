// Encyklopedin för den som bara får läsa, det vill säga gästen: samma innehåll, utan fält och knappar som ändrar.
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

export const kallorna = (p, arkiv) => [el('h4', { textContent: `Omnämnd i chatten (${p.kallor.length})` }),
  ...p.kallor.map(k => el('div', { className: 'kalla' }, el('button', { type: 'button', textContent: k.tid || 'Utan tid', disabled: !k.tid, title: 'Läs i arkivet', onclick: () => arkiv.visaTid(k.tid) }), el('span', { textContent: k.text })))];

export const anteckningarna = p => p.anteckningar.length ? [el('h4', { textContent: 'Frågor och anteckningar' }), ...p.anteckningar.map(a => el('article', { className: `kort${a.fraga && !a.klar ? ' oppen' : ''}` },
  el('small', { textContent: `${a.vem} ${a.tid}${a.fraga ? a.klar ? ', besvarad fråga' : ', öppen fråga' : ''}` }), el('p', { textContent: a.text }), ...a.svar.map(s => el('p', { className: 'svaret' }, el('small', { textContent: `${s.vem} ${s.tid} ` }), s.text))))] : [];

// Hela uppslaget. lankar är knapparna till andra uppslag.
export const lasuppslag = (p, arkiv, lankar) => [el('h3', { textContent: p.namn }),
  el('p', { className: 'svag', textContent: [p.typ, p.plats.join(', '), p.tema.join(', '), p.alias.length ? `kallas även ${p.alias.join(', ')}` : ''].filter(Boolean).join(' · ') }),
  ...(lankar.length ? [el('div', { className: 'val' }, ...lankar)] : []), el('p', { className: 'lastext', textContent: p.text }), ...kallorna(p, arkiv), ...anteckningarna(p)];
