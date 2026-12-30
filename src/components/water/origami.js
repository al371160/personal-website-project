// Paper models, written as the flat faces between their folds. Each face is
// [side, ...corners]: side 0 is the coloured side of the sheet, 1 the back.
// Fronts point along +x and y is up; the waterline is y = 0. Faces that meet share both
// corners of the edge between them, so that each model reads as one folded sheet.
import * as THREE from "three";
import { noiseGLSL, shadowGLSL } from "./surface";

const flip = (faces) => faces.map(([s, ...c]) => [s, ...c.map(([x, y, z]) => [x, y, -z])]);
const both = (faces) => [...faces, ...flip(faces)];
const spin = (faces, n) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  return faces.map(([side, ...pts]) => [side, ...pts.map(([x, y, z]) => [x * c - z * s, y, x * s + z * c])]);
}).flat();

const MODELS = {
  boat: () => {
    const rim = [0, 0.26, 0.4], foot = [0, 0.16, 0.16];
    const half = (x) => {
      const bow = [x, 0.42, 0], keel = [0.52 * x, -0.2, 0], bilge = [0.1 * x, -0.2, 0.17], mast = [0.42 * x, 0.13, 0];
      return [[0, bow, keel, bilge, rim], [1, bow, rim, mast], [1, rim, foot, mast], [0, [0, 0.98, 0], mast, foot]];
    };
    return both([
      ...half(1), ...half(-1),
      [0, [0.1, -0.2, 0.17], [-0.1, -0.2, 0.17], rim],
      [0, [0.52, -0.2, 0], [0.1, -0.2, 0.17], [-0.1, -0.2, 0.17], [-0.52, -0.2, 0]],
    ]);
  },
  plane: () => both([
    [0, [1.05, 0.1, 0], [-0.85, 0.16, 0.05], [-0.85, 0.3, 0.5]],
    [0, [1.05, 0.1, 0], [-0.85, 0.3, 0.5], [-0.7, 0.2, 0.78]],
    [1, [1.05, 0.1, 0], [-0.85, 0.16, 0.05], [-0.85, -0.2, 0], [0.2, -0.12, 0]],
  ]),
  // wings, neck and tail all grow out of folds in the body
  crane: () => {
    const back = [0, 0.46, 0], keel = [0, -0.16, 0], wingF = [0.27, 0.13, 0.14], wingB = [-0.27, 0.13, 0.14];
    const chest = [0.36, 0.08, 0], nape = [0.2, 0.32, 0], throat = [0.31, 0.2, 0.06];
    const rump = [-0.36, 0.08, 0], loin = [-0.2, 0.32, 0], hip = [-0.31, 0.2, 0.06], tail = [-1.02, 0.86, 0];
    const crown = [0.72, 0.95, 0], jaw = [0.79, 0.81, 0], cheek = [0.755, 0.87, 0.025], beak = [1.09, 0.71, 0];
    const root = [0, 0.15, 0.17], front = [0.16, 0.36, 0.68], rear = [-0.24, 0.33, 0.68], tip = [-0.08, 0.5, 1.2];
    return both([
      [0, keel, chest, wingF], [0, keel, wingF, root], [0, keel, root, wingB], [0, keel, wingB, rump],
      [0, back, nape, wingF], [0, back, wingF, root], [0, back, root, wingB], [0, back, wingB, loin],
      [0, nape, throat, wingF], [0, throat, chest, wingF], [0, loin, hip, wingB], [0, hip, rump, wingB],
      [0, chest, throat, cheek, jaw], [0, throat, nape, crown, cheek], [0, crown, cheek, beak], [0, cheek, jaw, beak],
      [0, rump, hip, tail], [0, hip, loin, tail],
      [0, wingF, root, tip, front], [0, root, wingB, rear, tip],
    ]);
  },
  // the paper balloon you blow up
  cube: () => {
    const h = 0.46, out = [];
    const side = (o, u, v) => {
      const at = (a, b, k = 1) => o.map((c, i) => (c * k + u[i] * a + v[i] * b) * h + (i === 1 ? 0.2 : 0));
      const c = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], m = at(0, 0, 1.13);
      for (let i = 0; i < 4; i += 1) out.push([i % 2, c[i], c[(i + 1) % 4], m]);
    };
    side([1, 0, 0], [0, 1, 0], [0, 0, 1]); side([-1, 0, 0], [0, 1, 0], [0, 0, 1]);
    side([0, 1, 0], [1, 0, 0], [0, 0, 1]); side([0, -1, 0], [1, 0, 0], [0, 0, 1]);
    side([0, 0, 1], [1, 0, 0], [0, 1, 0]); side([0, 0, -1], [1, 0, 0], [0, 1, 0]);
    return out;
  },
  star: () => {
    const p = (r, a) => [Math.cos(a) * r, 0.04, Math.sin(a) * r], a = Math.PI / 5;
    return spin([
      [0, [0, 0.3, 0], p(0.94, 0), p(0.4, a)], [1, [0, 0.3, 0], p(0.94, 0), p(0.4, -a)],
      [0, [0, -0.16, 0], p(0.94, 0), p(0.4, a)], [0, [0, -0.16, 0], p(0.94, 0), p(0.4, -a)],
    ], 5);
  },
  // a square cut in from its corners, with every other point curled over to the middle
  pinwheel: () => {
    const y = 0.06, hub = [0, 0.27, 0], in0 = [0.15, y, 0], in1 = [0, y, 0.15];
    const point = [0.96, y + 0.02, 0], turn = [0.48, y + 0.02, 0.48], lift = [0, 0.16, 0.47], curl = [0.17, 0.35, 0.27];
    return spin([
      [1, [0, y, 0], in0, in1], [1, in1, in0, point, turn], [1, in1, turn, lift],
      [0, lift, turn, curl], [0, turn, hub, curl], [0, hub, lift, curl],
    ], 4);
  },
  // the drinking cup, opened, with its two corners folded over
  cup: () => both([
    [0, [0.32, -0.24, 0], [0, -0.24, 0.17], [0, 0.62, 0.36], [0.62, 0.62, 0]],
    [0, [-0.32, -0.24, 0], [0, -0.24, 0.17], [0, 0.62, 0.36], [-0.62, 0.62, 0]],
    [1, [0, 0.62, 0.36], [0.62, 0.62, 0], [0, 0.18, 0.31]],
    [1, [0, 0.62, 0.36], [-0.62, 0.62, 0], [0, 0.18, 0.31]],
    [0, [0.32, -0.24, 0], [0, -0.24, 0.17], [-0.32, -0.24, 0]],
    [0, [0.453, 0.14, 0], [0, 0.14, 0.254], [-0.453, 0.14, 0]],
  ]),
  // the fortune teller
  fortune: () => spin([
    [1, [0, 0.07, 0], [0.55, 0.1, 0], [0.46, 0.58, 0.46]],
    [1, [0, 0.07, 0], [0, 0.1, 0.55], [0.46, 0.58, 0.46]],
    [0, [0.55, 0.1, 0], [0.62, 0.05, 0.62], [0.46, 0.58, 0.46]],
    [0, [0, 0.1, 0.55], [0.62, 0.05, 0.62], [0.46, 0.58, 0.46]],
    [0, [0, -0.12, 0], [0.55, 0.1, 0], [0.62, 0.05, 0.62]],
    [0, [0, -0.12, 0], [0, 0.1, 0.55], [0.62, 0.05, 0.62]],
  ], 4),
  fish: () => {
    const nose = [0.92, 0.16, 0], top = [0.2, 0.56, 0], belly = [0.2, -0.18, 0], side = [0.35, 0.14, 0.28], rib = [0, 0.149, 0.189];
    const brow = [0.55, 0.366, 0], chin = [0.55, -0.015, 0];
    const over = [-0.48, 0.27, 0], under = [-0.48, 0.07, 0], waist = [-0.46, 0.16, 0.07];
    const upper = [-1.04, 0.52, 0.28], lower = [-1, 0.03, 0.2], notch = [-0.76, 0.19, 0];
    return both([
      [1, nose, brow, side], [1, nose, side, chin],
      [0, brow, top, side], [0, top, rib, side], [0, top, over, waist, rib],
      [0, chin, side, belly], [0, side, rib, belly], [0, rib, waist, under, belly],
      [1, side, rib, [-0.14, 0.05, 0.6]],
      [0, over, waist, upper], [0, waist, upper, lower], [0, waist, under, lower],
      [1, over, upper, notch], [1, upper, lower, notch], [0, under, lower, notch],
    ]);
  },
};

export function foldPaper(shape, front, back, water, sun) {
  const pos = [], col = [], edge = [];
  const sides = [front, back].map((c) => new THREE.Color(c));
  for (const [side, ...pts] of MODELS[shape]()) {
    for (let i = 1; i < pts.length - 1; i += 1) {
      const tri = [pts[0], pts[i], pts[i + 1]];
      // distance to each side of the triangle; sides that aren't folds count as far away
      const far = [0, i === pts.length - 2 ? 0 : 9, i === 1 ? 0 : 9];
      tri.forEach((p, k) => {
        pos.push(...p);
        col.push(...sides[side].toArray());
        edge.push(...[0, 1, 2].map((n) => (n === k ? 1 : 0) + far[n]));
      });
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute("fold", new THREE.Float32BufferAttribute(edge, 3));
  geo.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide, envMapIntensity: 0.9 });
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, water.uniforms, { uSunward: { value: sun } });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 fold; uniform vec3 uSunward; uniform vec2 uSize; uniform float uFlip; varying vec3 vFold, vOwn; varying float vUp; varying vec2 vWet;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvFold = fold; vOwn = position; vec3 inWorld = (modelMatrix * vec4(position, 1.0)).xyz;\nvUp = inWorld.y * uFlip; vWet = inWorld.xz / uSize + 0.5;")
      // paper has two sides: lift the shadow lookup towards the sun, whichever way a face was wound
      .replace("#include <shadowmap_vertex>", `
        vec3 facing = inverseTransformDirection(transformedNormal, viewMatrix);
        facing.y *= uFlip; worldPosition.y *= uFlip;
        facing *= dot(facing, uSunward) < 0.0 ? -1.0 : 1.0;
        transformedNormal = (viewMatrix * vec4(facing, 0.0)).xyz;
        #include <shadowmap_vertex>`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vFold, vOwn; varying float vUp; varying vec2 vWet; uniform sampler2D uSkin; uniform float uFlip;\n${noiseGLSL}`)
      .replace("#include <shadowmap_pars_fragment>", shadowGLSL)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 w = vFold / max(fwidth(vFold), vec3(1e-4));
        float crease = 1.0 - smoothstep(0.4, 2.2, min(w.x, min(w.y, w.z)));
        vec2 q = vOwn.xz * 1.3 + vOwn.yx * 0.9;
        float fibre = noise1(q * vec2(90.0, 14.0)) * 0.5 + noise1(q.yx * vec2(120.0, 20.0)) * 0.5;
        diffuseColor.rgb *= 0.97 + 0.07 * fibre + 0.05 * noise1(q * 5.0);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + 0.34, crease * 0.28); // paper wears pale along a fold
        float clear = vUp - texture2D(uSkin, vWet).z;
        diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 0.05, clear + 0.02 * noise1(q * 9.0))); // soaked at the waterline`)
      // alpha: how much of the pixel is paper standing clear of the water
      .replace("#include <dithering_fragment>", "if (uFlip < 0.0) { if (clear < 0.0) discard; gl_FragColor.a = 1.0; }\nelse gl_FragColor.a = clamp(clear / max(fwidth(clear), 1e-4) + 0.5, 0.0, 1.0);")
      // thin paper lets some light through
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.1;");
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
