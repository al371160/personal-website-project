// The water: ripples simulated on the GPU, the light they focus on the bed, and
// the pass that draws the surface over everything under and in it.
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";

export const AREA = { w: 13, d: 9.5 }; // the simulated stretch of river, centred on 0
export const FLOW = [0.26, 0.017]; // drift of the surface, units per second
const SWELL = 0.8; // how much the water moves by itself: 0 lies still until touched, 1 is a lively river
const CLOUDS = 0.2; // how fast cloud shadows cross, units per second; slower than FLOW
const LIT = { w: 11, d: 8, z: 0 }; // where light on the bed is worked out
const SIM = [640, 468], READ = [60, 44], SKIN = [640, 468], LIGHT = [1100, 800];
const REST = 10; // seconds without a touch after which the ripples are gone, and stop being worked out
const BANK = 1.6; // how far round the far bank goes, in radians to each side
const MAX_DROPS = 16;
const STEP = 1 / 120;

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

export const noiseGLSL = /* glsl */ `
  float hash1(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise1(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y) * 2.0 - 1.0;
  }
`;
export const BED = 0.62; // how deep the stones lie

// Wavelets, if SWELL allows any: carried along by the current; each layer also slides its own way so
// the pattern never sits still or repeats
const WAVES = /* glsl */ `
  ${noiseGLSL}
  float waves(vec2 p, float t, float fine) {
    ${SWELL ? "" : "return 0.0;"}
    p += 60.0 - vec2(${FLOW[0].toFixed(3)}, ${FLOW[1].toFixed(3)}) * t;
    vec2 a = mat2(0.8, -0.6, 0.6, 0.8) * p, b = mat2(0.28, 0.96, -0.96, 0.28) * p;
    p.y += 0.2 * noise1(p * 0.7 + t * 0.1);
    float h = 0.026 * noise1(p * vec2(0.8, 1.1) + vec2(t * 0.2, t * 0.12))
            + 0.011 * noise1(a * 2.1 + vec2(-t * 0.34, t * 0.25));
    h += fine * 0.0026 * noise1(b * vec2(4.0, 5.4) + vec2(t * 0.6, -t * 0.5));
    return h * ${SWELL.toFixed(2)};
  }
`;

const SIM_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uState;
  uniform vec2 uTexel, uSize;
  uniform vec4 uDrops[${MAX_DROPS}];
  uniform int uCount;
  void main() {
    vec2 s = texture2D(uState, vUv).rg;
    float lap = texture2D(uState, vUv + vec2(uTexel.x, 0.0)).r + texture2D(uState, vUv - vec2(uTexel.x, 0.0)).r
              + texture2D(uState, vUv + vec2(0.0, uTexel.y)).r + texture2D(uState, vUv - vec2(0.0, uTexel.y)).r - 4.0 * s.r;
    float n = (s.r + (s.r - s.g) * 0.989 + 0.17 * lap) * 0.996;
    vec2 w = (vUv - 0.5) * uSize;
    for (int i = 0; i < ${MAX_DROPS}; i++) {
      if (i >= uCount) break;
      vec2 d = w - uDrops[i].xy;
      n += uDrops[i].w * exp(-dot(d, d) / (uDrops[i].z * uDrops[i].z));
    }
    // fade out at the borders, so nothing bounces back into view
    vec2 e = min(vUv, 1.0 - vUv);
    n *= mix(0.9, 1.0, smoothstep(0.0, 0.05, min(e.x, e.y)));
    gl_FragColor = vec4(clamp(n, -0.3, 0.3), s.r, 0.0, 1.0);
  }
`;
// Everything that shapes the surface, worked out once per frame for all who need it:
// xy the slope, z the height, w the height as the light on the bed sees it
const SKIN_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uState;
  uniform vec2 uSize;
  uniform float uTime;
  ${WAVES}
  float ripple(vec2 w) { return texture2D(uState, w / uSize + 0.5).r; }
  void main() {
    const float e = 0.026;
    vec2 w = (vUv - 0.5) * uSize, x = vec2(e, 0.0), z = vec2(0.0, e);
    float swell = waves(w, uTime, 0.8), r = ripple(w);
    vec2 slope = (vec2(waves(w + x, uTime, 0.8), waves(w + z, uTime, 0.8)) - swell) / e;
    slope += vec2(ripple(w + x) - ripple(w - x), ripple(w + z) - ripple(w - z)) / (2.0 * e);
    gl_FragColor = vec4(slope, swell + r, r * 1.5 + swell * 3.4);
  }
`;
const READ_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uState;
  void main() {
    float v = clamp(texture2D(uState, vUv).r * 2.0 + 0.5, 0.0, 1.0) * 255.0;
    gl_FragColor = vec4(floor(v) / 255.0, fract(v), 0.0, 1.0);
  }
`;

// Bend the sun through a fine grid over the water and measure how much each piece
// shrank (light gathers) or grew (light spreads) by the time it lands.
const LIGHT_VERT = /* glsl */ `
  uniform sampler2D uSkin;
  uniform vec2 uSize, uCell;
  uniform vec3 uLit, uSun;
  varying vec2 vOld, vNew;
  float surf(vec2 w) { return texture2D(uSkin, w / uSize + 0.5).a; }
  void main() {
    vec2 w = (uv - 0.5) * uLit.xy + vec2(0.0, uLit.z);
    float h = surf(w);
    vec3 n = normalize(vec3((h - surf(w + vec2(uCell.x, 0.0))) / uCell.x, 1.0, (h - surf(w + vec2(0.0, uCell.y))) / uCell.y));
    vec3 ray = refract(-uSun, n, 1.0 / 1.333), flat0 = refract(-uSun, vec3(0.0, 1.0, 0.0), 1.0 / 1.333);
    float d = ${BED.toFixed(2)} + 0.35;
    // indexed by where the light would have crossed the surface, so the bed can look it up at any depth
    vOld = w;
    vNew = w + (ray.xz / -ray.y - flat0.xz / -flat0.y) * d;
    gl_Position = vec4((vNew - vec2(0.0, uLit.z)) / uLit.xy * 2.0, 0.0, 1.0);
  }
`;
const LIGHT_FRAG = /* glsl */ `
  varying vec2 vOld, vNew;
  void main() {
    float before = length(dFdx(vOld)) * length(dFdy(vOld)), after = length(dFdx(vNew)) * length(dFdy(vNew));
    gl_FragColor = vec4(vec3(min(before / max(after, 1e-7), 7.0)), 1.0);
  }
`;
// three spins the shadow blur differently at every pixel, which reads as grain once
// the water bends it; the same turn everywhere gives a clean soft edge
export const shadowGLSL = THREE.ShaderChunk.shadowmap_pars_fragment.replaceAll("interleavedGradientNoise( gl_FragCoord.xy ) * PI2", "0.6");

export const lightGLSL = /* glsl */ `
  uniform sampler2D uLightMap; uniform vec3 uLit; uniform vec2 uLean;
  float lightAt(vec3 p) {
    vec2 q = p.xz + uLean * p.y;
    vec2 uv = (q - vec2(0.0, uLit.z)) / uLit.xy + 0.5, d = vec2(0.8 / ${LIGHT[0]}.0, 0.8 / ${LIGHT[1]}.0);
    float I = (texture2D(uLightMap, uv + d).r + texture2D(uLightMap, uv - d).r
             + texture2D(uLightMap, uv + vec2(d.x, -d.y)).r + texture2D(uLightMap, uv + vec2(-d.x, d.y)).r) * 0.25;
    vec2 e = min(uv, 1.0 - uv);
    return mix(1.0, I, smoothstep(0.02, 0.14, min(e.x, e.y)));
  }
`;

// The skyline of the far bank, by direction: x the pines, y the hill behind them.
// It never moves, so it is drawn once into a strip one pixel high.
const BANK_FRAG = /* glsl */ `
  varying vec2 vUv;
  ${noiseGLSL}
  float pines(float x, float size) { // pointed tops of uneven height, side by side
    float f = abs(fract(x) - 0.5) * 2.0;
    return size * (0.45 + 0.55 * hash1(vec2(floor(x), 7.0))) * (1.0 - f);
  }
  void main() {
    float az = (vUv.x - 0.5) * ${(BANK * 2).toFixed(1)};
    // taller at the sides, open in the middle
    float near = 0.3 + 0.24 * smoothstep(0.1, 0.6, abs(az + 0.06)) + 0.07 * noise1(vec2(az * 4.0, 5.0));
    near += max(pines(az * 17.0, 0.1), pines(az * 27.0 + 0.4, 0.075));
    gl_FragColor = vec4(near, 0.47 + 0.2 * noise1(vec2(az * 1.7, 2.0)), 0.0, 1.0);
  }
`;

const SURFACE_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uScene, uDepth, uSkin, uBank, uMirror;
  uniform mat4 uUnproject, uProject;
  uniform vec3 uEye, uSun;
  uniform vec2 uSize;
  uniform float uTime;
  ${noiseGLSL}
  vec3 worldAt(vec2 uv, float d) {
    vec4 p = uUnproject * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  vec4 skin(vec2 xz) { return texture2D(uSkin, xz / uSize + 0.5); }

  // what the water mirrors: pines and a hill on the far bank, and clouds going slowly over them
  vec3 sky(vec3 r) {
    float el = r.y, az = atan(r.x, -r.z);
    vec2 bank = texture2D(uBank, vec2(az / ${(BANK * 2).toFixed(1)} + 0.5, 0.5)).rg;
    vec2 q = r.xz / (el + 0.25) - vec2(uTime * 0.02, 0.0);
    float cloud = smoothstep(-0.25, 0.65, noise1(q * 1.1 + 3.0) * 0.7 + noise1(q * 2.7 + 9.0) * 0.35);
    vec3 c = mix(mix(vec3(0.36, 0.52, 0.68), vec3(0.075, 0.2, 0.42), smoothstep(0.1, 0.8, el)), vec3(0.72, 0.78, 0.84), cloud * 0.75);
    vec3 hill = mix(vec3(0.1, 0.15, 0.17), c, 0.25);
    c = mix(hill, c, smoothstep(bank.y - 0.02, bank.y + 0.03, el));
    return mix(vec3(0.019, 0.033, 0.025), c, smoothstep(bank.x - 0.035, bank.x + 0.035, el));
  }
  // now and then a cloud covers the sun: how much of it, at a place on the water.
  // One cloud every 20 units, each a bit different; the first starts just out of view
  float shade(vec2 p) {
    p.x += 8.0 - uTime * ${CLOUDS.toFixed(2)};
    float which = floor(p.x / 20.0 + 0.5);
    vec2 d = vec2(p.x - which * 20.0 + (which == 0.0 ? 0.0 : 5.0 * hash1(vec2(which, 3.0)) - 2.5), p.y + 1.6 - 2.2 * hash1(vec2(which, 9.0)));
    float edge = length(d * vec2(0.8, 1.0)) + 0.9 * noise1(p * 0.7) + 0.35 * noise1(p * 1.9 + 7.0);
    return smoothstep(3.1, 1.9, edge);
  }

  void main() {
    vec4 base = texture2D(uScene, vUv);
    vec3 col = base.rgb;
    vec3 hit = worldAt(vUv, texture2D(uDepth, vUv).r);
    vec3 rd = normalize(worldAt(vUv, 1.0) - uEye);
    float cover = shade(hit.xz);
    vec3 dim = mix(vec3(1.0), vec3(0.34, 0.4, 0.48), cover); // only skylight is left
    col *= dim;
    if (rd.y < -0.01 && base.a < 0.999) {
      float t = -uEye.y / rd.y;
      vec3 p = uEye + rd * t;
      p = uEye + rd * ((skin(p.xz).z - uEye.y) / rd.y);
      // at the rim of a paper, look past it to the bed
      if (hit.y > p.y) hit = uEye + rd * ((-${BED} - uEye.y) / rd.y);
      vec2 slope = skin(p.xz).xy;
      vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));

      // bend what lies below by how far refraction would move it
      vec3 bent = refract(rd, n, 1.0 / 1.333), level = refract(rd, vec3(0.0, 1.0, 0.0), 1.0 / 1.333);
      float reach = clamp(p.y - hit.y, 0.0, 1.5);
      vec4 c = uProject * vec4(hit + (bent - level) * reach * 1.2, 1.0);
      vec2 uv = clamp(c.xy / c.w * 0.5 + 0.5, 0.001, 0.999);
      vec3 below = worldAt(uv, texture2D(uDepth, uv).r);
      vec4 got = texture2D(uScene, uv);
      if (got.a > 0.0) { got = base; below = hit; } // that is something above the water
      vec3 seen = got.rgb * dim;

      // light fades along its way through the water, red first, and leaves a murky green-black
      float path = length(below - p);
      vec3 through = exp(-path * vec3(0.62, 0.36, 0.34));
      vec3 murk = mix(vec3(0.016, 0.034, 0.034), vec3(0.003, 0.0075, 0.0095), smoothstep(0.8, 4.0, path));
      col = seen * through + murk * (1.0 - through);

      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(n, -rd), 0.0), 5.0);
      // the far bank and clouds are big and far: they sway where the ripples would shred them
      vec3 r = reflect(rd, normalize(vec3(-slope.x * 0.28, 1.0, -slope.y * 0.28)));
      r.y = abs(r.y);
      vec4 paperBelow = texture2D(uMirror, clamp(vUv + slope * vec2(0.22, -0.3) / (1.0 + t * 0.12), 0.0, 1.0));
      col = mix(col, sky(r) * (1.0 - paperBelow.a) + paperBelow.rgb * dim, min(1.0, fres * mix(3.0, 1.1, smoothstep(0.1, 0.6, fres))));
      col += vec3(1.0, 0.95, 0.86) * pow(max(dot(reflect(rd, n), uSun), 0.0), 500.0) * 3.0 * (1.0 - cover);
      // the paper's own share of a pixel on its edge, so edges stay smooth
      vec3 paper = got.a > 0.0 ? base.rgb * base.a : max(base.rgb - got.rgb * (1.0 - base.a), 0.0);
      col = paper * dim + col * (1.0 - base.a);
    }
    vec2 v = vUv - 0.5;
    col *= 1.0 - dot(v, v) * 0.55;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// the same swell as WAVES, for things that float on it
const fract = (v) => v - Math.floor(v);
const hash = (x, y) => {
  let a = fract(x * 0.1031), b = fract(y * 0.1031), c = a;
  const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33);
  a += d; b += d; c += d;
  return fract((a + b) * c);
};
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), s = (f) => f * f * f * (f * (f * 6 - 15) + 10), u = s(x - i), v = s(y - j);
  return ((hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v) * 2 - 1;
};
const swellAt = (x, z, t) => {
  if (!SWELL) return 0;
  const px = x + 60 - FLOW[0] * t, pz = z + 60 - FLOW[1] * t, ax = 0.8 * px + 0.6 * pz, az = -0.6 * px + 0.8 * pz;
  const y = pz + 0.2 * noise(px * 0.7 + t * 0.1, pz * 0.7 + t * 0.1);
  return SWELL * (0.026 * noise(px * 0.8 + t * 0.2, y * 1.1 + t * 0.12) + 0.011 * noise(ax * 2.1 - t * 0.34, az * 2.1 + t * 0.25));
};

export function createWater(renderer, sun) {
  const size = new THREE.Vector2(AREA.w, AREA.d);
  const target = (w, h, extra) => new THREE.WebGLRenderTarget(w, h, {
    type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false, ...extra,
  });
  let state = target(...SIM), spare = target(...SIM);
  const small = target(...READ, { type: THREE.UnsignedByteType }), light = target(...LIGHT);
  const skin = target(...SKIN, { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping });
  const time = { value: 0 }, stateU = { value: state.texture }, lit = { value: new THREE.Vector3(LIT.w, LIT.d, LIT.z) };
  // how far sideways the sun travels per unit of depth, under level water
  const k = 1 / 1.333, down = Math.sqrt(1 - k * k * (1 - sun.y * sun.y));
  const lean = { value: new THREE.Vector2((-sun.x * k) / down, (-sun.z * k) / down) };

  const drops = Array.from({ length: MAX_DROPS }, () => new THREE.Vector4());
  const quad = (fragmentShader, uniforms) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false }));
  const sim = quad(SIM_FRAG, { uState: stateU, uSize: { value: size }, uTexel: { value: new THREE.Vector2(1 / SIM[0], 1 / SIM[1]) }, uDrops: { value: drops }, uCount: { value: 0 } });
  const read = quad(READ_FRAG, { uState: stateU });
  const shape = quad(SKIN_FRAG, { uState: stateU, uSize: { value: size }, uTime: time });
  const bank = target(1024, 1);
  const skyline = quad(BANK_FRAG, {});
  renderer.setRenderTarget(bank);
  skyline.render(renderer);
  skyline.material.dispose(); skyline.dispose();
  const surface = quad(SURFACE_FRAG, {
    uBank: { value: bank.texture },
    uScene: { value: null }, uDepth: { value: null }, uSkin: { value: skin.texture }, uMirror: { value: null }, uTime: time, uSize: { value: size },
    uUnproject: { value: new THREE.Matrix4() }, uProject: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uSun: { value: sun },
  });

  const GX = 380, GZ = 336;
  const beams = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, GX, GZ), new THREE.ShaderMaterial({
    uniforms: { uSkin: { value: skin.texture }, uSize: { value: size }, uLit: lit, uCell: { value: new THREE.Vector2(LIT.w / GX, LIT.d / GZ) }, uSun: { value: sun } },
    vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG,
    blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
  }));
  beams.frustumCulled = false;
  const still = new THREE.Camera();

  const queue = [], heights = new Float32Array(READ[0] * READ[1]), bytes = new Uint8Array(READ[0] * READ[1] * 4);
  let reading = false, live = true, late = 0, idle = REST;
  const settle = () => {
    for (const t of [state, spare]) { renderer.setRenderTarget(t); renderer.setClearColor(0, 1); renderer.clear(); }
    renderer.setRenderTarget(null);
    heights.fill(0);
  };
  settle();

  return {
    // for materials that lie under the water
    uniforms: { uLightMap: { value: light.texture }, uLit: lit, uLean: lean, uSkin: { value: skin.texture }, uSize: { value: size }, uFlip: { value: 1 } }, // uFlip: -1 while drawing the reflection
    disturb(x, z, radius, amount) { idle = 0; if (queue.length < 160) queue.push([x, z, radius, amount]); },
    // height of the water (its ripples a frame or two old), for things that float
    heightAt(x, z) {
      const [w, h] = READ;
      const gx = Math.min(w - 1.001, Math.max(0, (x / AREA.w + 0.5) * w - 0.5)), gz = Math.min(h - 1.001, Math.max(0, (z / AREA.d + 0.5) * h - 0.5));
      const ix = Math.floor(gx), iz = Math.floor(gz), fx = gx - ix, fz = gz - iz, i = iz * w + ix;
      return (heights[i] * (1 - fx) + heights[i + 1] * fx) * (1 - fz) + (heights[i + w] * (1 - fx) + heights[i + w + 1] * fx) * fz + swellAt(x, z, time.value);
    },
    update(dt, clock) {
      time.value = clock;
      const moving = idle < REST;
      idle += dt;
      if (moving && idle >= REST) settle();
      late = moving ? Math.min(late + dt, STEP * 4) : 0;
      while (late >= STEP) {
        late -= STEP;
        const batch = queue.splice(0, MAX_DROPS);
        batch.forEach((d, i) => drops[i].set(...d));
        sim.material.uniforms.uCount.value = batch.length;
        stateU.value = state.texture;
        renderer.setRenderTarget(spare);
        sim.render(renderer);
        [state, spare] = [spare, state];
      }
      stateU.value = state.texture;
      if (moving && !reading) {
        reading = true;
        renderer.setRenderTarget(small);
        read.render(renderer);
        renderer.readRenderTargetPixelsAsync(small, 0, 0, ...READ, bytes).then(() => {
          if (live && idle < REST) for (let i = 0; i < heights.length; i += 1) heights[i] = ((bytes[i * 4] + bytes[i * 4 + 1] / 255) / 255 - 0.5) / 2;
          reading = false;
        }, () => { reading = false; });
      }
      renderer.setRenderTarget(skin);
      shape.render(renderer);
      renderer.setRenderTarget(light);
      renderer.setClearColor(0, 1);
      renderer.clear();
      renderer.render(beams, still);
      renderer.setRenderTarget(null);
    },
    draw(camera, scene, mirror) {
      const u = surface.material.uniforms;
      u.uProject.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      u.uUnproject.value.copy(u.uProject.value).invert();
      u.uEye.value.copy(camera.position);
      u.uScene.value = scene.texture;
      u.uDepth.value = scene.depthTexture;
      u.uMirror.value = mirror.texture;
      renderer.setRenderTarget(null);
      surface.render(renderer);
    },
    dispose() {
      live = false;
      [state, spare, small, skin, bank, light].forEach((t) => t.dispose());
      [sim, read, shape, surface].forEach((q) => { q.material.dispose(); q.dispose(); });
      beams.geometry.dispose(); beams.material.dispose();
    },
  };
}
