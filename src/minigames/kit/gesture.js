// Mouse gestures for minigames, built on mgInput's relative mouse (axis.dx in screen widths, axis.dy in
// screen heights, pointer lock) with keyboard fallbacks. Bots drive them through mgInput.moveMouse.
//   const c = drawCursor({ gain, keyRate, bounds: [x0, y0, x1, y1], x, y })
//     A virtual pen tip in the minigame's own units (y down). Mouse: `gain` units per screen height,
//     the same per pixel horizontally. Keys: W/A/S/D move it at keyRate units/s.
//     c.update(dt, input) -> moves it (call once per frame);  c.x, c.y;  c.set(x, y)
//     c.botTo(input, tx, ty) -> queues the mouse motion that brings it to (tx, ty) (bot, next frame)
//   const m = circleMeter()
//     Angle swept by circling the mouse: the turn of the mouse's direction of travel between frames
//     (no centre needed, any size, either direction). Keys: alternate A and D (each swap = half a turn).
//     m.update(dt, input) -> signed radians this frame (+ = clockwise on screen);  m.total
//     m.botCircle(input, omegaTurnsPerSec, dt, radius = 0.06)  bot: move the mouse along a circle
const aspect = () => (typeof innerWidth === 'number' && innerHeight > 0 ? innerWidth / innerHeight : 16 / 9);

export function drawCursor({ gain = 7.5, keyRate = 1.1, bounds = [-1e9, -1e9, 1e9, 1e9], x = 0, y = 0 } = {}) {
  const c = {
    x, y,
    set(nx, ny) { c.x = nx; c.y = ny; return c; },
    update(dt, input) {
      c.x += input.axis.dx * gain * aspect() + input.axis.x * keyRate * dt;
      c.y += input.axis.dy * gain - input.axis.y * keyRate * dt;
      c.x = Math.max(bounds[0], Math.min(bounds[2], c.x)); c.y = Math.max(bounds[1], Math.min(bounds[3], c.y));
      return c;
    },
    botTo(input, tx, ty) { input.moveMouse((tx - c.x) / (gain * aspect()), (ty - c.y) / gain); },
  };
  return c;
}

export function circleMeter({ minMove = 0.0012 } = {}) {
  let pvx = 0, pvy = 0, has = false, lastKey = 0, phase = 0;
  const m = {
    total: 0,
    update(dt, input) {
      let d = 0;
      const vx = input.axis.dx * aspect(), vy = input.axis.dy;
      if (Math.hypot(vx, vy) > minMove) {
        if (has) {
          const cr = pvx * vy - pvy * vx, dot = pvx * vx + pvy * vy;
          d = Math.max(-1.2, Math.min(1.2, Math.atan2(cr, dot)));
        }
        pvx = vx; pvy = vy; has = true;
      }
      // keyboard: alternate A / D, each swap is half a turn (spread over the frame it lands on)
      const kx = input.stepX;
      if (kx) { if (lastKey && kx === -lastKey) d += Math.PI * (lastKey < 0 ? 1 : 1); lastKey = kx; }
      m.total += d;
      return d;
    },
    botCircle(input, omega, dt, r = 0.06) {
      const a0 = phase; phase += omega * 2 * Math.PI * dt;
      input.moveMouse((r * (Math.cos(phase) - Math.cos(a0))) / aspect(), r * (Math.sin(phase) - Math.sin(a0)));
    },
  };
  return m;
}
