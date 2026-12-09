#!/usr/bin/env node
// Phase 4 music check by numbers (we cannot listen). Usage: node tools/audio-check.mjs [--quick]
// 1. Score statistics in node (src/audio/score.js): out-of-mode notes, phrase map, similarity of repeats.
// 2. Offline renders in headless Chromium (OfflineAudioContext, same graph/instruments/scheduler as
//    the game; page src/dev/audio-render.html on the shared dev server, under the shared browser
//    lock shots/.browser.lock): WAVs in shots/audio/, peak, loudness (BS.1770), short-term range,
//    loudness per section (swing), spectral band per instrument stem, beat lock of clock-locked notes.
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const quick = process.argv.includes('--quick');
const sfxMode = process.argv.includes('--sfx'); // Phase 4 B: sound effects + ambience check (see sfxCheck below)

// re-run under the shared browser lock (one browser at a time across all helpers)
if (!process.env.HS_BROWSER_LOCKED) {
  execFileSync(`${root}/tools/dev.sh`, ['start'], { stdio: 'ignore' });
  const r = spawnSync('flock', ['-w', '600', `${root}/shots/.browser.lock`, process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, HS_BROWSER_LOCKED: '1' } });
  process.exit(r.status ?? 1);
}

const { buildScore, inMode, MODES, BPM } = await import(`${root}/src/audio/score.js`);
const f1 = (x) => (x == null || Number.isNaN(x) ? '  -  ' : x.toFixed(1));
if (sfxMode) { await sfxCheck(); process.exit(0); }

// ---------------- 1. score statistics ----------------
const S = buildScore(1);
console.log(`\n== SCORE (tempo ${BPM} bpm, 4/4) ==`);
for (const [name, T] of Object.entries(S.tracks)) {
  const mel = T.events.filter((e) => e.mel), orn = mel.filter((e) => e.trill != null || e.grace != null);
  const pitched = T.events.filter((e) => e.p != null && !Array.isArray(e.p));
  const oomMel = mel.filter((e) => !inMode(e.p, T.mode) || (e.trill != null && !inMode(e.trill, T.mode)) || (e.grace != null && !inMode(e.grace, T.mode)));
  const oomAll = pitched.filter((e) => !inMode(e.p, T.mode));
  console.log(`${name}: ${MODES[T.mode].name}, ${T.bars} bars = ${((T.beats * 60) / BPM).toFixed(0)} s loop, ${T.events.length} notes, melody ${mel.length} (ornamented ${orn.length}, divisions ${mel.filter((e) => e.div).length}); out-of-mode melody ${oomMel.length}, all voices ${oomAll.length}`);
  if (T.sections.length > 1) console.log('  form: ' + T.sections.map((s) => `${s.name} [bars ${s.bar + 1}-${s.bar + s.bars}]`).join(' | '));
  if (!T.phrases.length) continue;
  // phrase map + similarity: Jaccard of (onset, pitch) pairs, ornaments count as extra notes
  const key = (n) => `${n.b.toFixed(2)}:${n.p}`;
  const sim = (a, b) => { const A = new Set(a.notes.map(key)), B = new Set(b.notes.map(key)); let i = 0; for (const k of A) if (B.has(k)) i++; const ornA = a.notes.filter((n) => n.orn).length, ornB = b.notes.filter((n) => n.orn).length; return i / (A.size + B.size - i + Math.abs(ornA - ornB)); };
  const halves = (p, h) => ({ notes: p.notes.filter((n) => (h ? n.b >= 16 : n.b < 16)).map((n) => ({ ...n, b: n.b - (h ? 16 : 0) })) });
  const first = {}, rows = [];
  for (const p of T.phrases) {
    const fam = p.label[0], f = first[fam];
    const s = f ? sim(f, p) : 1;
    const sa = f ? sim(halves(f, 0), halves(p, 0)) : 1, sb = f ? sim(halves(f, 1), halves(p, 1)) : 1;
    rows.push(`  bar ${String(p.bar + 1).padStart(3)}-${String(p.bar + p.bars).padEnd(3)} ${p.label.padEnd(3)} ${p.inst.padEnd(5)} similarity to the first ${fam}: whole ${s.toFixed(2)}, ask (4 bars) ${sa.toFixed(2)}, answer (4 bars) ${sb.toFixed(2)}`);
    if (!f) first[fam] = p;
  }
  console.log('  phrase map (8-bar periods, each 4 bars ask + 4 bars answer):\n' + rows.join('\n'));
}

// ---------------- 2. offline renders ----------------
const { chromium } = await import('playwright');
const outDir = `${root}/shots/audio`; mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://127.0.0.1:5173/src/dev/audio-render.html');
  await page.waitForFunction(() => window.__ready, null, { timeout: 30000 });
  const spb = 60 / BPM, bar = 4 * spb;
  const jobs = [
    { what: 'workshop', seconds: 60, stems: true, lock: true, wav: 'workshop' },
    { what: 'workshop+rush', seconds: 60, stems: true, lock: true, wav: 'workshop+rush' },
    { what: 'rush', seconds: 60, stems: true, lock: true, wav: 'rush' },
    { what: 'shop', seconds: 60, stems: true, lock: true, wav: 'shop' },
    ...['masterwork', 'levelup', 'order-done', 'night-end'].map((s) => ({ what: 'stinger:' + s, seconds: s === 'night-end' ? 9 : 6, stems: false, wav: 'stinger-' + s })),
  ];
  if (quick) jobs.splice(1, 3);
  // per-section loudness (24 s from the start of each section) for the swing check
  const secJobs = [];
  if (!quick) {
    for (const s of S.tracks.workshop.sections) if (s.bars >= 8) {
      secJobs.push({ what: 'workshop', offsetBeats: s.bar * 4, seconds: 24, sec: 'workshop ' + s.name, stems: true });
      secJobs.push({ what: 'workshop+rush', offsetBeats: s.bar * 4, seconds: 24, sec: 'w+rush ' + s.name });
    }
    for (const s of S.tracks.shop.sections) secJobs.push({ what: 'shop', offsetBeats: s.bar * 4, seconds: 24, sec: 'shop ' + s.name });
  }
  const res = [];
  for (const j of jobs) {
    const r = await page.evaluate((job) => window.__render(job), j);
    if (r.wav) {
      const pcm = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44);
      h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
      h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
      writeFileSync(`${outDir}/${j.wav}.wav`, Buffer.concat([h, pcm])); delete r.wav;
    }
    res.push(r);
  }
  const secs = [];
  for (const j of secJobs) { const r = await page.evaluate((job) => window.__render(job), j); secs.push({ ...r, sec: j.sec }); }

  console.log('\n== RENDERS (music slider at the game default 0.7) -> shots/audio/*.wav ==');
  console.log('what               peak dBFS  LUFS-I  ST min..max  LRA   beat-lock n / mean / max ms   render ms');
  for (const r of res) console.log(`${r.what.padEnd(18)} ${f1(r.peakDb).padStart(8)}  ${f1(r.lufs).padStart(6)}  ${f1(r.stMin)}..${f1(r.stMax)}  ${f1(r.lra).padStart(4)}   ${r.lock ? `${r.lock.n} / ${r.lock.meanMs.toFixed(3)} / ${r.lock.maxMs.toFixed(3)}` : '-'}   ${r.renderMs}${r.lock ? '   by voice (ms): ' + JSON.stringify(r.lock.by) : ''}`);
  if (secs.length) {
    console.log('\n== LOUDNESS PER SECTION (24 s each) ==');
    const groups = {};
    for (const s of secs) { const g = s.sec.split(' ')[0]; (groups[g] = groups[g] || []).push(s); console.log(`${s.sec.padEnd(28)} ${f1(s.lufs)} LUFS  peak ${f1(s.peakDb)}`); }
    for (const [g, l] of Object.entries(groups)) { const v = l.map((x) => x.lufs); console.log(`  swing ${g}: ${(Math.max(...v) - Math.min(...v)).toFixed(1)} dB`); }
  }
  console.log('\n== SPECTRAL BAND PER INSTRUMENT STEM (dry, Hz) ==');
  for (const r of [...res, ...secs]) if (r.stems) {
    console.log((r.sec || r.what) + ':');
    for (const [k, s] of Object.entries(r.stems).sort((a, b) => a[1].centroid - b[1].centroid)) console.log(`  ${k.padEnd(6)} centroid ${Math.round(s.centroid).toString().padStart(5)}   10-90%: ${Math.round(s.p10)}-${Math.round(s.p90)}   level ${f1(s.rmsDb)} dB`);
  }
} finally {
  await browser.close();
}
console.log(errors.length ? '\nPAGE ERRORS:\n' + errors.join('\n') : '\npage errors: 0');

// ======================= SFX CHECK (node --sfx) =======================
// 1. every sfx name used in src/ (static scan) vs the engine's MAP: must be 100%
// 2. each effect rendered dry (pure synth, one variant, name gain applied) to shots/audio/sfx/*.wav
//    with duration, peak, RMS, loudness, spectral centroid and 10-90% band
// 3. the hammer set: ring pitch + decay by temperature band and by weapon (playback rate)
// 4. the 20 s busy forge scene in headless Chromium through the game graph: peak, LUFS, hammer beat lock
async function sfxCheck() {
  const { readdirSync, readFileSync, statSync } = await import('node:fs');
  const { MAP, SFX_NAMES } = await import(`${root}/src/audio/sfx.js`);
  const { renderSfx, renderHammer, HAMMER_BANDS, SFX_SR } = await import(`${root}/src/audio/sfxsynth.js`);
  const { prng } = await import(`${root}/src/audio/dsp.js`);
  const { loudness, spectrum } = await import(`${root}/src/audio/analysis.js`);
  const SR = SFX_SR, out = `${root}/shots/audio/sfx`; mkdirSync(out, { recursive: true });
  // ---- 1. names in code ----
  const files = []; const walk = (d) => { for (const f of readdirSync(d)) { const q = `${d}/${f}`; if (statSync(q).isDirectory()) walk(q); else if (f.endsWith('.js')) files.push(q); } };
  for (const d of ['minigames', 'game', 'ui', 'player', 'audio', 'world', 'core']) walk(`${root}/src/${d}`);
  const found = new Map();
  for (const f of files) {
    const src = readFileSync(f, 'utf8'), rel = f.slice(root.length + 1);
    for (const m of src.matchAll(/\bsfx\(([^,)]*)/g)) {
      const arg = m[1].replace(/[=!]==\s*'[^']*'/g, '');
      if (arg.includes('judge-${')) ['perfect', 'good', 'miss'].forEach((k) => found.set(`judge-${k}`, rel));
      for (const l of arg.matchAll(/'([a-z][a-z0-9-]*)'/g)) found.set(l[1], rel);
    }
    for (const m of src.matchAll(/emit\('sfx',\s*\{\s*name:\s*([^,}]*)/g)) for (const l of m[1].matchAll(/'([a-z][a-z0-9-]*)'/g)) found.set(l[1], rel);
  }
  const names = [...found.keys()].sort(), missing = names.filter((n) => !MAP[n]);
  console.log(`\n== SFX NAMES IN CODE: ${names.length - missing.length} / ${names.length} implemented (engine MAP has ${SFX_NAMES.length}) ==`);
  console.log(names.map((n) => `${MAP[n] ? 'ok ' : 'MISSING '}${n}`).join(', '));
  // ---- 2. each effect ----
  const wav = (file, x) => { const pcm = Buffer.alloc(x.length * 2); for (let i = 0; i < x.length; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x[i] * 32767))), i * 2);
    const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); writeFileSync(file, Buffer.concat([h, pcm])); };
  const sample = { kind: 'perfect', heat: 1000, weapon: 'sword', element: 'fire', medium: 'water', level: 0.8, power: 0.9, zone: 'sweet', tension: 0.6, phase: 'end', state: 'start', solid: true, amount: 0.8 };
  console.log('\n== EFFECTS (dry, one variant, name gain applied) -> shots/audio/sfx/*.wav ==');
  console.log('name                  dur s  peak dB  RMS dB  LUFS   centroid  band 10-90% Hz');
  for (const n of SFX_NAMES) {
    let specs = MAP[n](sample); if (!Array.isArray(specs)) specs = [specs];
    const plays = specs.filter((s) => s.r);
    if (!plays.length) { console.log(`${n.padEnd(21)} (held loop / control: ${specs.map((s) => s.loop || s.fx).join(', ')}, rendered in the busy scene)`); continue; }
    const parts = plays.map((s) => ({ x: renderSfx(s.r, s.sub ?? '', 0), g: Math.pow(10, s.db / 20), d: Math.floor(((s.delay || 0)) * SR) }));
    const len = Math.max(...parts.map((p) => p.x.length + p.d)), x = new Float32Array(len);
    for (const p of parts) for (let i = 0; i < p.x.length; i++) x[i + p.d] += p.x[i] * p.g;
    wav(`${out}/${n}.wav`, x);
    const sp = spectrum(x.length >= 4096 ? x : Float32Array.from({ length: 4096 }, (_, i) => x[i] || 0), SR), L = loudness([x, x], SR);
    let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
    console.log(`${n.padEnd(21)} ${(len / SR).toFixed(2).padStart(5)}  ${f1(20 * Math.log10(pk)).padStart(7)}  ${f1(sp.rmsDb).padStart(6)}  ${Number.isFinite(L.integrated) && L.integrated > -70 ? f1(L.integrated).padStart(5) : '  -  '}  ${String(Math.round(sp.centroid)).padStart(8)}  ${Math.round(sp.p10)}-${Math.round(sp.p90)}`);
  }
  // ---- 3. hammer pitch + decay ----
  const peakHz = (x, lo = 150, hi = 2500) => { const a = Math.floor(0.01 * SR), N = Math.floor(0.2 * SR); let best = 0, bf = 0;
    for (let f = lo; f < hi; f += 2) { let re = 0, im = 0; for (let n = 0; n < N && a + n < x.length; n++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N), ph = (2 * Math.PI * f * n) / SR; re += x[a + n] * w * Math.cos(ph); im += x[a + n] * w * Math.sin(ph); } const p = re * re + im * im; if (p > best) { best = p; bf = f; } } return bf; };
  const decay = (x) => { const H = Math.floor(0.005 * SR), env = []; for (let i = 0; i + H < x.length; i += H) { let s = 0; for (let j = 0; j < H; j++) s += x[i + j] ** 2; env.push(Math.sqrt(s / H)); }
    let pk = 0, pi = 0; env.forEach((v, i) => { if (v > pk) { pk = v; pi = i; } }); let last = pi; env.forEach((v, i) => { if (i > pi && v > pk * 0.01) last = i; }); return (last - pi) * 0.005; };
  const resample = (x, rate) => { const n = Math.floor(x.length / rate), y = new Float32Array(n); for (let i = 0; i < n; i++) { const p = i * rate, k = Math.floor(p), f = p - k; y[i] = (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f; } return y; };
  console.log('\n== HAMMER (blade ring = strongest partial 10-210 ms; decay = peak to -40 dB) ==');
  console.log('steel C   kind     ring Hz  blade decay s  full decay s (with anvil)');
  for (let b = 0; b < HAMMER_BANDS.length; b++) for (const k of ['perfect', 'good', 'miss']) {
    const bl = renderHammer(prng(11), b, k, { layers: 'blade' }), all = renderSfx('hammer', `${b}.${k}`, 0);
    console.log(`${String(HAMMER_BANDS[b].T).padEnd(9)} ${k.padEnd(8)} ${k === 'miss' ? '   -   ' : String(peakHz(bl)).padStart(7)}  ${k === 'miss' ? '      -     ' : decay(bl).toFixed(2).padStart(12)}  ${decay(all).toFixed(2).padStart(12)}`);
  }
  const W = { dagger: 1.22, sword: 1, spear: 1.08, axe: 0.92, longsword: 0.84 };
  console.log('by weapon at 870 C (good), via the playback rate the engine uses:');
  const base = renderHammer(prng(11), 2, 'good', { layers: 'blade' });
  for (const [w, r] of Object.entries(W)) { const y = resample(base, r); console.log(`  ${w.padEnd(10)} rate ${r.toFixed(2)}  ring ${peakHz(y, 150, 3000)} Hz  blade decay ${decay(y).toFixed(2)} s`); }
  // ---- 4. busy scene in the browser ----
  const { chromium } = await import('playwright');
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--disable-gpu', '--autoplay-policy=no-user-gesture-required'] });
  const errors = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    await page.goto('http://127.0.0.1:5173/src/dev/audio-render.html');
    await page.waitForFunction(() => window.__ready, null, { timeout: 30000 });
    const show = (label, r) => console.log(`${label.padEnd(26)} peak ${f1(r.peakDb)} dBFS  LUFS-I ${f1(r.lufs)}  short-term ${f1(r.stMin)}..${f1(r.stMax)}`);
    console.log('\n== BUSY FORGE SCENE (20 s, default sliders) -> shots/audio/sfx/busy-forge.wav ==');
    const r = await page.evaluate(() => window.__renderSfx({ seconds: 20, wav: true }));
    show('music + effects', r);
    const pcm = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
    writeFileSync(`${out}/busy-forge.wav`, Buffer.concat([h, pcm]));
    show('music only', await page.evaluate(() => window.__renderSfx({ seconds: 20, only: [] })));
    show('effects only', await page.evaluate(() => window.__renderSfx({ seconds: 20, music: false })));
    show('ambience only (fire bed)', await page.evaluate(() => window.__renderSfx({ seconds: 20, music: false, only: ['amb'] })));
    const L = r.lock.filter((v) => v != null).map(Math.abs);
    console.log(`hammer transient vs its beat (dry tap, ${L.length}/${r.lock.length} found): mean ${(L.reduce((a, b) => a + b, 0) / L.length).toFixed(3)} ms, max ${Math.max(...L).toFixed(3)} ms; late renders ${r.late}`);
  } finally { await browser.close(); }
  console.log(errors.length ? '\nPAGE ERRORS / WARNINGS:\n' + errors.join('\n') : '\npage errors: 0');
}
