// Game time. Everything animated reads clock.t (seconds) and clock.dt.
// Shots freeze the clock at a fixed t so frames are deterministic.
export const clock = {
  t: 0,          // game time in seconds (scaled, pausable)
  dt: 0,         // game delta this frame (0 when frozen/paused)
  realDt: 0,     // wall-clock delta, for UI and fps
  scale: 1,      // slow motion (photo mode) uses < 1
  paused: false,
  frozen: false, // set by shots: t never advances
  photoSlow: false, // photo mode slow motion / pause: the beat clock follows game time too (core/beat.js)
  frame: 0,
  _last: 0,
  tick(now) {
    const real = this._last ? Math.min((now - this._last) / 1000, 0.1) : 0;
    this._last = now;
    this.realDt = real;
    this.dt = this.frozen || this.paused ? 0 : real * this.scale;
    this.t += this.dt;
    this.frame++;
  },
  freezeAt(t) { this.frozen = true; this.t = t; this.dt = 0; },
};
