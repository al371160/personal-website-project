import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import * as THREE from "three";
import { projects } from "../../data/projects";
import { optimizeImage, videoPoster } from "../../utils/cloudinary";
import { FLOW, createWater } from "./surface";
import { createBed } from "./stones";
import { foldPaper } from "./origami";

// What drifts by: one paper model per project. `paper` is the front and back of
// the sheet; the shapes are in origami.js.
const PAPERS = [
  { slug: "pact", shape: "crane", paper: [0xc8321f, 0xf3ebdd] },
  { slug: "penn-electric-racing", shape: "boat", paper: [0xf4efe4, 0xb3202c] },
  { slug: "nasa-apps", shape: "plane", paper: [0xf2efe8, 0x33557f] },
  { slug: "orble-tea", shape: "cup", paper: [0xd9a3a0, 0xf6ead6] },
  { slug: "minecraft", shape: "cube", paper: [0x5f8f3e, 0x86ad55] },
  { slug: "saturn", shape: "star", paper: [0xe0a92e, 0xf0cd72] },
  { slug: "penn-labs", shape: "fortune", paper: [0x24477e, 0xf2eee3] },
  { slug: "clockwork-climb", shape: "pinwheel", paper: [0x2f7d78, 0xf0e4c8] },
  { slug: "hackprinceton-2026", shape: "fish", paper: [0xe2682c, 0xf6eee0] },
].map((p) => {
  const project = projects.find((x) => x.slug === p.slug);
  const media = project?.thumbnail || project?.hero;
  const image = media?.src && (media.type === "video" ? videoPoster(media.src, 640) : optimizeImage(media.src, 640));
  return { ...p, label: project?.title ?? p.slug, image };
});

const SUN = new THREE.Vector3(-0.42, 1, -0.28).normalize();
// where each one crosses the middle: 0 is the top of the view, 1 the bottom
const LANES = [0.5, 0.12, 0.72, 0.3, 0.9, 0.04, 0.6, 0.2, 0.8];
// how sparse the paper is: the trip round, in widths of the view. At 1 every paper is
// always in view; at 2 about half are, the rest waiting out of sight
const SPREAD = 2.2;
const SLANT = FLOW[1] / FLOW[0]; // the current runs left to right
const CENTRE = new THREE.Vector2();

const MIRRORED = 1; // layer drawn into the reflection

const clamp = THREE.MathUtils.clamp;
const ease = (t) => t * t * (3 - 2 * t);
// kept between visits, so coming back from a project finds the river as it was
const kept = { along: PAPERS.map((_, i) => (i + 0.6) / PAPERS.length) };

function skyLight(renderer) {
  const scene = new THREE.Scene();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 vP; void main(){ gl_FragColor = vec4(mix(vec3(0.1, 0.12, 0.11), vec3(0.62, 0.74, 0.9), smoothstep(-0.1, 0.8, vP.y)), 1.0); }",
  }));
  scene.add(ball);
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(scene, 0);
  pmrem.dispose(); ball.geometry.dispose(); ball.material.dispose();
  return target;
}

export default function WaterScene({ onFirstFrame }) {
  const wrapRef = useRef(null), cursorRef = useRef(null), focusRef = useRef(null);
  const [failed, setFailed] = useState(null);
  const navigate = useNavigate();
  const live = useRef({});
  Object.assign(live.current, { navigate, onFirstFrame });
  if (failed) throw failed;

  useEffect(() => {
    const wrap = wrapRef.current, cursorEl = cursorRef.current;
    const cursorLabel = cursorEl.querySelector(".pool-cursor-label"), cursorImg = cursorEl.querySelector(".pool-cursor-img");
    for (const p of PAPERS) if (p.image) new Image().src = p.image;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, stencil: false, powerPreference: "high-performance" });
    } catch (err) {
      setFailed(err);
      return undefined;
    }
    let pixels = Math.min(window.devicePixelRatio, 1.5);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.className = "water-canvas";
    wrap.prepend(canvas);

    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(42, 1, 0.4, 40);
    const env = skyLight(renderer);
    scene.environment = env.texture;
    scene.environmentIntensity = 0.75;
    const sun = new THREE.DirectionalLight(0xfff0da, 4.2);
    sun.position.copy(SUN).multiplyScalar(24).z += 0.5;
    sun.castShadow = true;
    // the shadow map lies along the river and covers only the part in view (see resize)
    sun.shadow.mapSize.set(1536, 768);
    Object.assign(sun.shadow.camera, { top: 3.6, bottom: -3.6, near: 20, far: 28 });
    sun.shadow.camera.up.set(0, 0, -1);
    sun.target.position.set(0, 0, 0.5);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 2.5;
    sun.layers.enable(MIRRORED);
    scene.add(sun, sun.target);

    const water = createWater(renderer, SUN);
    const bed = createBed(renderer, water, SUN);
    scene.add(bed.mesh);

    const main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) });

    const mirror = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });

    /* ── the paper ── */
    const fleet = new THREE.Group();
    scene.add(fleet);
    const boats = PAPERS.map((p, i) => {
      const mesh = foldPaper(p.shape, ...p.paper, water, SUN);
      mesh.userData.boat = i;
      mesh.layers.enable(MIRRORED);
      fleet.add(mesh);
      return {
        ...p, mesh, i, along: kept.along[i], x: 0, z: 0, y: 0, vy: 0, ox: 0, oz: 0, vx: 0, vz: 0, side: 0, gx: 0, gz: 0, spin: 0, pace: 1, lift: 0, tiltX: 0, tiltZ: 0,
        yaw: i * 2.4, turn: 0, phase: i * 1.7, radius: 0.5, fresh: true,
      };
    });
    let paperSize = 0.4, top = -2, bottom = 3, edge = 5;

    const ray = new THREE.Raycaster();
    const onWater = (nx, ny, out) => {
      ray.setFromCamera({ x: nx, y: ny }, camera);
      const { origin, direction } = ray.ray, t = -origin.y / direction.y;
      if (!(t > 0) || t > 60) return false;
      out.copy(origin).addScaledVector(direction, t);
      return true;
    };
    const spot = new THREE.Vector3();
    const resize = () => {
      const w = wrap.clientWidth, h = wrap.clientHeight;
      if (!w || !h) return;
      renderer.setPixelRatio(pixels);
      renderer.setSize(w, h, false);
      main.setSize(Math.round(w * pixels), Math.round(h * pixels));
      mirror.setSize(Math.round(w * pixels / 2), Math.round(h * pixels / 2));
      camera.aspect = w / h;
      // tall screens stand further back, so there is still some width to float in
      const tall = clamp((1.25 - camera.aspect) / 0.8, 0, 1);
      camera.fov = 42 + tall * 10;
      camera.position.set(0, 2.05 + tall * 0.85, 4.5 + tall * 0.4);
      camera.rotation.set(THREE.MathUtils.degToRad(-39 - tall * 5), 0, 0);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      paperSize = 0.37 - tall * 0.06;
      onWater(0, -0.75, spot);
      bottom = spot.z;
      onWater(0, 0.55, spot); // clear of the links along the top
      top = spot.z;
      onWater(1, 0.7, spot);
      edge = clamp(spot.x + 1, 2.4, 7); // far enough out to be off screen
      Object.assign(sun.shadow.camera, { left: -edge, right: edge });
      sun.shadow.camera.updateProjectionMatrix();
    };

    /* ── pointer ── */
    const pointer = { x: 0, y: 0, ndc: new THREE.Vector2(9, 9), at: new THREE.Vector3(), wet: false, inside: false, down: false, moved: 0, pressed: null, last: new THREE.Vector3() };
    let hovered = null, active = null, clock = 0;
    // the paper being moved, where it was taken hold of, and where it was last let go
    let dragging = null, dropped = null;
    const grip = new THREE.Vector2(), held = new THREE.Vector2(); // pointer to paper; pointer last frame
    const overOf = (b) => (b.along * SPREAD * 2 - 1) * edge;
    const laneOf = (b) => top + (bottom - top) * LANES[b.i] + overOf(b) * SLANT + (reduceMotion ? 0 : Math.sin(clock * 0.3 + b.phase * 2) * 0.12);
    // let go: the current takes it on from here, still moving a little from the throw
    const drop = () => {
      const b = dragging;
      dragging = null; hovered = null;
      dropped = { x: pointer.x, y: pointer.y };
      b.along = clamp((b.x / edge + 1) / (2 * SPREAD), 0, 0.999);
      b.ox = b.x - overOf(b); b.oz = 0;
      b.side = b.z - laneOf(b);
      b.vx = clamp(b.gx * 0.5, -1.2, 1.2); b.vz = clamp(b.gz * 0.5, -1.2, 1.2);
      b.turn = clamp(b.spin * 0.6, -2.5, 2.5);
    };
    const pick = () => {
      // a paper that has been caught stays caught while the pointer is near it
      if (hovered && pointer.wet && Math.hypot(hovered.x - pointer.at.x, hovered.z - pointer.at.z) < hovered.radius * 1.6) return hovered;
      ray.setFromCamera(pointer.ndc, camera);
      const [hit] = ray.intersectObjects(fleet.children, false);
      if (hit) return boats[hit.object.userData.boat];
      // paper is thin: being close counts
      let best = null, gap = 0.16;
      for (const b of boats) { const d = Math.hypot(b.x - pointer.at.x, b.z - pointer.at.z) - b.radius; if (pointer.wet && d < gap) { gap = d; best = b; } }
      return best;
    };
    const track = (e) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX; pointer.y = e.clientY;
      pointer.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
      pointer.wet = onWater(pointer.ndc.x, pointer.ndc.y, pointer.at);
    };
    // further away, a touch has to be bigger to be seen
    const reach = (z) => clamp((camera.position.z - z) / 3.2, 0.7, 2);
    const push = (x, z, force, dx = 0, dz = 0) => {
      const size = 1.1 * reach(z);
      for (const b of boats) {
        const ax = b.x - x, az = b.z - z, d = Math.hypot(ax, az) || 1, k = 1 - d / size;
        if (k <= 0 || b === active) continue;
        b.vx += (ax / d) * k * force + dx * k; b.vz += (az / d) * k * force + dz * k;
        b.turn += (Math.random() - 0.5) * k * force;
      }
    };
    const onMove = (e) => {
      const x = pointer.x, y = pointer.y, fresh = !pointer.inside;
      track(e);
      pointer.inside = true;
      if (pointer.down) pointer.moved += Math.hypot(e.clientX - x, e.clientY - y);
      if (pointer.down && pointer.pressed && !dragging && pointer.moved >= 8) {
        dragging = pointer.pressed;
        dragging.gx = dragging.gz = dragging.spin = 0;
        held.set(pointer.at.x, pointer.at.z);
      }
      if (dropped && Math.hypot(pointer.x - dropped.x, pointer.y - dropped.y) > 24) dropped = null;
      if (!pointer.wet) return;
      if (fresh) { pointer.last.copy(pointer.at); return; }
      const dx = pointer.at.x - pointer.last.x, dz = pointer.at.z - pointer.last.z, d = Math.hypot(dx, dz), k = reach(pointer.at.z);
      if (d < 0.09 * k) return;
      if (!pointer.down) { pointer.last.copy(pointer.at); return; } // hovering leaves the water alone
      // dragged through the water: evenly spaced dents
      const steps = Math.min(6, Math.ceil(d / (0.1 * k)));
      for (let i = 1; i <= steps; i += 1) {
        water.disturb(pointer.last.x + (dx * i) / steps, pointer.last.z + (dz * i) / steps, 0.1 * k, -0.0035 * Math.min(1, d / 0.3 + 0.4));
      }
      push(pointer.at.x, pointer.at.z, 0.12, clamp(dx, -0.5, 0.5) * 0.7, clamp(dz, -0.5, 0.5) * 0.7);
      pointer.last.copy(pointer.at);
    };
    const onDown = (e) => {
      if (e.button) return;
      track(e);
      Object.assign(pointer, { down: true, inside: true, moved: 0, pressed: pick() });
      dropped = null;
      if (pointer.pressed) grip.set(pointer.pressed.x - pointer.at.x, pointer.pressed.z - pointer.at.z);
      pointer.last.copy(pointer.at);
      canvas.setPointerCapture?.(e.pointerId);
      if (pointer.wet && !pointer.pressed) {
        water.disturb(pointer.at.x, pointer.at.z, 0.1 * reach(pointer.at.z), -0.032);
        push(pointer.at.x, pointer.at.z, 0.45);
      }
    };
    const onUp = (e) => {
      if (!pointer.down) return;
      pointer.down = false;
      const boat = pointer.pressed;
      if (dragging) drop();
      else if (e.type === "pointerup" && boat && pointer.moved < 8) {
        // with no hover to show what it is, the first tap does; the second opens it
        if (e.pointerType === "mouse" || hovered === boat) { live.current.navigate(`/work/${boat.slug}`); return; }
        hovered = boat;
      } else if (e.pointerType !== "mouse") hovered = null;
      if (e.pointerType !== "mouse") pointer.inside = false;
    };
    const onLeave = (e) => { if (e.pointerType === "mouse" && !pointer.down) { pointer.inside = false; hovered = null; } };
    const listeners = [["pointermove", onMove], ["pointerdown", onDown], ["pointerup", onUp], ["pointercancel", onUp], ["pointerleave", onLeave]];
    listeners.forEach(([name, fn]) => canvas.addEventListener(name, fn));

    /* ── motion ── */
    const euler = new THREE.Euler(0, 0, 0, "XYZ"), heading = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
    const drift = (dt) => {
      for (const b of boats) {
        const still = b === active && b !== dragging;
        // reached by keyboard while out of sight: bring it into view
        if (still && b !== hovered && Math.abs(b.x) > edge * 0.8) { b.along = 0.5 / SPREAD; b.ox = b.oz = 0; b.fresh = true; }
        if (still && !b.fresh) {
          // pointed at, it stops dead, and later sets off again from right here
          b.pace = b.vx = b.vz = b.vy = b.turn = 0;
          b.ox = b.x - overOf(b); b.oz = b.z - laneOf(b) - b.side;
          continue;
        }
        b.pace += ((b === dragging ? 0 : 1) - b.pace) * (1 - Math.exp(-dt * 2));
        b.along += ((dt * FLOW[0]) / (2 * edge * SPREAD)) * b.pace * (reduceMotion ? 0.4 : 1);
        // pushed off course, it slides back into the current
        const drag = Math.exp(-dt * 0.9), home = Math.exp(-dt * 0.12);
        b.vx *= drag; b.vz *= drag;
        b.ox = (b.ox + b.vx * dt) * home; b.oz = (b.oz + b.vz * dt) * home;
        // at the end of the trip: round again from the left
        if (b.along >= 1) { b.along %= 1; b.ox = b.oz = b.vx = b.vz = b.side = 0; b.fresh = true; }
        kept.along[b.i] = b.along;
        let x = overOf(b) + b.ox, z = laneOf(b) + b.side + b.oz, follow = 6;
        if (b === dragging) {
          // it swings round to trail behind the hand, like something towed by the
          // point it was taken hold of
          const arm = Math.max(grip.length(), paperSize), from = grip.lengthSq() > 1e-6 ? Math.atan2(grip.y, grip.x) : Math.PI / 2;
          const swing = Math.atan2(Math.sin(from) * arm - (pointer.at.z - held.y), Math.cos(from) * arm - (pointer.at.x - held.x)) - from;
          const by = Math.atan2(Math.sin(swing), Math.cos(swing)) * 0.8;
          held.set(pointer.at.x, pointer.at.z);
          grip.rotateAround(CENTRE, by);
          b.yaw -= by;
          if (dt > 0) b.spin += (-by / dt - b.spin) * 0.15;
          x = clamp(pointer.at.x + grip.x, 0.5 - edge, edge - 0.5); z = clamp(pointer.at.z + grip.y, top - 0.5, bottom + 0.6);
          follow = 18; b.vx = b.vz = 0;
        }
        const wasX = b.x, wasZ = b.z;
        if (b.fresh) { b.x = x; b.z = z; b.fresh = false; }
        b.x += (x - b.x) * (1 - Math.exp(-dt * follow)); b.z += (z - b.z) * (1 - Math.exp(-dt * follow));
        if (b === dragging && dt > 0) { b.gx += ((b.x - wasX) / dt - b.gx) * 0.2; b.gz += ((b.z - wasZ) / dt - b.gz) * 0.2; }
        b.radius = paperSize * 0.85;

        b.lift += ((b === dragging ? 1 : 0) - b.lift) * (1 - Math.exp(-dt * 8));
        const h = ease(clamp(b.lift, 0, 1)), e = 0.35;
        const sx = clamp((water.heightAt(b.x + e, b.z) - water.heightAt(b.x - e, b.z)) / (2 * e), -0.2, 0.2);
        const sz = clamp((water.heightAt(b.x, b.z + e) - water.heightAt(b.x, b.z - e)) / (2 * e), -0.2, 0.2);
        const level = clamp(water.heightAt(b.x, b.z), -0.08, 0.1) + (reduceMotion ? 0 : Math.sin(clock * 1.3 + b.phase) * 0.012) + h * 0.07;
        b.vy += ((level - b.y) * 60 - b.vy * 7) * dt;
        b.y += b.vy * dt;
        b.turn += (0.07 * Math.sin(clock * 0.21 + b.phase) - b.turn) * (1 - Math.exp(-dt * 0.8));
        if (b !== dragging) b.yaw += b.turn * dt * (reduceMotion ? 0.3 : 1);
        const rock = reduceMotion ? 0 : 0.045;
        const settle = 1 - Math.exp(-dt * 6);
        b.tiltX += (sz * 1.2 + Math.sin(clock * 0.9 + b.phase) * rock - b.tiltX) * settle;
        b.tiltZ += (-sx * 1.2 + Math.cos(clock * 1.1 + b.phase * 1.4) * rock - b.tiltZ) * settle;
        euler.set(b.tiltX, 0, b.tiltZ);
        b.mesh.quaternion.setFromEuler(euler).multiply(heading.setFromAxisAngle(UP, b.yaw));
        b.mesh.scale.setScalar(paperSize * (1 + h * 0.12));
        b.mesh.position.set(b.x, b.y, b.z);
      }
      for (let i = 0; i < boats.length; i += 1) for (let j = i + 1; j < boats.length; j += 1) {
        const a = boats[i], b = boats[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, gap = (a.radius + b.radius) * 1.15 - d;
        if (gap <= 0) continue;
        const k = gap * 1.6 * dt / d * 4;
        a.vx -= dx * k; a.vz -= dz * k; b.vx += dx * k; b.vz += dz * k;
      }
    };

    const card = () => {
      if (pointer.inside && !pointer.down && !dropped) hovered = pick();
      const focused = boats.find((b) => b.slug === focusRef.current);
      active = dragging || hovered || focused || null;
      const shown = dragging ? null : active; // no card in the way while moving one
      if (active && !pointer.inside) {
        const box = canvas.getBoundingClientRect();
        v.copy(active.mesh.position).project(camera);
        pointer.x = clamp(box.left + ((v.x + 1) / 2) * box.width, 20, box.right - 250);
        pointer.y = clamp(box.top + ((1 - v.y) / 2) * box.height, box.top + 20, box.bottom - 190);
      }
      // near the edges the card opens inwards; the plus stays on the pointer
      const left = pointer.x > window.innerWidth - 260 && pointer.inside, up = pointer.y > window.innerHeight - 190 && pointer.inside;
      cursorEl.style.transform = `translate(${pointer.x}px, ${pointer.y}px) translate(${left ? -100 : 0}%, ${up ? -100 : 0}%)`;
      cursorEl.classList.toggle("opens-left", left);
      cursorEl.classList.toggle("opens-up", up);
      cursorEl.classList.toggle("is-on", !!shown);
      canvas.style.cursor = dragging ? "grabbing" : shown ? "none" : "default";
      const key = shown?.slug || "";
      if (cursorEl.dataset.key === key) return;
      cursorEl.dataset.key = key;
      cursorEl.classList.toggle("has-label", !!key);
      cursorEl.classList.toggle("has-image", !!shown?.image);
      cursorLabel.textContent = shown?.label || "";
      if (shown?.image) cursorImg.src = shown.image;
    };

    /* ── drawing ── */
    // the paper upside down, lit from below, is what the water sees; half size is plenty
    const drawMirror = () => {
      fleet.scale.y = -1;
      sun.position.y *= -1;
      water.uniforms.uFlip.value = -1;
      camera.layers.set(MIRRORED);
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(mirror);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.shadowMap.autoUpdate = true;
      camera.layers.set(0);
      water.uniforms.uFlip.value = 1;
      sun.position.y *= -1;
      fleet.scale.y = 1;
      fleet.updateMatrixWorld(true); // the pointer looks for papers where they really are
    };

    let raf = 0, last = 0, first = true, frames = 0, spent = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      const gap = (now - last) / 1000, dt = clamp(gap, 0, 1 / 30);
      last = now;
      clock += dt;
      // on a slow machine, trade sharpness for speed
      if (!first && gap < 0.25) { frames += 1; spent += gap; }
      if (frames === 90) {
        if (spent / frames > 0.026 && pixels > 0.8) { pixels = Math.max(0.75, pixels * 0.75); resize(); }
        frames = 0; spent = 0;
      }
      card();
      drift(dt);
      water.update(dt, clock * (reduceMotion ? 0.5 : 1));
      renderer.setRenderTarget(main);
      renderer.setClearColor(0x05090a, 0);
      renderer.clear();
      renderer.render(scene, camera);
      drawMirror();
      water.draw(camera, main, mirror);
      if (first) { first = false; live.current.onFirstFrame?.(); }
    };
    const run = () => { if (!raf && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };
    const onVisible = () => (document.hidden ? stop() : run());
    document.addEventListener("visibilitychange", onVisible);
    resize();
    const watcher = new ResizeObserver(resize);
    watcher.observe(wrap);
    run();

    return () => {
      stop();
      watcher.disconnect();
      document.removeEventListener("visibilitychange", onVisible);
      listeners.forEach(([name, fn]) => canvas.removeEventListener(name, fn));
      scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
      sun.shadow.map?.dispose();
      env.dispose();
      bed.dispose();
      main.depthTexture.dispose(); main.dispose(); mirror.dispose();
      water.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <div className="water" ref={wrapRef}>
      <h1 className="water-title">Alex likes the water</h1>
      <Link to="/" className="water-exit" aria-label="Back to the tree">
        <svg viewBox="0 0 30 30" aria-hidden="true"><circle cx="15" cy="15" r="14" /><path d="M10.5 10.5l9 9m0-9l-9 9" /></svg>
      </Link>
      {/* keyboard access to the paper; shown on focus */}
      <nav className="pool-links" aria-label="Projects on the water">
        {PAPERS.map((p) => (
          <Link key={p.slug} to={`/work/${p.slug}`} onFocus={() => (focusRef.current = p.slug)} onBlur={() => (focusRef.current = null)}>{p.label}</Link>
        ))}
      </nav>
      {createPortal(
        <div className="pool-cursor" ref={cursorRef} aria-hidden="true">
          <div className="pool-cursor-row"><span className="pool-cursor-plus" /><span className="pool-cursor-label" /></div>
          <img className="pool-cursor-img" alt="" />
        </div>,
        document.body
      )}
    </div>
  );
}
