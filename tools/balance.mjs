// Headless balance tool (plain node, no browser): runs the pure minigame models (each step's simulate
// model, via src/game/simrun.js) and the progression rules (src/game/progression.js).
//   node tools/balance.mjs                 all: step grid, grade spread, full runs for 3 player skills
//   node tools/balance.mjs grid [--seeds 40]      mean step score by step x weapon x skill 0.3..0.95
//   node tools/balance.mjs grades [--seeds 60]    grade spread by skill (all weapons, best steel)
//   node tools/balance.mjs run [--skill 0.65] [--nights 20] [--seed 1] [--learn 0.015] [--verbose]
// The run plays night by night: roster by tier, orders, deposits, material + hilt costs, pay (decor
// tips), stars, tier ups, the apprentice and practised steps, then a shop policy (cheapest next level
// first, materials when their tier allows, keep a small reserve). Prints nights to each tier, the
// night of the first purchase, nights to own everything, grade counts and an estimated play time.
import { simulateOrder, simulateStep } from '../src/game/simrun.js';
const CACHE = new Map();
import { createOrderData } from '../src/game/orders.js';
import { CLIENTS, WEAPONS, GRADES, TIERS, STEPS, HELPERS, RUSH, UPGRADES, MATERIAL_UNLOCKS } from '../src/game/data/index.js';
import { nightRoster, tierFor, orderIndexFor, unlockedMaterials, upgradeOffer, buyUpgrade, materialOffer, buyMaterial, allOwned, bonusOf, apprenticeSteps, isPractised, TIER_ORDER, maxOpenFor } from '../src/game/progression.js';

const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? +a[i + 1] : d; };
const mode = a[0] && !a[0].startsWith('--') ? a[0] : 'all';
const SKILLS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95];
const STEP_IDS = ['heat', 'forge', 'fuller', 'normalize', 'grind', 'harden', 'temper', 'enchant', 'polish', 'hilt'];
const W_IDS = Object.keys(WEAPONS);
const f2 = (x) => x.toFixed(2);
const pad = (s, n) => String(s).padEnd(n);

function testOrder(weapon, tier = 'villager', element = 'frost', steel = 'fine') {
  return { weapon, element, base: WEAPONS[weapon].base, budget: 60, steel, tier, seed: 1, wish: { text: '' } };
}

function grid(seeds) {
  console.log(`\nSTEP GRID: mean step score (${seeds} seeds), no upgrades`);
  console.log(pad('step/weapon', 20) + SKILLS.map((s) => pad(s, 6)).join(''));
  for (const st of STEP_IDS) for (const w of W_IDS) {
    if (!WEAPONS[w].steps.includes(st)) continue;
    const row = SKILLS.map((sk) => {
      let sum = 0;
      for (let i = 0; i < seeds; i++) { const gw = { weapon: w, element: 'frost', steel: 'fine', ore: 'frost', temp: 20, shape: {} }; sum += simulateStep(testOrder(w), st, gw, sk, { seed: 1000 + i * 37, cache: CACHE }).score; }
      return f2(sum / seeds);
    });
    console.log(pad(`${st}/${w}`, 20) + row.map((x) => pad(x, 6)).join(''));
  }
}

function grades(seeds) {
  console.log(`\nGRADE SPREAD by skill (${seeds} orders per weapon, masterwork steel, no upgrades): mean overall | % per grade`);
  console.log(pad('skill', 7) + pad('overall', 9) + GRADES.map((g) => pad(g.label.slice(0, 6), 8)).join(''));
  for (const sk of SKILLS) {
    const cnt = Object.fromEntries(GRADES.map((g) => [g.id, 0])); let ov = 0, n = 0;
    for (const w of W_IDS) for (let i = 0; i < seeds; i++) {
      const r = simulateOrder({ ...testOrder(w, 'villager', 'frost', 'master'), seed: 77 + i * 13 }, sk, { seed: 77 + i * 13 });
      cnt[r.verdict.grade.id]++; ov += r.verdict.overall; n++;
    }
    console.log(pad(sk, 7) + pad(f2(ov / n), 9) + GRADES.map((g) => pad(Math.round((cnt[g.id] / n) * 100) + '%', 8)).join(''));
  }
}

// --- full run ---
const OVERHEAD = { perStep: 9, perOrder: 80, perNight: 25, shop: 50 };   // s: walking, cards, dialogue, reveal, test, pay
export function run({ skill = 0.65, nights = 20, seed = 1, learn = 0.015, verbose = false } = {}) {
  const s = { gold: 120, reputation: 0, tier: 'villager', upgrades: {}, inventory: { unlocks: {} }, history: [], mastery: {} };
  const out = { skill, tierNight: {}, firstBuy: null, allNight: null, grades: {}, perNight: [], playS: 0, stuck: false };
  for (let n = 1; n <= nights; n++) {
    const sk = Math.min(0.95, skill + Math.min(0.15, learn * (n - 1)));   // players improve a little, capped
    const roster = nightRoster(n, { tier: s.tier, seed, history: s.history });
    const unlocked = unlockedMaterials(s.inventory);
    const bonus = bonusOf(s.upgrades), appr = apprenticeSteps(s.upgrades);
    let goldN = 0, repN = 0, playN = OVERHEAD.perNight + OVERHEAD.shop;
    for (const [k, cid] of roster.entries()) {
      const idx = n === 1 && k === 0 && s.history.length === 0 ? 0 : orderIndexFor(cid, unlocked, seed + n * 31 + k);
      const order = createOrderData(cid, idx, seed + n * 31 + k);
      const capFor = (st) => (appr.includes(st) && sk < HELPERS.apprentice.skill + 0.15 ? HELPERS.apprentice.cap : null);
      const skFor = (st) => (capFor(st) != null ? HELPERS.apprentice.skill : sk);
      const r = simulateOrder(order, skFor, { upgrades: s.upgrades, unlocked, seed: seed * 1000 + n * 10 + k, capFor, mods: { tip: bonus.tip, stars: bonus.stars } });
      const v = r.verdict;
      const net = order.budget - r.cost + v.price.total;
      s.gold = Math.max(0, s.gold + net); goldN += net;
      s.reputation += v.stars; repN += v.stars;
      out.grades[v.grade.id] = (out.grades[v.grade.id] || 0) + 1;
      s.history.push({ night: n, grade: v.grade.id });
      // time: practised steps run short, apprentice steps take none
      let t = OVERHEAD.perOrder;
      for (const st of WEAPONS[order.weapon].steps) {
        if (!STEPS[st] || st === 'test' || st === 'material') continue;
        if (appr.includes(st) && capFor(st) != null) continue;
        const base = (STEPS[st].knobs.duration || 15);
        t += OVERHEAD.perStep + base * (isPractised(st, s.mastery) ? HELPERS.mastery.short : 1);
        if (r.scores[st] >= HELPERS.mastery.good) s.mastery[st] = (s.mastery[st] || 0) + 1;
      }
      t += 20; // material bench
      playN += t / (maxOpenFor(n) > 1 ? 1.15 : 1); // overlapping orders save some walking
      const nt = tierFor(s.reputation);
      if (nt !== s.tier) { s.tier = nt; out.tierNight[nt] = n; }
    }
    out.playS += playN;
    // shop: materials first when allowed (they open new orders), then the cheapest next upgrade level; keep a reserve
    const bought = [];
    const reserve = 30;
    for (let guard = 0; guard < 30; guard++) {
      const offers = [
        ...MATERIAL_UNLOCKS.map((m) => ({ kind: 'm', id: m.id, o: materialOffer(s, m.id), cost: m.cost * 0.8 })),
        ...UPGRADES.map((u) => ({ kind: 'u', id: u.id, o: upgradeOffer(s, u.id), cost: upgradeOffer(s, u.id).cost })),
      ].filter((x) => (x.kind === 'm' ? !x.o.owned && x.o.tierOk : x.o.next) && x.cost != null).sort((p, q) => p.cost - q.cost);
      const c = offers[0];
      if (!c) break;
      const price = c.kind === 'm' ? c.o.cost : c.o.cost;
      if (s.gold - price < reserve) break;
      if (c.kind === 'm') buyMaterial(s, c.id); else buyUpgrade(s, c.id);
      bought.push(c.id + (c.kind === 'u' ? s.upgrades[c.id] : ''));
    }
    if (bought.length && out.firstBuy == null) out.firstBuy = n;
    if (out.allNight == null && allOwned(s)) out.allNight = n;
    out.perNight.push({ n, clients: roster.length, tier: s.tier, gold: s.gold, earned: goldN, rep: s.reputation, bought: bought.join(' ') });
    if (verbose) console.log(`  night ${pad(n, 3)} ${pad(roster.length + ' clients', 10)} ${pad(s.tier, 11)} earned ${pad(goldN, 6)} gold ${pad(s.gold, 6)} rep ${pad(s.reputation, 5)} ${bought.join(' ')}`);
  }
  out.playMin = Math.round(out.playS / 60);
  return out;
}

function runs() {
  const nights = opt('--nights', 22), seeds = opt('--runs', 6);
  console.log(`\nFULL RUNS (${seeds} seeds each, ${nights} nights, skill grows +0.015 a night, at most +0.15)`);
  console.log(pad('skill', 7) + pad('adv', 6) + pad('knight', 8) + pad('noble', 7) + pad('1st buy', 9) + pad('all owned', 11) + pad('min to all', 12) + 'grades (whole run)');
  for (const sk of [0.4, 0.55, 0.7, 0.85]) {
    const R = [];
    for (let i = 1; i <= seeds; i++) R.push(run({ skill: sk, nights, seed: i * 101 }));
    const med = (f) => { const v = R.map(f).filter((x) => x != null).sort((p, q) => p - q); return v.length ? v[Math.floor(v.length / 2)] : '-'; };
    const g = {}; for (const r of R) for (const [k, v] of Object.entries(r.grades)) g[k] = (g[k] || 0) + v;
    const tot = Object.values(g).reduce((p, q) => p + q, 0);
    // play time to the night everything is owned
    const minAll = med((r) => (r.allNight ? Math.round(r.perNight.slice(0, r.allNight).length && (r.playS * r.allNight / nights) / 60) : null));
    console.log(pad(sk, 7) + pad(med((r) => r.tierNight.adventurer), 6) + pad(med((r) => r.tierNight.knight), 8) + pad(med((r) => r.tierNight.noble), 7) + pad(med((r) => r.firstBuy), 9) + pad(med((r) => r.allNight), 11) + pad(minAll, 12)
      + GRADES.map((x) => `${x.letter}${Math.round(((g[x.id] || 0) / tot) * 100)}`).join(' '));
  }
}

if (mode === 'grid' || mode === 'all') grid(opt('--seeds', mode === 'all' ? 16 : 40));
if (mode === 'grades' || mode === 'all') grades(opt('--seeds', mode === 'all' ? 20 : 60));
if (mode === 'run') { const r = run({ skill: opt('--skill', 0.65), nights: opt('--nights', 20), seed: opt('--seed', 1), learn: opt('--learn', 0.015), verbose: true }); console.log(JSON.stringify({ tierNight: r.tierNight, firstBuy: r.firstBuy, allNight: r.allNight, grades: r.grades, playMin: r.playMin })); }
if (mode === 'runs' || mode === 'all') runs();
