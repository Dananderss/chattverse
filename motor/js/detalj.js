// Sänker detaljnivån på enheter som inte hinner med. Används bara vid pekstyrning, så datorn ritar som förut.
// Nivån höjs aldrig av sig själv, annars skulle bilden hoppa fram och tillbaka.
const NIVAER = [
  { skarpa: 2, skugga: 2048, takt: 1, lampor: 8 },
  { skarpa: 1.5, skugga: 1024, takt: 1, lampor: 8 },
  { skarpa: 1.25, skugga: 1024, takt: 3, lampor: 4 },
  { skarpa: 1, skugga: 0, takt: 1, lampor: 2 },
];
const LAGST = 27, MATTID = 3, VANTA = 4, NYCKEL = 'chattverse-detalj';   // Lågt strömläge på iPhone ger 30 bilder per sekund, och det är inte för långsamt

export class Detalj {
  constructor({ rit, himmel }) {
    Object.assign(this, { rit, himmel, niva: null, bild: 0 }); this.fore = { skarpa: rit.getPixelRatio(), skugga: himmel.sol.shadow.mapSize.x, takt: 1, lampor: himmel.lampor.length };
    let s = {}; try { s = JSON.parse(localStorage.getItem(NYCKEL)) ?? {}; } catch { /* första gången */ }
    this.val = ['auto', 'skarp', 'snabb'].includes(s.val) ? s.val : 'auto'; this.auto = NIVAER[s.auto] ? s.auto : 1;
  }
  borja() { this.satt({ auto: this.auto, skarp: 0, snabb: 3 }[this.val]); }
  sluta() { this.niva = null; this.stall(this.fore); }
  valj(val) { if (val === 'auto') this.auto = 1; this.val = val; this.borja(); this.minns(); }
  minns() { try { localStorage.setItem(NYCKEL, JSON.stringify({ val: this.val, auto: this.auto })); } catch { /* går bra ändå */ } }
  satt(n) { this.niva = n; this.vantar = VANTA; this.tid = this.bilder = 0; this.stall(NIVAER[n]); }
  stall({ skarpa, skugga, takt, lampor }) {
    const { sol, lampor: alla } = this.himmel, dpr = Math.min(skarpa, devicePixelRatio); this.takt = takt; this.rit.shadowMap.autoUpdate = takt === 1; this.rit.shadowMap.needsUpdate = true;
    if (this.rit.getPixelRatio() !== dpr) { this.rit.setPixelRatio(dpr); dispatchEvent(new Event('resize')); }
    sol.castShadow = !!skugga; if (skugga && sol.shadow.mapSize.x !== skugga) { sol.shadow.mapSize.set(skugga, skugga); sol.shadow.map?.dispose(); sol.shadow.map = null; }
    alla.forEach((l, i) => { l.visible = i < lampor; });
  }
  uppdatera(dt, mats) {
    if (this.takt > 1 && ++this.bild % this.takt === 0) this.rit.shadowMap.needsUpdate = true;
    if (!mats || this.val !== 'auto') { this.tid = this.bilder = 0; this.forra = null; return; }
    const nu = performance.now(), s = Math.min(1, (nu - (this.forra ?? nu)) / 1000); this.forra = nu;
    if ((this.vantar -= s) > 0) return;   // efter ett byte hackar det en stund
    this.tid += s; this.bilder++; if (this.tid < MATTID) return;
    const fart = this.bilder / this.tid; this.tid = this.bilder = 0;
    if (fart < LAGST && this.niva < NIVAER.length - 1) { this.auto = this.niva + 1; this.satt(this.auto); this.minns(); }
  }
}
