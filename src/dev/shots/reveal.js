// Finished-weapon reveal, like docs/ref/4-reveal.png: the real reveal (weapons/reveal.js) frozen at its
// peak frame (grade just landed: burst, motes ring, stamp, name banner, stats). Default: a Masterwork
// frost longsword. &grade=common|fine|superior|masterwork|legendary|crude, &element=frost|fire|lightning|none,
// &weapon=longsword|axe|spear|dagger (old &type= / &el= still work), &t=<seconds> (another moment).
import { buildFinishedWeapon } from '../../weapons/finished.js';
import { preset } from '../../weapons/presets.js';
import { createReveal, revealLights } from '../../weapons/reveal.js';
import { GRADES, GRADE_INDEX } from '../../game/data/index.js';
import { camera } from '../../core/renderer.js';

const Q = { crude: 0.2, common: 0.45, fine: 0.7, superior: 0.85, masterwork: 1, legendary: 1 };
const STEEL = { crude: 'common', common: 'common', fine: 'fine', superior: 'fine', masterwork: 'master', legendary: 'master' };
export default {
  id: 'reveal',
  camera: { pos: [-0.15, 1.3, 0.75], target: [0.3, 1.08, -0.12], fov: 40 },
  time: 40.0,
  seed: 404,
  state: { gold: 1540, night: 4 },
  hud: { counters: false, labels: false, crosshair: false, prompt: null },
  setup(ctx) {
    const q = new URLSearchParams(location.search);
    const type = q.get('weapon') || q.get('type') || 'longsword';
    let el = q.get('element') || q.get('el') || 'frost'; if (el === 'none') el = null;
    const gid = GRADE_INDEX[q.get('grade')] != null ? q.get('grade') : 'masterwork';
    const quality = Q[gid];
    const fw = buildFinishedWeapon(preset(type, el, { steel: STEEL[gid], seed: 21, quality }));
    revealLights(ctx.scene);
    const s = 0.35 + 0.6 * quality;
    const stats = { sharpness: Math.min(0.99, s + 0.03), balance: Math.min(0.99, s - 0.02), toughness: Math.min(0.99, s + 0.01), element: el ? Math.min(0.99, s) : 0 };
    const flaws = quality < 0.6 ? [{ kind: 'warp' }, { kind: 'crack' }] : [];
    const rv = createReveal({ scene: ctx.scene, camera, fw, grade: GRADES[GRADE_INDEX[gid]], stats, flaws, shot: true });
    camera.position.set(...rv.view.pos); camera.fov = rv.view.fov; camera.lookAt(...rv.view.target); camera.updateProjectionMatrix();
    rv.seek(+(q.get('t') ?? rv.peak));
    return rv;
  },
};
