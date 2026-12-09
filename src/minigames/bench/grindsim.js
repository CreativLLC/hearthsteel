// Rough grind (step 6): the pure model, shared by the live minigame, its bot and simulate(). No three/DOM.
//
// Real craft: before hardening, while the steel is still soft, the smith grinds the bevels on a big
// wet sandstone wheel turning toward him: blade flat-ish on the rim at a steady angle, light even
// pressure, moving heel to tip, then the other face. Too steep digs in (a gouge), too shallow only
// skates and polishes. Grinding heats the thin edge: the blade gets too hot to hold and the grind
// goes uneven, so it is dipped in the water trough now and then.
//
// Model: angle a in gauge units (-1 flat .. +1 steep), sweet spot around 0. The angle drifts by itself
// (smooth seeded noise) plus a pull toward steep that grows with pressure and wheel speed (the wheel
// grabs the edge). The player steers with axisY (W/S) and mouse Y. While pressed (primary) the side's
// progress fills (fast in the sweet spot, slower just outside, none when skating), the edge heats;
// a tick judgement every TICK s of contact. Secondary dips the blade (cools it); at 100% heat it is
// dropped in the trough by force (a MISS, uneven grind). Two sides; flip on cue (secondary).
import { createBot } from '../kit/bot.js';
import { TUNING } from '../../game/data/tuning.js';
import { TYPES } from '../../workpiece/shape.js';

export const GRIND = {
  tick: 0.45,        // s of contact per judgement
  dipT: 0.9,         // s for a dip in the trough
  flipT: 1.15,       // s for the flip animation
  flipAuto: 3.2,     // s before the flip happens by itself
  segs: 48,          // ground-mask segments along the blade
  keyRate: 1.35,     // angle units / s at full W/S
  mouseGain: 3.4,    // angle units per screen WIDTH of mouse travel (callers convert dy to widths)
  coolAir: 0.22,     // heat / s while lifted off the wheel
  finishT: 1.1,      // s of the finish beat
};
export const GRIND_WEAPON = {
  dagger: { drift: 0.9, heat: 1.15 },
  longsword: { drift: 1.1, heat: 0.85 },
  axe: { drift: 1.0, heat: 0.95 },
  spear: { drift: 0.95, heat: 1.05 },
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clamp01 = (x) => clamp(x, 0, 1);
const JV = TUNING.judge.value;

export function grindConfig(p) {
  const W = GRIND_WEAPON[p.weapon] || GRIND_WEAPON.dagger;
  const T = TYPES[p.weapon] || TYPES.dagger;
  const tools = p.tools || {};
  const wk = ((p.knobs?.windowMs || 110) / 110) * (tools.window ?? 1);
  const speed = (p.knobs?.speed ?? 1) * (tools.speed ?? 1);
  const dur = p.knobs?.duration ?? 16 * (p.knobs?.durationMul ?? 1);
  const u0 = T.tang[0] / (T.tang[0] + T.blade[0]);
  return {
    weapon: p.weapon,
    sweet: 0.13 * wk,                   // half width of the sweet spot (gauge units)
    good: 0.13 * wk * 2.3,              // half width of the good band
    center: 0,
    drift: 0.55 * W.drift * speed / (tools.steady ?? 1),
    pull: 0.2 * speed,                  // steep pull while pressed (units / s), x (1 + 0.8 heat)
    heatRate: 0.15 * W.heat * (0.8 + 0.2 * speed) / (tools.cool ?? 1),
    work: dur * 0.36 / (tools.power ?? 1), // s of sweet-spot contact per side
    u0: u0 + 0.03, u1: 0.97,
    sides: 2,
  };
}

export const zoneOf = (cfg, a) => {
  const x = a - cfg.center, ax = Math.abs(x);
  return ax <= cfg.sweet ? 'sweet' : ax <= cfg.good ? 'good' : x > 0 ? 'steep' : 'shallow';
};
const ZRATE = { sweet: 1, good: 0.62, steep: 1.05, shallow: 0 };
const ZQ = { sweet: 1, good: 0.74, steep: 0.45, shallow: 0 };

// inp = { press (held), axisY (-1..1), mouseDy (screen widths this frame, + = down), dip (edge), flip (edge) }
export function createGrindSim(cfg, rng) {
  const ph = [rng() * 6.28, rng() * 6.28, rng() * 6.28, rng() * 6.28];
  const n = GRIND.segs;
  const s = {
    cfg, t: 0, side: 0, phase: 'grind', phaseT: 0, a: 0.06, h: 0, P: [0, 0], pressed: false, zone: 'lift',
    tickAcc: 0, tz: { sweet: 0, good: 0, steep: 0, shallow: 0 }, steepRun: 0,
    gouges: [], overheats: 0, dips: 0, judgements: [], ev: [],
    mask: [new Float32Array(n), new Float32Array(n)],      // ground quality per segment (0 = untouched)
    gougeMask: [new Float32Array(n), new Float32Array(n)],
    contactU: 0, driftV: 0,
  };
  const emit = (type, o = {}) => s.ev.push({ type, t: s.t, ...o });
  const noise = (t) => 0.55 * Math.sin(0.83 * t + ph[0]) + 0.3 * Math.sin(1.97 * t + ph[1]) + 0.15 * Math.sin(4.3 * t + ph[2]) + 0.35 * Math.sin(0.29 * t + ph[3]);
  s.uAt = (P) => cfg.u0 + (cfg.u1 - cfg.u0) * clamp01(P);
  s.contactU = s.uAt(0);

  function judge(kind, text) { s.judgements.push({ t: s.t, kind }); emit('tick', { kind, text }); }

  function fill(side, p0, p1, q) {
    const i0 = Math.floor(p0 * n), i1 = Math.min(n - 1, Math.floor(p1 * n));
    for (let i = i0; i <= i1; i++) s.mask[side][i] = s.mask[side][i] ? s.mask[side][i] * 0.6 + q * 0.4 : q;
  }

  s.step = (dt, inp = {}) => {
    s.ev.length = 0;
    s.t += dt; s.phaseT += dt;
    const side = s.side;
    if (s.phase === 'grind') {
      // the blade angle: drift, pull, the player's hands
      const press = !!inp.press;
      if (press !== s.pressed) { s.pressed = press; emit(press ? 'press' : 'lift'); }
      const hot = Math.max(0, s.h - 0.7) / 0.3;
      const jit = hot * 0.9 * Math.sin(s.t * 13.7 + ph[1]) * Math.sin(s.t * 5.3);
      s.driftV = cfg.drift * (press ? 1 : 0.5) * (noise(s.t) + jit) + (press ? cfg.pull * (1 + 0.8 * s.h) : 0);
      s.a += s.driftV * dt + (inp.axisY || 0) * GRIND.keyRate * dt - (inp.mouseDy || 0) * GRIND.mouseGain;
      s.a = clamp(s.a, -1, 1);
      const z = zoneOf(cfg, s.a);
      if (press) {
        if (z !== s.zone) emit('zone', { zone: z, from: s.zone });
        s.zone = z;
        // progress + ground mask
        const p0 = s.P[side];
        const rate = ZRATE[z] * (s.h > 0.7 ? 0.85 : 1);
        s.P[side] = Math.min(1, p0 + dt / cfg.work * rate);
        if (rate > 0) fill(side, p0, s.P[side], ZQ[z] * (s.h > 0.7 ? 0.78 : 1));
        s.contactU = s.uAt(s.P[side]);
        // edge heat
        s.h += dt * cfg.heatRate * (z === 'steep' ? 1.6 : z === 'shallow' ? 0.6 : 1);
        // gouges: holding too steep digs in
        if (z === 'steep') {
          s.steepRun += dt;
          if (s.steepRun >= 0.3) {
            s.steepRun = -0.25;
            const i = Math.min(n - 1, Math.floor(s.P[side] * n));
            s.gougeMask[side][i] = 1; s.mask[side][i] = Math.min(s.mask[side][i] || 0.4, 0.3);
            s.gouges.push({ side, u: s.contactU });
            s.judgements.push({ t: s.t, kind: 'miss' });
            emit('gouge', { u: s.contactU, side });
          }
        } else s.steepRun = Math.max(0, s.steepRun - dt);
        // tick judgements
        s.tz[z] += dt; s.tickAcc += dt;
        if (s.tickAcc >= GRIND.tick) {
          const T = s.tickAcc, f = s.tz;
          let kind = f.sweet / T >= 0.7 ? 'perfect' : (f.sweet + f.good) / T >= 0.6 ? 'good' : 'miss';
          if (kind === 'perfect' && s.h > 0.75) kind = 'good';
          const text = kind === 'miss' ? (f.shallow > f.steep ? 'Skating' : 'Too steep') : kind === 'good' && s.h > 0.75 ? 'Too hot to hold' : null;
          judge(kind, text);
          s.tickAcc = 0; s.tz = { sweet: 0, good: 0, steep: 0, shallow: 0 };
        }
        if (s.h >= 1) {
          // too hot to hold: dropped into the trough, the grind goes uneven where it was
          s.overheats++; s.h = 1;
          const i = Math.min(n - 1, Math.floor(s.P[side] * n));
          for (let k = Math.max(0, i - 3); k <= i; k++) if (s.mask[side][k]) s.mask[side][k] *= 0.7;
          judge('miss', 'Too hot!');
          emit('overheat');
          s.phase = 'dip'; s.phaseT = 0; s.dips++; s.pressed = false; s.zone = 'lift'; s.tickAcc = 0; s.tz = { sweet: 0, good: 0, steep: 0, shallow: 0 };
          emit('dip', { forced: true });
        }
      } else {
        if (s.zone !== 'lift') emit('zone', { zone: 'lift', from: s.zone });
        s.zone = 'lift'; s.steepRun = 0;
        s.h = Math.max(0, s.h - GRIND.coolAir * dt);
      }
      if (s.phase === 'grind' && inp.dip) {
        s.phase = 'dip'; s.phaseT = 0; s.dips++; s.pressed = false; s.zone = 'lift'; emit('dip', { forced: false });
      }
      if (s.phase === 'grind' && s.P[side] >= 1) {
        s.pressed = false; s.zone = 'lift'; s.tickAcc = 0; s.tz = { sweet: 0, good: 0, steep: 0, shallow: 0 };
        if (side + 1 < cfg.sides) { s.phase = 'flipwait'; s.phaseT = 0; emit('sideDone', { side }); }
        else { s.phase = 'done'; s.phaseT = 0; emit('sideDone', { side }); emit('done'); }
      }
    } else if (s.phase === 'dip') {
      s.h *= Math.exp(-dt * 5);
      if (s.phaseT >= GRIND.dipT) { s.h = 0; s.phase = 'grind'; s.phaseT = 0; emit('dipDone'); }
    } else if (s.phase === 'flipwait') {
      s.h = Math.max(0, s.h - GRIND.coolAir * dt);
      if (inp.flip || s.phaseT >= GRIND.flipAuto) { s.phase = 'flip'; s.phaseT = 0; emit('flip', { auto: !inp.flip }); }
    } else if (s.phase === 'flip') {
      s.h = Math.max(0, s.h - GRIND.coolAir * dt);
      if (s.phaseT >= GRIND.flipT) { s.side = 1; s.phase = 'grind'; s.phaseT = 0; s.a = 0.05; s.contactU = s.uAt(0); emit('flipDone'); }
    }
    return s.ev;
  };
  return s;
}

const mean = (arr) => { let a = 0, k = 0; for (const v of arr) if (v > 0) { a += v; k++; } return k ? a / k : 0; };

export function grindResult(s) {
  const cfg = s.cfg, J = s.judgements;
  const jv = J.length ? J.reduce((a, j) => a + (JV[j.kind] ?? 0), 0) / J.length : 0;
  const qA = mean(s.mask[0]), qB = mean(s.mask[1]);
  const even = 1 - Math.min(1, Math.abs(qA - qB) * 3);
  const qual = (qA + qB) / 2;
  const g = s.gouges.length;
  const raw = 0.72 * jv + 0.28 * qual * even - 0.03 * g - 0.04 * s.overheats;
  const score = clamp01(0.1 + 0.9 * clamp01(raw));
  const flaws = [];
  if (g >= 2) flaws.push({ kind: 'gouge', cause: 'gouged edge', severity: Math.min(0.6, 0.12 + 0.08 * (g - 1)) });
  if (Math.abs(qA - qB) > 0.22 || s.overheats >= 2) flaws.push({ kind: 'warp', cause: 'uneven bevels', severity: Math.min(0.5, 0.15 + Math.abs(qA - qB) * 0.6 + 0.05 * s.overheats) });
  const notes = [];
  const perf = J.filter((j) => j.kind === 'perfect').length;
  notes.push(`${perf ? '+ ' : ''}${Math.round(100 * perf / Math.max(1, J.length))}% of the grind in the sweet spot`);
  notes.push(even > 0.8 ? `+ Even bevels (side A ${Math.round(qA * 100)}%, side B ${Math.round(qB * 100)}%)` : `Uneven bevels (side A ${Math.round(qA * 100)}%, side B ${Math.round(qB * 100)}%)`);
  if (g) notes.push(`${g} gouge${g > 1 ? 's' : ''} from grinding too steep`);
  else notes.push('+ No gouges');
  if (s.overheats) notes.push(`Too hot to hold ${s.overheats}x: dip it before it burns your fingers`);
  return {
    score, flaws, notes, parts: { jv, qA, qB, even, gouges: g, overheats: s.overheats, dips: s.dips },
    stats: { sharpness: clamp01(0.65 * jv + 0.35 * qual - 0.06 * g), balance: clamp01(0.6 * even * qual + 0.4 * jv - 0.04 * s.overheats) },
  };
}

// The bot: reads the needle with noise and a reaction lag, corrects with W/S, learns to lean against
// the wheel's pull (skill), sometimes drifts off (lapses), dips when it feels hot (low skill forgets).
export function createGrindBot(rng, skill, cfg) {
  const b = createBot(rng, skill), s = b.skill;
  const g = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const hist = [];
  const lag = 0.1 + 0.32 * (1 - s);
  const sig = 0.035 + 0.22 * (1 - s);
  const gain = 2.6 + 5 * s;
  const dead = 0.015 + 0.09 * (1 - s);
  const bias = 0.05 * (1 - s);
  let ou = 0, lax = 0, nextThr = 0.6 + (1 - s) * 0.55 * rng(), flipAt = null, dipLatch = false;
  return {
    bot: b,
    decide(dt, sim) {
      const out = { press: false, axisY: 0, dip: false, flip: false };
      hist.push([sim.t, sim.a]); while (hist.length > 2 && hist[1][0] < sim.t - lag) hist.shift();
      if (sim.phase === 'flipwait') {
        if (flipAt == null) flipAt = sim.t + 0.3 + (1 - s) * 1.2 * rng();
        if (sim.t >= flipAt) { out.flip = true; flipAt = null; }
        return out;
      }
      if (sim.phase !== 'grind') { dipLatch = false; return out; }
      out.press = true;
      ou += -ou * 2.5 * dt + sig * Math.sqrt(Math.max(dt, 1e-4)) * 2.2 * g();
      const aSeen = hist[0][1] + ou;
      const err = aSeen - (cfg.center + bias);
      if (lax > 0) lax -= dt;
      else if (rng() < dt * (0.04 + 0.55 * Math.pow(1 - s, 1.5))) lax = 0.25 + 0.6 * rng();
      if (lax <= 0 && Math.abs(err) > dead) out.axisY = clamp(-err * gain, -1, 1);
      out.axisY = clamp(out.axisY - s * cfg.pull * (1 + 0.8 * sim.h) / GRIND.keyRate, -1, 1);
      if (sim.h > nextThr && !dipLatch) { out.dip = true; dipLatch = true; nextThr = 0.6 + (1 - s) * 0.55 * rng(); }
      return out;
    },
  };
}

export function simulateGrind(params, skill) {
  const cfg = grindConfig(params);
  const sim = createGrindSim(cfg, params.rng);
  const bot = createGrindBot(params.rng, skill, cfg);
  const dt = 1 / 60;
  while (sim.phase !== 'done' && sim.t < 90) {
    const d = bot.decide(dt, sim);
    sim.step(dt, d);
  }
  const r = grindResult(sim);
  return { ...r, duration: sim.t + GRIND.finishT, judgements: sim.judgements.slice(), sim };
}
