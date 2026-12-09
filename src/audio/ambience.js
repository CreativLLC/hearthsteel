// Ambience beds on the sfx engine: the forge fire (roar + crackles + pops, follows the fire level,
// flares on each bellows pump), the wind and snow hush (louder and brighter near the open door and
// in the yard), the room's low hush, and a rare distant village (dog, shutter; seeded).
// Zones: setZone({ outdoor 0..1, door 0..1, fireDist m }); indoors the sends go to the stone room,
// in the yard the reverb drops (revZone) and the wind rises. Modulation is scheduled ahead in
// tick(t0, t1) so the same code runs live (every 100 ms) and offline (once).
const dbl = (db) => Math.pow(10, db / 20);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function createAmbience(eng) {
  const { node, noiseSrc, filt, chain, out, ramp, rnd, ctx } = eng;
  const st = { fire: 0.8, flare: 0, flareAt: -1, outdoor: 0, door: 0, fireDist: 3, nextCrackle: 0, nextVillage: 25 + rnd() * 30, lastT: 0, on: true };
  // fire: low roar (lowpass noise) + a breathy mid layer; both breathe slowly
  const fire = node('Gain', { gain: 0 }), firePan = out(fire, 0.3, 0);
  const roarLp = filt('lowpass', 420, 0.9), roar = node('Gain', { gain: 1 });
  chain(noiseSrc(), roarLp, roar, fire);
  const breathBp = filt('bandpass', 1600, 0.6), breath = node('Gain', { gain: 0.14 });
  chain(noiseSrc(), breathBp, breath, fire);
  // wind: two band-passed noise layers (moan + whistle) + snow hush; gusts scheduled in tick
  const wind = node('Gain', { gain: 0 }); out(wind, 0.15, 0.5);
  const moanBp = filt('bandpass', 420, 0.9), moan = node('Gain', { gain: 1 }); chain(noiseSrc(), moanBp, moan, wind);
  const whisBp = filt('bandpass', 1300, 3), whis = node('Gain', { gain: 0.25 }); chain(noiseSrc(), whisBp, whis, wind);
  const hushHp = filt('highpass', 4200), hush = node('Gain', { gain: 0.35 }); chain(noiseSrc(), hushHp, hush, wind);
  // room tone: very low, dark
  const room = node('Gain', { gain: 0 }); chain(noiseSrc(), filt('lowpass', 130, 0.7), room); out(room, 0, 0);

  const levels = () => {
    const near = clamp(1 - (st.fireDist - 1) / 9, 0.15, 1) * (1 - 0.8 * st.outdoor);
    const f = clamp(st.fire, 0, 1.5) * (1 + 0.8 * st.flare);
    return {
      fire: f < 0.02 ? 0 : dbl(-27 + 9 * Math.min(1.4, f)) * near, roarF: 260 + 420 * f, breathF: 1200 + 900 * f,
      wind: dbl(-40 + 12 * st.door + 22 * st.outdoor), windF: 1 + 0.6 * st.outdoor + 0.3 * st.door,
      room: dbl(-44) * (1 - st.outdoor), rev: 1 - 0.75 * st.outdoor, crackle: (1.5 + 9 * f) * (st.fire > 0.05 ? 1 : 0), near,
    };
  };
  const apply = (at, tc = 0.4) => {
    const L = levels();
    ramp(fire.gain, L.fire, at, tc); ramp(roarLp.frequency, L.roarF, at, tc); ramp(breathBp.frequency, L.breathF, at, tc);
    ramp(wind.gain, L.wind, at, 0.6); ramp(room.gain, L.room, at, 0.6); ramp(eng.revZone.gain, L.rev, at, 0.5);
  };
  const amb = {
    st,
    setFire(level, at = ctx.currentTime) { if (Math.abs(level - st.fire) < 0.01) return; st.fire = level; apply(at); },
    setZone({ outdoor = st.outdoor, door = st.door, fireDist = st.fireDist }, at = ctx.currentTime) {
      if (Math.abs(outdoor - st.outdoor) + Math.abs(door - st.door) + Math.abs(fireDist - st.fireDist) < 0.02) return;
      Object.assign(st, { outdoor, door, fireDist }); apply(at);
    },
    setPan(p) { firePan.pan.value = p; },
    // a bellows pump: the fire roars up, then settles over ~1.5 s
    flare(power = 0.8, at = ctx.currentTime) {
      st.flare = clamp(0.4 + 0.6 * power, 0, 1.2); apply(at + 0.08, 0.12); st.flare = 0; apply(at + 0.6, 0.6);
      st.flareAt = at; // extra crackles in tick
    },
    tick(t0, t1) {
      if (!st.on) return;
      const L = levels();
      // slow movement of the roar and the wind gusts (random walk, scheduled ahead)
      for (let t = Math.max(t0, st.lastT); t < t1; t += 0.25) {
        roar.gain.setTargetAtTime(0.75 + 0.5 * rnd(), t, 0.3); breath.gain.setTargetAtTime(0.08 + 0.12 * rnd(), t, 0.25);
        const gust = rnd() < 0.08 ? 1.8 : 0.6 + 0.6 * rnd();
        moan.gain.setTargetAtTime(gust, t, 0.9); moanBp.frequency.setTargetAtTime((330 + 260 * rnd()) * L.windF, t, 1.2);
        whisBp.frequency.setTargetAtTime((1000 + 700 * rnd()) * L.windF, t, 1.5); hush.gain.setTargetAtTime(0.25 + 0.2 * rnd(), t, 1);
      }
      st.lastT = Math.max(st.lastT, t1);
      // fire crackles and pops (Poisson), more right after a pump
      if (L.fire > 0) {
        if (st.nextCrackle < t0) st.nextCrackle = t0;
        while (st.nextCrackle < t1) {
          const t = st.nextCrackle, boost = st.flareAt >= 0 && t - st.flareAt < 1.2 ? 3 : 1;
          const pop = rnd() < 0.12;
          eng.voice({ r: pop ? 'fire-pop' : 'fire-crackle', db: (pop ? -23 : -25) + 6 * Math.min(1.3, st.fire) - 18 * st.outdoor, rev: 0.3, jit: 0.15, max: 6 }, { at: t, pan: firePan.pan.value + (rnd() - 0.5) * 0.3, intensity: L.near });
          st.nextCrackle = t - Math.log(1 - rnd() * 0.999) / (L.crackle * boost);
        }
      }
      // the distant village: a dog or a shutter every 25-70 s (louder outside)
      if (t1 > st.nextVillage) {
        const t = Math.max(t0, st.nextVillage);
        eng.voice({ r: rnd() < 0.6 ? 'dog' : 'shutter', db: -34 + 10 * st.outdoor + 4 * st.door, rev: 0.05, jit: 0.06, lp: 1500 }, { at: t, pan: rnd() * 1.4 - 0.7 });
        st.nextVillage = t + 25 + rnd() * 45;
      }
    },
    levels,
  };
  apply(ctx.currentTime, 0.8);
  eng.amb = amb;
  return amb;
}
