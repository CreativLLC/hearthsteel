// Look numbers for a frame, optionally against a reference:
//   node tools/lookstats.mjs <image> [<reference>]
// Prints luminance percentiles (p5 p25 p50 p75 p95, Rec.709 luma of sRGB values 0..1), mean
// saturation (HSV), near-black share (luma < 0.04), a 12-bin hue histogram weighted by saturation
// (shares, 30 deg bins: red, orange, amber, yellow, ...), and the same for a 3x3 grid of zones.
// With a reference: the reference's numbers and the differences (image - ref).
// Local contrast lc = p90 - p10 per zone (the zone table prints p5 / p95 / lc for image vs ref).
// Both images are scaled to 640x360 first, so frames of any size compare fairly.
import sharp from 'sharp';

const W = 640, H = 360;
const HUES = ['red', 'orange', 'amber', 'yellow', 'lime', 'green', 'teal', 'cyan', 'azure', 'blue', 'violet', 'magenta'];

async function pixels(p) {
  const { data } = await sharp(p).removeAlpha().resize(W, H, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  return data;
}

function statsOf(data, x0, y0, x1, y1) {
  const lum = [];
  let sat = 0, black = 0, n = 0;
  const hue = new Float64Array(12);
  let hueW = 0;
  const sats = []; let cool = 0, neutral = 0, hot = 0, hx = 0, hy = 0, hw = 0;
  const tsat = [0, 0, 0], tn = [0, 0, 0];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * W + x) * 3;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    lum.push(l);
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const s = mx > 0 ? (mx - mn) / mx : 0;
    sat += s; n++; sats.push(s);
    if (b > r + 0.01) cool++;
    if (s < 0.3) neutral++;
    if (s > 0.75 && l > 0.45) hot++;
    const tb = l < 0.12 ? 0 : l < 0.4 ? 1 : 2; tsat[tb] += s; tn[tb]++;
    if (l < 0.04) black++;
    if (mx - mn > 1e-4) {
      let h;
      if (mx === r) h = ((g - b) / (mx - mn)) % 6;
      else if (mx === g) h = (b - r) / (mx - mn) + 2;
      else h = (r - g) / (mx - mn) + 4;
      h = ((h * 60) + 360 + 15) % 360; // bins centred on 0, 30, 60 ... (red bin = 345..15)
      const w = s * Math.min(1, mx * 2); // ignore hue of near-black pixels
      hue[Math.floor(h / 30) % 12] += w; hueW += w;
      const ha = (h - 15) * Math.PI / 180; hx += Math.cos(ha) * w; hy += Math.sin(ha) * w; hw += w;
    }
  }
  lum.sort((a, b) => a - b); sats.sort((a, b) => a - b);
  const sp = (q) => sats[Math.min(sats.length - 1, Math.floor(q * sats.length))];
  const Rbar = hw ? Math.hypot(hx, hy) / hw : 1;
  const spread = { s10: sp(0.1), s50: sp(0.5), s90: sp(0.9), cool: cool / n, neutral: neutral / n, hot: hot / n,
    hueStd: Math.sqrt(Math.max(0, -2 * Math.log(Math.max(1e-6, Rbar)))) * 180 / Math.PI,
    satShadow: tn[0] ? tsat[0] / tn[0] : 0, satMid: tn[1] ? tsat[1] / tn[1] : 0, satHigh: tn[2] ? tsat[2] / tn[2] : 0 };
  const pc = (q) => lum[Math.min(lum.length - 1, Math.floor(q * lum.length))];
  return {
    p5: pc(0.05), p10: pc(0.1), p90: pc(0.9), p25: pc(0.25), p50: pc(0.5), p75: pc(0.75), p95: pc(0.95),
    sat: sat / n, black: black / n,
    hue: Array.from(hue, (v) => (hueW ? v / hueW : 0)),
    spread,
  };
}

async function analyse(p) {
  const d = await pixels(p);
  const all = statsOf(d, 0, 0, W, H);
  const zones = [];
  for (let zy = 0; zy < 3; zy++) for (let zx = 0; zx < 3; zx++) {
    zones.push(statsOf(d, Math.round(zx * W / 3), Math.round(zy * H / 3), Math.round((zx + 1) * W / 3), Math.round((zy + 1) * H / 3)));
  }
  return { all, zones };
}

const f2 = (v) => v.toFixed(3);
const pct = (v) => (v * 100).toFixed(1).padStart(5) + '%';
const sg = (v, f = f2) => (v >= 0 ? '+' : '') + f(v);
function line(s) {
  return `p5 ${f2(s.p5)} p25 ${f2(s.p25)} p50 ${f2(s.p50)} p75 ${f2(s.p75)} p95 ${f2(s.p95)}  sat ${f2(s.sat)}  black ${pct(s.black)}`;
}
function hueLine(h) {
  return HUES.map((n, i) => `${n.slice(0, 3)} ${(h[i] * 100).toFixed(0).padStart(2)}`).join(' ');
}
function diffLine(a, b) {
  const rel = (k) => (b[k] > 1e-4 ? ` (${sg((a[k] / b[k] - 1) * 100, (v) => v.toFixed(0))}%)` : '');
  return `dp50 ${sg(a.p50 - b.p50)}${rel('p50')}  dp95 ${sg(a.p95 - b.p95)}  dsat ${sg(a.sat - b.sat)}${rel('sat')}  dblack ${sg((a.black - b.black) * 100, (v) => v.toFixed(1))}pt`;
}
const ZN = ['TL', 'TC', 'TR', 'ML', 'MC', 'MR', 'BL', 'BC', 'BR'];

const [img, ref] = process.argv.slice(2);
if (!img) { console.log('usage: node tools/lookstats.mjs <image> [<reference>]'); process.exit(2); }
const A = await analyse(img);
const B = ref ? await analyse(ref) : null;
const print = (name, S) => {
  console.log(`== ${name}`);
  console.log('  all  ' + line(S.all));
  console.log('  hue  ' + hueLine(S.all.hue));
  const q = S.all.spread;
  console.log(`  spread  sat p10/50/90 ${f2(q.s10)}/${f2(q.s50)}/${f2(q.s90)}  hueStd ${q.hueStd.toFixed(1)}deg  cool ${pct(q.cool)} neutral(s<.3) ${pct(q.neutral)} hot ${pct(q.hot)}  sat shadow/mid/high ${f2(q.satShadow)}/${f2(q.satMid)}/${f2(q.satHigh)}`);
  for (let i = 0; i < 9; i++) console.log(`  ${ZN[i]}   p50 ${f2(S.zones[i].p50)} p95 ${f2(S.zones[i].p95)} sat ${f2(S.zones[i].sat)} black ${pct(S.zones[i].black)}`);
};
print(img, A);
if (B) {
  print(ref, B);
  console.log('== diff (image - ref)');
  console.log('  all  ' + diffLine(A.all, B.all));
  console.log('  hue  ' + HUES.map((n, i) => `${n.slice(0, 3)} ${sg((A.all.hue[i] - B.all.hue[i]) * 100, (v) => v.toFixed(0))}`).join(' '));
  for (let i = 0; i < 9; i++) console.log(`  ${ZN[i]}   ` + diffLine(A.zones[i], B.zones[i]));
}
if (B) {
  console.log('== zones p5 / p95 / lc(p90-p10): image | ref');
  for (let i = 0; i < 9; i++) { const a = A.zones[i], b = B.zones[i];
    console.log(`  ${ZN[i]}  ${f2(a.p5)} ${f2(a.p95)} ${f2(a.p90 - a.p10)} | ${f2(b.p5)} ${f2(b.p95)} ${f2(b.p90 - b.p10)}`); }
}
