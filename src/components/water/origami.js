// Paper models, written as the flat faces between their folds. Each face is
// [side, ...corners]: side 0 is the coloured side of the sheet, 1 the back.
// Fronts point along +x and y is up; the waterline is y = 0.
import * as THREE from "three";
import { noiseGLSL, shadowGLSL } from "./surface";

const flip = (faces) => faces.map(([s, ...c]) => [s, ...c.map(([x, y, z]) => [x, y, -z])]);
const both = (faces) => [...faces, ...flip(faces)];
const spin = (faces, n) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
  return faces.map(([side, ...pts]) => [side, ...pts.map(([x, y, z]) => [x * c - z * s, y, x * s + z * c])]);
}).flat();

const MODELS = {
  boat: () => both([
    [0, [1, 0.42, 0], [0.52, -0.2, 0], [0.1, -0.2, 0.17], [0, 0.26, 0.4]],
    [0, [-1, 0.42, 0], [-0.52, -0.2, 0], [-0.1, -0.2, 0.17], [0, 0.26, 0.4]],
    [0, [0.1, -0.2, 0.17], [-0.1, -0.2, 0.17], [0, 0.26, 0.4]],
    [0, [0.52, -0.2, 0], [0.1, -0.2, 0.17], [-0.1, -0.2, 0.17], [-0.52, -0.2, 0]],
    [1, [1, 0.42, 0], [0, 0.26, 0.4], [0.4, 0.12, 0]],
    [1, [-1, 0.42, 0], [0, 0.26, 0.4], [-0.4, 0.12, 0]],
    [1, [0.4, 0.12, 0], [0, 0.26, 0.4], [-0.4, 0.12, 0]],
    [0, [0, 0.98, 0], [0.45, 0.14, 0], [0, 0.18, 0.17]],
    [0, [0, 0.98, 0], [-0.45, 0.14, 0], [0, 0.18, 0.17]],
  ]),
  plane: () => both([
    [0, [1.05, 0.1, 0], [-0.85, 0.16, 0.05], [-0.85, 0.3, 0.5]],
    [0, [1.05, 0.1, 0], [-0.85, 0.3, 0.5], [-0.7, 0.2, 0.78]],
    [1, [1.05, 0.1, 0], [-0.85, 0.16, 0.05], [-0.85, -0.2, 0], [0.2, -0.12, 0]],
  ]),
  crane: () => both([
    [0, [0.3, 0.16, 0], [0, -0.14, 0], [0, 0.14, 0.2]],
    [0, [-0.3, 0.16, 0], [0, -0.14, 0], [0, 0.14, 0.2]],
    [0, [0.3, 0.16, 0], [0, 0.44, 0], [0, 0.14, 0.2]],
    [0, [-0.3, 0.16, 0], [0, 0.44, 0], [0, 0.14, 0.2]],
    [0, [0.3, 0.2, 0.03], [-0.3, 0.2, 0.03], [-0.26, 0.5, 0.62], [0.12, 0.52, 0.66]],
    [1, [-0.26, 0.5, 0.62], [0.12, 0.52, 0.66], [-0.2, 0.46, 1.16]],
    [0, [0.14, 0.02, 0.05], [0.36, 0.2, 0], [0.8, 0.92, 0]],
    [0, [0.14, 0.02, 0.05], [0.16, 0.26, 0], [0.8, 0.92, 0]],
    [1, [0.8, 0.92, 0], [0.7, 0.76, 0.03], [1.08, 0.72, 0]],
    [0, [-0.14, 0.02, 0.05], [-0.36, 0.18, 0], [-1.02, 0.86, 0]],
    [0, [-0.14, 0.02, 0.05], [-0.16, 0.26, 0], [-1.02, 0.86, 0]],
  ]),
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
  pinwheel: () => spin([
    [1, [0, 0.03, 0], [0.92, 0.05, 0], [0.44, 0.04, 0.44]],
    [0, [0, 0.12, 0], [0.92, 0.05, 0], [0.4, 0.34, 0.2]],
    [0, [0.92, 0.05, 0], [0.44, 0.04, 0.44], [0.4, 0.34, 0.2]],
  ], 4),
  // the drinking cup, opened, with its two corners folded over
  cup: () => both([
    [0, [0.32, -0.24, 0], [0, -0.24, 0.17], [0, 0.62, 0.36], [0.62, 0.62, 0]],
    [0, [-0.32, -0.24, 0], [0, -0.24, 0.17], [0, 0.62, 0.36], [-0.62, 0.62, 0]],
    [1, [0, 0.63, 0.375], [0.6, 0.63, 0.02], [0.02, 0.1, 0.26]],
    [1, [0, 0.63, 0.375], [-0.6, 0.63, 0.02], [-0.34, 0.16, 0.16]],
    [0, [0.32, -0.24, 0], [0, -0.24, 0.17], [-0.32, -0.24, 0]],
    [0, [0.453, 0.14, 0], [0, 0.14, 0.254], [-0.453, 0.14, 0]],
  ]),
  // the fortune teller
  fortune: () => spin([
    [1, [0, 0.02, 0], [0.55, 0.1, 0], [0.46, 0.58, 0.46]],
    [1, [0, 0.02, 0], [0, 0.1, 0.55], [0.46, 0.58, 0.46]],
    [0, [0.55, 0.1, 0], [0.62, -0.02, 0.62], [0.46, 0.58, 0.46]],
    [0, [0, 0.1, 0.55], [0.62, -0.02, 0.62], [0.46, 0.58, 0.46]],
    [0, [0, -0.12, 0], [0.55, 0.1, 0], [0.62, -0.02, 0.62]],
    [0, [0, -0.12, 0], [0, 0.1, 0.55], [0.62, -0.02, 0.62]],
  ], 4),
  fish: () => both([
    [1, [0.92, 0.18, 0], [0.42, 0.44, 0], [0.4, 0.14, 0.27]],
    [1, [0.92, 0.18, 0], [0.42, -0.14, 0], [0.4, 0.14, 0.27]],
    [0, [0.42, 0.44, 0], [0.4, 0.14, 0.27], [-0.5, 0.18, 0], [-0.05, 0.64, 0]],
    [0, [0.42, -0.14, 0], [0.4, 0.14, 0.27], [-0.5, 0.18, 0]],
    [1, [-0.42, 0.2, 0.02], [-1.02, 0.66, 0.14], [-0.8, 0.22, 0]],
    [0, [-0.42, 0.16, 0.02], [-1.0, -0.12, 0.14], [-0.8, 0.22, 0]],
    [0, [0.3, 0.1, 0.24], [-0.08, 0.02, 0.56], [-0.1, 0.12, 0.17]],
  ]),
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
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6 + 0.34, crease * 0.45); // paper wears pale along a fold
        diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0, 0.09, vUp + 0.03 * noise1(q * 9.0))); // soaked at the waterline`)
      // alpha: how much of the pixel is paper standing clear of the water
      .replace("#include <dithering_fragment>", "float clear = vUp - texture2D(uSkin, vWet).z;\nif (uFlip < 0.0) { if (clear < 0.0) discard; gl_FragColor.a = 1.0; }\nelse gl_FragColor.a = clamp(clear / max(fwidth(clear), 1e-4) + 0.5, 0.0, 1.0);")
      // thin paper lets some light through
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += diffuseColor.rgb * 0.1;");
  };
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
