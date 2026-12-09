// Side-by-side check image: node tools/compare.mjs <shot.png> <ref.png> <out.jpg> [--gray]
// Left = shot, right = reference, both scaled to 1280 wide; --gray adds a grayscale row below.
import sharp from 'sharp';
const [a, b, out] = process.argv.slice(2);
const gray = process.argv.includes('--gray');
const W = 1280, H = 720;
const load = (p, g) => { let s = sharp(p).resize(W, H, { fit: 'fill' }); if (g) s = s.grayscale(); return s.toBuffer(); };
const tiles = [{ input: await load(a), left: 0, top: 0 }, { input: await load(b), left: W, top: 0 }];
if (gray) tiles.push({ input: await load(a, 1), left: 0, top: H }, { input: await load(b, 1), left: W, top: H });
await sharp({ create: { width: W * 2, height: gray ? H * 2 : H, channels: 3, background: '#000' } }).composite(tiles).jpeg({ quality: 85 }).toFile(out);
// mean luminance + std for a quick value-range read
for (const p of [a, b]) { const s = await sharp(p).grayscale().stats(); console.log(p, 'mean', s.channels[0].mean.toFixed(1), 'std', s.channels[0].stdev.toFixed(1)); }
