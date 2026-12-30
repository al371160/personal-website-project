// A small spring simulation for the sentence tree. Units are pixels and seconds.
//
// Every branch is a springy rod: it resists stretching, and it resists being bent
// away from the direction it grew in. Tips push each other apart, a light wind
// moves everything, and a tug on one branch is felt down the trunk.
const STEP = 1 / 120;
const STRETCH = 112;
const BEND = 48;
const DAMPING = 6.6; // well under critical, so things wobble a little before they settle
const PUSH = 2.4e6; // against BEND, sets how far the branches spread: change them together
const REACTION = 0.2; // how much a branch pulls back on what it grows from
const WIND = 260;

export function createTree() {
  const nodes = new Map();
  let clock = 0, spare = 0;

  function step(windy) {
    clock += STEP;
    const list = [...nodes.values()];
    for (const n of list) { n.fx = 0; n.fy = 0; }

    for (const n of list) {
      const p = nodes.get(n.parent);
      if (!p) { n.fx += (n.homeX - n.x) * 190; n.fy += (n.homeY - n.y) * 190; continue; }
      const dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy) || 1;
      const pull = -STRETCH * (d - Math.hypot(n.dx, n.dy));
      const fx = (dx / d) * pull + (n.dx - dx) * BEND;
      const fy = (dy / d) * pull + (n.dy - dy) * BEND;
      n.fx += fx; n.fy += fy;
      p.fx -= fx * REACTION; p.fy -= fy * REACTION;
      if (windy) {
        const t = clock + n.seed;
        const gust = 0.6 + 0.4 * Math.sin(clock * 0.31);
        n.fx += WIND * gust * n.sway * (Math.sin(t * 1.3) + 0.6 * Math.sin(t * 2.9 + 1));
        n.fy += WIND * gust * n.sway * 0.55 * Math.sin(t * 1.9 + 2);
      }
    }

    for (let i = 0; i < list.length; i += 1) {
      for (let j = i + 1; j < list.length; j += 1) {
        const a = list[i], b = list[j];
        const dx = b.x - a.x, dy = b.y - a.y, d2 = Math.max(900, dx * dx + dy * dy);
        if (d2 > 160000) continue;
        const f = PUSH / d2 / Math.sqrt(d2);
        a.fx -= dx * f; a.fy -= dy * f; b.fx += dx * f; b.fy += dy * f;
      }
    }

    const keep = Math.exp(-DAMPING * STEP);
    for (const n of list) {
      if (n.held) {
        n.vx = (n.held.x - n.x) * 14; n.vy = (n.held.y - n.y) * 14;
      } else {
        n.vx = (n.vx + n.fx * STEP) * keep; n.vy = (n.vy + n.fy * STEP) * keep;
      }
      n.x += n.vx * STEP; n.y += n.vy * STEP;
    }
  }

  return {
    nodes,
    // Make the simulation hold exactly `wanted`: [{ key, parent, dx, dy, sway }]
    sync(wanted) {
      const keys = new Set(wanted.map((w) => w.key));
      for (const key of nodes.keys()) if (!keys.has(key)) nodes.delete(key);
      for (const w of wanted) {
        const old = nodes.get(w.key);
        if (old) { Object.assign(old, w); continue; }
        const p = nodes.get(w.parent);
        // buds start at the joint and are thrown outwards
        nodes.set(w.key, {
          homeX: 0, homeY: 0, seed: Math.random() * 40, held: null, fx: 0, fy: 0,
          x: p ? p.x + w.dx * 0.04 : 0, y: p ? p.y + w.dy * 0.04 : 0,
          vx: p ? w.dx * 2.2 : 0, vy: p ? w.dy * 2.2 : 0, ...w,
        });
      }
    },
    advance(seconds, windy = true) {
      spare = Math.min(spare + seconds, 0.05);
      while (spare >= STEP) { step(windy); spare -= STEP; }
    },
    // jump to rest, for people who prefer no motion
    settle() { for (let i = 0; i < 900; i += 1) step(false); },
  };
}

// Leonardo's rule: a limb is as thick as everything it feeds, by cross-section.
export function thickness(nodes, tip = 1.7) {
  const area = new Map();
  for (const n of [...nodes.values()].reverse()) {
    const own = area.get(n.key) || tip * tip;
    area.set(n.key, own);
    if (n.parent) area.set(n.parent, (area.get(n.parent) || 0) + own);
  }
  return new Map([...area].map(([key, a]) => [key, Math.sqrt(a)]));
}
