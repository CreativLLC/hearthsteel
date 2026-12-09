// Temper oxide colours of polished steel by the peak temperature it reached (C), as [r, g, b] 0..1.
// Oxide colours (thin-film interference on bright steel), linear-ish RGB. Below ~190 C: none.
const OX = [
  [190, [0.80, 0.80, 0.78]], [205, [0.86, 0.80, 0.56]], [220, [0.84, 0.68, 0.34]], [240, [0.74, 0.50, 0.20]],
  [255, [0.58, 0.32, 0.14]], [270, [0.42, 0.18, 0.30]], [282, [0.26, 0.16, 0.46]], [295, [0.14, 0.22, 0.58]],
  [310, [0.24, 0.38, 0.62]], [335, [0.50, 0.55, 0.60]],
];
export function oxideColor(T, out = [0, 0, 0]) {
  if (T <= OX[0][0]) { out[0] = OX[0][1][0]; out[1] = OX[0][1][1]; out[2] = OX[0][1][2]; return out; }
  for (let i = 1; i < OX.length; i++) {
    if (T <= OX[i][0]) {
      const k = (T - OX[i - 1][0]) / (OX[i][0] - OX[i - 1][0]), a = OX[i - 1][1], b = OX[i][1];
      for (let c = 0; c < 3; c++) out[c] = a[c] + (b[c] - a[c]) * k;
      return out;
    }
  }
  const l = OX[OX.length - 1][1]; out[0] = l[0]; out[1] = l[1]; out[2] = l[2]; return out;
}
