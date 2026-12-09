// Raw ChatGPT portraits -> public/portraits/<id>.jpg (square, 512) + a contact sheet.
// node assets-src/portraits/process.mjs [sheet.jpg]
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
const dir = path.dirname(new URL(import.meta.url).pathname);
const out = path.join(dir, '../../public/portraits');
const ids = ['ylva', 'bram', 'marta', 'kestrel', 'dorn', 'pip', 'aldric', 'corva', 'hamish', 'seraphine', 'osric', 'elsbeth'];
const done = [];
for (const id of ids) {
  const raw = path.join(dir, `${id}.png`);
  if (!fs.existsSync(raw)) continue;
  await sharp(raw).resize(512, 512, { fit: 'cover', position: 'attention' }).jpeg({ quality: 86, mozjpeg: true }).toFile(path.join(out, `${id}.jpg`));
  done.push(id);
}
console.log('processed', done.join(','));
const sheet = process.argv[2];
if (sheet && done.length) {
  const tiles = await Promise.all(done.map((id) => sharp(path.join(out, `${id}.jpg`)).resize(256, 256).toBuffer()));
  const cols = 6, rows = Math.ceil(tiles.length / cols);
  await sharp({ create: { width: cols * 256, height: rows * 256, channels: 3, background: '#111' } })
    .composite(tiles.map((b, i) => ({ input: b, left: (i % cols) * 256, top: Math.floor(i / cols) * 256 }))).jpeg({ quality: 85 }).toFile(sheet);
  console.log('sheet', sheet);
}
