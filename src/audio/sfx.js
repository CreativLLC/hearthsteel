// Sound-effect engine (live AudioContext and OfflineAudioContext alike). Game code calls the kit's
// sfx(name, opts) (it emits 'sfx' on the bus; audio.js forwards it here) or sfx.loop(name, opts)
// for held sounds. MAP turns a game name + opts into one or more plays of cached buffers rendered
// by sfxsynth.js; LOOPS are live node graphs (noise + filters + oscillators) driven by set().
//
// opts (all optional): at (beat/audio clock s, sample-exact when in the future), delay (s),
//   intensity (0..2 gain), pitch (playback-rate multiplier), pan (-1..1) or pos {x,z} (pan from the
//   listener), plus the per-name fields the call sites pass (kind, heat, weapon, element, ...).
// Every play gets a random variant (never the same one twice in a row) + small rate/gain jitter.
// Voice limits per recipe (steals the oldest with a 10 ms fade) and 40 voices overall.
import { SFX_SR, pcm, pcmFor, hammerBand, HAMMER_BANDS, RECIPES } from './sfxsynth.js';
import { prng } from './dsp.js';
import { MUSIC_TRIM } from './graph.js';

const dbl = (db) => Math.pow(10, db / 20);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const WEAPON_RATE = { dagger: 1.22, sword: 1, spear: 1.08, axe: 0.92, longsword: 0.84 };
const kindOf = (k) => (k === 'perfect' || k === 'good' ? k : 'miss');
const el = (o) => (['frost', 'fire', 'lightning'].includes(o.element) ? o.element : 'none');
// cooler steel inside a band rings a touch higher (keeps the trend continuous between bands)
const tempFine = (T) => { if (T == null) return 1; const B = HAMMER_BANDS[hammerBand(T)]; return clamp(1 + (B.T - T) * 0.0004, 0.95, 1.05); };

// game sfx name -> play spec(s): { r recipe, sub, db, rev send, rate, jit (rate jitter), max voices, duck, delay, tj (timing jitter s), lp }
const P = (r, db, rev = 0.25, extra = {}) => ({ r, db, rev, ...extra });
export const MAP = {
  // anvil
  'hammer-ring': (o) => P('hammer', (o.kind === 'perfect' ? -1 : -2.5) + (o.accent ? 0.8 : 0), 0.14, { sub: `${hammerBand(o.heat ?? 1000)}.${kindOf(o.kind)}${o.hero ? '.hero' : ''}`, rate: (WEAPON_RATE[o.weapon] ?? 1) * tempFine(o.heat), jit: 0.012, max: 4, duck: o.kind === 'perfect' || o.hero }),
  'hammer-dull': (o) => P('hammer', -3, 0.14, { sub: `${HAMMER_BANDS.length - 1}.${o.kind === 'miss' ? 'miss' : 'good'}`, rate: WEAPON_RATE[o.weapon] ?? 1, jit: 0.015, max: 4 }),
  'fuller-strike': (o) => P('hammer', -3, 0.16, { sub: `${hammerBand(o.heat ?? 1000)}.${kindOf(o.kind)}.tool`, rate: (WEAPON_RATE[o.weapon] ?? 1) * tempFine(o.heat), jit: 0.012, max: 4 }),
  'strike': (o) => P('hammer', -3, 0.14, { sub: `1.${kindOf(o.kind)}`, jit: 0.015, max: 4 }),
  'hero-strike': () => P('phrase-ring', -8, 0.4, { delay: 0.04 }),
  'swing': () => P('swing', -20, 0.1, { jit: 0.08, max: 2 }),
  'hammer-raise': () => P('swing', -24, 0.1, { jit: 0.1, rate: 0.8 }),
  'scale-crackle': (o) => P('scale-crackle', -16 + 6 * clamp(o.amount ?? 0.7, 0, 1), 0.15, { jit: 0.1, max: 3, delay: 0.004 }),
  'phrase-ring': () => P('phrase-ring', -14, 0.35, { jit: 0.004 }),
  'steel-crack-tick': () => P('steel-crack-tick', -10, 0.2, { jit: 0.05 }),
  'flip-clank': () => P('flip-clank', -11, 0.2, { jit: 0.05 }),
  'anvil-start': () => P('anvil-place', -11, 0.2, { jit: 0.04 }),
  'fuller-start': () => P('anvil-place', -11, 0.2, { jit: 0.04 }),
  'tool-step': () => P('tool-step', -18, 0.2, { jit: 0.06 }),
  'hand-pass': () => P('hand-pass', -16, 0.2),
  'glint': () => P('glint', -16, 0.4, { jit: 0.003 }),
  'edge-ting': () => P('edge-ting', -12, 0.4, { jit: 0.003 }),
  // fire, bellows, heat
  'bellows-pump': (o) => [P('bellows-pump', -11 + 4 * clamp((o.power ?? 0.8) - 0.8, -1, 0.5), 0.3, { jit: 0.05, max: 2 }), { fx: 'flare', power: o.power ?? 0.8 }],
  'bellows-wheeze': () => P('bellows-wheeze', -16, 0.3, { jit: 0.05 }),
  'fire-roar': (o) => [P('fire-flare', -17 + 5 * clamp(o.level ?? 0.8, 0, 1.5), 0.3, { jit: 0.06, max: 2, delay: 0.12 }), { fx: 'flare', power: o.level ?? 0.8 }],
  'forge-start': () => P('forge-start', -16, 0.3),
  'forge-low': () => P('forge-low', -18, 0.3),
  'pull-steel': () => P('pull-steel', -13, 0.25, { jit: 0.05 }),
  'steel-into-coals': () => P('steel-into-coals', -13, 0.25, { jit: 0.05 }),
  'steel-burn': () => P('steel-burn', -16, 0.2, { jit: 0.06, max: 2 }),
  'steel-burn-start': () => P('steel-burn-start', -12, 0.25),
  'heat-band': () => P('cue', -17, 0.3, { sub: 'up' }),
  'heat-even': () => P('cue', -17, 0.3, { sub: 'up' }),
  'heat-too-hot': () => P('cue', -16, 0.25, { sub: 'warn' }),
  'soak-done': () => P('cue', -15, 0.35, { sub: 'done' }),
  'step-flourish': () => P('cue', -14, 0.35, { sub: 'done' }),
  'side-done': () => P('cue', -17, 0.3, { sub: 'up' }),
  'grind-streak': () => P('cue', -19, 0.3, { sub: 'streak' }),
  'polish-combo': () => P('cue', -19, 0.3, { sub: 'streak' }),
  'temper-zone-right': () => P('cue', -17, 0.3, { sub: 'up' }),
  'temper-zone-over': () => P('cue', -16, 0.3, { sub: 'over' }),
  'temper-overrun': () => P('cue', -14, 0.3, { sub: 'warn' }),
  'temper-tick': (o) => P('fire-crackle', -26 + 6 * clamp(o.heat ?? 0.5, 0, 1), 0.2, { jit: 0.1 }),
  'temper-set-down': () => P('steel-set-down', -13, 0.25, { jit: 0.05 }),
  'steel-set-down': () => P('steel-set-down', -13, 0.25, { jit: 0.05 }),
  'put-down': () => P('steel-set-down', -16, 0.25, { jit: 0.06 }),
  'pickup': () => P('pickup', -17, 0.2, { jit: 0.06 }),
  'steel-tick': () => P('steel-tick', -22, 0.25, { jit: 0.1, max: 3 }),
  'magnet-click': (o) => P('magnet-click', -15 + 4 * clamp(o.strength ?? 0.5, 0, 1), 0.25, { jit: 0.04, max: 2 }),
  'magnet-release': () => P('magnet-release', -14, 0.25, { jit: 0.04 }),
  'tongs-clank': () => P('tongs-clank', -14, 0.2, { jit: 0.05 }),
  // quench
  'quench-plunge': (o) => P('quench-plunge', o.medium === 'oil' ? -5 : -2, 0.3, { sub: o.medium === 'oil' ? 'oil' : 'water', jit: 0.03, duck: true, max: 1 }),
  'quench-hiss': (o) => ({ loop: 'quench', state: o.state, medium: o.medium }),
  'quench-choose': () => P('quench-choose', -16, 0.3),
  'swing-to-trough': () => P('swing', -18, 0.15, { rate: 0.85 }),
  'steam-burst': (o) => P('steam-burst', -16 + 6 * clamp(o.power ?? 0.5, 0, 1), 0.3, { sub: o.medium === 'oil' ? 'oil' : 'water', jit: 0.06, max: 3, pan: o.side != null ? clamp(+o.side || 0, -1, 1) * 0.5 : 0 }),
  'quench-set': (o) => P('quench-set', -17, 0.25, { sub: o.bad ? 'bad' : 'ok', jit: 0.06, max: 3 }),
  'quench-crack-tink': () => P('quench-crack-tink', -9, 0.4, { jit: 0.01 }),
  // grindstone
  'grind-wheel': (o) => ({ loop: 'wheel', state: o.state }),
  'water-flick': (o) => ({ loop: 'water', state: o.state }),
  'grind-tick': (o) => [P('grind-hit', -15, 0.2, { sub: kindOf(o.kind), jit: 0.06, max: 3 }), { fx: 'grind', zone: o.zone }],
  'grind-screech': () => [P('grind-hit', -9, 0.2, { sub: 'bite', jit: 0.05 }), { fx: 'grind', zone: 'steep', hit: 1 }],
  'grind-bite': () => [P('grind-hit', -11, 0.2, { sub: 'bite', jit: 0.05 }), { fx: 'grind', zone: 'steep' }],
  'grind-skate': () => [P('grind-hit', -19, 0.2, { sub: 'skate', jit: 0.05 }), { fx: 'grind', zone: 'shallow' }],
  'grind-sweet': () => ({ fx: 'grind', zone: 'sweet' }),
  'grind-lift': () => ({ fx: 'grind', zone: 'lift' }),
  'grind-contact': (o) => [P('grind-hit', -15, 0.2, { sub: o.zone === 'steep' ? 'bite' : o.zone === 'shallow' ? 'skate' : 'good', jit: 0.05 }), { fx: 'grind', zone: o.zone || 'sweet' }],
  'too-hot': () => [P('dip-hiss', -12, 0.25), P('cue', -16, 0.25, { sub: 'warn' })],
  'blade-out-of-water': () => P('water-drip', -17, 0.3, { jit: 0.05 }),
  'dip-hiss': (o) => P('dip-hiss', -14 + 6 * clamp(o.heat ?? 0.5, 0, 1), 0.3, { jit: 0.05, max: 2 }),
  'steam-puff': () => P('steam-puff', -18, 0.3, { jit: 0.06 }),
  'blade-flip': () => P('blade-flip', -15, 0.2, { jit: 0.05 }),
  // polish
  'whet-stroke': (o) => (o.phase === 'end' ? [{ loop: 'whet', state: 'stop' }, P('whet-tail', o.kind === 'perfect' ? -12 : -15, 0.25, { jit: 0.05 })] : { loop: 'whet', state: 'start' }),
  'strop-stroke': (o) => (o.phase === 'end' ? [{ loop: 'strop', state: 'stop' }, P('strop-tail', -16, 0.25, { jit: 0.05 })] : { loop: 'strop', state: 'start' }),
  'oil-dab': () => P('oil-dab', -16, 0.25),
  'beat-tick': (o) => P('cue', o.downbeat ? -20 : -24, 0.2, { sub: o.downbeat ? 'down' : 'tick', jit: 0.02 }),
  // runes
  'rune-show': (o) => P('rune-show', -17, 0.4, { sub: el(o) }),
  'rune-judge': (o) => P('rune-flare', o.kind === 'perfect' ? -8 : -11, 0.4, { sub: `${el(o)}.${kindOf(o.kind)}`, jit: 0.02 }),
  'chisel-cut': (o) => ({ loop: 'chisel', state: o.state }),
  'rune-hum': (o) => ({ loop: 'hum', state: o.state === 'stop' ? 'stop' : 'set', level: o.level ?? 0, element: el(o) }),
  'rune-node': (o) => P('rune-node', -17, 0.35, { sub: el(o), jit: 0.01, max: 3 }),
  'rune-pulse': (o) => P('rune-pulse', -17, 0.4, { sub: el(o), jit: 0.01 }),
  'ore-crumble': () => P('ore-crumble', -11, 0.3),
  'rune-fade': () => P('rune-fade', -19, 0.4),
  'rune-finish': (o) => [P('rune-finish', -7, 0.45, { sub: el(o), duck: true }), { loop: 'hum', state: 'stop' }],
  // hilt
  'hilt-browse': () => P('ui-click', -20, 0.15, { sub: 'small', jit: 0.08 }),
  'select': () => P('ui-click', -20, 0.15, { sub: 'small', jit: 0.08 }),
  'ui-tick': () => P('ui-click', -20, 0.15, { sub: 'small', jit: 0.08 }),
  'choose': () => P('ui-click', -15, 0.2, { sub: 'big', jit: 0.04 }),
  'hilt-pick': () => P('ui-click', -16, 0.2, { sub: 'big', jit: 0.04 }),
  'hilt-assemble': () => ['guard', 'grip', 'pommel'].map((k, i) => P('hilt-slide', -13, 0.25, { sub: k, delay: i * 0.38, jit: 0.04 })),
  'hilt-clunk': (o) => P('hilt-slide', -11, 0.25, { sub: o.kind === 'grip' ? 'grip' : o.kind === 'pommel' ? 'pommel' : 'guard', jit: 0.04 }),
  'hilt-thunk': (o) => P('hilt-thunk', -7, 0.3, { sub: o.solid === false ? 'loose' : 'solid', duck: true }),
  'leather-start': () => P('leather-unroll', -15, 0.25),
  'leather-creak': (o) => P('leather-creak', -15, 0.2, { sub: String(Math.round(clamp(o.tension ?? 0.5, 0, 1) * 4) / 4), rate: 0.9 + 0.25 * clamp(o.tension ?? 0.5, 0, 1), jit: 0.05, max: 2 }),
  'leather-tie': () => P('leather-tie', -13, 0.25),
  'vise-clamp': () => P('vise-clamp', -12, 0.25),
  'peen-blow': (o) => P('peen-blow', -9, 0.2, { sub: o.kind === 'miss' ? 'miss' : 'hit', jit: 0.03 }),
  // test cut, reveal
  'test-hit': (o) => [P('test-hit', -3, 0.3, { sub: el(o), jit: 0.03, duck: true }), P('damage-tick', -18, 0.15, { delay: 0.35 })],
  'reveal': () => P('reveal', -14, 0.4),
  // judgements (tiny, musical, in D)
  'judge-perfect': () => P('judge', -18, 0.3, { sub: 'perfect' }),
  'judge-good': () => P('judge', -20, 0.3, { sub: 'good' }),
  'judge-miss': () => P('judge', -19, 0.25, { sub: 'miss' }),
  // world and UI (call sites added in Phase 4: controller footsteps, sfxwire.js event hooks)
  'footstep': (o) => P('footstep', -22 + 4 * clamp((o.speed ?? 2.4) / 4, 0, 1), o.outside ? 0.05 : 0.2, { sub: o.outside ? 'snow' : 'stone', jit: 0.06, max: 2 }),
  'door-creak': () => P('door-creak', -15, 0.3, { pan: 0.6 }),
  'parchment': () => P('parchment', -15, 0.25),
  'quill': () => P('quill', -19, 0.2),
  'wax-seal': () => P('wax-seal', -13, 0.25),
  'page-turn': () => P('page-turn', -18, 0.2, { jit: 0.05 }),
  'coin': () => P('coin', -15, 0.3, { jit: 0.04, max: 4 }),
  'coins-pour': (o) => P('coins-pour', -13 + 3 * clamp((o.amount ?? 50) / 200, 0, 1), 0.3, { jit: 0.03 }),
  'dog': () => P('dog', -30, 0.1, { jit: 0.06, lp: 1400 }),
  'shutter': () => P('shutter', -30, 0.1, { jit: 0.05, lp: 2000 }),
};
export const SFX_NAMES = Object.keys(MAP);

// every buffer key the MAP can ask for (prerendered in slices after loading)
export function allBufferKeys() {
  const keys = [], add = (r, sub) => { for (let v = 0; v < RECIPES[r].v; v++) keys.push(`${r}|${sub}|${v}`); };
  for (let b = 0; b < HAMMER_BANDS.length; b++) for (const k of ['perfect', 'good', 'miss']) { add('hammer', `${b}.${k}`); if (k !== 'miss') add('hammer', `${b}.${k}.tool`); }
  for (let b = 0; b < HAMMER_BANDS.length; b++) add('hammer', `${b}.perfect.hero`);
  const subs = { 'rune-flare': ['frost', 'fire', 'lightning', 'none'].flatMap((e) => ['perfect', 'good', 'miss'].map((k) => `${e}.${k}`)), 'test-hit': ['frost', 'fire', 'lightning', 'none'], 'rune-show': ['frost', 'fire', 'lightning', 'none'], 'rune-node': ['frost', 'fire', 'lightning', 'none'], 'rune-pulse': ['frost', 'fire', 'lightning', 'none'], 'rune-finish': ['frost', 'fire', 'lightning', 'none'], 'quench-plunge': ['oil', 'water'], 'steam-burst': ['oil', 'water'], 'quench-set': ['ok', 'bad'], 'grind-hit': ['perfect', 'good', 'miss', 'bite', 'skate'], cue: ['up', 'done', 'warn', 'over', 'tick', 'down', 'streak'], judge: ['perfect', 'good', 'miss'], 'ui-click': ['small', 'big'], 'hilt-slide': ['guard', 'grip', 'pommel'], 'hilt-thunk': ['solid', 'loose'], 'leather-creak': ['0', '0.25', '0.5', '0.75', '1'], 'peen-blow': ['hit', 'miss'], footstep: ['stone', 'snow'] };
  for (const r of Object.keys(RECIPES)) if (r !== 'hammer') for (const s of subs[r] || ['']) add(r, s);
  return keys;
}

export function createSfxEngine({ ctx, graph, seed = 1, taps = null }) {
  const rnd = prng(seed), cache = new Map(), voices = [], byRecipe = {}, lastVar = {}, warned = new Set();
  const now = () => ctx.currentTime;
  const node = (type, props = {}) => { const n = ctx[`create${type}`](); for (const [k, v] of Object.entries(props)) { if (n[k] instanceof AudioParam) n[k].value = v; else n[k] = v; } return n; };
  // zone node on the reverb sends: the yard has (almost) no room
  const revZone = node('Gain'); revZone.connect(graph.sfxRev);
  const dry = graph.sfxIn;
  const eng = { ctx, cache, voices, lateRenders: 0, lateKeys: [], played: 0, listener: { x: 0, z: 0, yaw: 0 }, revZone, loops: {}, onPlay: null };

  function buffer(key) {
    let b = cache.get(key);
    if (!b) {
      if (!pcm.has(key)) { eng.lateRenders++; eng.lateKeys.push(key); } // not prerendered yet: rendered now (slow path)
      const x = pcmFor(key);
      b = ctx.createBuffer(1, x.length, SFX_SR); b.copyToChannel(x, 0); cache.set(key, b);
    }
    return b;
  }
  eng.prerender = (keys) => { for (const k of keys) pcmFor(k); };
  eng.panOf = (pos) => {
    if (!pos) return 0;
    const L = eng.listener, dx = (pos.x ?? pos[0]) - L.x, dz = (pos.z ?? pos[2] ?? pos[1]) - L.z;
    const a = Math.atan2(-dx, -dz) - L.yaw; return clamp(-Math.sin(a) * 0.8, -0.8, 0.8);
  };
  function voice(spec, opts) {
    const R = RECIPES[spec.r], nv = R.v, rk = spec.r;
    let vi = Math.floor(rnd() * nv); if (nv > 1 && vi === lastVar[rk + spec.sub]) vi = (vi + 1) % nv; lastVar[rk + spec.sub] = vi;
    const key = `${rk}|${spec.sub ?? ''}|${vi}`, buf = buffer(key);
    let when = opts.at != null ? opts.at : now();
    when = Math.max(now(), when + (spec.delay || 0) + (opts.delay || 0) + (spec.tj ? rnd() * spec.tj : 0));
    // voice limit: steal the oldest of this recipe, and the oldest overall past 40
    const list = (byRecipe[rk] = byRecipe[rk] || []), max = spec.max ?? 4;
    while (list.length >= max) kill(list[0], when);
    while (voices.length >= 40) kill(voices[0], when);
    const src = node('BufferSource'); src.buffer = buf;
    src.playbackRate.value = (spec.rate ?? 1) * (opts.pitch && spec.r !== 'hammer' ? opts.pitch : 1) * (1 + (spec.jit ?? 0.02) * (rnd() * 2 - 1));
    const g = node('Gain', { gain: dbl(spec.db + (rnd() - 0.5) * 1.5) * (opts.intensity ?? 1) });
    let head = src;
    if (spec.lp) { const f = node('BiquadFilter', { type: 'lowpass', frequency: spec.lp }); src.connect(f); head = f; }
    head.connect(g);
    const pan = node('StereoPanner', { pan: clamp(opts.pan ?? spec.pan ?? eng.panOf(opts.pos), -1, 1) });
    g.connect(pan); pan.connect(dry);
    if (spec.rev) { const s = node('Gain', { gain: spec.rev }); pan.connect(s); s.connect(revZone); }
    if (taps?.[rk]) g.connect(taps[rk]);
    src.start(when);
    const v = { src, g, rk, when, end: when + buf.duration / src.playbackRate.value };
    list.push(v); voices.push(v);
    src.onended = () => { drop(v); try { g.disconnect(); } catch { /* gone */ } };
    if (spec.duck && graph.musicSum) { const m = graph.musicSum.gain; m.cancelScheduledValues(when); m.setTargetAtTime(MUSIC_TRIM * dbl(-1.8), when, 0.012); m.setTargetAtTime(MUSIC_TRIM, when + 0.3, 0.35); }
    eng.played++; eng.onPlay?.(key, when, spec);
    return v;
  }
  function drop(v) { for (const l of [voices, byRecipe[v.rk]]) { const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); } }
  function kill(v, at) { drop(v); try { v.g.gain.setTargetAtTime(0, at, 0.01); v.src.stop(at + 0.06); } catch { /* already stopped */ } }

  // ---- held sounds ----
  let noiseBuf = null, gritBuf = null;
  const noiseSrc = (grit = false) => {
    if (!noiseBuf) {
      const n = Math.floor(ctx.sampleRate * 3), r2 = prng(seed + 99); noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate); gritBuf = ctx.createBuffer(1, n, ctx.sampleRate);
      const a = noiseBuf.getChannelData(0), b = gritBuf.getChannelData(0); let gg = 1;
      for (let i = 0; i < n; i++) { a[i] = r2() * 2 - 1; if (r2() < 0.003) gg = 0.25 + 0.75 * r2(); b[i] = a[i] * gg * (r2() < 0.0008 ? 3 : 1); }
    }
    const s = node('BufferSource'); s.buffer = grit ? gritBuf : noiseBuf; s.loop = true; s.start(now(), rnd() * 2.5); return s;
  };
  const filt = (type, f, q = 0.7) => node('BiquadFilter', { type, frequency: f, Q: q });
  const chain = (...ns) => { for (let i = 0; i < ns.length - 1; i++) ns[i].connect(ns[i + 1]); return ns[ns.length - 1]; };
  const out = (gn, rev = 0.25, pan = 0) => { const p = node('StereoPanner', { pan }); gn.connect(p); p.connect(dry); if (rev) { const s = node('Gain', { gain: rev }); p.connect(s); s.connect(revZone); } return p; };
  const ramp = (param, v, at, tc) => { param.cancelScheduledValues(at); param.setTargetAtTime(v, at, tc); };
  // a held sound: build(h) adds nodes to h.srcs/h.gain; set(p, at); stop(at) fades and stops
  function held(build) {
    const h = { srcs: [], gain: node('Gain', { gain: 0 }), p: {}, alive: true };
    build(h);
    h.stop = (at = now(), fade = 0.08) => { if (!h.alive) return; h.alive = false; ramp(h.gain.gain, 0, at, fade / 3); for (const s of h.srcs) try { s.stop(at + fade * 2 + 0.05); } catch { /* */ } };
    return h;
  }
  const LOOPS = {
    // wheel rumble: low noise wobbling at the wheel's turn rate + a mains-free 46 Hz hum of the axle
    wheel: () => held((h) => { const n = noiseSrc(); const lp = filt('lowpass', 180, 1.2); const lfo = node('Oscillator', { frequency: 2.6 }); const lg = node('Gain', { gain: 0.35 }); const o = node('Oscillator', { type: 'triangle', frequency: 46 }); const og = node('Gain', { gain: 0.25 }); const wob = node('Gain', { gain: 1 });
      lfo.connect(lg); lg.connect(wob.gain); chain(n, lp, wob, h.gain); chain(o, og, h.gain); out(h.gain, 0.2); h.srcs.push(n, lfo, o); lfo.start(); o.start(); h.set = () => {}; ramp(h.gain.gain, dbl(-17), now(), 0.25); }),
    // water trickle on the wheel
    water: () => held((h) => { const n = noiseSrc(true); chain(n, filt('bandpass', 1400, 0.9), filt('highpass', 500), h.gain); out(h.gain, 0.25); h.srcs.push(n); h.set = () => {}; ramp(h.gain.gain, dbl(-27), now(), 0.3); }),
    // the grinding screech while steel touches: resonant bands, pressure/zone moves pitch and grit
    grind: () => held((h) => { const n = noiseSrc(true); const b1 = filt('bandpass', 3200, 6), b2 = filt('bandpass', 4700, 8), b3 = filt('bandpass', 2100, 3), hp = filt('highpass', 900); const g1 = node('Gain', { gain: 0.6 }), g2 = node('Gain', { gain: 0.4 }), g3 = node('Gain', { gain: 0.5 });
      n.connect(b1); n.connect(b2); n.connect(b3); chain(b1, g1, hp); chain(b2, g2, hp); chain(b3, g3, hp); hp.connect(h.gain); out(h.gain, 0.2); h.srcs.push(n);
      h.set = (p, at = now()) => { const Z = { sweet: [3300, 4800, 2200, -15], steep: [1700, 2600, 1150, -11], shallow: [4400, 6000, 3000, -27], lift: [3000, 4500, 2000, -80] }[p.zone] || [3300, 4800, 2200, -16];
        ramp(b1.frequency, Z[0], at, 0.04); ramp(b2.frequency, Z[1], at, 0.04); ramp(b3.frequency, Z[2], at, 0.04); ramp(h.gain.gain, dbl(Z[3]), at, p.zone === 'lift' ? 0.05 : 0.03); };
      h.tick = (t0, t1) => { for (let t = t0; t < t1; t += 0.05) b1.frequency.setTargetAtTime(b1.frequency.value * (0.96 + 0.08 * rnd()), t, 0.02); }; }),
    // whetstone stroke: smooth gritty shhh (bright); strop: soft leathery (dark)
    whet: () => held((h) => { const n = noiseSrc(true); chain(n, filt('bandpass', 3900, 1.3), filt('highpass', 1600), h.gain); out(h.gain, 0.25); h.srcs.push(n); h.set = () => {}; ramp(h.gain.gain, dbl(-17), now(), 0.03); }),
    strop: () => held((h) => { const n = noiseSrc(true); chain(n, filt('bandpass', 1100, 1.0), filt('lowpass', 2500), h.gain); out(h.gain, 0.2); h.srcs.push(n); h.set = () => {}; ramp(h.gain.gain, dbl(-21), now(), 0.05); }),
    // rune chisel: fine scrape, level follows the cursor speed (set({ speed }) each frame)
    chisel: () => held((h) => { const n = noiseSrc(true); const bp = filt('bandpass', 5200, 2.2); chain(n, bp, filt('highpass', 2500), h.gain); out(h.gain, 0.25); h.srcs.push(n);
      h.set = (p, at = now()) => { const s = clamp(p.speed ?? 0.3, 0, 1); ramp(h.gain.gain, s < 0.02 ? 0 : dbl(-26 + 12 * s), at, 0.03); ramp(bp.frequency, 4200 + 2200 * s, at, 0.05); }; h.set({ speed: 0.3 }); }),
    // the rising rune hum: detuned sines on D + A, a noise breath; element tints it
    hum: () => held((h) => { const fs = [146.83, 147.4, 220, 293.66]; const lp = filt('lowpass', 600, 0.8); h.oscs = fs.map((f, i) => { const o = node('Oscillator', { type: i === 3 ? 'triangle' : 'sine', frequency: f }); const g = node('Gain', { gain: [0.4, 0.35, 0.3, 0.12][i] }); chain(o, g, lp); o.start(); h.srcs.push(o); return o; });
      const n = noiseSrc(); const ng = node('Gain', { gain: 0.15 }); chain(n, filt('bandpass', 900, 3), ng, lp); h.srcs.push(n); lp.connect(h.gain); out(h.gain, 0.45);
      h.set = (p, at = now()) => { const L = clamp(p.level ?? 0, 0, 1.5), mul = { frost: 2, fire: 0.75, lightning: 1.5 }[p.element] ?? 1; ramp(h.gain.gain, L < 0.01 ? 0 : dbl(-30 + 14 * Math.min(1, L)), at, 0.3); ramp(lp.frequency, 300 + 1500 * Math.min(1, L) * mul, at, 0.3); h.oscs.forEach((o, i) => ramp(o.frequency, fs[i] * (p.element === 'frost' ? 2 : 1), at, 0.5)); }; }),
    // quench: after the plunge burst, a long hiss decaying into bubbling while the steel is under
    quench: () => held((h) => { const n = noiseSrc(); const hp = filt('highpass', 2200), lp = filt('lowpass', 9000); const b = noiseSrc(true); const bb = filt('bandpass', 650, 4); const bg = node('Gain', { gain: 0.5 });
      chain(n, hp, lp, h.gain); chain(b, bb, bg, h.gain); out(h.gain, 0.3); h.srcs.push(n, b);
      h.set = (p, at = now()) => { const oil = p.medium === 'oil'; hp.frequency.value = oil ? 700 : 2200; lp.frequency.value = oil ? 3500 : 9000; ramp(h.gain.gain, dbl(oil ? -20 : -17), at, 0.05); h.gain.gain.setTargetAtTime(dbl(oil ? -28 : -30), at + 0.5, oil ? 2.5 : 1.5); ramp(hp.frequency, oil ? 400 : 1200, at + 0.3, 2); }; }),
  };
  // named held sounds (game names with state start/stop) + public loop handles
  eng.loop = (name, opts = {}) => {
    const mk = LOOPS[name]; if (!mk) { warnOnce('loop:' + name); return { set() {}, stop() {} }; }
    const h = mk(); h.set?.(opts, opts.at); return { set: (p, at) => h.alive && h.set?.(p, at), stop: (at) => h.stop(at), get alive() { return h.alive; }, _h: h };
  };
  const named = {};
  function namedLoop(spec, opts) {
    const k = spec.loop, cur = named[k];
    if (spec.state === 'stop') { if (cur) { cur.stop(opts.at); delete named[k]; } return; }
    if (spec.state === 'start' && cur) cur.stop(opts.at);
    if (spec.state === 'start' || !named[k] || !named[k].alive) named[k] = eng.loop(k, { ...opts, ...spec });
    else named[k].set({ ...opts, ...spec }, opts.at);
  }
  eng.named = named;
  // effects on the ambience (fire flare on a bellows pump) and the grind screech zone
  function effect(spec, opts) {
    if (spec.fx === 'flare') eng.amb?.flare(spec.power, opts.at);
    if (spec.fx === 'grind') {
      if (spec.zone === 'lift') { named.grind?.set({ zone: 'lift' }, opts.at); return; }
      if (!named.grind?.alive) named.grind = eng.loop('grind', {});
      named.grind.set({ zone: spec.zone }, opts.at);
    }
  }
  function warnOnce(n) { if (warned.has(n)) return; warned.add(n); console.warn(`[sfx] no sound for "${n}" yet`); }

  eng.play = (name, opts = {}) => {
    const m = MAP[name]; if (!m) { warnOnce(name); return null; }
    let specs = m(opts); if (!Array.isArray(specs)) specs = [specs];
    let v = null;
    for (const s of specs) { if (s.loop) namedLoop(s, opts); else if (s.fx) effect(s, opts); else v = voice(s, opts) || v; }
    return v;
  };
  // scheduled modulation for held sounds (live: every 100 ms; offline: once for the whole render)
  eng.tick = (t0, t1) => { for (const h of Object.values(named)) h?._h?.tick?.(t0, t1); eng.amb?.tick(t0, t1); };
  eng.stopAll = (at = now()) => { for (const k of Object.keys(named)) { named[k].stop(at); delete named[k]; } for (const v of [...voices]) kill(v, at); };
  eng.node = node; eng.noiseSrc = noiseSrc; eng.filt = filt; eng.chain = chain; eng.out = out; eng.ramp = ramp; eng.held = held; eng.rnd = rnd; eng.voice = voice;
  return eng;
}
