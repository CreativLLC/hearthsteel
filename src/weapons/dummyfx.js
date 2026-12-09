// Surface effects on the straw dummy after a test cut: an overlay shell (the dummy's own merged meshes,
// pushed out 3 mm) that draws frost creeping out from the hit, a burn (char + glowing embers in the
// cracks), lightning scorch with crawling filaments, and the cut mark that stays. One material.
//   const d = dummyFx(dummyGroup)   d.hit({ element, point (world), dir (world, swing direction), power 0..1, cut 0..1 })
//   d.update(dt)  d.reset()  d.dispose()
import * as THREE from 'three';

const EL = { frost: 0, fire: 1, lightning: 2 };
export function dummyFxMaterial() {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uHit: { value: new THREE.Vector3() }, uR: { value: 0 }, uEl: { value: 3 }, uAmt: { value: 0 }, uTime: { value: 0 },
      uCutP: { value: new THREE.Vector3() }, uCutN: { value: new THREE.Vector3(0, 1, 0) }, uCutT: { value: new THREE.Vector3(1, 0, 0) }, uCut: { value: 0 }, uGlow: { value: 0 },
    },
    vertexShader: /* glsl */`varying vec3 vW; varying vec3 vN;
      void main(){ vec3 p = position + normal * 0.003; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`uniform vec3 uHit, uCutP, uCutN, uCutT; uniform float uR, uEl, uAmt, uTime, uCut, uGlow; varying vec3 vW; varying vec3 vN;
      float h3(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec3 e = vec3(0.0); float cov = 0.0;
        float d = distance(vW, uHit);
        float n = vn(vW * 28.0) * 0.6 + vn(vW * 90.0) * 0.4;
        float lit = 0.35 + 0.65 * max(0.0, dot(vN, normalize(vec3(-0.3, 0.6, 0.5))));
        if (uAmt > 0.0) {
          float front = d + (n - 0.5) * 0.12;
          if (uEl < 0.5) {            // frost: white rime spreading, a bright cold frontier, glinting crystals
            float c = smoothstep(uR, uR - 0.05, front);
            float spark = step(0.985, h3(floor(vW * 260.0))) * (0.5 + 0.5 * sin(uTime * 9.0 + h3(floor(vW * 260.0)) * 40.0));
            vec3 rime = vec3(0.55, 0.75, 1.0) * lit * (0.75 + 0.5 * n);
            cov = c * (0.55 + 0.35 * n) * uAmt;
            e = rime * 0.55 * cov + vec3(0.5, 0.8, 1.0) * exp(-(((front - uR) / 0.025) * ((front - uR) / 0.025))) * 2.2 * uAmt * uGlow + vec3(0.8, 0.92, 1.0) * spark * c * 3.0 * uAmt;
          } else if (uEl < 1.5) {     // fire: char spreading, ember cracks, a hot frontier
            float c = smoothstep(uR, uR - 0.04, front);
            float crack = smoothstep(0.62, 0.78, vn(vW * 55.0 + vec3(0.0, uTime * 0.4, 0.0)));
            cov = c * (0.75 + 0.2 * n) * uAmt;
            e = vec3(1.0, 0.32, 0.06) * (crack * c * 3.0 * uGlow + exp(-(((front - uR) / 0.02) * ((front - uR) / 0.02))) * 4.0 * uGlow) * uAmt;
            e += vec3(0.02, 0.012, 0.008) * cov;
          } else if (uEl < 2.5) {     // lightning: a scorch + filaments crawling over the straw
            float c = smoothstep(uR * 0.6, uR * 0.6 - 0.04, front);
            float fil = 1.0 - smoothstep(0.0, 0.035, abs(vn(vW * 16.0 + vec3(uTime * 3.0, 0.0, -uTime * 2.0)) - 0.5));
            float reach = smoothstep(uR * 1.6, uR * 0.4, d);
            cov = c * 0.7 * uAmt;
            e = vec3(0.75, 0.7, 1.0) * fil * reach * 5.0 * uGlow * uAmt * step(0.45, h3(floor(vec3(uTime * 18.0)) + floor(vW * 6.0)));
            e += vec3(0.02, 0.018, 0.03) * cov;
          }
        }
        if (uCut > 0.0) {             // the cut: a dark slit along the swing plane, frayed straw-coloured lips
          float pd = dot(vW - uCutP, uCutN), along = dot(vW - uCutP, uCutT);
          float len = smoothstep(0.2, 0.12, abs(along + (n - 0.5) * 0.05));
          float slit = (1.0 - smoothstep(0.004, 0.009, abs(pd + (n - 0.5) * 0.006))) * len * uCut;
          float lip = (1.0 - smoothstep(0.009, 0.02, abs(pd))) * len * uCut * (1.0 - slit);
          e = e * (1.0 - slit) + vec3(0.32, 0.25, 0.12) * lit * 0.25 * lip;
          cov = max(cov, max(slit * 0.95, lip * 0.5));
          e += vec3(1.0, 0.45, 0.12) * slit * uGlow * (uEl > 0.5 && uEl < 1.5 ? 2.5 : 0.0);
        }
        if (cov + dot(e, e) < 0.002) discard;
        gl_FragColor = vec4(e, cov);
      }`,
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
  m.name = 'dummy-fx';
  return m;
}

export function dummyFx(dummyGroup) {
  const mat = dummyFxMaterial();
  const U = mat.uniforms;
  const shells = [];
  const upper = dummyGroup?.getObjectByName('dummy-upper') || dummyGroup;
  upper?.traverse((o) => {
    if (!o.isMesh || o.userData.fxShell || !o.geometry?.attributes?.normal) return;
    const s = new THREE.Mesh(o.geometry, mat); s.userData.fxShell = true; s.name = 'dummy-fx-shell'; s.renderOrder = 5; s.userData.noEnv = true;
    shells.push([o, s]);
  });
  for (const [o, s] of shells) o.add(s);
  let t = 0, grow = 0, maxR = 0, fade = 0, hold = 0;
  const api = {
    hit({ element = null, point, dir = new THREE.Vector3(1, 0, 0), power = 1, cut = 1 } = {}) {
      U.uEl.value = EL[element] ?? 3;
      U.uHit.value.copy(point); U.uR.value = 0.0;
      maxR = element ? 0.2 + 0.4 * power : 0; grow = 0;
      U.uAmt.value = element ? 1 : 0; U.uGlow.value = 1; fade = 0; hold = element === 'frost' ? 2.6 : element === 'fire' ? 1.6 : 1.1;
      // cut plane: contains the swing direction and a slightly tilted up axis (a diagonal slash)
      const d = dir.clone().setY(0).normalize();
      const up = new THREE.Vector3(0, 1, 0).applyAxisAngle(d, 0.35);
      U.uCutN.value.crossVectors(d, up).normalize();
      U.uCutT.value.crossVectors(U.uCutN.value, d).normalize();
      U.uCutP.value.copy(point); U.uCut.value = Math.max(0.35, Math.min(1, cut));
      t = 0;
      return api;
    },
    update(dt) {
      t += dt; U.uTime.value += dt;
      if (U.uAmt.value <= 0 && U.uGlow.value <= 0) return;
      grow = Math.min(1, grow + dt / 0.45);
      U.uR.value = maxR * (1 - Math.pow(1 - grow, 3));
      U.uGlow.value = Math.max(0, 1 - Math.max(0, t - 0.4) / 1.6);
      if (t > hold) U.uAmt.value = Math.max(0, U.uAmt.value - dt / 1.8);
    },
    reset() { U.uAmt.value = 0; U.uCut.value = 0; U.uGlow.value = 0; },
    dispose() { for (const [, s] of shells) s.removeFromParent(); mat.dispose(); },
  };
  return api;
}
