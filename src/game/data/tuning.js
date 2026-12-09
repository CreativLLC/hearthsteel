// Every balance number in one table (Phase 7 tunes these with the autoplay bot).
export const TUNING = {
  judge: {
    perfectFrac: 0.4,    // |offset| <= windowMs * perfectFrac is PERFECT
    value: { perfect: 1, good: 0.62, miss: 0 },
  },
  // Flaw penalties per unit severity (subtracted from stats after the roll-up).
  flaws: {
    crack: { toughness: 0.35, sharpness: 0.1, overall: 0.08 },
    warp: { balance: 0.3, sharpness: 0.05, overall: 0.03 },
    burn: { toughness: 0.2, sharpness: 0.15, overall: 0.03 },
    gouge: { sharpness: 0.22, balance: 0.08, overall: 0.03 },   // grind step: dug in too steep
    grain: { toughness: 0.25, sharpness: 0.05, overall: 0.03 },  // harden: overheated before the quench
    soft: { sharpness: 0.3, overall: 0.03 },                     // temper: the edge ran past its colour
    brittle: { toughness: 0.3, overall: 0.04 },                  // temper: the spine never got there
  },
  element: {
    wrongOre: 0.25,      // element power multiplier with the wrong ore
    noOre: 0,
  },
  price: {
    wishTip: 0.35,       // tip = this x price when the wish is met
    repairFee: 0,        // reserved
  },
  // Reputation stars (1..5): grade stars + wish bonus/penalty.
  stars: { wishMet: 1.5, wishMissed: -0.5, min: 1, max: 5 },
  // Workpiece temperature at the start of a step must be within the step's heat limits.
  bot: { sigmaMs: [12, 160], missChance: [0.0, 0.18] }, // skill 1 -> first, skill 0 -> second
};
