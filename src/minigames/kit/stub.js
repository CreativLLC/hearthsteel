// Placeholder minigame built only from the kit: a timing ring on the beat clock. N prompts, one every
// `every` beats; press primary when the ring closes. Used by steps 2-11 until the real minigames land.
//   export default timingStub({ id, step, station, title, label, beats, every,
//     place(params)            put the game workpiece where the step happens (default: wp.place(station))
//     onHit(kind, i, params, t) station juice per judged prompt (sparks, ripple, pump...)
//     tick(dt, t, params, k)   per frame (k = 0..1 progress)
//     apply(result, params)    write the outcome into the game workpiece (shape, heat, flaws)
//   })
// Contract it implements: create(ctx) -> { start(params), update(dt, t), dispose(), autoplay(skill) },
// plus simulate(params, skill) for headless balance runs.
import { tb } from './timebase.js';
const beat = { get spb() { return tb.clock.spb; }, now: () => tb.clock.now(), timeOf: (n) => tb.clock.timeOf(n), beatAt: (t) => tb.clock.beatAt(t) };
import { mgInput } from './input.js';
import { createJudge, sfx } from './feedback.js';
import { ring, hint } from './gauges.js';
import { createBot } from './bot.js';
import { judge as judgeKind, scoreOf } from '../../game/scoring.js';

export function timingStub(def) {
  const every = def.every ?? 2;
  const count = (p) => Math.max(3, Math.round((def.beats ?? 6) * (p.knobs?.durationMul ?? 1)));
  return {
    keys: [{ kind: 'primary', label: def.label || 'Strike' }],
    ...def,
    create(ctx) {
      let p, j, targets = [], i = 0, done = false, offs = [], t0 = 0;
      const self = {
        start(params) {
          p = params;
          j = createJudge({ windowMs: p.knobs.windowMs });
          const first = beat.beatAt() + 2;
          targets = Array.from({ length: count(p) }, (_, k) => beat.timeOf(first + k * every));
          t0 = beat.now();
          (def.place || ((q) => q.workpiece.place(q.station.id)))(p, ctx);
          offs.push(mgInput.on('primary', ({ t }) => {
            if (done || i >= targets.length) return;
            const d = t - targets[i];
            if (Math.abs(d) > beat.spb * every * 0.5) return; // too far from any prompt: ignore
            const kind = j.hit(d, t);
            def.onHit?.(kind, i, p, t, ctx);
            sfx(def.sound || 'strike', { kind });
            i++;
          }));
          hint(`${mgInput.prompt('primary')} ${def.label || 'Strike'} when the ring closes`);
        },
        update(dt, t) {
          if (done) return;
          const now = beat.now();
          while (i < targets.length && now > targets[i] + p.knobs.windowMs / 1000) { j.miss(targets[i]); def.onHit?.('miss', i, p, targets[i], ctx); i++; }
          const k = Math.min(1, (now - t0) / Math.max(0.01, targets[targets.length - 1] - t0));
          def.tick?.(dt, t, p, k, ctx);
          if (i >= targets.length) {
            done = true;
            const result = { score: j.score(), judgements: j.judgements.map(({ t: tt, kind }) => ({ t: tt, kind })), flaws: [], stats: {} };
            def.apply?.(result, p);
            ctx.done(result);
            return;
          }
          const prev = i > 0 ? targets[i - 1] : t0;
          const span = Math.max(0.05, Math.min(beat.spb * every, targets[i] - prev));
          ring.set(Math.max(0, Math.min(1, 1 - (targets[i] - now) / span)), def.label || 'Strike');
        },
        autoplay(skill) {
          const bot = createBot(p.rng, skill);
          for (const tt of targets) bot.pressAt(tt);
        },
        dispose() { for (const o of offs) o(); offs = []; j?.dispose(); ring.hide(); hint(null); def.dispose?.(p, ctx); },
      };
      return self;
    },
    // Headless: the same bot error model, no rendering, instant result.
    simulate(params, skill) {
      const bot = createBot(params.rng, skill);
      const judgements = [];
      for (let k = 0; k < count(params); k++) {
        const kind = bot.lapse() ? 'miss' : judgeKind(bot.errMs(), params.knobs.windowMs);
        judgements.push({ t: k, kind });
      }
      const result = { score: scoreOf(judgements), judgements, flaws: [], stats: {} };
      def.apply?.(result, params);
      return result;
    },
  };
}
