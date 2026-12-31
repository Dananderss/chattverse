// Bildspel på en skärm. Fältet bildspel på skärmen är namnet på ett album, se beskar.py. Alla som är inne ser samma bild samtidigt,
// och bilder som blir färdiga på /croppa/ kommer med av sig själva.
import * as THREE from 'three';

let album = {}, hamtad = -1e9, fraga = null;
export const albumen = () => album;
export function hamtaAlbum() {
  if (performance.now() - hamtad < 30000) return fraga;
  hamtad = performance.now();
  return fraga = fetch('/api/bildspel').then(s => s.ok ? s.json() : album).then(d => { album = d; }).catch(() => {});
}

export function bildspel(g, o, visa) {
  const takt = (o.takt ?? 8) * 1000; let nu = null, textur = null, inne = false;
  const steg = async () => {
    if (g.parent) inne = true; else if (inne) { clearInterval(klocka); textur?.dispose(); return; }   // skärmen är borttagen eller ombyggd
    if (document.hidden) return;
    await hamtaAlbum(); const b = album[o.bildspel]?.bilder ?? []; if (!b.length) return;
    const url = b[(Math.floor(Date.now() / takt) + (o.start ?? 0)) % b.length]; if (url === nu) return; nu = url;
    const bild = new Image(); bild.src = url; try { await bild.decode(); } catch { return; } if (nu !== url) return;
    const t = new THREE.Texture(bild); t.anisotropy = 8; t.needsUpdate = true; visa(t, bild.naturalWidth, bild.naturalHeight); textur?.dispose(); textur = t;
  };
  const klocka = setInterval(steg, 1000); steg();
}
