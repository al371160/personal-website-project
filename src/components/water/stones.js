// The river bed: one flat sheet with a normal map. The picture is made here, once,
// by scattering rounded stones and photographing them from straight above; the
// stones themselves are then thrown away. It repeats every TILE units.
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { BED, lightGLSL, noiseGLSL, shadowGLSL } from "./surface";

const TILE = 5.5;
const TALL = 0.4; // heights are stored as a fraction of this

const COLORS = [
  [0x6b6f73, 5], [0x868883, 4], [0x565b60, 5], [0x3d4144, 4], [0x968774, 4], [0x9f7f5c, 3], [0x6d6f5b, 4], [0x8b5638, 1.3], [0xb8b5a9, 1.6], [0x72604f, 3],
].map(([c, w]) => [new THREE.Color(c), w]);

function random(seed) {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// a ball knocked about by a few soft planes and bumps, like something a river has rolled
function stone(detail, rand) {
  let geo = new THREE.IcosahedronGeometry(1, detail);
  geo.deleteAttribute("uv"); geo.deleteAttribute("normal");
  geo = mergeVertices(geo, 1e-4);
  const p = geo.attributes.position, v = new THREE.Vector3();
  const cuts = Array.from({ length: 7 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), d: 0.68 + rand() * 0.25 }));
  const waves = Array.from({ length: 3 }, () => ({ n: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(4), o: rand() * 6 }));
  for (let i = 0; i < p.count; i += 1) {
    v.fromBufferAttribute(p, i);
    let r = 1;
    for (const w of waves) r += Math.sin(v.dot(w.n) + w.o) * 0.055;
    for (const c of cuts) { const over = v.dot(c.n) - c.d; if (over > 0) r -= over * 0.75; }
    p.setXYZ(i, v.x * r, v.y * r, v.z * r);
  }
  geo.computeVertexNormals();
  return geo;
}

// colour (mode 0), or normal and height (mode 1), seen from above
const PHOTO_VERT = /* glsl */ `
  varying vec3 vOwn, vN, vTint; varying float vY;
  void main() {
    vec4 p = instanceMatrix * vec4(position, 1.0);
    vOwn = position * length(instanceMatrix[0].xyz) + instanceMatrix[3].xyz * 7.3;
    vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    vN = mat3(instanceMatrix) * (normal / (size * size));
    vTint = instanceColor; vY = p.y;
    gl_Position = projectionMatrix * modelViewMatrix * p;
  }
`;
const PHOTO_FRAG = /* glsl */ `
  varying vec3 vOwn, vN, vTint; varying float vY;
  uniform int uMode;
  ${noiseGLSL}
  void main() {
    float grain = (noise1(vOwn.xz * 70.0 + vOwn.y * 15.0) + noise1(vOwn.zx * 150.0 + vOwn.y * 30.0)) * 0.6;
    float blotch = noise1(vOwn.xy * 10.0 + vOwn.z * 7.0);
    if (uMode == 1) {
      vec3 n = normalize(vN);
      n.xz += 0.07 * vec2(grain, noise1(vOwn.zx * 80.0 + 9.0));
      gl_FragColor = vec4(normalize(n), vY / ${TALL.toFixed(1)});
      return;
    }
    float band = noise1(vec2(dot(vOwn, vec3(8.0, 18.0, 5.0)), dot(vOwn, vec3(1.0, 0.5, 1.3))));
    vec3 c = vTint * (1.0 + 0.16 * grain + 0.24 * blotch + 0.14 * band);
    // the odd quartz vein, and a film of algae
    float vein = smoothstep(0.045, 0.0, abs(noise1(vOwn.zx * 4.0 + vOwn.y * 3.0))) * step(0.86, hash1(floor(vTint.rg * 900.0)));
    c = mix(c, vec3(0.5, 0.49, 0.45), vein * 0.65);
    c = mix(c, vec3(0.085, 0.09, 0.045), 0.28 * smoothstep(0.0, 0.8, blotch + 0.35 * grain));
    gl_FragColor = vec4(c, 1.0);
  }
`;
const QUAD = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
// the finished colour map: gaps between stones darkened, and in alpha the shadow
// each stone throws, both worked out from the heights
const FINISH_FRAG = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uColor, uShape;
  uniform vec2 uSunStep;
  float tall(vec2 uv) { return texture2D(uShape, uv).a; }
  void main() {
    float h = tall(vUv), shade = 0.0, around = 0.0;
    for (int i = 1; i <= 24; i++) {
      float k = float(i) / 24.0;
      shade = max(shade, smoothstep(0.0, 0.07, tall(vUv + uSunStep * k) - h - k));
    }
    for (int i = 0; i < 20; i++) {
      float a = float(i) * 2.4, r = sqrt((float(i) + 0.5) / 20.0) * 0.022;
      around += clamp((tall(vUv + vec2(cos(a), sin(a)) * r) - h) * 3.0, 0.0, 1.0);
    }
    vec3 c = texture2D(uColor, vUv).rgb * mix(1.0, 0.3, min(1.0, around / 20.0 * 2.2));
    gl_FragColor = vec4(sqrt(c), 1.0 - shade); // square root: keeps steps in the darks small
  }
`;
const NORMAL_FRAG = "varying vec2 vUv; uniform sampler2D uShape; void main(){ gl_FragColor = vec4(texture2D(uShape, vUv).rgb * 0.5 + 0.5, 1.0); }";

function scatter(rand) {
  const group = new THREE.Group();
  const material = new THREE.ShaderMaterial({ vertexShader: PHOTO_VERT, fragmentShader: PHOTO_FRAG, uniforms: { uMode: { value: 0 } } });
  const total = COLORS.reduce((s, c) => s + c[1], 0);
  const tint = (out) => {
    let n = rand() * total;
    const [c] = COLORS.find((x) => (n -= x[1]) < 0) || COLORS[0];
    return out.copy(c).multiplyScalar(0.62 + rand() * 0.5);
  };
  // biggest first; a grid that wraps around keeps the search for overlaps short
  const N = 11, cell = TILE / N, cells = Array.from({ length: N * N }, () => []);
  const at = (x, z) => ((Math.floor(z / cell) + N) % N) * N + ((Math.floor(x / cell) + N) % N);
  const apart = (a, b) => { const d = Math.abs(a - b); return Math.min(d, TILE - d); };
  const clear = (x, z, r, pack) => {
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) for (const s of cells[at(x + i * cell, z + j * cell)]) {
      if (Math.hypot(apart(s[0], x), apart(s[1], z)) < (s[2] + r) * pack) return false;
    }
    return true;
  };
  const kinds = [
    { tries: 260, size: [0.17, 0.29], detail: 9, pack: 0.95 },
    { tries: 6000, size: [0.08, 0.16], detail: 6, pack: 0.8 },
    { tries: 26000, size: [0.034, 0.075], detail: 3, pack: 0.74 },
    { tries: 60000, size: [0.015, 0.031], detail: 2, pack: 0.62 },
  ];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), scale = new THREE.Vector3(), color = new THREE.Color();
  for (const kind of kinds) {
    const found = [];
    for (let i = 0; i < kind.tries; i += 1) {
      const x = rand() * TILE, z = rand() * TILE, r = kind.size[0] + (kind.size[1] - kind.size[0]) * Math.pow(rand(), 1.6);
      if (!clear(x, z, r, kind.pack)) continue;
      cells[at(x, z)].push([x, z, r]);
      found.push([x, z, r]);
    }
    const shapes = 4;
    for (let s = 0; s < shapes; s += 1) {
      const mine = found.filter((_, i) => i % shapes === s);
      const mesh = new THREE.InstancedMesh(stone(kind.detail, rand), material, mine.length);
      mine.forEach(([x, z, r], i) => {
        const tall = 0.45 + rand() * 0.28;
        pos.set(x, r * tall * 0.35, z);
        q.setFromEuler(e.set((rand() - 0.5) * 0.5, rand() * 6.28, (rand() - 0.5) * 0.5));
        scale.set(r * (1 + rand() * 0.25), r * tall, r * (0.75 + rand() * 0.2));
        mesh.setMatrixAt(i, m.compose(pos, q, scale));
        mesh.setColorAt(i, tint(color));
      });
      mesh.frustumCulled = false;
      group.add(mesh);
    }
  }
  return { group, material };
}

function photograph(renderer, sun, res) {
  const { group, material } = scatter(random(11));
  const scene = new THREE.Scene();
  scene.add(group);
  // straight down, with the texture's u along x and v along z. Seen from above with
  // z up, x runs leftwards, so left and right are swapped to undo it
  const camera = new THREE.OrthographicCamera(0, -TILE, TILE, 0, 0, 4);
  camera.up.set(0, 0, 1);
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  material.side = THREE.DoubleSide;

  const raw = (depthBuffer) => new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer });
  const kept = (size) => new THREE.WebGLRenderTarget(size, size, {
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, depthBuffer: false,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4,
  });
  const color = raw(true), shape = raw(true), map = kept(res), normals = kept(res / 2);
  const auto = renderer.autoClear;
  renderer.autoClear = false;
  [color, shape].forEach((target, mode) => {
    material.uniforms.uMode.value = mode;
    renderer.setRenderTarget(target);
    renderer.setClearColor(mode ? new THREE.Color(0, 1, 0) : new THREE.Color(0.11, 0.098, 0.078), mode ? 0 : 1);
    renderer.clear();
    // neighbours too, so stones on the edge carry on over it
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) {
      group.position.set(i * TILE, 0, j * TILE);
      renderer.render(scene, camera);
    }
  });
  const develop = (target, fragmentShader, uniforms) => {
    const quad = new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false }));
    renderer.setRenderTarget(target);
    quad.render(renderer);
    quad.material.dispose(); quad.dispose();
  };
  const reach = TALL / sun.y / TILE; // how far a shadow of full height falls, in tiles
  develop(map, FINISH_FRAG, { uColor: { value: color.texture }, uShape: { value: shape.texture }, uSunStep: { value: new THREE.Vector2(sun.x * reach, sun.z * reach) } });
  develop(normals, NORMAL_FRAG, { uShape: { value: shape.texture } });
  renderer.setRenderTarget(null);
  renderer.autoClear = auto;
  color.dispose(); shape.dispose(); material.dispose();
  group.children.forEach((c) => { c.geometry.dispose(); c.dispose(); });
  return { map, normals };
}

export function createBed(renderer, water, sun) {
  const small = Math.min(window.screen.width, window.screen.height) < 600;
  const { map, normals } = photograph(renderer, sun, Math.min(renderer.capabilities.maxTextureSize, small ? 2048 : 3072));
  // simple lighting: matt stones, skylight from above, and a wet sheen
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, water.uniforms, { uStones: { value: map.texture }, uStoneNormals: { value: normals.texture } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vPos;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPos = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vPos; uniform sampler2D uStones, uStoneNormals;\n${lightGLSL}`)
      .replace("#include <shadowmap_pars_fragment>", shadowGLSL)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec4 stones = texture2D(uStones, vPos.xz / ${TILE.toFixed(1)});
        diffuseColor.rgb = stones.rgb * stones.rgb;`)
      .replace("#include <normal_fragment_maps>", `
        normal = normalize((viewMatrix * vec4(texture2D(uStoneNormals, vPos.xz / ${TILE.toFixed(1)}).rgb * 2.0 - 1.0, 0.0)).xyz);`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        float I = lightAt(vPos);
        vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        reflectedLight.indirectDiffuse = diffuseColor.rgb * mix(vec3(0.075, 0.092, 0.115), vec3(0.21, 0.255, 0.325), 0.5 + 0.5 * dot(normal, up));
        vec3 halfway = normalize(directionalLights[0].direction + normalize(vViewPosition));
        reflectedLight.directDiffuse *= I * sqrt(I) * 0.85 + 0.2;
        reflectedLight.directDiffuse += reflectedLight.directDiffuse / max(diffuseColor.rgb, 0.02) * pow(max(dot(normal, halfway), 0.0), 18.0) * 0.02;
        reflectedLight.directDiffuse *= mix(0.12, 1.0, stones.a);`)
      .replace("#include <dithering_fragment>", "gl_FragColor.a = 0.0;"); // alpha marks what is above the water
  };
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(30, 24).rotateX(-Math.PI / 2), material);
  mesh.position.y = -BED;
  mesh.receiveShadow = true;
  return { mesh, dispose() { map.dispose(); normals.dispose(); } };
}
