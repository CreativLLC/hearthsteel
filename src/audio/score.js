// The music, composed as data. Pure module (no Web Audio): node imports it for the note checks.
// Phrase language (one string per line of music, bars split by '|', each bar must sum to 4 beats):
//   <note><octave>/<len>[marks]   e.g. "D4/q F#4/de r/h"
//   len: w 4, dh 3, h 2, dq 1.5, q 1, de .75, e .5, s .25 (beats)
//   marks: '>' accent, '~' trill (upper neighbour in the mode), '^' grace from above, '_' grace from below
// All tracks are in D: workshop + rush in D Dorian (its B-section leans on G Mixolydian, same notes),
// shop in D Mixolydian. Tempo 84 bpm, 4/4: the beat clock runs at the same tempo.
import { prng } from './dsp.js';

export const BPM = 84;
export const MODES = {
  dorian: { name: 'D Dorian', pcs: [2, 4, 5, 7, 9, 11, 0] },
  mixolydian: { name: 'D Mixolydian', pcs: [2, 4, 6, 7, 9, 11, 0] },
};
const LEN = { w: 4, dh: 3, h: 2, dq: 1.5, q: 1, de: 0.75, e: 0.5, s: 0.25 };
const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midiOf(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name); if (!m) throw new Error('bad note ' + name);
  return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const inMode = (midi, mode) => MODES[mode].pcs.includes(((midi % 12) + 12) % 12);
export function stepInMode(midi, mode, dir) { let m = midi + dir; while (!inMode(m, mode)) m += dir; return m; }

// parse one line into notes { p (null = rest), b, d, acc, orn } with a bar-length check
export function parse(str, label = '') {
  const out = []; let b = 0, barStart = 0, bar = 0;
  for (const tok of str.trim().split(/\s+/)) {
    if (tok === '|') { if (Math.abs(b - barStart - 4) > 1e-6) throw new Error(`${label} bar ${bar + 1} has ${b - barStart} beats`); barStart = b; bar++; continue; }
    const m = /^(r|[A-G][#b]?\d)\/(w|dh|h|dq|q|de|e|s)([~^_>]*)$/.exec(tok); if (!m) throw new Error(`${label}: bad token ${tok}`);
    const d = LEN[m[2]];
    if (m[1] !== 'r') out.push({ p: midiOf(m[1]), b, d, acc: m[3].includes('>'), orn: m[3].includes('~') ? 'trill' : m[3].includes('^') ? 'up' : m[3].includes('_') ? 'down' : null });
    b += d;
  }
  if (Math.abs(b - barStart - 4) > 1e-6) throw new Error(`${label} last bar has ${b - barStart} beats`);
  return { notes: out, beats: b };
}

// ---------------- themes ----------------
// Workshop theme A: an 8-bar period. Bars 1-4 ask (end on A over Am), bars 5-8 answer (home on D).
const A = {
  mel: 'D4/q E4/e F4/e A4/q G4/e F4/e | E4/dq C4/e E4/q G4/q | F4/e G4/e A4/q D5/q C5/e A4/e | A4/h G4/e F4/e E4/q | D4/q E4/e F4/e A4/q D5/q | B4/dq A4/e G4/q B4/q | C5/q B4/e A4/e G4/q E4/q | F4/e E4/e~ D4/dh',
  chords: ['Dm', 'C', 'Dm', 'Am', 'Dm', 'G', 'C', 'Dm'],
};
// A': same question with a new ending, the answer climbs and lands on the high D
const A2 = {
  mel: 'D4/q E4/e F4/e A4/q G4/e F4/e | E4/dq C4/e E4/q G4/q | F4/e G4/e A4/q D5/q E5/e D5/e | C5/q A4/q E4/h | D4/q E4/e F4/e A4/q D5/e E5/e | F5/q E5/e D5/e B4/q G4/q | E5/q D5/e C5/e D5/q C5/e~ A4/e | D5/dh r/q',
  chords: ['Dm', 'C', 'Dm', 'Am', 'Dm', 'G', 'C', 'Dm'],
};
// A'': the return. Bars 1-4 as A, the answer rises to the strongest cadence of the tune
const A3 = {
  mel: 'D4/q E4/e F4/e A4/q G4/e F4/e | E4/dq C4/e E4/q G4/q | F4/e G4/e A4/q D5/q^ C5/e A4/e | A4/h G4/e F4/e E4/q | D4/q E4/e F4/e A4/q D5/q | E5/dq D5/e C5/q B4/q | C5/e D5/e E5/q D5/q C5/q~ | D5/w',
  chords: ['Dm', 'C', 'Dm', 'Am', 'Dm', 'Am', 'C', 'Dm'],
};
// B: the bridge, brighter, moves to F and C (G Mixolydian colour), ends open on A
const B = {
  mel: 'A4/q C5/q F5/dq E5/e | D5/q C5/e D5/e E5/q G4/q | F5/dq E5/e D5/q A4/q | C5/q B4/e A4/e E5/h | A4/q C5/q F5/q G5/e F5/e | E5/dq D5/e C5/q E5/q | D5/e C5/e B4/e A4/e G4/q B4/q | A4/h G4/e F4/e E4/q',
  chords: ['F', 'C', 'Dm', 'Am', 'F', 'C', 'G', 'Am'],
};
// counter-melodies (lute, octave 3) for the reprise
const CA = 'A3/h F3/h | G3/h E3/q G3/q | A3/q F3/q D3/q F3/q | E3/h C3/q E3/q | F3/h A3/h | B3/h D4/q B3/q | C4/q B3/q A3/q G3/q | A3/h D3/h';
const CA3 = 'A3/h F3/h | G3/h E3/q G3/q | A3/q F3/q D3/q F3/q | E3/h C3/q E3/q | F3/h A3/h | C4/h E3/q A3/q | G3/q A3/q B3/q G3/q | A3/h D3/h';
const CB = 'F3/h C4/h | E3/h G3/h | D3/q F3/q A3/h | C4/h E3/h | F3/q A3/q C4/h | G3/h E3/h | D3/h B3/h | C4/h A3/h';
// interlude theme C (harp): the A motif (step, step, leap) turned toward F, then answered
const C = {
  mel: 'F5/q G5/e A5/e C6/h | B5/q A5/q E5/h | D5/q E5/e F5/e A5/dq G5/e | E5/w | F5/q G5/e A5/e C6/q D6/q | C6/dq B5/e A5/h | G5/q A5/e B5/e D6/q B5/q | F5/e E5/e D5/dh',
  chords: ['F', 'Am', 'Dm', 'C', 'F', 'Am', 'G', 'Dm'],
};
const C2 = {
  mel: 'F5/q G5/e A5/e C6/q A5/q | B5/q A5/e G5/e E5/h | D5/q E5/e F5/e A5/dq G5/e | E5/h C5/h | F5/q G5/e A5/e C6/q D6/q | E6/dq D6/e C6/q A5/q | G5/q F5/e E5/e D5/h | C5/q B4/q A4/h',
  chords: ['F', 'Am', 'Dm', 'C', 'F', 'Am', 'G', 'Am'],
};
// shop: a lilting tune in D Mixolydian (dotted rhythms), AA'BB'
const SA = {
  mel: 'D4/de E4/s F#4/q A4/de G4/s F#4/q | E4/de D4/s E4/q G4/q C5/q | B4/de A4/s G4/q D5/de C5/s B4/q | A4/dh r/q | D4/de E4/s F#4/q A4/de B4/s C5/q | E5/de D5/s C5/q G4/q E4/q | D5/de C5/s B4/q A4/de G4/s E4/q | D4/dh r/q',
  chords: ['D', 'C', 'G', 'D', 'D', 'C', 'G', 'D'],
};
const SA2 = {
  mel: 'D4/de E4/s F#4/q A4/de G4/s F#4/q | E4/de D4/s E4/q G4/q C5/q | B4/de A4/s G4/q D5/de C5/s B4/q | A4/h B4/q C5/q | D5/de E5/s F#5/q E5/de D5/s C5/q | E5/de D5/s C5/q G4/q E4/q | F#4/de G4/s A4/q C5/de B4/s G4/q | A4/q F#4/e E4/e D4/h',
  chords: ['D', 'C', 'G', 'D', 'D', 'C', 'G', 'D'],
};
const SB = {
  mel: 'G4/q B4/q D5/de E5/s D5/q | C5/de D5/s E5/q G5/h | D5/de E5/s F#5/q G5/q D5/q | A5/h F#5/q E5/q | G5/q F#5/e E5/e D5/q B4/q | C5/de D5/s E5/q C5/q A4/q | C5/de B4/s A4/q G4/q E4/q | F#4/h A4/h',
  chords: ['G', 'C', 'G', 'D', 'G', 'Am', 'C', 'D'],
};
const SB2 = {
  mel: 'G4/q B4/q D5/de E5/s D5/q | C5/de D5/s E5/q G5/h | D5/de E5/s F#5/q G5/q D5/q | A5/h F#5/q E5/q | G5/q F#5/e E5/e D5/q B4/q | C5/de D5/s E5/q C5/q A4/q | E5/de D5/s C5/q B4/q C5/q~ | D5/dh r/q',
  chords: ['G', 'C', 'G', 'D', 'G', 'Am', 'C', 'D'],
};

// chord tones (root position, octave 3)
export const CHORDS = { Dm: [50, 53, 57], C: [48, 52, 55], Am: [45, 48, 52], G: [43, 47, 50], F: [41, 45, 48], Em: [40, 43, 47], D: [50, 54, 57] };
const bassRoot = (ch) => { let r = CHORDS[ch][0] - 12; while (r < 38) r += 12; while (r > 49) r -= 12; return r; };
// chord tones from a root near `lo` upward: [root, fifth, root+12, third+12, fifth+12, root+24]
function voicing(ch, lo) {
  const [r0, t0, f0] = CHORDS[ch]; let r = r0; while (r < lo) r += 12; while (r >= lo + 12) r -= 12;
  const up = (x, ref) => { while (x <= ref) x += 12; return x; };
  const f = up(f0, r), r2 = r + 12, t2 = up(t0, r2), f2 = up(f0, t2);
  return [r, f, r2, t2, f2, r2 + 12];
}

// ---------------- builders ----------------
function track(name, mode, bars) { return { name, mode, bpm: BPM, beats: bars * 4, bars, events: [], chords: new Array(bars).fill(null), sections: [], phrases: [] }; }
const add = (T, ev) => { T.events.push(ev); return ev; };

// melody: dynamics shaped over the phrase, ornaments resolved in the mode
function melody(T, bar, theme, inst, opts = {}) {
  const { notes, beats } = parse(theme.mel || theme, `${T.name}@${bar}`);
  const tr = opts.tr || 0, v0 = opts.v ?? 0.7, label = opts.label;
  const evs = (opts.vary ? divisions(notes, T.mode, opts.vary) : notes).map((n) => {
    const pos = n.b / beats, onBar = n.b % 4 === 0;
    const ev = { i: inst, p: n.p + tr, b: bar * 4 + n.b, d: n.d, v: Math.min(1, v0 * (0.88 + 0.16 * Math.sin(Math.PI * pos)) + (onBar ? 0.05 : 0) + (n.acc ? 0.1 : 0)), mel: true };
    if (n.div) ev.div = true;
    if (n.orn === 'trill') ev.trill = stepInMode(ev.p, T.mode, 1);
    if (n.orn === 'up') ev.grace = stepInMode(ev.p, T.mode, 1);
    if (n.orn === 'down') ev.grace = stepInMode(ev.p, T.mode, -1);
    if (inst === 'flute' && n.d <= 0.5) ev.legato = true;
    if (inst === 'lute') ev.stroke = n.b % 1 === 0 ? 'thumb' : 'finger'; // thumb on the beat, finger off it
    return add(T, ev);
  });
  if (theme.chords) theme.chords.forEach((c, i) => { T.chords[bar + i] = c; });
  if (label) T.phrases.push({ label, bar, bars: beats / 4, inst, notes: evs.map((e) => ({ p: e.p - tr, b: e.b - bar * 4, orn: !!(e.trill || e.grace) })) });
  return evs;
}
// seeded "divisions" (period practice for varying a repeat): fill some leaps of a third with a
// passing note, add graces on some long notes. Every added pitch is taken from the mode.
function divisions(notes, mode, seed) {
  const r = prng(seed), out = [];
  notes.forEach((n, i) => {
    const nx = notes[i + 1], gap = nx ? Math.abs(nx.p - n.p) : 0;
    if (nx && n.d === 1 && nx.b === n.b + 1 && (gap === 3 || gap === 4) && r() < 0.45) {
      const pass = stepInMode(n.p, mode, nx.p > n.p ? 1 : -1);
      out.push({ ...n, d: 0.5 }, { p: pass, b: n.b + 0.5, d: 0.5, acc: false, orn: null, div: true });
      return;
    }
    if (!n.orn && n.d >= 1.5 && r() < 0.4) { out.push({ ...n, orn: r() < 0.5 ? 'up' : 'down' }); return; }
    out.push(n);
  });
  return out;
}
function counter(T, bar, line, inst, v = 0.5, tr = 0) {
  parse(line, `${T.name}@${bar} counter`).notes.forEach((n) => add(T, { i: inst, p: n.p + tr, b: bar * 4 + n.b, d: n.d, v: v + (n.b % 4 === 0 ? 0.05 : 0), stroke: 'finger', cm: true }));
}
// bass line on the lute's low courses from the chord plan: this is what carries the beat
function bass(T, bar, bars, pattern = 'pulse', v = 0.62) {
  for (let k = bar; k < bar + bars; k++) {
    const ch = T.chords[k]; if (!ch) continue; const r = bassRoot(ch), b = k * 4;
    if (pattern === 'pulse') { add(T, { i: 'bass', p: r, b, d: 1.8, v, lock: true }); add(T, { i: 'bass', p: r + 7, b: b + 2, d: 1.8, v: v * 0.78, lock: true }); }
    else if (pattern === 'walk') [0, 7, 12, 7].forEach((x, j) => add(T, { i: 'bass', p: r + x, b: b + j, d: 0.9, v: v * (j === 0 ? 1 : j === 2 ? 0.8 : 0.62), lock: j === 0 }));
    else if (pattern === 'root') add(T, { i: 'bass', p: r, b, d: 3.6, v, lock: true });
  }
}
// harp accompaniment figures over the chord plan
const HARP = {
  arp8: { at: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5], idx: [0, 1, 2, 3, 4, 3, 2, 1], v: [0.55, 0.34, 0.4, 0.36, 0.46, 0.34, 0.38, 0.32], lo: 57 },
  lilt: { at: [0, 0.75, 1, 2, 2.75, 3], idx: [0, 2, 3, 1, 3, 4], v: [0.55, 0.32, 0.42, 0.45, 0.32, 0.4], lo: 57 },
  low: { at: [0, 1, 2, 3], idx: [0, 1, 2, 1], v: [0.58, 0.34, 0.42, 0.32], lo: 50 },
};
function harpAcc(T, bar, bars, kind, vs = 1) {
  const P = HARP[kind];
  for (let k = bar; k < bar + bars; k++) {
    const ch = T.chords[k]; if (!ch) continue; const vo = voicing(ch, P.lo);
    P.at.forEach((a, j) => add(T, { i: 'harp', p: vo[P.idx[j]], b: k * 4 + a, d: 1, v: P.v[j] * vs, lock: a === 0, acc: true }));
  }
}
// lute chord: strummed (all strings, a few ms apart) or broken (quarter notes)
function strum(T, b, ch, v = 0.45, dir = 1, d = 2) {
  const vo = voicing(ch, 48).slice(0, 4); if (dir < 0) vo.reverse();
  vo.forEach((p, j) => add(T, { i: 'lute', p, b, d, v: v * (j === 0 ? 1 : 0.85), strumIdx: j, stroke: j === 0 ? 'thumb' : 'finger', acc: true }));
}
function luteBroken(T, bar, bars, v = 0.48) {
  for (let k = bar; k < bar + bars; k++) { const vo = voicing(T.chords[k], 48); [0, 1, 2, 3].forEach((x, j) => add(T, { i: 'lute', p: vo[[0, 1, 2, 1][j] + (j === 3 ? 2 : 0)], b: k * 4 + j, d: 1.1, v: v * (j === 0 ? 1.1 : 0.85), stroke: j === 0 ? 'thumb' : 'finger', lock: j === 0, acc: true })); }
}
const drone = (T, bar, bars, v = 1, fadeIn = 2.5, fadeOut = 2.5) => add(T, { i: 'drone', p: [38, 45], b: bar * 4, d: bars * 4, v, fadeIn, fadeOut });
const bell = (T, bar, beat, note, v = 0.6) => add(T, { i: 'bell', p: midiOf(note) + 12, b: bar * 4 + beat, d: 4, v, acc: true });
function frameDrum(T, bar, bars, v = 0.5) {
  for (let k = bar; k < bar + bars; k++) {
    add(T, { i: 'drum', k: 'T', b: k * 4, d: 1, v, lock: true });
    add(T, { i: 'drum', k: 't', b: k * 4 + 2, d: 1, v: v * 0.6 });
    add(T, { i: 'drum', k: 't', b: k * 4 + 3.5, d: 0.5, v: v * 0.45 });
  }
}
const section = (T, name, bar, bars, info) => T.sections.push({ name, bar, bars, info });

// ---------------- WORKSHOP: calm night by the fire (118 bars, ~5:37 at 84 bpm) ----------------
function buildWorkshop(seed) {
  const T = track('workshop', 'dorian', 118);
  // intro (4): drone wakes, lute breaks the chords
  section(T, 'intro', 0, 4, 'drone + lute broken chords');
  ['Dm', 'C', 'Dm', 'Dm'].forEach((c, i) => { T.chords[i] = c; });
  luteBroken(T, 0, 4, 0.5); drone(T, 0, 4, 0.8, 4, 0.2); bass(T, 0, 4, 'root', 0.55);
  // I. lute-led (32): AABA on the lute with its own bass, drone underneath
  section(T, 'I lute', 4, 32, 'lute melody AA\'BA\'\' + lute bass + drone');
  drone(T, 4, 32, 0.8, 0.2, 2);
  melody(T, 4, A, 'lute', { v: 0.72, label: 'A' }); melody(T, 12, A2, 'lute', { v: 0.72, label: "A'" });
  melody(T, 20, B, 'lute', { v: 0.74, label: 'B' }); melody(T, 28, A3, 'lute', { v: 0.72, label: "A''" });
  bass(T, 4, 32, 'pulse', 0.6);
  [12, 20, 28].forEach((b) => strum(T, b, T.chords[b], 0.36));
  bell(T, 35, 0, 'D6', 0.45);
  // II. flute over drone and harp (32): the tune moves to the recorder, harp breaks the chords
  section(T, 'II flute', 36, 32, 'flute melody AA\'BA\'\' + harp arpeggios + drone + bass');
  drone(T, 36, 32, 0.85, 2, 3);
  melody(T, 36, A, 'flute', { tr: 12, v: 0.68, vary: seed + 1, label: 'A' }); melody(T, 44, A2, 'flute', { tr: 12, v: 0.7, label: "A'" });
  melody(T, 52, B, 'flute', { tr: 12, v: 0.72, vary: seed + 2, label: 'B' }); melody(T, 60, A3, 'flute', { tr: 12, v: 0.7, vary: seed + 3, label: "A''" });
  harpAcc(T, 36, 32, 'arp8', 0.9); bass(T, 36, 32, 'pulse', 0.5);
  // III. interlude (16): harp alone with the bells, quiet
  section(T, 'III harp+bells', 68, 16, 'harp theme C C\' + low harp pulse + bells');
  melody(T, 68, C, 'harp', { v: 0.72, label: 'C' }); melody(T, 76, C2, 'harp', { v: 0.72, vary: seed + 4, label: "C'" });
  harpAcc(T, 68, 16, 'low', 1.05);
  bell(T, 68, 0, 'F6', 0.5); bell(T, 71, 0, 'C6', 0.4); bell(T, 75, 2, 'D6', 0.45); bell(T, 79, 0, 'E6', 0.4); bell(T, 83, 0, 'A5', 0.45);
  drone(T, 80, 4, 0.5, 6, 0.3);
  // IV. reprise (32 + 2 tail): flute tune, lute counter-melody, harp, drone, walking bass, frame drum
  section(T, 'IV reprise', 84, 34, 'flute AA\'BA\'\' + lute counter-melody + harp + drone + walking bass + frame drum');
  drone(T, 84, 34, 0.9, 0.3, 3);
  melody(T, 84, A, 'flute', { tr: 12, v: 0.74, vary: seed + 5, label: 'A' }); counter(T, 84, CA, 'lute', 0.6);
  melody(T, 92, A2, 'flute', { tr: 12, v: 0.76, vary: seed + 6, label: "A'" }); counter(T, 92, CA, 'lute', 0.6);
  melody(T, 100, B, 'flute', { tr: 12, v: 0.78, label: 'B' }); counter(T, 100, CB, 'lute', 0.62);
  melody(T, 100, B, 'harp', { v: 0.42, tr: 0 }); // harp doubles the bridge an octave below the flute
  melody(T, 108, A3, 'flute', { tr: 12, v: 0.78, vary: seed + 7, label: "A''" }); counter(T, 108, CA3, 'lute', 0.62);
  harpAcc(T, 84, 16, 'arp8', 0.9); harpAcc(T, 108, 8, 'arp8', 0.95);
  bass(T, 84, 32, 'walk', 0.58); frameDrum(T, 92, 24, 0.62);
  // tail (2): home chord rings out, then the intro starts again (seamless: Dm -> Dm)
  T.chords[116] = 'Dm'; T.chords[117] = 'Dm';
  strum(T, 116 * 4, 'Dm', 0.5); bass(T, 116, 2, 'root', 0.55); bell(T, 116, 0, 'D6', 0.5); bell(T, 116, 2, 'A5', 0.35);
  harpAcc(T, 117, 1, 'low', 0.8);
  return T;
}

// ---------------- RUSH layer: same length and chord plan as workshop, bar-aligned ----------------
function buildRush(W) {
  const T = track('rush', W.mode, W.bars); T.chords = W.chords.slice();
  const fig = [0, 2, 1, 2, 3, 2, 1, 2];
  for (let k = 0; k < W.bars; k++) {
    const b = k * 4, ch = W.chords[k] || 'Dm', vo = voicing(ch, 48);
    // bodhran + frame drum: low strokes on 1 and 3, tips between, a roll into every 4th bar
    add(T, { i: 'drum', k: 'B', b, d: 1, v: 0.9, lock: true });
    add(T, { i: 'drum', k: 't', b: b + 1, d: 0.5, v: 0.45 }); add(T, { i: 'drum', k: 't', b: b + 1.5, d: 0.5, v: 0.32 });
    add(T, { i: 'drum', k: 'B', b: b + 2, d: 1, v: 0.75 }); add(T, { i: 'drum', k: 't', b: b + 2.5, d: 0.5, v: 0.35 });
    add(T, { i: 'drum', k: 'T', b: b + 3, d: 0.5, v: 0.62 });
    if (k % 4 === 3) [0, 1, 2].forEach((j) => add(T, { i: 'drum', k: 't', b: b + 3.5 + j / 6, d: 0.2, v: 0.3 + j * 0.08 }));
    else add(T, { i: 'drum', k: 't', b: b + 3.5, d: 0.5, v: 0.38 });
    // busier lute: running eighths over the chord, thumb on the beat, finger off it
    fig.forEach((x, j) => add(T, { i: 'lute', p: vo[x], b: b + j / 2, d: 0.6, v: j % 2 ? 0.38 : 0.5, stroke: j % 2 ? 'finger' : 'thumb', acc: true }));
    // trompette buzz on every beat, the dance accent on 2 and 4
    [0.5, 0.85, 0.5, 0.85].forEach((v, j) => add(T, { i: 'buzz', p: 50, b: b + j, d: 0.32, v, lock: j === 0 }));
  }
  T.sections.push({ name: 'rush', bar: 0, bars: W.bars, info: 'bodhran + frame drum, lute eighths, trompette' });
  return T;
}

// ---------------- SHOP: between nights, lilting, D Mixolydian (32 bars, ~91 s) ----------------
function buildShop(seed) {
  const T = track('shop', 'mixolydian', 32);
  section(T, 'A', 0, 16, 'flute tune, then harp takes it');
  melody(T, 0, SA, 'flute', { tr: 12, v: 0.7, label: 'A' }); harpAcc(T, 0, 8, 'lilt', 0.85);
  melody(T, 8, SA2, 'harp', { tr: 12, v: 0.7, vary: seed + 11, label: "A'" }); harpAcc(T, 8, 8, 'low', 0.8);
  section(T, 'B', 16, 16, 'flute bridge, harp lilt, frame drum tips');
  melody(T, 16, SB, 'flute', { tr: 12, v: 0.72, label: 'B' }); melody(T, 24, SB2, 'flute', { tr: 12, v: 0.72, vary: seed + 12, label: "B'" });
  harpAcc(T, 16, 16, 'lilt', 0.85);
  bass(T, 0, 32, 'pulse', 0.5);
  for (let k = 16; k < 32; k++) { add(T, { i: 'drum', k: 't', b: k * 4, d: 1, v: 0.42, lock: true }); add(T, { i: 'drum', k: 't', b: k * 4 + 2, d: 1, v: 0.3 }); }
  bell(T, 31, 0, 'D6', 0.45); bell(T, 15, 0, 'A5', 0.35);
  return T;
}

// ---------------- STINGERS (written in D Dorian, mapped to the playing mode) ----------------
function buildStingers() {
  const S = {};
  const st = (name, beats) => (S[name] = { name, beats, events: [] });
  const n = (s, i, note, b, d, v, extra = {}) => s.events.push({ i, p: typeof note === 'string' ? midiOf(note) : note, b, d, v, ...extra });
  let s = st('masterwork', 6);
  ['D4', 'F4', 'A4', 'D5', 'E5', 'F5', 'A5', 'D6'].forEach((x, j) => n(s, 'harp', x, j * 0.25, 1, 0.55 + j * 0.04));
  ['D3', 'A3', 'D4', 'E4', 'A4', 'D5'].forEach((x, j) => n(s, 'harp', x, 2 + j * 0.03, 4, 0.6));
  n(s, 'bell', 'D7', 2, 4, 0.75); n(s, 'bell', 'A7', 2.5, 4, 0.5); n(s, 'bell', 'D7', 3.5, 4, 0.4);
  n(s, 'flute', 'A5', 2, 3.5, 0.75); n(s, 'bass', 'D2', 2, 3.5, 0.65);
  s = st('levelup', 3);
  ['D5', 'E5', 'F5', 'A5'].forEach((x, j) => n(s, 'flute', x, j * 0.25, 0.25, 0.7, { legato: true }));
  n(s, 'flute', 'D6', 1, 1.5, 0.8); n(s, 'bell', 'D7', 1, 3, 0.6);
  ['D4', 'A4', 'D5'].forEach((x, j) => n(s, 'harp', x, 1 + j * 0.04, 2, 0.5));
  s = st('order-done', 3);
  ['C3', 'G3', 'C4', 'E4'].forEach((x, j) => n(s, 'lute', x, j * 0.03, 1, 0.5, { stroke: j ? 'finger' : 'thumb' }));
  n(s, 'harp', 'E5', 0, 1, 0.5);
  ['D3', 'A3', 'D4', 'F4'].forEach((x, j) => n(s, 'lute', x, 1 + j * 0.03, 2, 0.55, { stroke: j ? 'finger' : 'thumb' }));
  n(s, 'harp', 'D5', 1, 2, 0.55); n(s, 'bass', 'D2', 1, 1.8, 0.55);
  s = st('night-end', 9);
  ['A5', 'G5', 'F5', 'E5', 'D5'].forEach((x, j) => n(s, 'harp', x, j * 0.5, 1, 0.6 - j * 0.03));
  n(s, 'harp', 'C5', 2.5, 1, 0.55); n(s, 'harp', 'A4', 3, 1, 0.55);
  ['D3', 'A3', 'D4', 'F4', 'A4'].forEach((x, j) => n(s, 'harp', x, 4 + j * 0.06, 4, 0.55));
  n(s, 'bell', 'D7', 4, 4, 0.55); n(s, 'bell', 'A6', 5, 4, 0.35);
  s.events.push({ i: 'drone', p: [38, 45], b: 0, d: 8, v: 0.7, fadeIn: 1.2, fadeOut: 3.5 });
  return S;
}
// map a stinger into the mode of the playing track (F -> F# for Mixolydian)
export function stingerEvents(S, mode) {
  return S.events.map((e) => {
    const fix = (p) => (inMode(p, mode) ? p : stepInMode(p, mode, 1));
    return { ...e, p: Array.isArray(e.p) ? e.p.map(fix) : fix(e.p) };
  });
}

export function buildScore(seed = 1) {
  const workshop = buildWorkshop(seed), rush = buildRush(workshop), shop = buildShop(seed);
  for (const T of [workshop, rush, shop]) {
    T.events.forEach((e) => { if (e.strumIdx) e.b += e.strumIdx * 0.022; }); // strum spread (~16 ms per string)
    T.events.sort((a, b) => a.b - b.b);
  }
  return { tracks: { workshop, rush, shop }, stingers: buildStingers(), bpm: BPM };
}
