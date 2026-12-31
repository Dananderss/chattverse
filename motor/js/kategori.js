// Vilken kategori ett objekt visas under i Hitta objekt. Fältet "kategori" på objektet går före.
const TYP = { lykta: 'Ljuskällor', armatur: 'Ljuskällor', trad: 'Botanik', hus: 'Hus', vag: 'Gator', flak: 'Mark', rum: 'Under jord', nedgang: 'Under jord', hiss: 'Hissar', skarm: 'Skärmar', poster: 'Posters', figur: 'Figurer', scen: 'Scener', bank: 'Möbler' };
const NAMN = [
  [/\b(trottoar|\S*gatan?|\S*vägen|\S*ringen|väg)\b/i, 'Gator', 'yta'],
  [/(lykta|lampa|lysrör|ljus)/i, 'Ljuskällor'],
  [/(träd|buske|blomm|häck|växt)/i, 'Botanik'],
  [/(berg|sten|klippa|hav|strand|beach|sjö)/i, 'Natur'],
  [/(bord|bänk|stol|soffa|säng|hylla|skåp|matta|skivstång)/i, 'Möbler och inredning'],
];
export const kategori = (o, id = '') => o.kategori || (TYP[o.typ] === 'Möbler' ? 'Möbler och inredning' : TYP[o.typ])
  || NAMN.find(([m, , typ]) => m.test(o.namn) && (!typ || typ === o.typ))?.[1] || (o.typ === 'yta' ? (id.startsWith('tomt') ? 'Tomter' : 'Mark') : 'Föremål');
