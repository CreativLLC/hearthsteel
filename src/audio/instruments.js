// Instruments on Web Audio. One voice per note event, played into a "layer" (a track, the rush
// layer or a stinger) through per-instrument channel strips: pan -> layer dry, send -> layer reverb.
// Sampled-in-code instruments (lute, bass lute, harp, bells, drums) play cached buffers from dsp.js;
// flute, hurdy-gurdy drone and trompette buzz are live oscillator voices.
// Event: { i, p (midi or [midi]), b (beat), d (beats), v (0..1), stroke?, trill?: upperMidi, grace?: midi, k? (drum stroke) }
import { RENDER_SR, sampleFor, midiHz, prng } from './dsp.js';

// level (linear), reverb send, pan, stem name (offline analysis)
export const INST = {
  lute:  { gain: 0.5, send: 0.22, pan: -0.25, stem: 'lute' },
  bass:  { gain: 0.6, send: 0.12, pan: -0.08, stem: 'bass' },
  harp:  { gain: 0.55, send: 0.32, pan: 0.3, stem: 'harp' },
  flute: { gain: 0.42, send: 0.3, pan: 0.12, stem: 'flute' },
  drone: { gain: 0.085, send: 0.16, pan: 0, stem: 'drone' },
  buzz:  { gain: 0.6, send: 0.14, pan: -0.05, stem: 'buzz' },
  drum:  { gain: 0.4, send: 0.16, pan: -0.15, stem: 'drums' },
  bell:  { gain: 0.3, send: 0.42, pan: 0.35, stem: 'bells' },
};
export const STEMS = [...new Set(Object.values(INST).map((x) => x.stem))];

// cache key of the rendered buffer an event needs (null for live voices)
export function sampleKey(ev) {
  const L = ev.v > 0.62 ? 1 : 0;
  if (ev.i === 'lute') return `lute:${ev.p}:${L}:${ev.stroke || 'finger'}`;
  if (ev.i === 'bass') return `lute:${ev.p}:${L}:thumb`;
  if (ev.i === 'harp') return `harp:${ev.p}:${L}`;
  if (ev.i === 'bell') return `bell:${ev.p}:${L}`;
  if (ev.i === 'drum') return `drum:${ev.k}:${L}`;
  return null;
}

export function makeInstruments(ctx) {
  const abufs = new Map();
  const abuf = (key) => {
    let b = abufs.get(key); if (b) return b;
    const f = sampleFor(key);
    b = ctx.createBuffer(1, f.length, RENDER_SR); b.copyToChannel(f, 0); abufs.set(key, b); return b;
  };
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  { const d = noise.getChannelData(0), r = prng(99); for (let n = 0; n < d.length; n++) d[n] = r() * 2 - 1; }
  // recorder: near-sine with weak odd partials and a trace of 2nd
  const fluteWave = ctx.createPeriodicWave(new Float32Array(8), Float32Array.from([0, 1, 0.07, 0.16, 0.03, 0.05, 0.01, 0.02]));
  // hurdy-gurdy string: bright bowed spectrum (saw-like with a slight pulse colour)
  const bowWave = ctx.createPeriodicWave(new Float32Array(24), Float32Array.from({ length: 24 }, (_, k) => (k === 0 ? 0 : (1 / k) * (k % 3 === 0 ? 0.6 : 1))));

  // channel strip per layer and instrument
  function strip(layer, name) {
    layer.strips = layer.strips || {};
    if (layer.strips[name]) return layer.strips[name];
    const I = INST[name], input = ctx.createGain(), pan = ctx.createStereoPanner(), send = ctx.createGain();
    input.gain.value = I.gain; pan.pan.value = I.pan; send.gain.value = I.send;
    input.connect(pan).connect(layer.dry); input.connect(send).connect(layer.rev);
    if (layer.stems && layer.stems[I.stem]) input.connect(layer.stems[I.stem]);
    return (layer.strips[name] = input);
  }

  function sample(ev, when, layer, spb, key) {
    const src = ctx.createBufferSource(); src.buffer = abuf(key);
    const g = ctx.createGain(), v = ev.v * ev.v * 1.6;
    g.gain.value = v; src.connect(g).connect(strip(layer, ev.i));
    let end = when + src.buffer.duration;
    if (ev.i === 'lute') end = Math.min(end, when + ev.d * spb + 0.25);
    if (ev.i === 'bass') end = Math.min(end, when + ev.d * spb * 0.9);
    if (ev.i === 'harp') end = Math.min(end, when + ev.d * spb + 1.6);
    if (end < when + src.buffer.duration) { g.gain.setValueAtTime(v, end - 0.05); g.gain.linearRampToValueAtTime(0, end); }
    src.start(when); src.stop(end + 0.01);
    // hammer-on grace note just before the main note
    if (ev.grace != null) sample({ ...ev, p: ev.grace, grace: null, v: ev.v * 0.55, d: 0.1 }, when - 0.055, layer, spb, sampleKey({ ...ev, p: ev.grace, v: ev.v * 0.55 }));
    return src;
  }

  function flute(ev, when, layer, spb) {
    const dur = Math.max(0.08, ev.d * spb - (ev.legato ? 0.01 : 0.035));
    const f = midiHz(ev.p), out = ctx.createGain(), osc = ctx.createOscillator(), lp = ctx.createBiquadFilter();
    osc.setPeriodicWave(fluteWave); lp.type = 'lowpass'; lp.frequency.value = 2200 + 2600 * ev.v; lp.Q.value = 0.5;
    const a = 0.32 * (0.55 + 0.45 * ev.v), att = 0.045, rel = 0.07, t0 = ev.grace != null ? when - 0.06 : when;
    out.gain.setValueAtTime(0, t0); out.gain.linearRampToValueAtTime(a, t0 + att);
    out.gain.setValueAtTime(a, t0 + Math.max(att, dur + (when - t0) - 0.02)); out.gain.linearRampToValueAtTime(0, when + dur + rel);
    // pitch: slight scoop up into the note, grace slur, trill, delayed vibrato
    if (ev.grace != null) { osc.frequency.setValueAtTime(midiHz(ev.grace), t0); osc.frequency.setValueAtTime(f, when); }
    else osc.frequency.setValueAtTime(f, t0);
    osc.detune.setValueAtTime(-14, t0); osc.detune.linearRampToValueAtTime(0, t0 + 0.04);
    if (ev.trill != null) {
      const fu = midiHz(ev.trill), step = spb / 8, n = Math.max(2, Math.floor((dur * 0.6) / step));
      for (let i = 0; i < n; i++) osc.frequency.setValueAtTime(i % 2 ? f : fu, when + i * step);
      osc.frequency.setValueAtTime(f, when + n * step);
    }
    if (dur > 0.45) {
      const lfo = ctx.createOscillator(), dep = ctx.createGain();
      lfo.frequency.value = 5.1; dep.gain.setValueAtTime(0, when); dep.gain.setValueAtTime(0, when + 0.28); dep.gain.linearRampToValueAtTime(11, when + 0.7);
      lfo.connect(dep).connect(osc.detune); lfo.start(when); lfo.stop(when + dur + rel + 0.02);
    }
    osc.connect(lp).connect(out);
    // breath: noise band around the 2nd partial, plus the chiff on the attack
    const nz = ctx.createBufferSource(); nz.buffer = noise; nz.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = Math.min(9000, f * 2.2); bp.Q.value = 1.4;
    const ng = ctx.createGain(); const br = 0.05 * a;
    ng.gain.setValueAtTime(0, t0); ng.gain.linearRampToValueAtTime(br * 3.2, t0 + 0.012); ng.gain.linearRampToValueAtTime(br, t0 + 0.05);
    ng.gain.setValueAtTime(br, when + dur); ng.gain.linearRampToValueAtTime(0, when + dur + rel);
    nz.connect(bp).connect(ng).connect(out);
    out.connect(strip(layer, 'flute'));
    const off = (ev.b * 7.31) % 1.8;
    nz.start(t0, off); nz.stop(when + dur + rel + 0.02); osc.start(t0); osc.stop(when + dur + rel + 0.02);
    return osc;
  }

  // hurdy-gurdy drone: each pitch is a bowed string with wheel-speed wobble (pitch + pressure)
  function drone(ev, when, layer, spb) {
    const dur = ev.d * spb, fi = ev.fadeIn ?? 1.2, fo = ev.fadeOut ?? 1.5;
    const out = ctx.createGain(), lp = ctx.createBiquadFilter(), pk = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 950; lp.Q.value = 0.6;
    pk.type = 'peaking'; pk.frequency.value = 480; pk.Q.value = 1.2; pk.gain.value = 4;
    const a = ev.v;
    out.gain.setValueAtTime(0, when); out.gain.linearRampToValueAtTime(a, when + fi);
    out.gain.setValueAtTime(a, when + Math.max(fi, dur - fo)); out.gain.linearRampToValueAtTime(0, when + dur);
    const wheel = ctx.createOscillator(), wd = ctx.createGain(), wp = ctx.createGain();
    wheel.frequency.value = 0.19; wd.gain.value = 5; wp.gain.value = 0.1 * a;
    wheel.connect(wd); wheel.connect(wp).connect(out.gain);
    const ps = Array.isArray(ev.p) ? ev.p : [ev.p];
    const nodes = [wheel];
    ps.forEach((m, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.setPeriodicWave(bowWave); o.frequency.value = midiHz(m); o.detune.value = i * 2.5;
      wd.connect(o.detune); g.gain.value = i === 0 ? 1 : 0.7;
      o.connect(g).connect(lp); nodes.push(o);
    });
    // rosin: faint bandpassed noise riding on the strings
    const nz = ctx.createBufferSource(); nz.buffer = noise; nz.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800; bp.Q.value = 0.8;
    const ng = ctx.createGain(); ng.gain.value = 0.04; nz.connect(bp).connect(ng).connect(out); nodes.push(nz);
    lp.connect(pk).connect(out).connect(strip(layer, 'drone'));
    for (const n of nodes) { n.start(when); n.stop(when + dur + 0.05); }
    return nodes[1];
  }

  // trompette: the buzzing bridge chattering against the soundboard, struck by the wheel on the beat
  function buzz(ev, when, layer, spb) {
    const dur = Math.max(0.1, ev.d * spb), o = ctx.createOscillator(), am = ctx.createOscillator();
    const amg = ctx.createGain(), g = ctx.createGain(), bp = ctx.createBiquadFilter(), hp = ctx.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = midiHz(ev.p);
    am.type = 'square'; am.frequency.value = 36; amg.gain.value = 0.45;
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 1.3; hp.type = 'highpass'; hp.frequency.value = 280;
    const a = ev.v;
    g.gain.value = 0; g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a, when + 0.0015);
    g.gain.setValueAtTime(a * 0.8, when + dur * 0.7); g.gain.linearRampToValueAtTime(0, when + dur);
    const vca = ctx.createGain(); vca.gain.value = 0.55; am.connect(amg).connect(vca.gain);
    o.connect(vca).connect(bp).connect(hp).connect(g).connect(strip(layer, 'buzz'));
    // a Web Audio saw starts mid-ramp; start half a period early so its edge lands on the beat
    const early = 0.5 / midiHz(ev.p);
    o.start(when - early); am.start(when); o.stop(when + dur + 0.02); am.stop(when + dur + 0.02);
    return o;
  }

  return {
    ctx,
    play(ev, when, layer, spb) {
      if (ev.i === 'flute') return flute(ev, when, layer, spb);
      if (ev.i === 'drone') return drone(ev, when, layer, spb);
      if (ev.i === 'buzz') return buzz(ev, when, layer, spb);
      return sample(ev, when, layer, spb, sampleKey(ev));
    },
    strip,
  };
}
