// Temperature along the workpiece: NH segments from the tang end (u 0) to the tip (u 1), degrees C.
// cool(dt, thickness(u)) radiates + convects (thin parts cool faster) and conducts along the bar.
import { steelGlow } from '../world/fx/hotmetal.js';
import * as THREE from 'three';

export const NH = 32;
const SIGMA = 5.67e-8, EPS = 0.8, H_CONV = 18, RHO_CP = 7850 * 600;
export const TIME_SCALE = 2.4; // gameplay compression of real cooling

export function createHeat(initial = 20) {
  const T = new Float32Array(NH).fill(initial);
  const col = new Float32Array(NH * 3);
  const g = { color: new THREE.Color(), intensity: 0 };
  const heat = {
    T, col,
    ambient: 20,
    at(u) {
      const f = Math.min(NH - 1, Math.max(0, u * (NH - 1)));
      const i = Math.floor(f), k = Math.min(NH - 1, i + 1), t = f - i;
      return T[i] + (T[k] - T[i]) * t;
    },
    // number | fn(u) | array (resampled)
    set(v) {
      for (let i = 0; i < NH; i++) {
        const u = i / (NH - 1);
        T[i] = typeof v === 'function' ? v(u) : Array.isArray(v) || ArrayBuffer.isView(v) ? sample(v, u) : v;
      }
      heat.refresh();
    },
    add(u, dT, width = 0.08) {
      for (let i = 0; i < NH; i++) T[i] += dT * Math.exp(-Math.pow(((i / (NH - 1)) - u) / width, 2));
      heat.refresh();
    },
    cool(dt, halfThick = () => 0.005) {
      if (dt <= 0) return;
      const n = Math.min(8, Math.ceil(dt / 0.05));
      const h = (dt * TIME_SCALE) / n;
      for (let s = 0; s < n; s++) {
        for (let i = 0; i < NH; i++) {
          const k = T[i] + 273.15, ka = heat.ambient + 273.15;
          const q = EPS * SIGMA * (k ** 4 - ka ** 4) + H_CONV * (T[i] - heat.ambient); // W/m2 per face
          const th = Math.max(0.0015, halfThick(i / (NH - 1)));
          T[i] -= (q / (RHO_CP * th)) * h;
        }
        // conduction along the bar (cheap diffusion)
        for (let i = 1; i < NH - 1; i++) T[i] += (T[i - 1] + T[i + 1] - 2 * T[i]) * 0.02 * h * 10;
      }
      heat.refresh();
    },
    refresh() {
      let sum = 0;
      for (let i = 0; i < NH; i++) {
        steelGlow(T[i], g);
        col[i * 3] = g.color.r * g.intensity; col[i * 3 + 1] = g.color.g * g.intensity; col[i * 3 + 2] = g.color.b * g.intensity;
        sum += g.intensity;
      }
      heat.glow = sum / NH;
    },
    glow: 0,
    max() { let m = -1e9; for (const t of T) m = Math.max(m, t); return m; },
    mean() { let m = 0; for (const t of T) m += t; return m / NH; },
  };
  heat.refresh();
  return heat;
}

function sample(arr, u) {
  const f = u * (arr.length - 1), i = Math.floor(f), k = Math.min(arr.length - 1, i + 1);
  return arr[i] + (arr[k] - arr[i]) * (f - i);
}
