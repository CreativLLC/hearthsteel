// Smith's Notes: short, true blacksmithing facts, one page per craft step (unlocked the first time the
// player starts that step; prefs.notesSeen), plus the grades page (always open). The loading-screen
// tips (ui/tips.js) come from the same `tips` lines, so the two never disagree.
// Numbers are rough guides for plain carbon steel; the pages say so where it matters.
// Runes are the game's own fantasy craft: that page says which part is lore and which part is history.
export const NOTE_PAGES = [
  { id: 'material', title: 'Steel and Damascus', kicker: 'Choosing the materials',
    text: [
      'Steel is iron with a little carbon in it. More carbon lets a blade get harder and hold an edge. Iron with very little carbon barely hardens at all.',
      'Hardness and toughness pull against each other. A very hard blade keeps its edge but can chip or snap; a softer one bends instead. A good smith decides where each part of a weapon should sit on that line.',
      'Pattern-welded steel is made by forge-welding layers of different steels together, then folding, twisting and drawing them out. After grinding, a dip in acid etches the two steels differently and the hidden pattern appears.',
      'Today we call it Damascus. The first blades sold under that name were made from a different steel, smelted in small crucibles.',
    ],
    tips: ['Forge welding needs a near-white heat and a clean joint. Borax flux keeps scale out of the seam.',
      'Pattern-welded "Damascus" is layers of two steels forged together; acid etching shows the pattern.'] },
  { id: 'heat', title: 'Reading the Heat', kicker: 'Heat colours',
    text: [
      'Hot steel shows its temperature by its colour. Roughly, in a dim forge: dull red near 650 C, cherry red around 750 to 800 C, orange near 900 C, yellow around 1050 to 1150 C, and white beyond that.',
      'Judge the colour in the shade. Daylight hides the glow and makes steel look cooler than it is. That is one reason old smithies were kept dim.',
      'Carbon steel is forged between orange and yellow. Below a dull red it stops moving under the hammer and can crack.',
      'Too hot is worse: steel that throws sparks in the fire is burning. The carbon burns out and the grain grows coarse, and no hammering brings it back.',
    ],
    swatch: [['dull red', '#6e1606', '650 C'], ['cherry', '#b4200a', '780 C'], ['orange', '#ff6410', '900 C'], ['yellow', '#ffc23a', '1100 C'], ['white', '#fff4d4', '1250 C']],
    tips: ['Judge heat in the shade. Bright daylight hides the glow and fools the eye.',
      'Steel that throws sparks in the fire is burning. Pull it out before it crumbles.'] },
  { id: 'forge', title: 'Drawing Out', kicker: 'At the anvil',
    text: [
      'Drawing out makes the bar longer and thinner. The smith strikes, turns the bar to keep it square, and only then shapes the edges and the point.',
      'A good anvil rebounds: the hammer bounces back, so the anvil does part of the lifting. Many smiths keep their rhythm with light taps on the anvil between blows.',
      'The black flakes that fall from hot steel are scale, a skin of iron oxide. Brush it off before you strike, or it is hammered into the surface as pits.',
      'Strike while it is hot and stop when it goes dull red. Going back to the fire is normal work, not a mistake.',
    ],
    tips: ['Scale is iron oxide flaking off hot steel. Brush it away before you strike.',
      'A good anvil bounces the hammer back, so it does part of the lifting for you.'] },
  { id: 'fuller', title: 'The Fuller', kicker: 'The groove',
    text: [
      'A fuller is a groove along the blade. It takes away weight but keeps the blade stiff, much like the shape of an iron beam.',
      'It was never a "blood groove". That name is a myth.',
      'Smiths forged fullers with a rounded tool held on the hot blade and struck with a hammer. Some were cut or ground in afterwards.',
    ],
    tips: ['The fuller is a groove, not a "blood channel". It lightens and stiffens the blade.'] },
  { id: 'normalize', title: 'The Magnet Test', kicker: 'Normalizing',
    text: [
      'Iron and steel stop being magnetic at about 770 C, around a cherry red in a dim forge.',
      'For simple carbon steels the hardening heat is just past that point, so a magnet on a stick is a smith\'s cheapest thermometer.',
      'Normalizing means heating the blade just above that point and letting it cool in still air. Forging leaves stress and coarse grain behind; normalizing evens it out. Many smiths do it three times.',
    ],
    tips: ['Steel stops sticking to a magnet near 770 C: just past that is the heat to harden simple carbon steel.',
      'Normalizing (heat past non-magnetic, then cool in still air) relieves the stress of forging.'] },
  { id: 'grind', title: 'Grinding', kicker: 'Rough grind',
    text: [
      'Rough grinding sets the bevels while the steel is still soft. Leave the edge about as thick as a coin: a very thin edge can warp or crack in the quench.',
      'Hardened steel must stay cool on the wheel. If the edge turns blue from grinding heat, that spot has lost its hardness. Dip it often.',
      'Old grindstones were big sandstone wheels running through a water trough, which kept the steel cool and the dust down.',
    ],
    tips: ['Leave the edge about a coin thick before hardening, or it may warp or crack in the quench.',
      'An edge that turns blue on the grinder has lost its hardness. Keep it cool: dip it often.'] },
  { id: 'harden', title: 'Oil or Water', kicker: 'Hardening',
    text: [
      'Hardening heats the blade evenly to just past non-magnetic, then cools it very fast in the quench. The fast cooling locks the steel into its hardest form.',
      'Water cools fastest and hardest, but it is harsh: blades warp and crack more often. Oil cools more gently, and many blade steels are made to be quenched in oil.',
      'Smiths often warm the oil a little first, so it flows freely.',
      'Go in straight, point first, and move the blade up and down, not side to side. A blade swished sideways cools unevenly and bends.',
      'Fresh from the quench, hardened steel is as brittle as glass. Temper it right away.',
    ],
    tips: ['Oil quenches gentler than water: less risk of warping or cracking the blade.',
      'Quench straight down and move the blade up and down, never side to side, or it may bend.',
      'Freshly hardened steel is brittle as glass. Temper it the same day.'] },
  { id: 'temper', title: 'Temper Colours', kicker: 'Tempering',
    text: [
      'Tempering trades a little hardness for a lot of toughness. The polished blade is warmed gently while the smith watches its surface.',
      'A thin film of oxide grows and changes colour as it warms: pale straw near 200 C, gold and bronze around 240 to 260 C, purple near 280 C, and blue near 300 C.',
      'Straw suits tools that need a hard edge, like razors and knives. Purple suits axes and chisels that take hard knocks. Blue is for springs, and for a sword\'s spine that must flex without snapping.',
      'The colours are a guide, not a law: time matters too. A long, low heat can do the work of a short, hotter one.',
    ],
    swatch: [['pale straw', '#e6cf8c', '200 C'], ['gold', '#cf9d3c', '240 C'], ['bronze', '#9a6230', '255 C'], ['purple', '#6e3470', '280 C'], ['blue', '#33529e', '300 C']],
    tips: ['Temper colours creep along polished steel: straw, gold, bronze, purple, then blue.',
      'A straw temper keeps an edge hard; blue makes steel springy and tough.'] },
  { id: 'enchant', title: 'Marks and Runes', kicker: 'Setting the runes',
    text: [
      'Runes are this forge\'s own craft, not history: the ore\'s charge is cut into the tempered steel, and it answers with frost, fire or lightning.',
      'Real smiths did mark their blades. Some early medieval swords carry a maker\'s name, +VLFBERH+T, inlaid in iron along the fuller.',
      'Makers\' marks told a buyer who stood behind the steel, and good marks were copied by lesser smiths even then.',
    ],
    tips: ['Some early medieval swords carry a maker\'s name, +VLFBERH+T, inlaid in iron along the fuller.'] },
  { id: 'polish', title: 'Polish and Edge', kicker: 'Sharpening',
    text: [
      'Polishing works through finer and finer stones. Each one removes the scratches of the one before; skip a step and the old scratches stay.',
      'Sharpening is about a steady angle. Hold it the same on every stroke until a small burr runs along the whole edge, then work the other side.',
      'Finish on a leather strop to take the burr away. A burr only feels sharp; a clean edge cuts.',
    ],
    tips: ['Hold the same angle on every stroke. A steady angle beats a perfect one you cannot repeat.',
      'Finish on a leather strop: it takes away the burr that only feels sharp.'] },
  { id: 'hilt', title: 'Tang, Hilt, Pommel', kicker: 'Assembly',
    text: [
      'The tang is the narrow tongue of steel past the blade that runs through the grip. Smiths often leave it softer than the edge, so it bends rather than snaps.',
      'On a medieval sword the guard, grip and pommel slide onto the tang. The end of the tang is then peened: hammered over the pommel like a rivet head, locking the hilt for good.',
      'The pommel is more than decoration. Its weight pulls the balance back toward the hand, so the blade feels quicker.',
      'Grips were wood, wrapped in leather or cord, sometimes with twisted wire over it.',
    ],
    tips: ['The tang runs through the grip; the pommel is peened over its end to lock the hilt.',
      'A heavier pommel pulls the balance toward the hand and makes a blade feel quicker.'] },
  { id: 'test', title: 'The Test Cut', kicker: 'Proof',
    text: [
      'A clean cut shows a sharp, well-shaped edge. An edge that rolls was left too soft; one that chips was left too hard.',
      'Armourers proved their plate by shooting at it, and the dent was left as a mark of quality: the proof mark.',
    ],
    tips: ['Armourers proved plate by shooting at it. The dent they left was called the proof mark.'] },
];

// the last page: what the grades and stats mean (always open)
export const GRADES_PAGE = { id: 'grades', title: 'Grades and Stats', kicker: 'The ledger' };
export const STAT_TEXT = {
  sharpness: 'How keen the edge is: the grind, the temper and the polish.',
  balance: 'How the weapon moves in the hand: a straight, even blade and a well-weighted hilt.',
  toughness: 'How well it takes a blow without cracking or bending: forging heat, normalizing, the quench and the temper.',
  element: 'How strongly the ore answers: the runes, and the steel that holds them.',
};

export const TIPS = NOTE_PAGES.flatMap((p) => p.tips);
