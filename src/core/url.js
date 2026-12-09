// URL parameters, read once at boot.
const p = new URLSearchParams(location.search);
export const url = {
  shot: p.get('shot'),            // workshop | anvil | counter | yard | reveal
  quality: p.get('q'),            // low | medium | high | ultra
  dev: p.has('dev'),
  get: (k) => p.get(k),
  has: (k) => p.has(k),
};
