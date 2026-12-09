// Minigame contract (copy, rename to the step's minigame id, drop the underscore).
// Registry fields: id, step (data/steps.js id), station, title, keys (intro card prompts).
// create(ctx) -> { start(params), update(dt, t), dispose(), autoplay(skill) }; end with ctx.done(result)
// (or return the result from update). result = { score 0..1, judgements: [{ t, kind }], flaws: [], stats: {} }.
// ctx    = { scene, camera, ui, events, beat, hands, player, kit, input (mg.input), sfx, done }
// params = { weapon, weaponDef, step, stepId, knobs { windowMs, speed, duration, durationMul }, tools,
//            beat, workpiece (game workpiece), station (def: anchors + setters), hands, rng, seed, order }
// Optional simulate(params, skill) -> result with no rendering (balance runs).
export default {
  id: 'example',
  step: 'forge',
  station: 'anvil',
  title: 'Example',
  keys: [{ kind: 'primary', label: 'Strike' }],
  create(ctx) {
    const { kit, input, beat } = ctx;
    let p, judge, target, off;
    return {
      start(params) {
        p = params;
        p.workpiece.place(p.station.id);                       // lay the blade on this station
        judge = kit.createJudge({ windowMs: p.knobs.windowMs });
        target = beat.timeOf(beat.beatAt() + 2);               // one strike, two beats from now
        off = input.on('primary', ({ t }) => { judge.hit(t - target, t); finish(); });
      },
      update() {
        kit.ring.set(1 - Math.max(0, target - beat.now()) / (beat.spb * 2));
        if (beat.now() > target + p.knobs.windowMs / 1000 && !judge.judgements.length) { judge.miss(target); finish(); }
      },
      autoplay(skill) { kit.createBot(p.rng, skill).pressAt(target); },
      dispose() { off?.(); judge?.dispose(); kit.ring.hide(); },
    };
    function finish() { ctx.done({ score: judge.score(), judgements: judge.judgements, flaws: [], stats: {} }); }
  },
};
