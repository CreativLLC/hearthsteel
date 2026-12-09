// Real blacksmithing numbers the minigames use (plain carbon knife/sword steel, e.g. 1080-1095).
// Sources: common smithing references (heat-color charts, ASM tempering charts). Degrees Celsius.

// Heat colors as seen in a dim forge (the eye reads hotter in the dark, cooler in daylight).
export const HEAT_COLORS = [
  { id: 'black', label: 'Black heat', from: 0, to: 475 },
  { id: 'faint-red', label: 'Faint red', from: 475, to: 580 },
  { id: 'blood-red', label: 'Blood red', from: 580, to: 650 },
  { id: 'dark-cherry', label: 'Dark cherry', from: 650, to: 750 },
  { id: 'cherry', label: 'Cherry red', from: 750, to: 815 },
  { id: 'bright-cherry', label: 'Bright cherry', from: 815, to: 900 },
  { id: 'orange', label: 'Orange', from: 900, to: 1000 },
  { id: 'yellow', label: 'Yellow', from: 1000, to: 1150 },
  { id: 'light-yellow', label: 'Light yellow', from: 1150, to: 1250 },
  { id: 'white', label: 'White (burning)', from: 1250, to: 1600 },
];
export function heatColorAt(c) { return HEAT_COLORS.find((h) => c >= h.from && c < h.to) || HEAT_COLORS[HEAT_COLORS.length - 1]; }

export const TEMPS = {
  ambient: 20,
  forgeMin: 800,        // below cherry red, hammering carbon steel risks cracks and cold shuts
  forgeIdeal: [1000, 1200], // orange to light yellow: the steel moves easily
  burn: 1280,           // sparkling white: grain growth and decarburization ("burnt" steel)
  curie: 770,           // a magnet stops sticking (Curie point of iron)
  critical: 727,        // Ac1: steel starts to turn to austenite
  harden: [790, 860],   // quench window: just past non-magnetic, an even cherry
  normalize: [790, 880],// heat past non-magnetic, then cool in still air; three cycles
  coldWork: 150,        // grinding, polishing, runes and hilt need the blade below this
  quenchOil: 55,        // warm oil quenches gentler (and safer) than cold water
  quenchWater: 20,
  forgeFire: 1300,      // what a coal forge with good air reaches at the heart of the fire
};

// Temper colors: thin oxide films on bright steel. Higher = tougher and springier, softer edge.
export const TEMPER_COLORS = [
  { id: 'pale-straw', label: 'Pale straw', c: 205, color: '#efe3a8', use: 'razors, files' },
  { id: 'straw', label: 'Straw', c: 220, color: '#e8c873', use: 'knife edges, chisels' },
  { id: 'gold', label: 'Gold', c: 240, color: '#cf9a3c', use: 'knives, daggers' },
  { id: 'bronze', label: 'Bronze', c: 255, color: '#a8662c', use: 'axes, hatchets' },
  { id: 'purple', label: 'Purple', c: 275, color: '#6e3a73', use: 'swords, cold chisels' },
  { id: 'blue', label: 'Blue', c: 300, color: '#3a4f9c', use: 'springs, spear shafts' },
  { id: 'grey', label: 'Grey (too soft)', c: 330, color: '#8a9098', use: 'too soft for an edge' },
];

// Quench media. Oil: slower, less warp and crack risk. Water/brine: harder, but riskier.
export const QUENCH = {
  oil: { label: 'Oil', temp: 55, hardness: 0.92, warpRisk: 0.25, crackRisk: 0.08, steam: 0.5 },
  water: { label: 'Water', temp: 20, hardness: 1.0, warpRisk: 0.6, crackRisk: 0.35, steam: 1.0 },
};

// Cooling/heating rates for the game-side heat (Newton's law, per second, tuned for play:
// a dagger falls from yellow to below forging heat in about 12 s out of the fire).
export const HEAT_RATES = { coolAir: 0.03, heatFire: 0.11, quench: 3.5 };
