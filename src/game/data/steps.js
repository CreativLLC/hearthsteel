// The 12 steps of a weapon (BRIEF section 5). Each step:
//   id, n, name, verb (station prompt "E: <verb>"), station (+ alsoAt), minigame id,
//   feeds { stat: weight } (sharpness, balance, toughness, element),
//   heat: { min?, max?, ideal?, reheat? } in C, with the "why not" lines when the workpiece is wrong,
//   knobs: default difficulty (window ms, speed, duration s) before weapon/tool multipliers,
//   howTo (one line for the intro card), tip (true craft fact), changes (what it does to the weapon).
import { TEMPS } from './craft.js';

export const STEPS = {
  material: {
    n: 1, name: 'Choose the Materials', verb: 'Choose steel and ore', station: 'material-bench', minigame: 'material',
    feeds: { element: 0.5 }, heat: {},
    knobs: { windowMs: 0, speed: 1, duration: 20 },
    howTo: 'Pick a steel billet, then the magic ore the order asks for.',
    tip: 'Better steel raises the ceiling: even perfect work cannot make crude iron into a masterwork.',
    changes: 'Sets the quality ceiling and the element',
  },
  heat: {
    n: 2, name: 'Heat to Forging Heat', verb: 'Heat the steel', station: 'forge', alsoAt: ['bellows'], minigame: 'heat',
    feeds: { toughness: 0.6, sharpness: 0.2 }, heat: { ideal: TEMPS.forgeIdeal },
    knobs: { windowMs: 110, speed: 1, duration: 14 },
    howTo: 'Pump the bellows in rhythm and hold the color in the orange-to-yellow band.',
    tip: 'Forge between orange and yellow (1000 to 1200 C). Sparkling white means the steel is burning.',
    changes: 'Brings the steel to forging heat',
  },
  forge: {
    n: 3, name: 'Draw Out the Blade', verb: 'Hammer the blade', station: 'anvil', minigame: 'forge',
    feeds: { balance: 1.0, sharpness: 0.4, toughness: 0.3 }, heat: { min: TEMPS.forgeMin, ideal: TEMPS.forgeIdeal },
    knobs: { windowMs: 110, speed: 1, duration: 24 },
    howTo: 'Strike on the beat to draw the bar into a blade. Flip it when the tongs flash.',
    tip: 'Below cherry red (about 800 C) carbon steel stops moving and starts to crack. Reheat, do not force it.',
    changes: 'Shapes the blade, point and edges',
  },
  fuller: {
    n: 4, name: 'Cut the Fuller', verb: 'Cut the fuller', station: 'anvil', minigame: 'fuller',
    feeds: { balance: 0.6, toughness: 0.4 }, heat: { min: TEMPS.forgeMin, ideal: TEMPS.forgeIdeal },
    knobs: { windowMs: 110, speed: 1, duration: 16 },
    howTo: 'Steer the fullering tool onto the guide line and strike when it sits dead centre, at your own pace. The steel keeps cooling.',
    tip: 'A fuller is a groove that lightens and stiffens the blade. It was never a "blood channel".',
    changes: 'Lighter, stiffer blade',
  },
  normalize: {
    n: 5, name: 'Normalize', verb: 'Normalize the blade', station: 'forge', alsoAt: ['bellows'], minigame: 'normalize',
    feeds: { toughness: 1.0 }, heat: { ideal: TEMPS.normalize },
    knobs: { windowMs: 120, speed: 1, duration: 18 },
    howTo: 'Heat until the magnet stops sticking, then pull it out to cool in still air. Three times.',
    tip: 'Steel stops being magnetic near 770 C. Three normalizing cycles relieve the stress of forging.',
    changes: 'Relieves forging stress, refines the grain',
  },
  grind: {
    n: 6, name: 'Rough Grind', verb: 'Grind the bevels', station: 'grindstone', minigame: 'grind',
    feeds: { sharpness: 0.8, balance: 0.4 }, heat: { max: TEMPS.coldWork },
    knobs: { windowMs: 110, speed: 1, duration: 16 },
    howTo: 'Hold the blade at the sweet-spot angle while the wheel spins.',
    tip: 'Grind the bevels before hardening, while the steel is still soft. Keep it cool: dip it often.',
    changes: 'Sets the bevels and the edge line',
  },
  harden: {
    n: 7, name: 'Harden', verb: 'Harden the blade', station: 'forge', alsoAt: ['bellows', 'quench'], minigame: 'harden',
    feeds: { sharpness: 0.6, toughness: 0.5 }, heat: {},
    knobs: { windowMs: 100, speed: 1, duration: 24, hotSpot: 1, kick: 1 },
    howTo: 'Slide the blade through the fire until every part glows the same bright cherry, pick oil or water, then keep it plumb in the quench.',
    tip: 'Quench from just past non-magnetic, evenly. Oil is gentler than water: less risk of warping or cracking.',
    changes: 'Makes the edge hard (and brittle, until tempered)',
    // the right quench: oil for most blades; water only for simple low-carbon stock in a thick tool-like
    // blade (weaponDef.quench === 'water' and not masterwork steel). Override: byWeapon { axe: 'water' }.
    quench: {
      waterWeapons: ['axe'], waterSteels: ['common', 'fine'],
      tips: {
        oil: 'Good carbon steel in a thin blade hardens in oil, and oil forgives.',
        water: 'Plain low-carbon steel in a thick bit needs water\'s bite to harden at all.',
      },
    },
  },
  temper: {
    n: 8, name: 'Temper', verb: 'Temper on low coals', station: 'forge', alsoAt: ['bellows'], minigame: 'temper',
    feeds: { toughness: 1.0, sharpness: 0.3 }, heat: { max: TEMPS.coldWork },
    knobs: { windowMs: 110, speed: 1, duration: 20, bandTol: 1, conduct: 1 },
    howTo: 'Hold the bright blade over low coals, spine first. Paint the colours to match the strip, lift it away before the edge runs past its colour, then set it down.',
    tip: 'Temper colours run straw, gold, bronze, purple, blue. Straw keeps an edge hard; blue makes the spine springy.',
    changes: 'Trades a little hardness for toughness',
    // wanted bands per weapon (zone id -> TEMPER_COLORS id); minigames/quench/tempersim.js has the zones
    temperBands: {
      dagger: { edge: 'straw', spine: 'bronze' }, longsword: { edge: 'gold', spine: 'purple-blue' },
      axe: { edge: 'bronze', body: 'blue' }, spear: { edge: 'gold', spine: 'purple' },
    },
  },
  enchant: {
    n: 9, name: 'Set the Runes', verb: 'Set the runes', station: 'rune-bench', minigame: 'enchant',
    feeds: { element: 1.0 }, heat: { max: TEMPS.coldWork }, needsElement: true,
    knobs: { windowMs: 120, speed: 1, duration: 16 },
    howTo: 'Trace the rune pattern in time with the beat.',
    tip: 'Smith\'s lore: runes are cut into tempered steel, never hot steel, or the ore\'s charge boils away.',
    changes: 'Binds the ore\'s element into the steel',
  },
  polish: {
    n: 10, name: 'Polish and Sharpen', verb: 'Hone the edge', station: 'whetstone', minigame: 'polish',
    feeds: { sharpness: 1.0 }, heat: { max: TEMPS.coldWork },
    knobs: { windowMs: 110, speed: 1, duration: 14 },
    howTo: 'Smooth strokes on the beat, coarse side then fine.',
    tip: 'Hold the same angle on every stroke. A steady 20 degrees beats a perfect angle you cannot repeat.',
    changes: 'A keen, gleaming edge',
  },
  hilt: {
    n: 11, name: 'Assemble the Hilt', verb: 'Fit the hilt', station: 'workbench', minigame: 'hilt',
    feeds: { balance: 0.8, toughness: 0.2 }, heat: { max: TEMPS.coldWork },
    knobs: { windowMs: 120, speed: 1, duration: 16 },
    howTo: 'Fit guard and grip, then wrap the leather on the WRAP prompts.',
    tip: 'The tang runs through the grip; the end is peened over the pommel to lock the hilt for good.',
    changes: 'Guard, grip and pommel: the balance point',
  },
  test: {
    n: 12, name: 'Hand Over and Test', verb: 'Hand over the weapon', station: 'test-dummy', minigame: 'test',
    feeds: {}, heat: {},
    knobs: { windowMs: 120, speed: 1, duration: 10 },
    howTo: 'Call the cut when the needle crosses the gold band.',
    tip: 'A test cut on straw shows the edge; a clean cut means the bevels and the temper are right.',
    changes: 'The client\'s verdict',
  },
};
for (const [id, s] of Object.entries(STEPS)) s.id = id;

// Station ids where a step can be done.
export function stepStations(stepId) {
  const s = STEPS[stepId];
  return s ? [s.station, ...(s.alsoAt || [])] : [];
}
