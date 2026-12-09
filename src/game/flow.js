// The order flow: nights of work, several orders at once (rush), the shop between nights.
//   night: idle -> (startNight) work -> nightEnd (summary card) -> shop -> (Begin night N) work ...
//   work: clients arrive from the night roster (up to maxOpen at once, NIGHT_PLAN), each one a JOB:
//     waiting (at the counter, patience drains) -> offer (order card) -> crafting (steps in order; each
//     station offers the step valid for the job's workpiece, or says why not) -> handover (counter) ->
//     reveal -> test cut -> pay (gold, stars, tier up, auto-save). A waiting client who runs out of
//     patience leaves with a line; an accepted order never leaves (late work pays less).
//   One job is IN HAND (flow.active: its workpiece is in the tongs); the others rest on the rack (or in
//   the fire, if you switch away at the forge: it keeps heating and can burn). Keys 1-3 switch; using a
//   station that fits another job's next step switches to it. Q at a station = the apprentice does the
//   step (when hired) at a quality cap. Practised steps (done well 3 times) run short.
// Events: night:start|end, order:arrive|offer|accept|step|handover|reveal|test|paid|done|leave,
//   shop:open|close, tier:up, rush:level, upgrades:change, step:blocked, workpiece:loc|flaw, ui:toast.
import { events } from '../core/events.js';
import { engine } from '../core/engine.js';
import { beat } from '../core/beat.js';
import { save } from '../core/save.js';
import { makeRng } from '../core/rng.js';
import { url } from '../core/url.js';
import { state, serialize, hydrate, resetState } from './state.js';
import { fsm } from './fsm.js';
import { addGold } from './economy.js';
import { createOrder, closeOrder, orderCardData } from './orders.js';
import { buildFinishedWeapon, describeWeapon } from '../weapons/finished.js';
import { createReveal, weaponName } from '../weapons/reveal.js';
import { createGameWorkpiece } from './workpiece.js';
import { evaluate } from './scoring.js';
import { STEPS, WEAPONS, CLIENTS, TIERS, STATS, STAT_LABELS, TEMPS, GRADE_INDEX, GRADES, stepStations, stepMul, letterFor, HELPERS, RUSH, NIGHT_PLAN, REP } from './data/index.js';
import { toolsFor, upgradeFlags, bonusOf, apprenticeSteps, isPractised, tierFor, nightRoster, maxOpenFor, orderIndexFor, unlockedMaterials, buyUpgrade, buyMaterial, upgradeOffer, materialOffer, TIER_ORDER } from './progression.js';
import { UPGRADES, MATERIAL_UNLOCKS } from './data/progression.js';
import { stations } from '../world/stations/index.js';
import { runStep, minigames } from '../minigames/index.js';
import { kit, mgInput } from '../minigames/kit/index.js';
import { ui } from '../ui/ui.js';
import { stage, CLIENT_VIEW } from '../characters/stage.js';
import { say, pickLine } from '../characters/dialogue.js';
import { initGuide } from '../world/fx/guide.js';
import { menus } from '../ui/menus.js';
import { applySimFinish } from './simfinish.js';
import { showcaseState, SHOWCASE_ROSTER } from './showcase.js';

let ctx = null;          // { scene, camera, player, hands }
const GRADES_BY_ID = Object.fromEntries(GRADES.map((g) => [g.id, g]));
const toast = (text, ms = 2600) => events.emit('ui:toast', { text, ms });
const bot = () => flow.autoplay != null;
const LEAVE_LINES = ['I cannot wait all night, smith. Another time.', 'The cold is in my bones. I will come back another night.', 'You have your hands full. I will find you tomorrow.'];

const newJob = (order, slot) => ({ order, gw: null, stepIndex: 0, attempts: {}, phase: 'waiting', patience: 1, greeted: false, t: 0, slot, burn: 0 });

export const flow = {
  _phase: 'idle',        // idle | work | offer | reveal | testing | paid | nightEnd | shop (+ the job phases via the getter)
  jobs: [],              // open orders tonight (see newJob)
  active: null,          // the job in hand
  focus: null,           // the job at the counter (offer / hand-over / test)
  autoplay: null,        // skill 0..1: the bot plays every minigame and dismisses cards
  busy: false,           // a step / screen is running
  seed: Number(url.get('seed')) || 20261207,
  lastVerdict: null,
  night: null,           // { n, roster, idx, t, sinceArrive, earned, stars, done, left, best, gold0, rep0 }
  rush: 0,
  // Phase 8: 'dev' once the dev menu changed the running game, 'showcase' for the built-in Showcase slot.
  // Either way the session never writes the player's save slots (autosave and manual saves are skipped).
  devSession: null,

  get order() { return (flow.focus || flow.active)?.order ?? null; },
  get gw() { return (flow.focus || flow.active)?.gw ?? null; },
  get stepIndex() { return flow.active?.stepIndex ?? 0; },
  get attempts() { return flow.active?.attempts ?? {}; },
  // the phase the bot / prompts read: in work it is what to do next
  get phase() {
    if (flow._phase !== 'work') return flow._phase;
    const a = flow.active;
    if (a?.phase === 'handover') return 'handover';
    if (flow.jobs.some((j) => j.phase === 'waiting')) return 'waiting';
    if (a?.phase === 'crafting') return 'crafting';
    if (flow.jobs.some((j) => j.phase === 'handover')) return 'handover';
    if (flow.jobs.some((j) => j.phase === 'crafting')) return 'crafting';
    return 'night';
  },
  set phase(v) { flow._phase = v; },

  init(c) {
    ctx = c;
    events.on('station:use', (s) => flow.use(s.id));
    events.on('station:near', () => refreshPrompt());
    events.on('game:mode', ({ to }) => { if (to === 'explore') refreshPrompt(); else ui.set({ prompt: null }); });
    events.on('input:key', ({ code }) => {
      if (state.mode !== 'explore' || flow.busy) return;
      if (code === 'KeyQ') flow.useAlt(ctx.player?.near?.id);
      const k = ['Digit1', 'Digit2', 'Digit3'].indexOf(code);
      if (k >= 0) { const j = openJobs().filter((x) => x.gw)[k]; if (j) flow.switchTo(j, { say: true }); }
    });
    // shop and saves screens (ui/panels/shop.js, saves.js)
    events.on('ui:shop', ({ action, kind, id }) => {
      if (action === 'buy') flow.buy(kind, id);
      else if (action === 'begin') flow.beginNight();
      else if (action === 'saves') flow.openSaves();
    });
    events.on('ui:saves', ({ action, slot, name }) => {
      if (action === 'open') return flow.openSaves();
      if (action === 'close') return flow.closeSaves();
      if (action === 'save') { flow.saveSlot(slot, name); return; }
      if (action === 'delete') { save.clear(String(slot)); events.emit('save:written', { slot, deleted: true }); return; }
      flow.closeSaves();
      if (action === 'load') flow.loadSlot(slot);
      else if (action === 'continue') { ui.set({ shop: null, nightEnd: null }); flow.continueGame(); }
      else if (action === 'showcase') { ui.set({ shop: null, nightEnd: null }); flow.loadShowcase(); }
      else if (action === 'new') { ui.set({ shop: null, nightEnd: null }); if (state.mode === 'menu') fsm.go('explore'); flow.newGame(); }
    });
    initGuide({ scene: c.scene, camera: c.camera, player: c.player, target: () => (flow.busy ? null : flow.nextAction().station) });
  },

  // ---- game lifecycle ----
  newGame({ seed } = {}) {
    if (seed) flow.seed = seed;
    menus.clear();
    flow.devSession = null;
    events.emit('session:change', { session: null });
    flow.abandon();
    resetState();
    events.emit('gold:change', { gold: state.gold, delta: 0, reason: 'new game' });
    events.emit('upgrades:change', { upgrades: state.upgrades });
    flow.startNight(1);
  },
  continueGame() { const rec = save.read('auto'); if (state.mode === 'menu') fsm.go('explore'); return rec ? flow.loadData(rec.data) : flow.newGame(); },
  loadData(data, { session = null } = {}) {
    menus.clear();
    flow.abandon();
    flow.devSession = session;
    events.emit('session:change', { session });
    hydrate(data);
    events.emit('gold:change', { gold: state.gold, delta: 0, reason: 'load' });
    events.emit('upgrades:change', { upgrades: state.upgrades });
    events.emit('night:change', { night: state.night });
    if (state.progress.atShop) flow.openShop();
    else flow.startNight(state.night, { resume: true });
    return true;
  },
  autosave() { if (flow.devSession) return false; return save.write('auto', serialize(), slotLabel()); },
  // manual slots: only with no order open (open work is not saved), e.g. in the shop
  canSave() { return !openJobs().length && !flow.busy && !flow.devSession && flow._phase !== 'idle'; },
  saveSlot(slot, name) { if (!flow.canSave()) return false; const d = serialize(); d.slotName = name || slotLabel(); return save.write(String(slot), d, d.slotName); },
  loadSlot(slot) { const r = save.read(String(slot)); if (!r) return false; ui.set({ shop: null, nightEnd: null }); if (state.mode === 'menu') fsm.go('explore'); return flow.loadData(r.data); },
  openSaves() { flow._savesFrom = state.mode; if (state.mode === 'explore') fsm.go('menu'); ui.set({ saves: { canSave: flow.canSave(), t: Date.now() } }); },
  closeSaves() { ui.set({ saves: null }); if (menus.depth()) { menus.showTop(); return; } if (state.mode === 'menu' && flow._phase !== 'shop' && flow._phase !== 'nightEnd') fsm.go('explore'); },
  // the built-in Showcase slot (game/showcase.js): a fixed late-game state, fresh every time; never saved
  loadShowcase() {
    if (state.mode === 'menu') fsm.go('explore');
    flow.loadData(showcaseState(), { session: 'showcase' });
    return true;
  },
  abandon() {
    for (const j of flow.jobs) { j.gw?.finished?.dispose(); j.gw?.dispose(); }
    flow.jobs = []; flow.active = null; flow.focus = null; state.order = null; state.orders = []; flow._phase = 'idle'; flow.busy = false; flow.night = null;
    ui.set({ orderCard: null, tracker: null, pay: null, dialogue: null, nightEnd: null, shop: null });
    setRush(0);
    events.emit('order:abandon');
  },

  // ---- nights ----
  startNight(n, { resume = false } = {}) {
    state.night = n;
    const P = state.progress;
    if (!resume || !P.roster) { P.roster = nightRoster(n, { tier: state.tier, seed: flow.seed, history: P.history }); P.served = []; }
    P.atShop = false;
    const look = NIGHT_PLAN.look(n);
    state.timeOfNight = look.timeOfNight; state.snow = look.snow;
    flow.night = { n, roster: P.roster, idx: P.served.length, t: 0, sinceArrive: 0, earned: 0, stars: 0, done: 0, left: 0, best: null, gold0: state.gold, rep0: state.reputation };
    flow._phase = 'work';
    events.emit('night:start', { night: n, clients: P.roster.length, maxOpen: maxOpenFor(n), ...look });
    events.emit('night:change', { night: n });
    if (maxOpenFor(n) > 1 && !bot()) setTimeout(() => toast('Busy night: clients may come in while you work. 1-3 switch orders.', 5000), 2500);
    refreshPrompt();
  },
  arrive() {
    const N = flow.night, id = N.roster[N.idx++];
    const k = state.progress.history.length === 0 && N.n === 1 && N.idx === 1 && id === 'ylva' ? 0 : orderIndexFor(id, unlockedMaterials(state.inventory), flow.seed + N.n * 31 + N.idx);
    const order = createOrder(id, { seed: flow.seed + N.n * 31 + N.idx, index: k });
    const used = new Set(flow.jobs.map((j) => j.slot));
    const j = newJob(order, [0, 1, 2].find((s) => !used.has(s)) ?? 0);
    flow.jobs.push(j);
    N.sinceArrive = 0;
    events.emit('order:arrive', { order, slot: j.slot });
    toast(`${order.client.name} is waiting at the counter`);
    refreshPrompt(); updateTracker();
  },
  async endNight() {
    const N = flow.night;
    flow._phase = 'nightEnd';
    setRush(0);
    const sum = { night: N.n, orders: N.done, left: N.left, gold: state.gold - N.gold0, earned: N.earned, stars: N.stars, rep: state.reputation, tier: TIERS[state.tier].label,
      next: nextTierInfo(), best: N.best, gold0: N.gold0, total: state.gold };
    events.emit('night:end', { night: N.n, summary: sum });
    state.progress.atShop = true; state.progress.roster = null; state.progress.served = [];
    flow.autosave();
    fsm.go('menu');
    ui.set({ nightEnd: sum, tracker: null, prompt: null });
    await waitContinue(bot() ? 1.2 : null);
    ui.set({ nightEnd: null });
    flow.openShop();
  },
  openShop() {
    flow._phase = 'shop';
    if (state.mode !== 'menu') fsm.go('menu');
    events.emit('shop:open', { night: state.night + 1 });
    ui.set({ shop: { night: state.night + 1, t: Date.now() }, tracker: null, prompt: null });
    if (bot() && !flow.holdShop) setTimeout(() => { flow.botShop(); setTimeout(() => { if (!flow.holdShop) flow.beginNight(); }, 900); }, 900);
  },
  // the bot's buying policy (same as tools/balance.mjs): cheapest next level first, keep a small reserve
  botShop() {
    if (flow._phase !== 'shop') return;
    for (let g = 0; g < 12; g++) {
      const offers = [...MATERIAL_UNLOCKS.map((m) => ({ k: 'm', id: m.id, o: materialOffer(state, m.id) })).filter((x) => !x.o.owned && x.o.tierOk),
        ...UPGRADES.map((u) => ({ k: 'u', id: u.id, o: upgradeOffer(state, u.id) })).filter((x) => x.o.next)].sort((a, b) => a.o.cost - b.o.cost);
      const c = offers[0];
      if (!c || state.gold - c.o.cost < 30) break;
      flow.buy(c.k === 'm' ? 'material' : 'upgrade', c.id);
    }
  },
  buy(kind, id) {
    const before = state.gold;
    const ok = kind === 'material' ? buyMaterial(state, id) : buyUpgrade(state, id);
    if (!ok) { events.emit('sfx', { name: 'judge-miss' }); return false; }
    events.emit('gold:change', { gold: state.gold, from: before, delta: state.gold - before, reason: 'shop' });
    events.emit('upgrades:change', { upgrades: state.upgrades, id, kind });
    events.emit('sfx', { name: 'coins-pour' });
    events.emit('shop:buy', { kind, id });
    return true;
  },
  beginNight() {
    if (flow._phase !== 'shop') return;
    events.emit('shop:close', { night: state.night + 1 });
    ui.set({ shop: null });
    fsm.go('explore');
    flow.startNight(state.night + 1);
  },

  // ---- what to do next (bots, prompts, the guide and the tracker read this) ----
  currentStep(j = flow.active) {
    if (!j) return null;
    const W = WEAPONS[j.order.weapon];
    let i = j.stepIndex;
    while (i < W.steps.length && STEPS[W.steps[i]].needsElement && !j.order.element) i++;
    return W.steps[i] || null;
  },
  nextAction() {
    const p = flow.phase;
    if (p === 'waiting') return { station: 'counter', verb: 'Greet the client' };
    if (p === 'handover') return { station: 'counter', verb: 'Hand over the weapon' };
    if (p !== 'crafting') return { station: null, verb: null, phase: p };
    const a = flow.active?.phase === 'crafting' ? flow.active : null;
    const mine = a ? actionFor(a) : null;
    if (mine && !mine.wait) return mine;
    // the piece in hand has to cool (or none in hand): work another order meanwhile
    for (const j of flow.jobs) if (j !== a && j.phase === 'crafting') { const x = actionFor(j); if (!x.wait) return { ...x, job: j.order.id }; }
    return mine || actionFor(flow.jobs.find((j) => j.phase === 'crafting'));
  },
  // what pressing E at this station would do: { ok, text, run, alt? { text, run } (Q: the apprentice) }
  check(stationId) {
    if (flow.busy || flow._phase !== 'work') return { ok: false, text: null };
    const a = flow.active;
    if (stationId === 'counter') {
      if (a?.phase === 'handover') return { ok: true, text: 'Hand over the weapon', run: () => flow.handover(a) };
      const w = flow.jobs.find((j) => j.phase === 'waiting');
      if (w) return { ok: true, text: `Greet ${w.order.client.name}`, run: () => flow.offer(w) };
      const h = flow.jobs.find((j) => j.phase === 'handover');
      if (h) return { ok: true, text: `Hand over ${h.order.client.name}'s ${WEAPONS[h.order.weapon].label.toLowerCase()}`, run: () => flow.handover(h) };
    }
    let first = null;
    if (a?.phase === 'crafting') { const c = checkJob(a, stationId); if (c.ok) return c; first = c; }
    for (const j of flow.jobs) {
      if (j === a || j.phase !== 'crafting') continue;
      const c = checkJob(j, stationId);
      if (c.ok) return { ...c, text: `${c.text} (${j.order.client.name.split(' ')[0]}'s order)`, run: () => { flow.switchTo(j); c.run(); }, alt: c.alt && { ...c.alt, run: () => { flow.switchTo(j); c.alt.run(); } } };
      first = first || c;
    }
    if (first) return first;
    const w = flow.jobs.find((j) => j.phase === 'waiting' || j.phase === 'handover');
    return { ok: false, text: w ? `${w.order.client.name} is waiting at the counter` : null };
  },
  use(stationId) {
    const c = flow.check(stationId);
    if (c.ok) c.run();
    else if (c.text) { toast(c.text); events.emit('step:blocked', { station: stationId, reason: c.text }); }
  },
  useAlt(stationId) { if (!stationId) return; const c = flow.check(stationId); if (c.ok && c.alt) c.alt.run(); },

  // put the job's piece in the tongs; the one in hand goes to the rack (or stays in the fire at the forge)
  switchTo(j, { say: tell = false } = {}) {
    if (!j || j === flow.active) return;
    const prev = flow.active;
    if (prev?.gw && prev.gw.loc === 'tongs') {
      const near = ctx?.player?.near?.id;
      if ((near === 'forge' || near === 'bellows') && prev.phase === 'crafting') prev.gw.place('forge');
      else prev.gw.place('rack', { slot: prev.slot });
    }
    flow.active = j; state.order = j.order;
    if (j.gw) j.gw.place('tongs');
    if (tell) toast(`In hand: ${j.order.client.name}'s ${WEAPONS[j.order.weapon].label.toLowerCase()}${prev?.gw?.loc === 'fire' ? ' (the other blade stays in the fire)' : ''}`);
    events.emit('order:switch', { order: j.order });
    updateTracker(); refreshPrompt();
  },

  // ---- offer at the counter ----
  async offer(j) {
    const o = j.order; flow.busy = true; flow.focus = j; j.phase = 'offer'; o.status = 'offered';
    fsm.go('station', { id: 'counter' }); state.activeStation = 'counter';
    events.emit('order:offer', { order: o });
    stage.ensureAtCounter();
    await kit.camMove.to(stage.counter ? CLIENT_VIEW : stations.get('counter').view, bot() ? 0.3 : 0.7);
    mgInput.begin();
    const actor = stage.counter;
    if (!j.greeted) { j.greeted = true; await say(o.clientId, pickLine(o.clientId, 'greet', o.seed), { actor, auto: bot() }); }
    await say(o.clientId, o.client.story, { actor, auto: bot() });
    ui.set({ orderCard: orderCardData(o, { busy: openJobs().filter((x) => x.gw).length }) });
    const accepted = await new Promise((resolve) => {
      const offs = [];
      const fin = (v) => { offs.forEach((f) => f()); resolve(v); };
      offs.push(mgInput.on('primary', () => fin(true)));
      offs.push(events.on('input:key', ({ code }) => { if (code === 'KeyE') fin(true); }));
      offs.push(events.on('ui:escape', () => fin(false)));
      offs.push(events.on('ui:accept', () => fin(true)));
      if (bot()) setTimeout(() => fin(true), 700);
    });
    mgInput.end();
    ui.set({ orderCard: null });
    flow.focus = null;
    if (accepted) flow.accept(j);
    else { j.phase = 'waiting'; o.status = 'waiting'; }
    await kit.camMove.toPlayer(ctx.player, bot() ? 0.25 : 0.55);
    state.activeStation = null; fsm.go('explore'); flow.busy = false;
    refreshPrompt();
  },
  accept(j) {
    const o = j.order;
    o.status = 'working'; j.phase = 'crafting'; j.stepIndex = 0; j.t = 0;
    j.gw = createGameWorkpiece(o, { scene: ctx.scene });
    if (!flow.active || flow.active.phase !== 'crafting') { flow.active = j; state.order = o; }
    addGold(o.budget, 'deposit');
    events.emit('order:accept', { order: o });
    toast(`Order accepted. Deposit for materials: ${o.budget} gold`);
    updateTracker();
  },

  // ---- crafting steps ----
  params(stepId, stationId, extra = {}) {
    const j = flow.active, o = j.order, st = STEPS[stepId], m = stepMul(o.weapon, stepId);
    const n = (j.attempts[stepId] = (j.attempts[stepId] || 0) + 1);
    const seed = (o.seed + st.n * 1013 + n * 7) >>> 0;
    const tools = toolsFor(stepId, state.upgrades);
    // practised (mastery): shorter work at full quality; never for reheats
    const short = !extra.reheat && isPractised(stepId, state.mastery) ? HELPERS.mastery.short : 1;
    return {
      weapon: o.weapon, weaponDef: WEAPONS[o.weapon], stepId, step: st,
      knobs: { windowMs: st.knobs.windowMs * tools.window, speed: st.knobs.speed * tools.speed, duration: st.knobs.duration * m.dur * short, durationMul: m.dur * short, ...(short < 1 ? { density: HELPERS.mastery.density } : {}) },
      tools, upgrades: upgradeFlags(state.upgrades), unlocked: unlockedMaterials(state.inventory), practised: short < 1,
      beat, workpiece: j.gw, station: stations.get(stationId), hands: ctx.hands,
      rng: makeRng(seed), seed, order: o, ...extra,
    };
  },
  async runCraftStep(stationId, stepId) {
    const j = flow.active, st = STEPS[stepId], o = j.order;
    flow.busy = true;
    const before = j.gw.stats();
    const steps = WEAPONS[o.weapon].steps;
    beat.metronome = stepId !== 'material';
    const params = flow.params(stepId, stationId);
    const result = await runStep({
      minigame: st.minigame, step: st, params, autoplay: flow.autoplay ?? flow.devAuto, pace: flow.autoplay == null ? 'normal' : 'fast',
      intro: { kicker: `Step ${st.n} of ${steps.length}${params.practised ? ' &middot; Practised: shorter work' : ''}`, title: st.name, howTo: st.howTo, tip: st.tip },
      summarize: (r) => { recordStep(j, stepId, r); return summarizeStep(j, st, r, before); },
    });
    beat.metronome = false;
    flow.busy = false;
    if (result.cancelled) { if (j.gw.loc !== 'tongs') j.gw.place('tongs'); toast('Step left. You can start it again any time.'); refreshPrompt(); return; }
    if (j.gw.scores[stepId] == null) recordStep(j, stepId, result);
    finishStep(j, stepId, result);
  },
  async runReheat(stationId, forStep) {
    const j = flow.active;
    flow.busy = true;
    const st = STEPS[forStep], target = reheatTarget(st);
    const result = await runStep({
      minigame: 'heat', step: STEPS.heat, params: flow.params('heat', stationId, { reheat: { forStep, band: target.band, label: target.label } }),
      autoplay: flow.autoplay ?? flow.devAuto, pace: flow.autoplay == null ? 'normal' : 'fast',
      intro: { kicker: 'Reheat', title: `Reheat to ${target.label}`, howTo: STEPS.heat.howTo, tip: forStep === 'harden' ? STEPS.harden.tip : STEPS.forge.tip },
      summarize: null,
    });
    flow.busy = false;
    if (j.gw.loc !== 'tongs') j.gw.place('tongs');
    for (const f of result.flaws || []) j.gw.addFlaw(f.kind, f.cause, f.severity, 'reheat');
    if (!result.cancelled) toast(`${Math.round(j.gw.temp)} C: ${heatProblem(st, j.gw) ? 'still not right' : 'ready'}`);
    updateTracker(); refreshPrompt();
  },
  // the apprentice does the step (or the reheat) instantly with the minigame's own simulate model,
  // at HELPERS.apprentice.skill and capped at .cap. The bellows pump while he works (UI + station).
  async delegate(stationId, stepId, reheatFor = null) {
    const j = flow.active, A = HELPERS.apprentice;
    flow.busy = true;
    const extra = reheatFor ? { reheat: { forStep: reheatFor, ...reheatTarget(STEPS[reheatFor]) } } : {};
    const p = flow.params(stepId, stationId, extra);
    toast(`Tam ${stepId === 'normalize' ? 'normalizes the blade' : 'works the bellows'}...`, 2200);
    events.emit('apprentice:work', { step: stepId });
    const bel = stations.get('bellows');
    j.gw.place('forge');
    const t0 = performance.now(), dur = bot() ? 500 : 1800;
    await new Promise((res) => { engine.addSystem('apprentice-pump', () => { const k = (performance.now() - t0) / dur; bel?.setPump?.(0.5 + 0.5 * Math.sin(k * 18)); if (k >= 1) { bel?.setPump?.(0); engine.removeSystem('apprentice-pump'); res(); } }, 300); });
    const def = minigames.get(STEPS[stepId].minigame);
    const r = def.simulate(p, A.skill);
    const cap = A.cap;
    if (r.score > cap) { const k = cap / r.score; r.score = cap; r.stats = Object.fromEntries(Object.entries(r.stats || {}).map(([s, v]) => [s, v * k])); }
    if (reheatFor) j.gw.setTemp(Math.max(j.gw.temp, (extra.reheat.band[0] + extra.reheat.band[1]) / 2));
    j.gw.place('tongs');
    flow.busy = false;
    if (reheatFor) { toast(`Tam brought it to ${extra.reheat.label}: ${Math.round(j.gw.temp)} C`); updateTracker(); refreshPrompt(); return; }
    r.judgements = r.judgements || []; r.flaws = r.flaws || [];
    recordStep(j, stepId, r, { helper: true });
    applySimFinish(j.gw, stepId, r);
    toast(`Tam: ${STEPS[stepId].name} done (${Math.round(r.score * 100)}%)`);
    finishStep(j, stepId, r);
  },

  // ---- dev menu (ui/panels/devmenu.js): changes go to the running session only ----
  devAuto: null,         // skill: the bot plays every step at normal pace (hands-free footage)
  devMark() { if (!flow.devSession) { flow.devSession = 'dev'; events.emit('session:change', { session: 'dev' }); } },
  // start any order right now: accepted at once, the material step done with the chosen steel
  devStartOrder({ client, weapon, element, steel }) {
    if (flow.busy) return false;
    flow.devMark();
    if (flow._phase !== 'work') {
      ui.set({ shop: null, nightEnd: null });
      if (state.mode === 'menu') fsm.go('explore');
      flow.startNight(state.night, { resume: true });
    }
    const order = createOrder(client, { seed: (Date.now() & 0xffff) + 17 });
    if (weapon) order.weapon = weapon;
    order.element = element === 'none' ? null : (element || order.element);
    if (steel) order.steel = steel;
    const used = new Set(flow.jobs.map((x) => x.slot));
    const j = newJob(order, [0, 1, 2].find((x) => !used.has(x)) ?? 0);
    j.greeted = true;
    flow.jobs.push(j);
    events.emit('order:arrive', { order, slot: j.slot });
    flow.accept(j);
    flow.switchTo(j);
    j.gw.steel = order.steel || 'fine'; j.gw.ore = order.element || 'none';
    j.gw.scores.material = 0.92;
    j.stepIndex = 1;
    events.emit('order:step', { order, stepId: 'material', score: 0.92, result: { score: 0.92, dev: true } });
    updateTracker(); refreshPrompt();
    return true;
  },
  // jump the piece in hand to any step: every earlier step gets a good result (its simulate() at 0.9,
  // and its look via applySimFinish), the steel is brought to the heat that step needs
  devJump(stepId) {
    const j = flow.active;
    if (!j?.gw || flow.busy || j.phase !== 'crafting') return false;
    flow.devMark();
    const steps = WEAPONS[j.order.weapon].steps, idx = steps.indexOf(stepId);
    if (idx < 0) return false;
    for (let i = 0; i < idx; i++) {
      const s = steps[i];
      if (j.gw.scores[s] != null || (STEPS[s].needsElement && !j.order.element)) continue;
      let r = null;
      try { r = minigames.get(STEPS[s].minigame)?.simulate?.(flow.params(s, STEPS[s].station), 0.9) || null; } catch (e) { console.warn('[dev] simulate', s, e); }
      r = { score: 0.9, judgements: [], flaws: [], stats: {}, ...(r || {}) };
      r.flaws = []; r.score = Math.max(0.85, r.score);
      if (s === 'material') { j.gw.steel = j.gw.steel || j.order.steel || 'fine'; j.gw.ore = j.order.element || 'none'; }
      recordStep(j, s, r, { helper: true });
      applySimFinish(j.gw, s, r);
    }
    j.stepIndex = idx;
    const st = STEPS[flow.currentStep(j)], h = st?.heat || {};
    const T = st?.id === 'harden' ? (TEMPS.harden[0] + TEMPS.harden[1]) / 2 : h.ideal ? (h.ideal[0] + h.ideal[1]) / 2 : h.min != null ? h.min + 60 : TEMPS.ambient;
    j.gw.setTemp(T);
    if (flow.currentStep(j) === 'test') { j.phase = 'handover'; j.order.status = 'handover'; }
    j.gw.place('tongs');
    updateTracker(); refreshPrompt();
    return true;
  },
  // the test cut for the piece in hand (all steps filled in first), without the reveal
  async devTest() {
    const j = flow.active;
    if (!j?.gw || flow.busy) return false;
    if (j.phase === 'crafting') flow.devJump('test');
    if (j.phase !== 'handover') return false;
    flow._phase = 'work';
    await flow.handover(j, { skipReveal: true });
    return true;
  },
  // a reveal for any preset weapon (weapons/presets.js), at the counter view; click skips
  async devReveal(desc, gradeId) {
    if (flow.busy || state.mode === 'station') return false;
    flow.devMark();
    flow.busy = true;
    const from = state.mode;
    if (from === 'menu') fsm.go('explore');
    fsm.go('station', { id: 'counter' });
    const fw = buildFinishedWeapon(desc);
    const s = 0.35 + 0.6 * (desc.overall ?? 1);
    const stats = { sharpness: Math.min(0.99, s + 0.03), balance: Math.min(0.99, s - 0.02), toughness: Math.min(0.99, s + 0.01), element: desc.element ? Math.min(0.99, s) : 0 };
    const grade = { ...(GRADES_BY_ID[gradeId] || GRADES_BY_ID.masterwork) };
    const rv = createReveal({ scene: ctx.scene, camera: ctx.camera, fw, grade, stats, flaws: [], onLand: () => { kit.sfx('reveal', { grade: grade.id }); if (GRADE_INDEX[grade.id] >= GRADE_INDEX.masterwork) events.emit('order:reveal', { order: null, verdict: { grade } }); } });
    engine.addSystem('reveal', (dt) => rv.update(dt), 300);
    await kit.camMove.to(rv.view, 0.9);
    rv.play();
    mgInput.begin();
    const off = mgInput.on('primary', () => rv.skip());
    await new Promise((res) => { const tick = () => (rv.done ? res() : setTimeout(tick, 50)); tick(); });
    off(); mgInput.end();
    engine.removeSystem('reveal'); rv.finish(); rv.dispose(); fw.dispose?.();
    await kit.camMove.toPlayer(ctx.player, 0.55);
    fsm.go('explore');
    flow.busy = false;
    refreshPrompt();
    return true;
  },

  // ---- hand over, reveal, test cut, pay ----
  async handover(j, { skipReveal = false } = {}) {
    flow.switchTo(j);
    const o = j.order, gw = j.gw;
    flow.busy = true; flow.focus = j; flow._phase = 'reveal'; j.phase = 'reveal';
    events.emit('order:handover', { order: o });
    const verdict = evaluate(gw.craft(), o, o.tier, payMods(j));
    flow.lastVerdict = verdict;
    fsm.go('station', { id: 'counter' });
    if (!skipReveal) {
      stage.ensureAtCounter();
      await kit.camMove.to(stage.counter ? CLIENT_VIEW : stations.get('counter').view, bot() ? 0.25 : 0.6);
      mgInput.begin();
      await say(o.clientId, pickLine(o.clientId, 'handover', o.seed), { actor: stage.counter, auto: bot() });
      mgInput.end();
      const show = revealShow(gw, verdict, () => events.emit('order:reveal', { order: o, verdict }));
      await kit.camMove.to(show.view, bot() ? 0.3 : 0.9);
      await show.run(bot());
      show.stop();
    } else { gw.held = true; gw.temp = TEMPS.ambient; gw.place('hidden'); gw.held = false; }
    flow._phase = 'testing';
    events.emit('order:test', { order: o });
    const client = CLIENTS[o.clientId];
    const result = await runStep({
      minigame: 'test', step: STEPS.test, autoplay: flow.autoplay ?? flow.devAuto, pace: flow.autoplay == null ? 'normal' : 'fast',
      params: flow.params('test', 'test-dummy', { verdict, client, view: stations.get('test-dummy').view }),
      intro: { kicker: `Step ${STEPS.test.n} of ${WEAPONS[o.weapon].steps.length}`, title: STEPS.test.name, howTo: STEPS.test.howTo, tip: STEPS.test.tip },
      summarize: null,
    });
    flow.busy = false;
    if (result.cancelled) { flow._phase = 'work'; j.phase = 'handover'; flow.focus = null; gw.place('tongs'); refreshPrompt(); return; }
    gw.scores.test = result.score;
    flow.pay(j, verdict);
  },
  pay(j, verdict) {
    const o = j.order, N = flow.night;
    addGold(verdict.price.total, 'payment');
    state.reputation += verdict.stars;
    const piece = j.gw ? describeWeapon(j.gw, verdict) : null;
    state.progress.history.push({ night: state.night, client: o.clientId, weapon: o.weapon, element: o.element, grade: verdict.grade.id, overall: +verdict.overall.toFixed(3), price: verdict.price.total, stars: verdict.stars, wish: verdict.wishMet, late: verdict.price.late < 1, piece });
    state.progress.served.push(o.clientId);
    if (N) {
      N.done++; N.earned += verdict.price.total; N.stars += verdict.stars;
      if (!N.best || verdict.overall > N.best.overall) N.best = { overall: verdict.overall, grade: verdict.grade.label, gradeId: verdict.grade.id, name: piece ? weaponName(piece, verdict.grade.id) : WEAPONS[o.weapon].label, client: o.client.name, price: verdict.price.total };
    }
    flow._phase = 'paid';
    events.emit('order:paid', { order: o, verdict });
    closeOrder(o);
    events.emit('order:done', { order: o, verdict });
    j.gw?.finished?.dispose(); j.gw?.dispose(); j.gw = null; j.phase = 'done';
    flow.jobs = flow.jobs.filter((x) => x !== j);
    flow.focus = null;
    if (flow.active === j) { flow.active = null; state.order = null; }
    checkTier();
    flow.autosave();
    setTimeout(() => {
      if (flow._phase !== 'paid') return;
      flow._phase = 'work';
      const next = flow.jobs.find((x) => x.phase === 'crafting' || x.phase === 'handover');
      if (next && !flow.active) flow.switchTo(next);
      updateTracker(); refreshPrompt();
    }, bot() ? 300 : 1200);
  },
};

// ---- helpers ----
const openJobs = () => flow.jobs.filter((j) => j.phase !== 'done');

function slotLabel() { return `Night ${state.night} · ${TIERS[state.tier]?.label ?? ''}`; }
function nextTierInfo() {
  const i = TIER_ORDER.indexOf(state.tier), nx = TIER_ORDER[i + 1];
  if (!nx) return null;
  const from = TIERS[state.tier].repMin, to = TIERS[nx].repMin;
  return { id: nx, label: TIERS[nx].label, need: to, k: Math.max(0, Math.min(1, (state.reputation - from) / (to - from))) };
}
export { nextTierInfo };

function checkTier() {
  const t = tierFor(state.reputation);
  if (TIER_ORDER.indexOf(t) <= TIER_ORDER.indexOf(state.tier)) return;
  const from = state.tier;
  state.tier = t;
  events.emit('tier:up', { tier: t, from, label: TIERS[t].label });
  ui.set({ tierUp: { tier: t, label: TIERS[t].label, at: Date.now() } });
}

function payMods(j) {
  const b = bonusOf(state.upgrades);
  const lim = (RUSH.orderS[j.order.weapon] || 480);
  const lateLv = j.t > 2 * lim ? 2 : j.t > lim ? 1 : 0;
  return { tip: b.tip, stars: b.stars, late: RUSH.latePay[lateLv], lateStars: lateLv ? REP.lateStars : 0 };
}

function actionFor(j) {
  if (!j) return { station: null, verb: null, phase: flow.phase };
  if (j.phase === 'handover') return { station: 'counter', verb: 'Hand over the weapon' };
  const id = flow.currentStep(j), st = STEPS[id];
  const need = heatProblem(st, j.gw);
  if (need === 'cold') return { station: 'forge', verb: 'Reheat', step: id, reheat: true };
  if (need === 'hot') return { station: st.station, verb: 'Let it cool', step: id, wait: true };
  return { station: st.station, verb: st.verb, step: id };
}

function checkJob(j, stationId) {
  const id = flow.currentStep(j), st = STEPS[id], gw = j.gw;
  if (!st || !gw) return { ok: false, text: null };
  const here = stepStations(id).includes(stationId);
  const prob = heatProblem(st, gw);
  const isForge = stationId === 'forge' || stationId === 'bellows';
  const appr = apprenticeSteps(state.upgrades);
  const altText = `Tam does it (up to ${Math.round(HELPERS.apprentice.cap * 100)}%)`;
  // anvil steps (forge, fuller) can be reheated any time below orange, so the smith may leave to reheat
  const warm = !prob && isForge && st.station === 'anvil' && st.heat?.ideal && gw.temp < st.heat.ideal[0] - 100;
  if ((prob === 'cold' || warm) && isForge) {
    const target = reheatTarget(st);
    return { ok: true, text: `Reheat to ${target.label}`, run: () => flow.runReheat(stationId, id),
      alt: appr.includes('heat') ? { text: 'Tam reheats it', run: () => flow.delegate(stationId, 'heat', id) } : null };
  }
  if (!here) return { ok: false, text: `Next: ${st.verb.toLowerCase()} at the ${(stations.get(st.station)?.label ?? st.station).toLowerCase()}` };
  if (prob === 'cold') return { ok: false, text: id === 'harden' ? 'Not hot enough to harden: heat it past non-magnetic at the forge' : 'Too cold: reheat at the forge' };
  if (prob === 'hot') return { ok: false, text: `Too hot to ${st.verb.toLowerCase()}: let it cool (${Math.round(gw.temp)} C)` };
  return { ok: true, text: st.verb + (isPractised(id, state.mastery) ? ' (practised)' : ''), run: () => flow.runCraftStep(stationId, id),
    alt: appr.includes(id) ? { text: altText, run: () => flow.delegate(stationId, id) } : null };
}

function finishStep(j, stepId, result) {
  const o = j.order, steps = WEAPONS[o.weapon].steps;
  j.gw.place('tongs');
  j.stepIndex = steps.indexOf(stepId) + 1;
  events.emit('order:step', { order: o, stepId, score: result.score, result });
  const next = flow.currentStep(j);
  if (next === 'test') { j.phase = 'handover'; o.status = 'handover'; toast('The weapon is finished. Hand it over at the counter.'); }
  updateTracker(); refreshPrompt();
}

function heatProblem(st, gw) {
  if (!gw || !st) return null;
  const h = st.heat || {};
  if (h.min != null && gw.temp < h.min) return 'cold';
  if (h.max != null && gw.temp > h.max) return 'hot';
  return null;
}
function reheatTarget(st) {
  if (st.id === 'harden') return { band: [TEMPS.harden[0], TEMPS.harden[1]], label: 'hardening heat' };
  return { band: TEMPS.forgeIdeal, label: 'forging heat' };
}

function recordStep(j, stepId, r, { helper = false } = {}) {
  const gw = j.gw;
  gw.scores[stepId] = r.score;
  if (r.stats && Object.keys(r.stats).length) gw.stepStats[stepId] = r.stats;
  for (const f of r.flaws || []) if (!gw.flaws.includes(f)) gw.flaws.push({ ...f, step: f.step || stepId });
  if (!helper && r.score >= HELPERS.mastery.good) {
    const was = isPractised(stepId, state.mastery);
    state.mastery[stepId] = (state.mastery[stepId] || 0) + 1;
    if (!was && isPractised(stepId, state.mastery) && STEPS[stepId].minigame !== 'material') setTimeout(() => toast(`Practised: ${STEPS[stepId].name} now runs shorter`, 4200), 400);
  }
}

function summarizeStep(j, st, r, before) {
  const after = j.gw.stats();
  const lines = [{ text: st.changes }];
  for (const s of STATS) {
    if (after[s] == null) continue;
    const d = Math.round(((after[s] ?? 0) - (before[s] ?? 0)) * 100);
    if (before[s] == null) lines.push({ text: `${STAT_LABELS[s]} ${Math.round(after[s] * 100)}`, cls: 'up' });
    else if (d) lines.push({ text: `${STAT_LABELS[s]} ${d > 0 ? '+' : ''}${d}`, cls: d > 0 ? 'up' : 'down' });
  }
  for (const f of r.flaws || []) lines.push({ text: `Flaw: ${f.kind} (${f.cause})`, cls: 'flaw' });
  for (const n of r.extra?.notes || []) lines.push({ text: n, cls: n.startsWith('+') ? 'up' : 'flaw' });
  const c = { perfect: 0, good: 0, miss: 0 };
  for (const x of r.judgements) c[x.kind] = (c[x.kind] || 0) + 1;
  const tally = r.judgements.length ? `${c.perfect} perfect &middot; ${c.good} good &middot; ${c.miss} miss` : '';
  return { kicker: `Step ${st.n} done`, title: st.name, score: r.score, letter: letterFor(r.score), tally, lines };
}

// patience 0..1 for the tracker: waiting clients drain it, accepted orders show their time left
function patienceOf(j) {
  if (j.phase === 'waiting' || j.phase === 'offer') return j.patience;
  const lim = (RUSH.orderS[j.order.weapon] || 480);
  return Math.max(0, 1 - j.t / lim);
}

function updateTracker() {
  const a = flow.active?.gw ? flow.active : null;
  const jobs = openJobs();
  if (!jobs.length) { ui.set({ tracker: null }); return; }
  const list = jobs.map((j, i) => ({ key: j.gw ? jobs.filter((x) => x.gw).indexOf(j) + 1 : null, id: j.order.id, client: j.order.client.name, weapon: j.order.weapon, element: j.order.element, phase: j.phase, patience: +patienceOf(j).toFixed(3), inHand: j === a, late: j.phase !== 'waiting' && patienceOf(j) <= 0, hot: j.gw && j !== a && j.gw.loc === 'fire' ? Math.round(j.gw.temp) : null, i }));
  if (!a) { ui.set({ tracker: { jobs: list } }); return; }
  const o = a.order;
  const steps = WEAPONS[o.weapon].steps.filter((id) => !(STEPS[id].needsElement && !o.element));
  const cur = flow.currentStep(a);
  ui.set({
    tracker: {
      weapon: o.weapon, element: o.element, client: o.client.name, wish: o.wish.text,
      steps: steps.map((id) => ({ id, name: STEPS[id].name, done: a.gw.scores[id] != null, current: id === cur, score: a.gw.scores[id] ?? null })),
      current: cur && cur !== 'test' ? STEPS[cur].name : null, stats: a.gw.stats(), flaws: a.gw.flaws.length, jobs: list.length > 1 ? list : null,
    },
  });
}

function refreshPrompt() {
  if (state.mode !== 'explore') return;
  const near = ctx?.player?.near;
  if (!near) { ui.set({ prompt: null }); return; }
  const c = flow.check(near.id);
  ui.set({ prompt: (c.text || `Use ${near.label}`) + (c.ok && c.alt ? ` <span class="alt"><kbd>Q</kbd>${c.alt.text}</span>` : '') });
}

function setRush(level) {
  const v = Math.round(level * 20) / 20;
  if (v === flow.rush) return;
  flow.rush = v;
  events.emit('rush:level', { level: v });
}

function clientLeaves(j) {
  const o = j.order;
  j.phase = 'done';
  flow.jobs = flow.jobs.filter((x) => x !== j);
  state.progress.served.push(o.clientId); state.stats.left = (state.stats.left || 0) + 1;
  if (flow.night) flow.night.left++;
  if (REP.leftStars) state.reputation = Math.max(0, state.reputation + REP.leftStars);
  closeOrder(o);
  const line = LEAVE_LINES[(o.seed >>> 3) % LEAVE_LINES.length];
  if (state.mode === 'explore') say(o.clientId, line, { actor: stage.actorOf?.(o) || null, block: false, ms: 3000 });
  toast(`${o.client.name} could not wait any longer and left.`, 4000);
  events.emit('order:leave', { order: o });
  updateTracker(); refreshPrompt();
}

function waitContinue(autoS) {
  return new Promise((resolve) => {
    const offs = [];
    const fin = () => { offs.forEach((f) => f()); resolve(); };
    offs.push(events.on('input:key', ({ code }) => { if (code === 'KeyE' || code === 'Space' || code === 'Enter') fin(); }));
    offs.push(events.on('ui:continue', fin));
    if (autoS != null) setTimeout(fin, autoS * 1000);
  });
}

// per frame (game system 'flow'): patience, order timers, burning blades, arrivals, night end, rush level
let promptT = 0;
export function flowTick(dt) {
  if (menus.depth()) return;   // a menu (pause, notes, settings...) pauses the night
  if (flow._phase !== 'idle' && flow._phase !== 'shop' && flow._phase !== 'nightEnd') state.playTime += dt;
  const N = flow.night;
  if (N && (flow._phase === 'work' || flow._phase === 'paid' || flow._phase === 'reveal' || flow._phase === 'testing' || flow._phase === 'offer')) {
    N.t += dt; N.sinceArrive += dt;
    const A = HELPERS.apprentice, appr2 = (state.upgrades.apprentice || 0) >= 2;
    for (const j of [...flow.jobs]) {
      if (j.phase === 'waiting') {
        const rate = 1 / (RUSH.waitS * (TIERS[j.order.tier]?.patience ?? 1)) * (j.greeted ? RUSH.greetedSlow : 1) * (appr2 ? A.patience : 1);
        j.patience -= rate * dt;
        if (j.patience <= 0 && flow.focus !== j) clientLeaves(j);
      } else if (j.phase === 'crafting' || j.phase === 'handover') {
        j.t += dt;
        // a blade left in the fire (not in hand) keeps heating and burns past RUSH.burnTemp
        if (j !== flow.active && j.gw?.loc === 'fire' && j.gw.temp > RUSH.burnTemp) {
          j.burn += RUSH.burnPerS * dt;
          if (j.burn > 0.2 && !j.burnt) { j.burnt = true; j.gw.addFlaw('burn', 'left too long in the fire', 0.3, flow.currentStep(j)); toast(`${j.order.client.name}'s blade is burning in the forge!`, 3600); }
        }
      }
    }
    // arrivals
    const open = openJobs().length, maxOpen = maxOpenFor(N.n);
    if (flow._phase === 'work' && N.idx < N.roster.length && open < maxOpen) {
      const gap = open === 0 ? (N.idx === 0 ? 1.5 : 2.5) : flow.devSession === 'showcase' ? 4 : NIGHT_PLAN.arriveGap[1];
      if (N.sinceArrive >= (bot() ? Math.min(gap, open ? 6 : 0.3) : gap)) flow.arrive();
    }
    if (flow._phase === 'work' && N.idx >= N.roster.length && !openJobs().length && !flow.busy) flow.endNight();
    // rush layer: open orders, clients waiting, the most urgent patience
    const R = RUSH.level, crafting = flow.jobs.filter((j) => j.phase !== 'waiting').length, waiting = flow.jobs.filter((j) => j.phase === 'waiting').length;
    const urg = flow.jobs.reduce((m, j) => Math.max(m, 1 - patienceOf(j)), 0);
    setRush(Math.min(R.cap, Math.max(0, crafting - 1) * R.perOrder + (crafting ? waiting : Math.max(0, waiting - 1)) * R.perWaiting + (open > 1 ? urg * R.urgency : 0)));
  }
  promptT += dt;
  if (promptT > 0.5) { promptT = 0; refreshPrompt(); if (flow.jobs.length) updateTracker(); }
}

// ---- the reveal (src/weapons/reveal.js; like docs/ref/4-reveal.png) ----
function revealShow(gw, verdict, onLand) {
  gw.held = true; gw.temp = TEMPS.ambient;
  const v = gw.visual;
  if (!v) { // headless: no visuals, just the event
    return { view: stations.get('anvil').view, run: async () => { onLand(); }, stop: () => { gw.held = false; } };
  }
  gw.place('hidden');
  const fw = gw.finished || buildFinishedWeapon(gw);
  gw.finished = fw;
  const rv = createReveal({ scene: ctx.scene, camera: ctx.camera, fw, grade: verdict.grade, stats: verdict.stats, flaws: gw.flaws || [], onLand: () => { onLand(); kit.sfx('reveal', { grade: verdict.grade.id }); }, fast: bot() });
  engine.addSystem('reveal', (dt) => rv.update(dt), 300);
  return {
    view: rv.view,
    async run(auto) {
      rv.play();
      mgInput.begin();
      const off = mgInput.on('primary', () => rv.skip());
      const t0 = performance.now();
      await new Promise((res) => {
        const tick = () => { if (rv.done || (auto && performance.now() - t0 > 1400)) res(); else setTimeout(tick, 50); };
        tick();
      });
      off(); mgInput.end();
    },
    stop() { engine.removeSystem('reveal'); rv.finish(); rv.dispose(); gw.held = false; gw.place('counter'); },
  };
}
void GRADE_INDEX;
