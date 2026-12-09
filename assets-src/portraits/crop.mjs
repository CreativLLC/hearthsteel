// Crop the ?shot=portrait&client=all grid (4 x 3 cells) into one reference picture per client.
// node assets-src/portraits/crop.mjs <grid.png>
import sharp from 'sharp';
import path from 'path';
const ids = ['ylva', 'bram', 'marta', 'kestrel', 'dorn', 'pip', 'aldric', 'corva', 'hamish', 'seraphine', 'osric', 'elsbeth'];
const src = process.argv[2];
const meta = await sharp(src).metadata();
const cw = Math.floor(meta.width / 4), ch = Math.floor(meta.height / 3), s = Math.min(cw, ch);
const dir = path.dirname(new URL(import.meta.url).pathname);
for (let i = 0; i < ids.length; i++) {
  const c = i % 4, r = Math.floor(i / 4);
  await sharp(src).extract({ left: c * cw + Math.floor((cw - s) / 2), top: r * ch + Math.floor((ch - s) / 2), width: s, height: s }).toFile(path.join(dir, `${ids[i]}-ref.png`));
}
console.log('cropped', ids.length, s);
