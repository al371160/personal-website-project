import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// A small mechanical keyboard whose two keys are links, with a little screen beside
// them whose eyes follow the cursor. A link with `copy` puts that text on the clipboard
// and ejects a sheet of paper from the slot under the screen. The keyboard is drawn with
// three.js; real <a> elements sit over the keys, so clicks, focus and screen
// readers work as usual. Without WebGL the links show as plain flat keys.

const KEY_PITCH = 2.12;
const KEY_REST_Y = 0.62;
// The base has two openings: a well for the keys and a recess for the screen.
const BASE = { width: 7.9, depth: 2.9, height: 0.78 };
const WELL = { x: -1.45, width: 4.52, depth: 2.42, radius: 0.08 };
const SCREEN = { x: 2.38, y: 0.62, width: 2.62, depth: 2.42, radius: 0.5 };
const TRAVEL = { rest: 0, hover: 0.07, press: 0.26 };
const CAP_TOP = 0.72;
// Resting pose, and how far the mouse can turn it from there (radians)
const POSE = { x: 0.04, y: -0.42, z: -0.07 };
const SWING = { x: 0.14, y: 0.2 };
const CAP_COLORS = [
  { cap: "#f2f0ec", ink: "#111111" },
  { cap: "#1d1d1d", ink: "#ff6b03" },
];

// The paper slot, on the front face below the screen
const SLOT = { x: SCREEN.x, y: 0.38, width: 1.78, height: 0.12 };
const PAPER = { width: 1.6, length: 0.6, feed: 0.36, float: 4.8, fade: 1.7 };

// Keycap tops are slightly scooped, like the real thing.
const scoop = (x, z) => CAP_TOP - 0.07 * (1 - Math.min(1, (x * x + z * z) / 0.72));

// Rounded-rectangle rings stacked into one closed skin. Each ring: [width, depth, radius, y].
function loft(rings, yAt) {
  const CORNER = 8;
  const positions = [];
  const index = [];
  const ringSize = CORNER * 4;

  rings.forEach(([w, d, r, y]) => {
    [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([sx, sz], corner) => {
      for (let i = 0; i < CORNER; i++) {
        const a = (corner + i / (CORNER - 1)) * (Math.PI / 2);
        const x = sx * (w / 2 - r) + Math.cos(a) * r;
        const z = sz * (d / 2 - r) + Math.sin(a) * r;
        positions.push(x, y ?? yAt(x, z), z);
      }
    });
  });

  for (let k = 0; k < rings.length - 1; k++) {
    for (let i = 0; i < ringSize; i++) {
      const j = (i + 1) % ringSize;
      const a = k * ringSize + i, b = k * ringSize + j;
      index.push(a, a + ringSize, b, b, a + ringSize, b + ringSize);
    }
  }

  // close the top
  const last = (rings.length - 1) * ringSize;
  const center = positions.length / 3;
  positions.push(0, rings[rings.length - 1][3] ?? yAt(0, 0), 0);
  for (let i = 0; i < ringSize; i++) index.push(last + i, center, last + ((i + 1) % ringSize));

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function roundedRect(path, cx, width, depth, radius) {
  const [l, t, r, b] = [cx - width / 2, depth / 2, cx + width / 2, -depth / 2];
  path.moveTo(l + radius, b);
  path.lineTo(r - radius, b);
  path.absarc(r - radius, b + radius, radius, -Math.PI / 2, 0, false);
  path.lineTo(r, t - radius);
  path.absarc(r - radius, t - radius, radius, 0, Math.PI / 2, false);
  path.lineTo(l + radius, t);
  path.absarc(l + radius, t - radius, radius, Math.PI / 2, Math.PI, false);
  path.lineTo(l, b + radius);
  path.absarc(l + radius, b + radius, radius, Math.PI, Math.PI * 1.5, false);
  return path;
}

function caseGeometry() {
  const bevel = 0.05;
  const shape = roundedRect(new THREE.Shape(), 0, BASE.width, BASE.depth, 0.14);
  [WELL, SCREEN].forEach(({ x, width, depth, radius }) =>
    shape.holes.push(roundedRect(new THREE.Path(), x, width, depth, radius))
  );
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: BASE.height - bevel * 2,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 8,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel, 0);
  return toCreasedNormals(geometry, 0.7);
}

function capGeometry() {
  const rings = [
    [1.86, 1.86, 0.1, 0],
    [1.88, 1.88, 0.11, 0.04],
    [1.58, 1.58, 0.15, CAP_TOP - 0.07],
    [1.53, 1.53, 0.15, CAP_TOP - 0.015],
  ];
  for (let s = 1.45; s > 0.1; s -= 0.15) rings.push([s, s, 0.15 * (s / 1.45), undefined]);
  return loft(rings, scoop);
}

function legendGeometry() {
  const geometry = new THREE.PlaneGeometry(1.42, 1.42, 16, 16);
  geometry.rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, scoop(p.getX(i), p.getZ(i)) + 0.008);
  geometry.computeVertexNormals();
  return geometry;
}

function drawLegend(canvas, icon, ink) {
  const c = canvas.getContext("2d");
  c.fillStyle = ink;
  c.strokeStyle = ink;
  c.translate(256, 256);
  c.scale(1.2, 1.2);

  if (icon === "linkedin") {
    c.translate(-280, -207);
    c.beginPath();
    c.arc(178, 112, 30, 0, Math.PI * 2);
    c.fill();
    c.fillRect(152, 160, 52, 172);
    c.beginPath();
    c.moveTo(236, 160);
    c.lineTo(286, 160);
    c.lineTo(286, 184);
    c.bezierCurveTo(298, 166, 318, 155, 344, 155);
    c.bezierCurveTo(392, 155, 412, 186, 412, 236);
    c.lineTo(412, 332);
    c.lineTo(360, 332);
    c.lineTo(360, 246);
    c.bezierCurveTo(360, 218, 350, 203, 326, 203);
    c.bezierCurveTo(301, 203, 288, 220, 288, 248);
    c.lineTo(288, 332);
    c.lineTo(236, 332);
    c.fill();
  } else {
    c.translate(-256, -213);
    c.lineWidth = 26;
    c.strokeRect(121, 113, 270, 200);
    c.beginPath();
    c.moveTo(126, 122);
    c.lineTo(256, 226);
    c.lineTo(386, 122);
    c.stroke();
  }
}

// The screen, in canvas pixels. A fine grid over the picture makes it read as an LCD.
const LCD = { width: 624, height: 576, cell: 12, reachX: 104, reachY: 96 };
const EYE = { width: 118, height: 196, gap: 104, radius: 26 };

// The smile is a blocky "^", like a text face: ^ ^
const SMILE = [
  "...#...",
  "..###..",
  ".##.##.",
  "##...##",
  "#.....#",
];

// `open` runs from 0 (shut, a thin line) to 1. `smiling` swaps in the smile sprite.
function drawEyes(canvas, gazeX, gazeY, open, smiling = false) {
  const { width, height, cell } = LCD;
  const c = canvas.getContext("2d");
  c.shadowBlur = 0;
  c.fillStyle = "#03060c";
  c.fillRect(0, 0, width, height);

  const h = Math.max(12, EYE.height * open);
  // eyes widen a touch as they close, so they squash instead of just shrinking
  const w = EYE.width * (1 + (1 - open) * 0.12);
  const centerY = height / 2 + gazeY;
  const block = cell * 2;
  const snap = (value) => Math.round(value / cell) * cell; // keep sprites on the pixel grid
  c.beginPath();
  [-1, 1].forEach((side) => {
    const centerX = width / 2 + gazeX + (side * (EYE.gap + EYE.width)) / 2;
    if (smiling) {
      const left = snap(centerX + side * 14 - (SMILE[0].length * block) / 2);
      const top = snap(centerY - (SMILE.length * block) / 2);
      SMILE.forEach((row, y) =>
        [...row].forEach((lit, x) => {
          if (lit === "#") c.rect(left + x * block, top + y * block, block, block);
        })
      );
    } else {
      c.roundRect(centerX - w / 2, centerY - h / 2, w, h, Math.min(EYE.radius, h / 2));
    }
  });
  c.fillStyle = "#1fa8ff";
  c.shadowColor = "#0090ff";
  [60, 18].forEach((blur) => {
    c.shadowBlur = blur;
    c.fill();
  });

  c.fillStyle = "rgba(0, 8, 24, 0.3)";
  for (let x = 0; x < width; x += cell) c.fillRect(x, 0, 2, height);
  for (let y = 0; y < height; y += cell) c.fillRect(0, y, width, 2);
}

const between = (min, max) => min + Math.random() * (max - min);
const smooth = (t) => t * t * (3 - 2 * t);

// How far out the paper is, over the feed: a jerk, one catch, then the rest shoots out.
function feedAt(t) {
  if (t < 0.22) return 0.42 * (t / 0.22);
  if (t < 0.55) return 0.42;
  return 0.42 + 0.58 * ((t - 0.55) / 0.45);
}

// How open the eyes are, `t` ms into a blink or a squint. Null once it is over.
function blinkAt(t) {
  if (t < 70) return 1 - Math.max(0, t) / 70;
  if (t < 105) return 0;
  if (t < 245) return smooth((t - 105) / 140);
  return null;
}
function squintAt(t, hold) {
  const narrow = 0.36;
  if (t < 170) return 1 - (1 - narrow) * smooth(Math.max(0, t) / 170);
  if (t < 170 + hold) return narrow;
  if (t < 420 + hold) return narrow + (1 - narrow) * smooth((t - 170 - hold) / 250);
  return null;
}

function drawPaper(canvas) {
  const { width, height } = canvas;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fbf8f1";
  c.fillRect(0, 0, width, height);
  c.fillStyle = "#141414";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.font = '500 118px "Alliance No.2", "Host Grotesk", "Helvetica Neue", Arial, sans-serif';
  c.fillText("copied!", width / 2, height / 2, width - 60);
}

// Fine grain, so the plastic doesn't look perfectly smooth
function grainTexture() {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = 110 + Math.random() * 60;
    data.set([v, v, v, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Grain needs UVs; project them from above and the sides.
function addBoxUVs(geometry, scale) {
  const { position, normal } = geometry.attributes;
  const uv = [];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)].map(Math.abs);
    if (ny > nx && ny > nz) uv.push(x * scale, z * scale);
    else if (nx > nz) uv.push(z * scale, y * scale);
    else uv.push(x * scale, y * scale);
  }
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return geometry;
}

export default function KeyboardLinks({ links }) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const anchorRefs = useRef([]);
  const setKeyRef = useRef(() => {});
  const printRef = useRef(() => {});
  const [status, setStatus] = useState("");
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas: canvasRef.current, antialias: true, alpha: true });
    } catch {
      setFlat(true);
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const studio = new RoomEnvironment();
    const envTarget = pmrem.fromScene(studio, 0.04);
    studio.dispose();
    pmrem.dispose();
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.32;

    const sun = new THREE.DirectionalLight("#ffffff", 2.1);
    sun.position.set(-4, 7, 3);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 18 });
    scene.add(sun);

    const grain = grainTexture();
    // Plastic with a light clear coat: soft body, glossy highlights
    const satin = (color, extra) =>
      new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, bumpMap: grain, bumpScale: 0.12, clearcoat: 0.55, clearcoatRoughness: 0.22, ...extra });

    const board = new THREE.Group();
    board.position.y = 0.3;
    board.rotation.set(POSE.x, POSE.y, POSE.z, "YXZ");
    scene.add(board);

    const add = (parent, geometry, material) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    add(board, addBoxUVs(caseGeometry(), 1.6), satin("#ff5c00", { clearcoat: 0.4 }));

    const floor = add(board, new THREE.BoxGeometry(BASE.width - 0.3, 0.3, BASE.depth - 0.3), new THREE.MeshStandardMaterial({ color: "#c43f00", roughness: 0.95 }));
    floor.position.y = 0.19;

    const eyesCanvas = document.createElement("canvas");
    eyesCanvas.width = LCD.width;
    eyesCanvas.height = LCD.height;
    drawEyes(eyesCanvas, 0, 0, 1);
    const eyesTexture = new THREE.CanvasTexture(eyesCanvas);
    eyesTexture.colorSpace = THREE.SRGBColorSpace;
    eyesTexture.anisotropy = 8;
    const screenShape = new THREE.PlaneGeometry(SCREEN.width, SCREEN.depth);
    screenShape.rotateX(-Math.PI / 2);
    const screen = add(board, screenShape, new THREE.MeshPhysicalMaterial({
      color: "#05070b", roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.03,
      envMap: envTarget.texture, envMapIntensity: 0.12,
      emissive: "#ffffff", emissiveMap: eyesTexture, emissiveIntensity: 1.25,
    }));
    screen.position.set(SCREEN.x, SCREEN.y, 0);
    screen.castShadow = false;

    // The gloss: one slanted, blurred rounded bar tucked into the top left corner of
    // the glass, brightest along its top edge. It slides a little as the board turns
    const glareCanvas = document.createElement("canvas");
    glareCanvas.width = glareCanvas.height = 256;
    const g = glareCanvas.getContext("2d");
    const bar = { x: 70, y: 68, width: 188, height: 72, slant: -0.8 };
    // Only the bar's shadow lands on the canvas: a blur that works in every browser
    g.shadowColor = "#fff";
    g.shadowBlur = 16;
    g.shadowOffsetX = 1000;
    g.translate(bar.x - 1000, bar.y);
    g.rotate(bar.slant);
    g.beginPath();
    g.roundRect(-bar.width / 2, -bar.height / 2, bar.width, bar.height, bar.height / 2);
    g.fill();
    g.resetTransform();
    g.shadowColor = "transparent";
    g.translate(bar.x, bar.y);
    g.rotate(bar.slant);
    const fade = g.createLinearGradient(0, -bar.height / 2, 0, bar.height / 2 + 8);
    fade.addColorStop(0, "rgba(255, 255, 255, 0.5)");
    fade.addColorStop(1, "rgba(255, 255, 255, 0.08)");
    g.globalCompositeOperation = "destination-in";
    g.fillStyle = fade;
    g.fillRect(-400, -400, 800, 800);
    const glareTexture = new THREE.CanvasTexture(glareCanvas);
    const glare = new THREE.Mesh(screenShape, new THREE.MeshBasicMaterial({ map: glareTexture, transparent: true, depthWrite: false }));
    glare.position.set(SCREEN.x, SCREEN.y + 0.01, 0);
    board.add(glare);

    const slotRim = roundedRect(new THREE.Shape(), 0, SLOT.width + 0.16, SLOT.height + 0.16, 0.12);
    slotRim.holes.push(roundedRect(new THREE.Path(), 0, SLOT.width, SLOT.height, 0.05));
    const rim = add(board, new THREE.ExtrudeGeometry(slotRim, { depth: 0.03, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2 }), satin("#f05400", { bumpMap: null }));
    rim.position.set(SLOT.x, SLOT.y, BASE.depth / 2);
    const slot = new THREE.Mesh(new THREE.PlaneGeometry(SLOT.width, SLOT.height), new THREE.MeshBasicMaterial({ color: "#0b0503" }));
    slot.position.set(SLOT.x, SLOT.y, BASE.depth / 2 + 0.004);
    board.add(slot);

    const paperCanvas = document.createElement("canvas");
    paperCanvas.width = 512;
    paperCanvas.height = 192; // same shape as PAPER
    const paperTexture = new THREE.CanvasTexture(paperCanvas);
    paperTexture.colorSpace = THREE.SRGBColorSpace;
    paperTexture.anisotropy = 8;

    const capShape = addBoxUVs(capGeometry(), 1.6);
    const legendShape = legendGeometry();
    const housing = new THREE.BoxGeometry(1.25, 0.34, 1.25);
    const housingMaterial = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.6 });
    const stem = new THREE.BoxGeometry(0.42, 0.5, 0.42);
    const stemMaterial = new THREE.MeshStandardMaterial({ color: "#d8d4cc", roughness: 0.5 });

    const keys = links.map((link, i) => {
      const colors = CAP_COLORS[i % CAP_COLORS.length];
      const x = WELL.x + (i - (links.length - 1) / 2) * KEY_PITCH;
      const base = add(board, housing, housingMaterial);
      base.position.set(x, 0.5, 0);

      const cap = new THREE.Group();
      cap.position.set(x, KEY_REST_Y, 0);
      board.add(cap);
      add(cap, stem, stemMaterial).position.y = 0.05;
      add(cap, capShape, satin(colors.cap));

      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      drawLegend(canvas, link.key, colors.ink);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      const legend = add(cap, legendShape, new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
      legend.castShadow = false;

      return { cap, offset: 0, velocity: 0, target: 0 };
    });

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.55, depthWrite: false }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    camera.position.set(0, 8.7, 8);
    camera.lookAt(0, 0.45, 0);

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous = 0;
    const turn = { x: 0, y: 0, targetX: 0, targetY: 0 };
    // Eyes hold still, then flick. `cursor` is where they would look to meet the mouse.
    const eyes = { x: 0, y: 0, open: 1, smiling: false, drawnSmiling: false, flick: null, blink: null, squint: null };
    const cursor = { x: 0, y: 0, movedAt: -Infinity };

    const render = () => renderer.render(scene, camera);

    // Sheets shoot out of the slot, lose speed, then drift off and turn slowly.
    const papers = [];
    const print = () => {
      if (papers.some((paper) => paper.age < PAPER.feed)) return;
      drawPaper(paperCanvas); // drawn on use, once the web font has loaded
      paperTexture.needsUpdate = true;
      const geometry = new THREE.PlaneGeometry(PAPER.width, PAPER.length, 1, 28);
      geometry.rotateX(-Math.PI / 2);
      const paperMaterial = (extra) =>
        new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: true, ...extra });
      const group = new THREE.Group();
      const front = paperMaterial({ side: THREE.FrontSide, map: paperTexture });
      const back = paperMaterial({ side: THREE.BackSide, color: "#fbf8f1" });
      group.add(new THREE.Mesh(geometry, front), new THREE.Mesh(geometry, back));
      group.rotation.order = "YXZ";
      board.add(group);
      papers.push({
        group, geometry, materials: [front, back], age: 0, loose: false,
        velocity: new THREE.Vector3(between(-0.2, 0.15), 1.0, 0.45),
        spin: new THREE.Vector3(between(0.5, 0.62), between(-0.4, 0.4), between(-0.3, 0.3)),
      });
      eyes.flick = null;
      flickTo(0, LCD.reachY);
      glanceDue = 0;
      glanceWithin(1300);
      wake();
    };

    const removePaper = (paper) => {
      paper.group.removeFromParent();
      paper.geometry.dispose();
      paper.materials.forEach((material) => material.dispose());
    };

    const animatePapers = (dt) => {
      for (let i = papers.length - 1; i >= 0; i--) {
        const paper = papers[i];
        paper.age += dt;
        const drift = paper.age - PAPER.feed;
        if (drift > PAPER.float) {
          removePaper(paper);
          papers.splice(i, 1);
          continue;
        }

        const still = calm.matches;
        if (!paper.loose) {
          const out = still ? 1 : feedAt(Math.min(1, paper.age / PAPER.feed));
          paper.group.position.set(SLOT.x, SLOT.y, BASE.depth / 2 + (out - 0.5) * PAPER.length);
          if (drift >= 0 && !still) {
            scene.attach(paper.group);
            paper.push = new THREE.Vector3(0, 0, 1).applyQuaternion(board.quaternion);
            paper.loose = true;
          }
        } else {
          paper.velocity.y -= 0.5 * dt; // low gravity: hangs, then sinks behind the gallery
          paper.velocity.multiplyScalar(1 - 0.12 * dt);
          paper.group.position.addScaledVector(paper.velocity, dt);
          paper.group.position.addScaledVector(paper.push, 3.2 * Math.exp(-8 * drift) * dt); // launch speed, dying away
          paper.group.rotation.x += paper.spin.x * dt;
          paper.group.rotation.y += paper.spin.y * dt;
          paper.group.rotation.z += paper.spin.z * dt;
        }

        // Droop while hanging from the slot, then relax into a slow ripple
        const free = paper.loose ? smooth(Math.min(1, drift / 1.2)) : 0;
        const p = paper.geometry.attributes.position;
        for (let v = 0; v < p.count; v++) {
          const z = p.getZ(v);
          const hanging = Math.max(0, paper.loose ? z + PAPER.length / 2 : paper.group.position.z + z - BASE.depth / 2);
          const ripple = 0.13 * z * z + 0.05 * Math.sin(z * 2.6 + paper.age * 2.2);
          p.setY(v, -0.07 * hanging * hanging * (1 - free) + ripple * free);
        }
        p.needsUpdate = true;
        paper.geometry.computeVertexNormals();
        const opacity = Math.min(1, (PAPER.float - drift) / PAPER.fade);
        paper.materials.forEach((material) => { material.opacity = opacity; });
      }
      return papers.length > 0;
    };

    const animateEyes = (now) => {
      if (!eyes.flick && !eyes.blink && !eyes.squint && eyes.smiling === eyes.drawnSmiling) return false;
      eyes.drawnSmiling = eyes.smiling;
      if (eyes.flick) {
        const { from, to, start, duration } = eyes.flick;
        const t = THREE.MathUtils.clamp((now - start) / duration, 0, 1);
        const k = 1 - (1 - t) ** 3;
        eyes.x = from.x + (to.x - from.x) * k;
        eyes.y = from.y + (to.y - from.y) * k;
        if (t === 1) eyes.flick = null;
      }
      const blink = eyes.blink && blinkAt(now - eyes.blink.start);
      const squint = eyes.squint && squintAt(now - eyes.squint.start, eyes.squint.hold);
      if (blink === null) eyes.blink = null;
      if (squint === null) eyes.squint = null;
      eyes.open = Math.min(blink ?? 1, squint ?? 1);
      // smiling eyes settle nearer the middle of the screen
      const settle = eyes.smiling ? 0.5 : 1;
      drawEyes(eyesCanvas, eyes.x * settle, eyes.y * settle, eyes.open, eyes.smiling);
      eyesTexture.needsUpdate = true;
      return Boolean(eyes.flick || eyes.blink || eyes.squint);
    };
    const tick = (now) => {
      const dt = THREE.MathUtils.clamp((now - previous) / 1000, 0, 1 / 30);
      previous = now;
      let moving = false;
      keys.forEach((key) => {
        if (calm.matches) {
          key.offset = key.target;
        } else {
          key.velocity += ((key.target - key.offset) * 900 - key.velocity * 38) * dt;
          key.offset += key.velocity * dt;
          if (Math.abs(key.velocity) > 0.002 || Math.abs(key.target - key.offset) > 0.0005) moving = true;
          else { key.offset = key.target; key.velocity = 0; }
        }
        key.cap.position.y = KEY_REST_Y - key.offset;
      });
      const ease = 1 - Math.exp(-7 * dt);
      turn.x += (turn.targetX - turn.x) * ease;
      turn.y += (turn.targetY - turn.y) * ease;
      if (Math.abs(turn.targetX - turn.x) + Math.abs(turn.targetY - turn.y) > 0.0005) moving = true;
      board.rotation.x = POSE.x + turn.x;
      board.rotation.y = POSE.y + turn.y;
      glareTexture.offset.x = turn.y * 0.25 + turn.x * 0.15;

      if (animateEyes(now)) moving = true;
      if (animatePapers(dt)) moving = true;

      placeLinks();
      render();
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const wake = () => {
      if (frame) return;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    };
    let smileTimer;
    printRef.current = print;
    setKeyRef.current = (i, state) => {
      keys[i].target = TRAVEL[state];
      if (links[i].smile) {
        clearTimeout(smileTimer);
        if (state !== "rest") eyes.smiling = true;
        // a moment's grace, so a pointer skimming the edge doesn't make it flicker
        else smileTimer = setTimeout(() => { eyes.smiling = false; wake(); }, 100);
      }
      wake();
    };

    // The canvas reaches past the keyboard's box so paper can float out of it,
    // but never past the window, which would widen the page.
    const pad = { x: 0, y: 0 };
    const toBox = (v, width, height) => {
      v.project(camera);
      return [
        ((v.x + 1) / 2) * (width + pad.x * 2) - pad.x,
        ((1 - v.y) / 2) * (height + pad.y * 2) - pad.y,
      ];
    };

    // Lay each link over its keycap as the camera sees it
    const placeLinks = () => {
      const { clientWidth: width, clientHeight: height } = root;
      scene.updateMatrixWorld(true);
      const v = new THREE.Vector3();
      keys.forEach((key, i) => {
        const xs = [], ys = [];
        [[0.84, CAP_TOP], [0.94, 0]].forEach(([r, y]) =>
          [[-r, -r], [r, -r], [r, r], [-r, r]].forEach(([x, z]) => {
            const [px, py] = toBox(v.set(x, y, z).applyMatrix4(key.cap.matrixWorld), width, height);
            xs.push(px);
            ys.push(py);
          })
        );
        const style = anchorRefs.current[i].style;
        style.left = `${Math.min(...xs)}px`;
        style.top = `${Math.min(...ys)}px`;
        style.width = `${Math.max(...xs) - Math.min(...xs)}px`;
        style.height = `${Math.max(...ys) - Math.min(...ys)}px`;
      });
    };

    const resize = () => {
      const { clientWidth: width, clientHeight: height } = root;
      if (!width || !height) return;
      const box = root.getBoundingClientRect();
      const room = Math.min(box.left, document.documentElement.clientWidth - box.right);
      pad.x = Math.floor(THREE.MathUtils.clamp(room, 0, width * 0.5));
      pad.y = Math.floor(height * 0.6);
      const [fullWidth, fullHeight] = [width + pad.x * 2, height + pad.y * 2];
      renderer.setSize(fullWidth, fullHeight, false);
      Object.assign(canvasRef.current.style, {
        left: `${-pad.x}px`, top: `${-pad.y}px`, width: `${fullWidth}px`, height: `${fullHeight}px`,
      });
      camera.aspect = width / height;
      camera.setViewOffset(width, height, -pad.x, -pad.y, fullWidth, fullHeight);
      camera.updateMatrixWorld();
      placeLinks();
      render();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    resize();

    // Where the cursor is on the screen's own axes, so the eyes look the right way
    // even though the keyboard sits at an angle
    const lookAt = (px, py, box) => {
      const project = (x, z) =>
        toBox(new THREE.Vector3(x, 0, z).applyMatrix4(screen.matrixWorld), box.width, box.height);
      const [ox, oy] = project(0, 0);
      const [ax, ay] = project(1, 0);
      const [bx, by] = project(0, 1);
      const [ux, uy, vx, vy] = [ax - ox, ay - oy, bx - ox, by - oy];
      const [dx, dy] = [px - ox, py - oy];
      const det = ux * vy - uy * vx;
      if (!det) return;
      const x = (dx * vy - dy * vx) / det;
      const y = (ux * dy - uy * dx) / det;
      const reach = Math.max(Math.hypot(x, y), 2.5); // full reach from 2.5 units away
      cursor.x = (x / reach) * LCD.reachX;
      cursor.y = (y / reach) * LCD.reachY;
      cursor.movedAt = performance.now();
    };

    // Eye behavior runs on timers, and only while the keyboard is on screen, so
    // nothing renders between movements.
    const timers = {};
    let visible = false;
    const later = (name, delay, action) => {
      clearTimeout(timers[name]);
      timers[name] = setTimeout(() => {
        if (visible && !document.hidden && !calm.matches) action();
        else later(name, 1000, action);
      }, delay);
    };

    const flickTo = (x, y) => {
      const distance = Math.hypot(x - eyes.x, y - eyes.y);
      if (distance < 6) return;
      eyes.flick = {
        from: { x: eyes.x, y: eyes.y },
        to: { x, y },
        start: performance.now(),
        duration: 55 + distance * 0.3,
      };
      // people often blink on a big glance
      if (distance > 150 && !eyes.blink && Math.random() < 0.3) eyes.blink = { start: performance.now() };
      wake();
    };

    let glanceDue = 0;
    const glanceWithin = (delay) => {
      const due = performance.now() + delay;
      if (glanceDue > performance.now() && glanceDue <= due) return;
      glanceDue = due;
      later("glance", delay, glance);
    };
    const glance = () => {
      glanceDue = 0;
      const idle = performance.now() - cursor.movedAt;
      if (idle < 1800) {
        // follow the mouse in small, slightly inaccurate jumps
        flickTo(cursor.x + between(-8, 8), cursor.y + between(-8, 8));
        glanceWithin(between(260, 700));
      } else {
        // nothing going on: look around, now and then back at the mouse
        if (Math.random() < 0.35) flickTo(cursor.x, cursor.y);
        else flickTo(between(-1, 1) * LCD.reachX, between(-0.8, 0.8) * LCD.reachY);
        glanceWithin(Math.random() < 0.25 ? between(250, 500) : between(900, 2800));
      }
    };

    const blink = () => {
      eyes.blink = { start: performance.now() };
      wake();
      later("blink", Math.random() < 0.18 ? 320 : between(2000, 5500), blink);
    };
    const squint = () => {
      eyes.squint = { start: performance.now(), hold: between(600, 1700) };
      wake();
      later("squint", between(6000, 13000), squint);
    };
    glanceWithin(between(900, 1600));
    later("blink", between(1500, 3000), blink);
    later("squint", between(4000, 8000), squint);

    const visibility = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; });
    visibility.observe(root);

    // Turn a little toward the mouse, wherever it is on the page
    const onMove = (event) => {
      if (event.pointerType !== "mouse" || calm.matches) return;
      const box = root.getBoundingClientRect();
      const dx = (event.clientX - (box.left + box.width / 2)) / window.innerWidth;
      const dy = (event.clientY - (box.top + box.height / 2)) / window.innerHeight;
      turn.targetY = THREE.MathUtils.clamp(dx, -1, 1) * SWING.y;
      turn.targetX = THREE.MathUtils.clamp(dy, -1, 1) * SWING.x;
      lookAt(event.clientX - box.left, event.clientY - box.top, box);
      // notice the mouse after a short reaction time, not instantly
      if (Math.hypot(cursor.x - eyes.x, cursor.y - eyes.y) > 30) glanceWithin(between(90, 220));
      wake();
    };
    window.addEventListener("pointermove", onMove);

    return () => {
      setKeyRef.current = () => {};
      printRef.current = () => {};
      papers.forEach(removePaper);
      paperTexture.dispose();
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      Object.values(timers).forEach(clearTimeout);
      clearTimeout(smileTimer);
      window.removeEventListener("pointermove", onMove);
      scene.traverse((o) => {
        o.geometry?.dispose();
        o.material?.map?.dispose();
        o.material?.emissiveMap?.dispose();
        o.material?.dispose();
      });
      grain.dispose();
      sun.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [links]);

  // Copy instead of following the link; if the clipboard is blocked, follow it after all.
  const copy = async (event, link) => {
    if (!link.copy || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      await navigator.clipboard.writeText(link.copy);
    } catch {
      window.location.href = link.href;
      return;
    }
    printRef.current();
    setStatus("");
    requestAnimationFrame(() => setStatus(`${link.label} copied!`));
  };

  return (
    <div className={`keyboard${flat ? " keyboard--flat" : ""}`} ref={rootRef}>
      <canvas ref={canvasRef} className="keyboard-canvas" aria-hidden="true" />
      {links.map((link, i) => {
        const external = !link.href.startsWith("mailto:");
        const set = (state) => () => setKeyRef.current(i, state);
        return (
          <a
            key={link.key}
            ref={(el) => { anchorRefs.current[i] = el; }}
            className="keyboard-key"
            href={link.href}
            target={external ? "_blank" : undefined}
            rel={external ? "noreferrer" : undefined}
            draggable={false}
            onClick={(event) => copy(event, link)}
            onPointerEnter={set("hover")}
            onPointerLeave={set("rest")}
            onPointerCancel={set("rest")}
            onPointerDown={set("press")}
            onPointerUp={set("hover")}
            onFocus={set("hover")}
            onBlur={set("rest")}
          >
            <span className="keyboard-label">{link.label}</span>
          </a>
        );
      })}
      <span className="keyboard-status" role="status">{status}</span>
    </div>
  );
}
