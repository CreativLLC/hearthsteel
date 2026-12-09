// At the shop counter looking at the client, staged like docs/ref/2-order.png: a client at the counter
// facing the smith, warm forge rim on the left, cold rim from the open door behind on the right, the
// snowy street through the door, the order card up with the portrait. &client=<id> picks the client.
import * as THREE from 'three';
import { assets } from '../../core/assets.js';
import { url } from '../../core/url.js';
import { ui } from '../../ui/ui.js';
import { createOrder, orderCardData } from '../../game/orders.js';
import { state } from '../../game/state.js';
import { whenPack, spawnClient, setRimDirs, counterHands } from '../../characters/index.js';
import { stage, COUNTER_RIM, CLIENT_VIEW } from '../../characters/stage.js';

export default {
  id: 'counter',
  camera: CLIENT_VIEW,
  time: 20.0,
  seed: 202,
  state: { gold: 1540, night: 4 },
  hud: { counters: true, labels: false, crosshair: false, prompt: null },
  setup({ camera }) {
    const id = url.get('client') || 'kestrel';
    const order = createOrder(id, { seed: 3, index: 0 });
    state.orders.length = 0;
    ui.set({ orderCard: orderCardData(order) });
    setRimDirs(COUNTER_RIM.warm, COUNTER_RIM.cold);
    assets.track(whenPack().then(() => {
      const sp = stage.spot();
      const a = spawnClient(id, { pos: sp });
      stage.faceSmith(a);
      a.lookAt(new THREE.Vector3(...CLIENT_VIEW.pos));
      counterHands(a);
      a.update(1 / 30, 20); a.update(1, 20.5); // settle the look-at
    }), 'counter client');
  },
};
