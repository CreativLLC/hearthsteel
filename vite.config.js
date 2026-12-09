import { defineConfig } from 'vite';

// HS_NO_HMR=1 (set by tools/dev.sh): the shared dev server never pushes hot updates or
// full-page reloads, so one helper's file save cannot abort another helper's screenshot or
// bot run. The file watcher still runs, so every fresh page load serves the newest files.
const noHmr = process.env.HS_NO_HMR === '1';

// /__hold?ms=N (dev server only): answers a 1x1 gif after N ms. src/dev/report.js uses it to hold the
// page's load event so headless `firefox --screenshot` waits until the game has rendered.
const GIF = Buffer.from('R0lGODlhAQABAAAAACw=', 'base64');
const hold = { name: 'hs-hold', configureServer(server) {
  server.middlewares.use('/__hold', (req, res) => {
    const ms = Math.min(60000, +(new URL(req.url, 'http://x').searchParams.get('ms') || 0));
    setTimeout(() => { res.setHeader('Content-Type', 'image/gif'); res.setHeader('Cache-Control', 'no-store'); res.end(GIF); }, ms);
  });
} };

export default defineConfig({
  plugins: [hold],
  server: { port: 5173, strictPort: true, host: '127.0.0.1', hmr: noHmr ? false : undefined },
  preview: { port: 4173, strictPort: true, host: '127.0.0.1' },
  build: { target: 'es2022', chunkSizeWarningLimit: 2500, sourcemap: false },
});
