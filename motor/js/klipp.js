// Klipp på Youtube som hör till ett objekt, i fältet lank. Spelas i ett fönster när man trycker E. Kräver internet.
const el = (namn, egenskaper = {}, ...barn) => { const e = Object.assign(document.createElement(namn), egenskaper); e.append(...barn); return e; };

// { id, start } ur en vanlig länk, eller null. Bara Youtube, så att en länk aldrig kan öppna något annat.
export function youtube(lank) {
  let u; try { u = new URL(lank); } catch { return null; }
  const vard = u.hostname.replace(/^(www|m)\./, ''); if (u.protocol !== 'https:' || !['youtube.com', 'youtu.be'].includes(vard)) return null;
  const id = vard === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') ?? u.pathname.match(/^\/shorts\/([\w-]+)$/)?.[1], t = u.searchParams.get('t') ?? '';
  if (!/^[\w-]{11}$/.test(id ?? '')) return null;
  const d = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/) ?? [];
  return { id, start: (+d[1] || 0) * 3600 + (+d[2] || 0) * 60 + (+d[3] || 0) };
}

export class Klipp {
  constructor(spelare) { this.spelare = spelare; this.vidStang = () => {}; }
  visa(o) {
    const y = youtube(o.lank); if (!y) return;
    document.exitPointerLock?.(); this.spelare.tangent.clear();
    const ram = el('iframe', { title: o.namn, allow: 'autoplay; encrypted-media; fullscreen', referrerPolicy: 'strict-origin-when-cross-origin', src: `https://www.youtube-nocookie.com/embed/${y.id}?start=${y.start}&autoplay=1` });
    ram.style.cssText = 'display:block;border:0;width:min(80vw,960px);aspect-ratio:16/9';
    const d = el('dialog', { ariaLabel: o.namn }, el('b', { textContent: o.namn }), ram,
      el('p', {}, el('button', { type: 'button', textContent: 'Stäng', onclick: () => d.close() }), ' ', el('a', { href: `https://www.youtube.com/watch?v=${y.id}&t=${y.start}s`, target: '_blank', rel: 'noopener', textContent: 'Öppna på Youtube' })));
    d.onclose = () => { d.remove(); this.vidStang(); };
    document.body.append(d); d.showModal();
  }
}
