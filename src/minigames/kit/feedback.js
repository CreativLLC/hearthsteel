// Judgement popups (PERFECT / GOOD / MISS: color, scale punch, sound slot), the combo counter, and
// sfx(name, opts): emits 'sfx' on the bus; audio/sfxlive.js plays it (names: audio/sfx.js MAP).
import { el } from './style.js';
import { tb } from './timebase.js';
import { events } from '../../core/events.js';
import { judge as judgeKind, judgementValue } from '../../game/scoring.js';

export function sfx(name, opts = {}) { events.emit('sfx', opts.at != null ? { name, ...opts, at: tb.toReal(opts.at) } : { name, ...opts }); }
// held sound: const h = sfx.loop('grind' | 'whet' | 'strop' | 'chisel' | 'hum' | 'quench' | 'wheel' | 'water', opts);
// h.set({...}); h.stop(). A no-op handle until audio is unlocked (audio/sfxlive.js fills it in).
sfx.loop = (name, opts = {}) => { const handle = { set() {}, stop() {} }; events.emit('sfx:loop', { name, opts, handle }); return handle; };

const LABEL = { perfect: 'Perfect', good: 'Good', miss: 'Miss' };

// Show a popup. at = optional screen fractions { x, y }.
export function popup(kind, { at, text } = {}) {
  const d = el(`mg-judge ${kind}`, text ?? LABEL[kind] ?? kind);
  if (at) { d.style.left = `${at.x * 100}%`; d.style.top = `${at.y * 100}%`; }
  setTimeout(() => d.remove(), 800);
  sfx(`judge-${kind}`);
  return d;
}

// A judge that records judgements, keeps the combo and shows the popups:
//   const j = createJudge({ windowMs }); j.hit(offsetSec, t) -> 'perfect'|'good'|'miss'; j.miss(t);
//   j.judgements, j.score(), j.combo, j.dispose()
export function createJudge({ windowMs = 110, popups = true, combo = true } = {}) {
  const list = [];
  let comboN = 0, best = 0;
  const comboEl = combo ? el('mg-combo', '') : null;
  if (comboEl) comboEl.style.opacity = 0;
  const showCombo = () => {
    if (!comboEl) return;
    comboEl.style.opacity = comboN >= 3 ? 1 : 0;
    if (comboN >= 3) comboEl.innerHTML = `<b>${comboN}</b>combo`;
  };
  const add = (kind, t, offsetMs = null) => {
    list.push({ t, kind, offsetMs });
    comboN = kind === 'miss' ? 0 : comboN + 1; best = Math.max(best, comboN);
    if (popups) popup(kind);
    showCombo();
    return kind;
  };
  return {
    windowMs,
    judgements: list,
    get combo() { return comboN; },
    get bestCombo() { return best; },
    hit(offsetSec, t) { const ms = offsetSec * 1000; return add(judgeKind(ms, windowMs), t, Math.round(ms)); },
    miss(t) { return add('miss', t); },
    add,
    score() { return list.length ? list.reduce((a, j) => a + judgementValue(j.kind), 0) / list.length : 0; },
    dispose() { comboEl?.remove(); },
  };
}
