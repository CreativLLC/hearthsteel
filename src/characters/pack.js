// The KayKit Adventurers pack (CC0, public/characters/README.md): five bodies on one shared 41-bone rig,
// the same 76 clips in every file. Loaded once (in parallel with the world; does not block ready unless a
// shot asks for it), geometry shared, skeletons cloned per client with SkeletonUtils.
//   loadPack() -> Promise<{ bodies: { Knight: { scene, atlas } ... }, clips: Map name -> AnimationClip }>
//   packNow()  -> the loaded pack or null
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// smooth shading with crisp armour edges: normals merged by position up to a 45 degree crease
const CREASE = (45 * Math.PI) / 180;

export const BODIES = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded'];
const base = import.meta.env.BASE_URL;
let promise = null, pack = null;

export function loadPack() {
  if (promise) return promise;
  const loader = new GLTFLoader();
  const img = (f) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = `${base}characters/${f}_texture.png`; });
  const atlases = Promise.all(['knight', 'barbarian', 'mage', 'rogue'].map(img));
  promise = Promise.all([atlases, ...BODIES.map((b) => loader.loadAsync(`${base}characters/${b}.glb`))]).then(([ims, ...list]) => {
    const bodies = {}, clips = new Map();
    const atlasOf = { Knight: ims[0], Barbarian: ims[1], Mage: ims[2], Rogue: ims[3], Rogue_Hooded: ims[3] };
    list.forEach((g, i) => {
      g.scene.traverse((o) => { if (o.isMesh) o.geometry = toCreasedNormals(o.geometry, CREASE); });
      bodies[BODIES[i]] = { scene: g.scene, atlas: atlasOf[BODIES[i]] };
      if (i === 0) for (const c of g.animations) clips.set(c.name, c);
    });
    pack = { bodies, clips };
    return pack;
  });
  return promise;
}

export function packNow() { return pack; }
