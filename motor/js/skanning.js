// Ögonskanningen vid hemliga dörrar. Den ser avancerad ut och godkänner alltid.
const RADER = [[0, 'Titta rakt fram'], [900, 'Iris hittad'], [1700, 'Jämför 4 096 punkter'], [2700, 'Kontrollerar behörighet'], [3700, 'Identitet bekräftad']], SLUT = 4600;

export function skanna(spelare, klar) {
  if (document.getElementById('skanning')) return;
  const ruta = document.createElement('div'), start = spelare.pos.clone(), t0 = performance.now(); ruta.id = 'skanning';
  ruta.innerHTML = `<svg viewBox="-100 -100 200 200" aria-hidden="true">
    <circle class="ring yttre" r="92"/><circle class="ring mellan" r="78"/><circle class="ring inre" r="60"/>
    <g class="iris">${Array.from({ length: 48 }, (_, i) => `<path d="M0 -24V${-40 - i * 7 % 11}" transform="rotate(${i * 7.5})"/>`).join('')}</g><circle class="pupill" r="17"/>
    <path class="kors" d="M-100 0h28M72 0h28M0 -100v28M0 72v28"/><path class="strale" d="M-96 0H96"/></svg><p role="status"></p><small></small>`;
  document.body.append(ruta);
  const text = ruta.querySelector('p'), siffror = ruta.querySelector('small'); let rad = -1, ljud = null;
  const pip = (ton, langd) => { try { ljud ??= new AudioContext(); const o = ljud.createOscillator(), v = ljud.createGain(); o.frequency.value = ton; v.gain.setValueAtTime(0.04, ljud.currentTime); v.gain.exponentialRampToValueAtTime(0.0001, ljud.currentTime + langd); o.connect(v).connect(ljud.destination); o.start(); o.stop(ljud.currentTime + langd); } catch { /* utan ljud går det också */ } };
  const slut = ok => { clearInterval(klocka); ruta.remove(); setTimeout(() => ljud?.close(), 600); if (ok) klar(); };
  const klocka = setInterval(() => {
    const t = performance.now() - t0; if (spelare.pos.distanceTo(start) > 1.2) return slut(false);   // man gick därifrån
    if (rad < RADER.length - 1 && t >= RADER[rad + 1][0]) { text.textContent = RADER[++rad][1]; const sista = rad === RADER.length - 1; ruta.classList.toggle('godkand', sista); pip(sista ? 1320 : 660, sista ? 0.5 : 0.09); }
    siffror.textContent = rad === RADER.length - 1 ? '100 %' : `${Math.min(99, Math.round(t / RADER.at(-1)[0] * 100))} %  ${Math.random().toString(16).slice(2, 10).toUpperCase()}`;
    if (t > SLUT) slut(true);
  }, 60);
}
