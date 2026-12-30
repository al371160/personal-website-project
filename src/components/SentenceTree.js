import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BRANCHES, ROOT, THANKS_AFTER } from "../data/sentence";
import { projects } from "../data/projects";
import { optimizeImage, videoPoster } from "../utils/cloudinary";
import { createTree, thickness } from "./treePhysics";
import WaterIcon from "./WaterIcon";
import CarouselIcon from "./CarouselIcon";

const GROUND = "ground"; // where the first branch, "Alex is", grows from
const explored = new Set(); // projects picked this visit; kept while moving between pages
// The tree as it was left, so opening a project and coming back doesn't lose it.
// Lives until the page is reloaded.
const kept = {
  path: [ROOT],
  viewing: false,
  copied: null,
  tree: createTree(),
  looks: new Map(), // eased look of each branch, and how much of it is written
  view: { x: 0, y: 0, z: 1, panX: 0, panY: 0, info: new Map(), hover: null, placed: false },
};
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const CAROUSEL = ["pact", "minecraft", "orble-tea", "saturn", "nasa-apps", "clockwork-climb"]; // on the carousel's icon
const hasPicture = (id) => Boolean(BRANCHES[id].slug || BRANCHES[id].icon);

function picture(slug) {
  const media = projects.find((p) => p.slug === slug)?.thumbnail;
  if (!media?.src) return null;
  return media.type === "video" ? videoPoster(media.src, 640) : optimizeImage(media.src, 640);
}

// Projects already in the sentence aren't offered twice, and neither is anything
// that only leads to them: a used-up section, or "as well as" once all are used up.
function hasMore(id, path) {
  const { slug, next } = BRANCHES[id];
  if (slug) return !path.includes(id);
  return !next || next.some((child) => hasMore(child, path));
}

function branchesFrom(path) {
  const all = BRANCHES[path[path.length - 1]].next || [];
  return all.filter((id) => hasMore(id, path));
}

// What is written along the branch at `depth`. A comma that opens the next part
// belongs at the end of this one.
function writing(path, depth) {
  const { say, next } = BRANCHES[path[depth]];
  const after = path[depth + 1] && BRANCHES[path[depth + 1]].say;
  return say.replace(/^, /, "") + (after?.startsWith(",") ? "," : "") + (next ? "" : ".");
}

const sentence = (path) => path.map((_, depth) => writing(path, depth)).join(" ");

// Everything on the tree for a path like ["alex", "designer", "games"]: the written
// branches, the ones beside them that weren't picked, and the newest ones.
function grow(path) {
  const tip = path.length - 1;
  const out = [{ key: ROOT, id: ROOT, parent: GROUND, at: 0, of: 1, text: writing(path, 0), state: tip === 0 ? "tip" : "picked" }];
  let key = ROOT;
  path.forEach((_, depth) => {
    const ids = branchesFrom(path.slice(0, depth + 1));
    // the thank-you: only at the newest project, or where it was already taken
    if (BRANCHES[path[depth]].slug && (depth === tip ? explored.size >= THANKS_AFTER : path[depth + 1] === "thanks")) ids.push("thanks");
    const chosen = ids.indexOf(path[depth + 1]);
    ids.forEach((id, at) => {
      const picked = at === chosen;
      out.push({
        key: `${key}/${id}`, id, parent: key, at, of: ids.length, from: at - chosen,
        text: picked ? writing(path, depth + 1) : null,
        state: depth === tip ? "open" : !picked ? "passed" : depth + 1 === tip ? "tip" : "picked",
      });
    });
    // a way out at the newest joint, once there is something to leave
    if (depth === tip && tip > 0 && ids.length) out.push({ key: `${key}/exit`, id: "exit", parent: key, at: 0, of: 0, text: null, state: "open" });
    if (depth === tip && BRANCHES[path[tip]].copies) out.push({ key: `${key}/copied`, id: "copied", parent: key, text: null, state: "note" });
    if (depth < tip) key = `${key}/${path[depth + 1]}`;
  });
  return out;
}

// Sizes that depend on the screen.
function measures({ w, h }, down) {
  const phone = w < 700;
  return {
    phone,
    font: phone ? (down ? 21 : 23) : 32,
    reach: phone ? 76 : 190,        // how far the choices are from the joint
    room: phone ? 214 : 480,        // space kept free for the choices and their labels
    roomPictures: phone ? 262 : 480, // the same, when they are pictures
    start: Math.max(28, (w - 1500) / 2), // the sentence begins at the page's left edge: --page-gutter and --page-max in index.css
    speed: phone ? 420 : 820,       // writing, px per second
    // growing down: the words sit in short level lines beside the branch
    wrap: phone ? w / 2 - 34 : 400,
    line: phone ? 28 : 40,
    drop: phone ? 104 : 150,
    top: Math.min(phone ? 118 : 104, h * 0.2),
    below: phone ? 330 : 300,
    down,
    dots: phone ? { tip: 76, picked: 44 } : { tip: 120, picked: 72 }, // pictures; matches App.css
  };
}

const radius = (node, m) => {
  if (!node || node.id === undefined) return 4;
  if (hasPicture(node.id)) return m.dots[node.state === "tip" ? "tip" : "picked"] / 2;
  return 8;
};

// On phones a long phrase takes two lines: one above the branch, one below.
function lines(text, ctx, m) {
  const width = ctx.measureText(text).width;
  if (!m.phone || width < 250) return [text];
  const words = text.split(" ");
  let best = [text], shortest = width;
  for (let i = 1; i < words.length; i += 1) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(...pair.map((line) => ctx.measureText(line).width));
    if (longest < shortest) { shortest = longest; best = pair; }
  }
  return best;
}

// Break a phrase into lines of similar length, none wider than `max`.
function wrapped(text, ctx, max) {
  const words = text.split(" "), wide = (t) => ctx.measureText(t).width;
  const fill = (limit) => words.reduce((rows, word) => {
    const row = rows[rows.length - 1];
    if (row && wide(`${row} ${word}`) <= limit) rows[rows.length - 1] = `${row} ${word}`;
    else rows.push(word);
    return rows;
  }, []);
  const count = fill(max).length;
  let limit = wide(text) / count;
  while (limit < max && fill(limit).length > count) limit += 6;
  return fill(Math.min(limit, max));
}

// How the choices spread when the tree grows down. Too many for the width: two rows.
function spreadOf(of, isPicture, m, w) {
  const sides = !m.phone ? 200 : of === 4 ? 150 : 104; // four on a phone: room for the long word on the left
  const gap = Math.min(m.phone ? 128 : 205, (w - sides) / Math.max(1, of - 1));
  const rows = gap < (m.phone ? 84 : 120) ? 2 : 1;
  return { gap, rows, label: Math.min(190, gap * rows - 12) };
}

function restDown(node, length, m, w) {
  const side = node.of > 1 ? (node.at / (node.of - 1)) * 2 - 1 : 0;
  if (node.id === "exit") return [node.joint + (m.phone ? 62 : 96), 6]; // a short twig to the right
  if (node.id === "copied") return [0, m.drop * 0.62];
  if (node.text) return [side * Math.min(length * 0.22, m.phone ? 10 : 80), length];
  if (node.state === "passed") {
    // out to the sides of the joint, above where the words start
    const step = Math.abs(node.from) - 1;
    return [Math.sign(node.from) * ((m.phone ? 82 : 135) + step * (m.phone ? 84 : 128)), 38 - step * 12];
  }
  const { gap, rows } = spreadOf(node.of, hasPicture(node.id), m, w);
  const row = rows === 2 && node.at % 2 ? 0.95 : 0;
  return [(side * gap * (node.of - 1)) / 2, m.drop * (1.12 - 0.26 * side * side + row)];
}

// Where a branch wants to sit, relative to its joint.
function restOf(node, length, m, h) {
  const side = node.of > 1 ? (node.at / (node.of - 1)) * 2 - 1 : 0;
  if (node.text) {
    // written: nearly level, but it remembers which way it was leaning
    const angle = ((node.key === ROOT ? -5 : side * 12 - 3) * Math.PI) / 180;
    return [Math.cos(angle) * length, Math.sin(angle) * length];
  }
  if (node.id === "exit") return [24, -node.joint - (m.phone ? 56 : 66)]; // a short twig upwards
  if (node.id === "copied") return [m.reach * 0.7, 0];
  const isPicture = hasPicture(node.id);
  if (node.state === "passed") {
    // out of the way of the words, above or below, in the order they were in
    const step = Math.abs(node.from) - 1, gap = isPicture ? 54 : 38;
    return [(m.phone ? 62 : 92) - step * 16, Math.sign(node.from) * ((m.phone ? 84 : 96) + step * gap)];
  }
  const gap = Math.min(isPicture ? (m.phone ? 104 : 138) : (m.phone ? 66 : 78), (h - 130) / node.of);
  return [m.reach * (1.12 - 0.32 * side * side), (side * gap * (node.of - 1)) / 2];
}

// Which way the tree grows: the visitor's last choice, or whatever suits the screen.
function firstDirection() {
  try {
    const saved = window.localStorage.getItem("tree-direction");
    if (saved) return saved === "down";
  } catch { /* storage can be blocked */ }
  return window.innerWidth < 700;
}

export default function SentenceTree() {
  // down: the root is at the top and the tree grows towards the bottom of the page
  const [down, setDown] = useState(firstDirection);
  const navigate = useNavigate();
  const [path, setPath] = useState(kept.path);
  const [viewing, setViewing] = useState(kept.viewing); // stepped back to look at the path taken
  const [copied, setCopied] = useState(kept.copied); // null until the clipboard answers, then whether it worked
  const nodes = useMemo(() => grow(path), [path]);
  const done = !BRANCHES[path[path.length - 1]].next;
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const elements = useRef(new Map());
  const tree = useRef(kept.tree);
  const view = useRef(kept.view);
  const drag = useRef(null);
  const looks = useRef(kept.looks);
  useEffect(() => { Object.assign(kept, { path, viewing, copied }); }, [path, viewing, copied]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [fontsReady, setFontsReady] = useState(false);

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }));
    observer.observe(rootRef.current);
    let live = true;
    document.fonts?.ready.then(() => live && setFontsReady(true)); // widths change with the font
    return () => { live = false; observer.disconnect(); };
  }, []);

  // hand the new shape to the simulation
  useLayoutEffect(() => {
    if (!size.w) return;
    const m = measures(size, down), v = view.current;
    const ctx = canvasRef.current.getContext("2d");
    v.font = `400 ${m.font}px ${getComputedStyle(rootRef.current).fontFamily}`;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = v.font;
    const byKey = new Map(nodes.map((n) => [n.key, n]));
    v.pictures = nodes.some((n) => n.state === "open" && n.id !== "exit" && hasPicture(n.id));
    v.info = new Map(nodes.map((n) => {
      if (!n.text || (down && n.key === ROOT)) return [n.key, { state: n.state }];
      if (down) {
        // start below any label hanging off the same joint
        const beside = nodes.filter((o) => o.parent === n.parent && o.state === "passed");
        const clear = !beside.length ? 0 : beside.some((o) => hasPicture(o.id)) ? 118 : 96;
        const pad = Math.max(radius(byKey.get(n.parent), m) + m.line, clear);
        let ink = 0;
        const rows = wrapped(n.text, ctx, m.wrap).map((line, i) => {
          const from = ink;
          const letters = [...line].map((char, j) => ({ char, x: ctx.measureText(line.slice(0, j + 1)).width - ctx.measureText(char).width, at: from + ctx.measureText(line.slice(0, j)).width }));
          ink += ctx.measureText(line).width;
          return { letters, distance: pad + i * m.line };
        });
        return [n.key, { state: n.state, rows, end: ink, pad, length: pad + rows.length * m.line + radius(n, m) }];
      }
      const pad = radius(byKey.get(n.parent), m) + 15;
      const rows = lines(n.text, ctx, m).map((line) => {
        // each letter's centre, measured in place so kerning survives
        let before = 0;
        return [...line].map((char, i) => {
          const upTo = ctx.measureText(line.slice(0, i + 1)).width;
          const letter = { char, at: pad + (before + upTo) / 2 };
          before = upTo;
          return letter;
        });
      });
      const end = Math.max(...rows.map((row) => row[row.length - 1].at)) + m.font * 0.3;
      return [n.key, { state: n.state, rows, end, length: Math.max(m.phone ? 150 : 230, end + radius(n, m) + 10) }];
    }));
    ctx.restore();

    tree.current.sync([
      ...(down ? [] : [{ key: GROUND, parent: null, dx: 0, dy: 0, sway: 0 }]),
      ...nodes.map((n) => {
        if (down && n.key === ROOT) return { key: ROOT, parent: null, dx: 0, dy: 0, sway: 0 };
        const { length } = v.info.get(n.key);
        const from = n.id === "exit" ? { ...n, joint: radius(byKey.get(n.parent), m) } : n;
        const [dx, dy] = down ? restDown(from, length, m, size.w) : restOf(from, length, m, size.h);
        return { key: n.key, parent: n.parent, dx, dy, sway: n.state === "open" ? 1 : n.state === "passed" ? 0.7 : 0.4 };
      }),
    ]);
    v.tip = nodes.find((n) => n.state === "tip").key;
    v.done = done;
    v.hover = null;
    v.panX = 0; v.panY = 0;
    if (calm()) tree.current.settle();
  }, [nodes, size, done, fontsReady, down]);

  useLayoutEffect(() => {
    const v = view.current;
    v.viewing = viewing;
    v.panX = 0; v.panY = 0;
  }, [viewing]);

  // draw
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas.getContext("2d");
    if (!size.w) return undefined;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size.w * dpr; canvas.height = size.h * dpr;
    const m = measures(size, down), still = calm(), v = view.current;
    const shown = looks.current;
    for (const s of shown.values()) s.written = Infinity; // turning or resizing doesn't rewrite the words
    let raf = 0, last = performance.now();

    // points along a branch, with the distance travelled at each
    function trace(p, n, level) {
      const dx = n.x - p.x, dy = n.y - p.y;
      const mix = (a, b) => a + (b - a) * level;
      // written branches run level; the others leave the joint steeply
      // (growing down, the same with the axes swapped)
      const x1 = p.x + dx * (down ? mix(0.48, 0.12) : mix(0.22, 0.4)), y1 = p.y + dy * (down ? mix(0, 0.4) : mix(0.48, 0.12));
      const x2 = p.x + dx * (down ? mix(0.9, 0.86) : mix(0.6, 0.68)) - n.vx * 0.02, y2 = p.y + dy * (down ? mix(0.3, 0.68) : mix(0.9, 0.86)) - n.vy * 0.03;
      const steps = Math.max(18, Math.ceil(Math.hypot(dx, dy) / 16));
      const points = [];
      let along = 0;
      for (let i = 0; i <= steps; i += 1) {
        const t = i / steps, u = 1 - t;
        const x = u * u * u * p.x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * n.x;
        const y = u * u * u * p.y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * n.y;
        const tx = u * u * (x1 - p.x) + 2 * u * t * (x2 - x1) + t * t * (n.x - x2);
        const ty = u * u * (y1 - p.y) + 2 * u * t * (y2 - y1) + t * t * (n.y - y2);
        if (i) along += Math.hypot(x - points[i - 1].x, y - points[i - 1].y);
        points.push({ x, y, angle: Math.atan2(ty, tx), along, t });
      }
      return points;
    }

    function pointAt(points, distance) {
      let i = 1;
      while (i < points.length - 1 && points[i].along < distance) i += 1;
      const a = points[i - 1], b = points[i];
      const f = Math.min(1, Math.max(0, (distance - a.along) / (b.along - a.along || 1)));
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, angle: a.angle + (b.angle - a.angle) * f };
    }

    function limb(points, base, end, alpha) {
      ctx.beginPath();
      const edge = (q, sign) => {
        const half = (sign * (base + (end - base) * q.t)) / 2;
        return [q.x - Math.sin(q.angle) * half, q.y + Math.cos(q.angle) * half];
      };
      points.forEach((q, i) => ctx[i ? "lineTo" : "moveTo"](...edge(q, 1)));
      for (let i = points.length - 1; i >= 0; i -= 1) ctx.lineTo(...edge(points[i], -1));
      ctx.closePath();
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fill();
    }

    function frame(now) {
      if (!rootRef.current) return; // leaving the page: React lets go of it just before stopping this loop
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sim = tree.current;
      if (!still) sim.advance(dt);
      const tip = sim.nodes.get(v.tip);
      if (!tip) return;
      const thick = thickness(sim.nodes);
      // while the tree swings to its new direction its words would cross, so they wait
      const since = v.turned && !still ? (now - v.turned) / 1000 : 9;
      const calmed = Math.min(1, Math.max(1 - since / 0.12, (since - 0.7) / 0.5, 0));
      rootRef.current.style.setProperty("--words", calmed);
      const k = still ? 1 : 1 - Math.exp(-dt * 7);
      const traced = new Map();
      let pen = null; // the letter being written now

      for (const n of sim.nodes.values()) {
        const p = sim.nodes.get(n.parent), info = v.info.get(n.key);
        if (!p || !info) continue;
        const s = shown.get(n.key) || { w: 0.3, a: 0, level: info.rows ? 1 : 0, written: 0, ink: 1 };
        shown.set(n.key, s);
        const hover = v.hover === n.key;
        // stepped back, only the path that was taken stays
        const aside = !info.rows && info.state !== "note" && !n.key.endsWith("/exit");
        const bright = (v.viewing || v.done) && aside ? 0 : info.state === "passed" ? 0.24 : info.state === "open" ? (hover ? 1 : 0.55) : 0.5;
        // pointing at a joint on the finished path fades what comes after it: what a click would undo
        const undone = (v.viewing || v.done) && v.hover && n.key.startsWith(`${v.hover}/`) && !n.key.endsWith("/exit") && !(info.state === "note" && v.hover === n.parent);
        s.ink += ((undone ? 0.22 : 1) - s.ink) * k;
        s.w += (thick.get(n.key) * (hover ? 1.7 : 1) - s.w) * k;
        s.a += (bright - s.a) * k;
        s.level += ((info.rows || info.state === "open" ? 1 : 0) - s.level) * k;
        const points = trace(p, n, s.level);
        traced.set(n.key, points);
        if (!info.rows) { s.written = 0; continue; }
        s.written = still ? info.end : Math.min(info.end, s.written + m.speed * dt);
        if (!pen && s.written < info.end) pen = pointAt(points, down ? info.pad + (info.length - info.pad) * (s.written / info.end) : s.written);
      }

      // the sentence starts at the left edge, then slides along to keep the choices in view
      const at = tip.held ? v.lock : pen || tip;
      let z = 1, goalX = Math.min(m.start, size.w - (v.pictures ? m.roomPictures : m.room) - at.x), goalY = size.h * 0.5 - at.y;
      if (down) {
        // the root starts at the top, then the tree slides up to keep the choices in view
        goalX = size.w / 2 - (m.phone ? 10 : 0) - at.x;
        goalY = Math.min(m.top, size.h - m.below - at.y);
      }
      if (v.viewing || (v.done && !pen)) {
        // all of the path, with room for the words beside it
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
        for (const n of sim.nodes.values()) {
          const written = v.info.get(n.key)?.rows;
          const note = v.info.get(n.key)?.state === "note";
          if (!written && !note && n.key !== ROOT && n.key !== GROUND) continue;
          left = Math.min(left, n.x - (down ? 70 : 20));
          right = Math.max(right, n.x + (!down ? (note ? 200 : 60) : written ? m.wrap * 0.85 : 70));
          top = Math.min(top, n.y - 60);
          bottom = Math.max(bottom, n.y + 60);
        }
        const head = 30; // clear of the menu
        z = Math.max(0.2, Math.min(1, (size.w - 32) / (right - left), (size.h - head - 24) / (bottom - top)));
        goalX = size.w / 2 - ((left + right) / 2) * z;
        // stays at the page's left edge while it fits from there
        if (!down && z === 1 && m.start + right <= size.w - 16) goalX = m.start;
        goalY = (size.h + head - 24) / 2 - ((top + bottom) / 2) * z;
      }
      const ease = v.placed && !still ? 1 - Math.exp(-dt * 4) : 1;
      v.z += (z - v.z) * ease;
      v.x += (goalX + v.panX - v.x) * ease; v.y += (goalY + v.panY - v.y) * ease;
      v.placed = true;

      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr * v.z, 0, 0, dpr * v.z, dpr * v.x, dpr * v.y);
      ctx.font = v.font;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      for (const [key, points] of traced) {
        const n = sim.nodes.get(key), s = shown.get(key), info = v.info.get(key);
        limb(points, Math.min(thick.get(n.parent), s.w * 1.9), s.w, s.a * s.ink);
        const total = points[points.length - 1].along;
        if (down) {
          ctx.textAlign = "left";
          info.rows?.forEach(({ letters, distance }) => {
            if (distance > total) return;
            const q = pointAt(points, distance);
            for (const { char, x, at: ink } of letters) {
              const alpha = Math.min(1, (s.written - ink) / 60 + (s.written >= info.end ? 1 : 0));
              if (alpha <= 0) break;
              ctx.fillStyle = `rgba(255,255,255,${alpha * s.ink * calmed})`;
              ctx.fillText(char, q.x + x + 18, q.y + m.font * 0.34);
            }
          });
        }
        if (!down) info.rows?.forEach((row, line) => {
          const lift = line ? m.font * 0.98 : -m.font * 0.34;
          for (const { char, at: distance } of row) {
            const alpha = Math.min(1, (s.written - distance) / 60 + (s.written >= info.end ? 1 : 0));
            if (alpha <= 0 || distance > total) break;
            const q = pointAt(points, distance);
            ctx.save();
            ctx.translate(q.x, q.y);
            ctx.rotate(q.angle);
            ctx.fillStyle = `rgba(255,255,255,${alpha * s.ink * calmed})`;
            ctx.fillText(char, 0, lift);
            ctx.restore();
          }
        });
      }
      for (const [key, el] of elements.current) {
        const n = sim.nodes.get(key);
        // the x stays big enough to press
        const scale = key.endsWith("/exit") ? 1 : v.z;
        if (!n) continue;
        el.style.setProperty("--keep", Math.max(1, 0.85 / v.z)); // dots don't shrink away when zoomed out
        el.style.opacity = shown.has(key) && shown.get(key).ink < 0.99 ? shown.get(key).ink : "";
        el.style.transform = `translate(${n.x * v.z + v.x}px, ${n.y * v.z + v.y}px) scale(${scale})`;
      }
      for (const key of shown.keys()) if (!sim.nodes.has(key)) shown.delete(key);
    }
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [size, down]);

  const refocus = useRef(false);
  useEffect(() => {
    if (refocus.current) rootRef.current.querySelector('[data-state="open"]')?.focus({ preventScroll: true });
    refocus.current = false;
  }, [path]);

  function goTo(node, event) {
    if (drag.current?.moved) { event.preventDefault(); return; }
    const ids = node.key.split("/");
    const { opens, exits, href, copies, to, slug } = BRANCHES[node.id === "copied" ? ids[ids.length - 2] : node.id];
    if (node.id === "copied") ids.pop(); // pressing the note copies again
    if (copies) {
      setCopied(null);
      Promise.resolve().then(() => navigator.clipboard.writeText(copies)).then(() => setCopied(true), () => setCopied(false));
    }
    if (to) { navigate(to); return; }
    if (slug) explored.add(slug);
    if (exits) { setViewing(!viewing); return; }
    setViewing(false);
    if (opens) { navigate(`/work/${BRANCHES[ids[ids.length - 2]].slug}`); return; }
    refocus.current = event.currentTarget.matches(":focus-visible");
    setPath(ids);
    if (!href) event.preventDefault();
  }

  // follow a pointer until it lifts; small movements still count as a click
  function follow(event, onMove, onEnd) {
    if (event.button) return;
    const origin = { x: event.clientX, y: event.clientY };
    const state = { moved: false };
    drag.current = state;
    const move = (e) => {
      const dx = e.clientX - origin.x, dy = e.clientY - origin.y;
      if (!state.moved && Math.hypot(dx, dy) < 6) return;
      state.moved = true;
      onMove(dx, dy);
    };
    const up = () => {
      onEnd?.();
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setTimeout(() => { if (drag.current === state) drag.current = null; }, 0); // after the click that follows
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  }

  function pull(node, event) {
    event.stopPropagation();
    const n = tree.current.nodes.get(node.key), v = view.current;
    const from = { x: n.x, y: n.y };
    const tip = tree.current.nodes.get(v.tip);
    v.lock = { x: tip.x, y: tip.y };
    follow(event, (dx, dy) => { n.held = { x: from.x + dx / v.z, y: from.y + dy / v.z }; }, () => { n.held = null; });
  }

  // drag the empty space to look back along the sentence
  function pan(event) {
    const v = view.current, from = { x: v.panX, y: v.panY };
    follow(event, (dx, dy) => { v.panX = from.x + dx; v.panY = from.y + dy; });
  }

  function turn(next) {
    if (next === down) return;
    view.current.turned = performance.now();
    setDown(next);
    try { window.localStorage.setItem("tree-direction", next ? "down" : "right"); } catch { /* fine without */ }
  }

  return (
    <section
      onClick={(event) => {
        // while looking at the path, clicking beside it goes back to the choices
        if (viewing && !drag.current?.moved && !event.target.closest(".tree-node")) setViewing(false);
      }}
      className={`tree${down ? " tree--down" : ""}${viewing ? " tree--viewing" : ""}${done ? " tree--done" : ""}`} ref={rootRef} aria-label="Finish the sentence about Alex"
      onPointerDown={pan}
      onScroll={(event) => { event.currentTarget.scrollTo(0, 0); }} // tabbing to a far branch would shift everything
    >
      <canvas className="tree-canvas" ref={canvasRef} />
      <p className="tree-sentence" aria-live="polite">
        {sentence(path)}{done && copied && BRANCHES[path[path.length - 1]].copies ? " Email copied." : ""}
      </p>
      {nodes.map((node) => {
        const { say, label, name, slug, icon, href, copies } = BRANCHES[node.id];
        const note = node.id === "copied" && (copied === null ? "" : copied ? label : BRANCHES[path[path.length - 1]].copies);
        const src = slug && picture(slug);
        const Tag = href ? "a" : "button";
        return (
          <Tag
            key={node.key}
            ref={(el) => { if (el) elements.current.set(node.key, el); else elements.current.delete(node.key); }}
            className={`tree-node${src || icon ? " tree-node--picture" : ""}${node.id === "exit" ? " tree-node--exit" : ""}${node.id === "thanks" ? " tree-node--thanks" : ""}`}
            data-state={node.state}
            data-root={node.key === ROOT || undefined}
            data-restart={((viewing || done) && node.text && !href && !(copies && node.state === "tip")) || undefined}
            style={down && node.state === "open" && size.w ? { "--label": `${spreadOf(node.of, hasPicture(node.id), measures(size, down), size.w).label}px` } : undefined}
            aria-label={node.id === "exit" ? (viewing ? "Keep going" : label) : copies && node.text ? "Copy the email address again" : node.text && !href ? `Go back to “${node.text}”` : undefined}
            tabIndex={node.state === "tip" && !href && !copies ? -1 : undefined}
            draggable={false}
            {...(href ? { href, ...(href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noreferrer" }) } : { type: "button" })}
            onClick={(event) => goTo(node, event)}
            onPointerDown={(event) => pull(node, event)}
            onPointerEnter={() => { view.current.hover = node.key; }}
            onPointerLeave={() => { view.current.hover = null; }}
            onFocus={() => { view.current.hover = node.key; }}
            onBlur={() => { view.current.hover = null; }}
          >
            <span className="tree-dot">
              {src && <img src={src} alt="" draggable={false} />}
              {icon === "water" && <WaterIcon />}
              {icon === "carousel" && <CarouselIcon pictures={CAROUSEL.map(picture)} />}
              {node.id === "exit" && <svg viewBox="0 0 30 30" aria-hidden="true"><path d="M10.5 10.5l9 9m0-9l-9 9" /></svg>}
            </span>
            {node.id !== "exit" && <span className="tree-label">{node.id === "copied" ? note : slug ? name : label || say}</span>}
          </Tag>
        );
      })}
      <div
        className="tree-turn"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => event.stopPropagation()}
      >
        {[false, true].map((way) => (
          <button key={String(way)} type="button" aria-pressed={down === way} aria-label={way ? "Grow the tree down" : "Grow the tree right"} onClick={() => turn(way)}>
            <svg viewBox="0 0 24 24" aria-hidden="true" style={way ? { transform: "rotate(90deg)" } : undefined}>
              <path d="M4 12h15M8 12c5 0 5-6 10-6M8 12c5 0 5 6 10 6" />
              <circle cx="4" cy="12" r="1.6" /><circle cx="19" cy="6" r="1.6" /><circle cx="20" cy="12" r="1.6" /><circle cx="19" cy="18" r="1.6" />
            </svg>
          </button>
        ))}
        <Link to="/projects" className="tree-projects" draggable={false}>
          Projects
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-6-6l6 6-6 6" /></svg>
        </Link>
      </div>
    </section>
  );
}
