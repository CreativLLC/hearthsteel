// Hilt parts (step 11) and the per-weapon balance targets. Weights are for a longsword-size part in
// grams; HILT_WEAPON[w].scale sizes them for each weapon. look = how the part is built in code
// (minigames/hilt/meshes.js): metal iron|brass|silver|gold, style per kind. stats = small bonuses
// added to the step's stats. unlock = upgrade id in state.upgrades (null = always available).
export const HILT_PARTS = {
  guard: [
    { id: 'iron-bar', name: 'Iron Bar Guard', weight: 80, cost: 4, look: { metal: 'iron', style: 'bar' }, stats: {}, note: 'Plain and sturdy' },
    { id: 'iron-swept', name: 'Swept Quillons', weight: 110, cost: 7, look: { metal: 'iron', style: 'swept' }, stats: { toughness: 0.03 }, note: 'Catches a blade' },
    { id: 'brass-guard', name: 'Brass Guard', weight: 125, cost: 11, look: { metal: 'brass', style: 'lobed' }, stats: {}, note: 'Handsome, heavy' },
    { id: 'silver-guard', name: 'Silver Guard', weight: 100, cost: 28, look: { metal: 'silver', style: 'swept' }, stats: { element: 0.04 }, note: 'Silver carries a charge', unlock: 'hilt-silver' },
    { id: 'gold-guard', name: 'Gilded Guard', weight: 135, cost: 60, look: { metal: 'gold', style: 'lobed' }, stats: { element: 0.03 }, note: 'For a lord\'s hand', unlock: 'hilt-gold' },
  ],
  grip: [
    { id: 'ash', name: 'Ash Core', weight: 40, cost: 2, look: { wood: 'ash', leather: 'brown' }, stats: {}, note: 'Light, springy' },
    { id: 'oak', name: 'Oak Core', weight: 62, cost: 3, look: { wood: 'oak', leather: 'dark' }, stats: { toughness: 0.03 }, note: 'Dense and tough' },
    { id: 'walnut-silver', name: 'Walnut, Silver Wire', weight: 55, cost: 24, look: { wood: 'walnut', leather: 'black', wire: 'silver' }, stats: { balance: 0.03 }, note: 'Wire-bound, sure grip', unlock: 'hilt-silver' },
  ],
  pommel: [
    { id: 'iron-disc', name: 'Iron Disc', weight: 110, cost: 4, look: { metal: 'iron', style: 'disc' }, stats: {}, note: 'The honest counterweight' },
    { id: 'iron-wheel', name: 'Heavy Wheel', weight: 170, cost: 6, look: { metal: 'iron', style: 'wheel' }, stats: {}, note: 'Pulls the balance back' },
    { id: 'brass-pear', name: 'Brass Pear', weight: 75, cost: 8, look: { metal: 'brass', style: 'pear' }, stats: {}, note: 'Light and pretty' },
    { id: 'gem-pommel', name: 'Ore-Gem Pommel', weight: 125, cost: 45, look: { metal: 'gold', style: 'gem' }, stats: { element: 0.06 }, note: 'A shard of the ore, set', unlock: 'hilt-gems' },
  ],
};
export const HILT_KINDS = ['guard', 'grip', 'pommel'];

// blade: mass (g) and centre of mass (cm ahead of the guard); tang: mass (g), length = shape tang;
// target: balance point zone in cm ahead of the guard; maxWeight (g, the "comfortable" weight when the
// client wish does not name one); budget (gold for parts); turns of leather.
export const HILT_WEAPON = {
  dagger: { scale: 0.45, blade: { m: 150, x: 9 }, tang: { m: 22, len: 9.5 }, target: [1.6, 2.2], targetText: 'near the guard', maxWeight: 295, weightText: 'light in a trapper\'s hand', budget: 14, turns: 8 },
  longsword: { scale: 1.6, blade: { m: 700, x: 24 }, tang: { m: 70, len: 17 }, target: [10.4, 11.0], targetText: 'a few fingers ahead of the guard', maxWeight: 1200, weightText: 'quick in the hand', budget: 30, turns: 10 },
  axe: { scale: 0.9, blade: { m: 520, x: 10 }, tang: { m: 50, len: 11 }, target: [5.0, 5.5], targetText: 'forward, toward the head', maxWeight: 780, weightText: 'a full day of swings', budget: 24, turns: 9 },
  spear: { scale: 0.6, blade: { m: 280, x: 13 }, tang: { m: 40, len: 13 }, target: [5.7, 6.2], targetText: 'forward, for the thrust', maxWeight: 455, weightText: 'steady at arm\'s length', budget: 16, turns: 8 },
};

// parts the smith can use now (upgrades: { id: level } from state.upgrades)
export function hiltParts(kind, upgrades = {}) {
  return HILT_PARTS[kind].map((p) => ({ ...p, locked: !!p.unlock && !upgrades[p.unlock] }));
}
