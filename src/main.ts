import '@fontsource/cormorant-garamond/300.css';
import '@fontsource/cormorant-garamond/400-italic.css';
import './style.css';
import { at, css, type Blend, type Hsl } from './season';
import { bell, setChord, soundOff, soundOn } from './sound';

// ---------- Setup ----------

const $ = <T extends HTMLElement>(sel: string): T => {
  const el = document.querySelector<T>(sel);
  if (el === null) throw new Error(`Missing ${sel}`);
  return el;
};

const canvas = $<HTMLCanvasElement>('#sky');
const ctx = canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;

function layer(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  return [c, c.getContext('2d') as CanvasRenderingContext2D];
}
const [glow, gx] = layer(); // everything that shines: trees, motes, the orb
const [tree, tx] = layer(); // one tree, copied around the circle
const [b1, b1x] = layer(); // bloom, a quarter of the size
const [b2, b2x] = layer(); // bloom, an eighth

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const hash = new URLSearchParams(location.hash.slice(1));

let W = 0;
let H = 0;
let dpr = 1;
let R = 0; // the radius of the mandala, in device pixels
let cx = 0;
let cy = 0;

function resize(): void {
  dpr = Math.min(2, devicePixelRatio || 1);
  // Keep very large screens under about 5 million pixels.
  const px = innerWidth * innerHeight * dpr * dpr;
  if (px > 5e6) dpr *= Math.sqrt(5e6 / px);
  W = canvas.width = glow.width = Math.round(innerWidth * dpr);
  H = canvas.height = glow.height = Math.round(innerHeight * dpr);
  b1.width = Math.ceil(W / 4);
  b1.height = Math.ceil(H / 4);
  b2.width = Math.ceil(W / 10);
  b2.height = Math.ceil(H / 10);
  R = Math.min(W, H) * 0.4;
  cx = W / 2;
  cy = H * 0.48;
  // Wide enough that no leaf is ever cut off at the edge.
  tree.width = Math.ceil(R * 2.1);
  tree.height = Math.ceil(R * 1.05);
}
addEventListener('resize', resize);
resize();

// ---------- The tree's genes ----------

const DEPTH = 10;
const NODES = 2 ** (DEPTH + 1) - 1; // a full binary tree, levels 0 to DEPTH
const GENES = 6;
let genes = new Float32Array(NODES * GENES);
/** A number from the address, or the fallback when it is missing or not a number. */
const num = (key: string, fallback: number): number => {
  const v = Number(hash.get(key) ?? NaN);
  return Number.isFinite(v) ? v : fallback;
};
let seed = num('seed', Math.floor(Math.random() * 1e9));

function mulberry(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Each tree has a character too: how much its branches differ, how far they reach, how they lean.
let character = { wild: 0.5, ratio: 0.74, lean: 0, curl: 0, open: 1 };

function plant(s: number): void {
  seed = s;
  const r = mulberry(s);
  genes = new Float32Array(NODES * GENES);
  for (let i = 0; i < genes.length; i++) genes[i] = r();
  // Some seeds curl into spirals, some open wide like stars, some stay close like ferns.
  character = { wild: 0.2 + r() * 0.7, ratio: 0.7 + r() * 0.07, lean: (r() - 0.5) * 0.2, curl: (r() - 0.5) * 0.55, open: 0.75 + r() * 0.75 };
}
plant(seed);

// ---------- Time and touch ----------

const YEAR = reduced ? 160 : 80; // seconds in one year
let year = (((num('y', 0.15) % 4) + 4) % 4);
let paused = hash.has('still');
let time = 0;
let growth = hash.has('grown') ? 1 : 0; // 0 to 1 while a new tree grows
let pointer = { x: 0.5, y: 0.5 }; // where the branches lean, easing toward the target
let target = { x: 0.5, y: 0.5 };
let touching = false; // false until the pointer has been seen, so its first position is not a gust of wind
let wind = 0;

// ---------- Particles ----------

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'leaf' | 'mote' | 'snow' | 'ring';
  rot: number;
  spin: number;
  tw: number; // twinkle phase
}
const motes: Mote[] = [];
const MAX_MOTES = 900;

function spawnMote(b: Blend): void {
  const winter = b.frost > 0.5;
  const a = Math.random() * Math.PI * 2;
  const d = R * (0.15 + Math.random() * 1.15);
  const sp = (R / 900) * (winter ? 18 : 10);
  motes.push({
    x: winter ? Math.random() * W : cx + Math.cos(a) * d,
    y: winter ? -10 : cy + Math.sin(a) * d,
    vx: winter ? (Math.random() - 0.5) * sp : Math.cos(a + 1.4) * sp * Math.random(),
    vy: winter ? sp * (0.6 + Math.random()) * 2.4 : Math.sin(a + 1.4) * sp * Math.random() - sp * 0.4,
    life: 0,
    max: winter ? 14 : 5 + Math.random() * 6,
    size: (winter ? 1.2 + Math.random() * 2.2 : 0.8 + Math.random() * 1.8) * dpr,
    color: css(b.motes, 1),
    kind: winter ? 'snow' : 'mote',
    rot: 0,
    spin: 0,
    tw: Math.random() * 10,
  });
}

function spawnLeaf(x: number, y: number, color: string, size: number): void {
  if (motes.length >= MAX_MOTES) return;
  const dx = x - cx;
  const dy = y - cy;
  const d = Math.hypot(dx, dy) || 1;
  const sp = (R / 900) * (25 + Math.random() * 35);
  motes.push({
    x,
    y,
    // Out from the center and around it, like a slow spiral, with a little gravity.
    vx: (dx / d) * sp * 0.6 - (dy / d) * sp,
    vy: (dy / d) * sp * 0.6 + (dx / d) * sp,
    life: 0,
    max: 6 + Math.random() * 6,
    size,
    color,
    kind: 'leaf',
    rot: Math.random() * 6.28,
    spin: (Math.random() - 0.5) * 4,
    tw: 0,
  });
}

// ---------- Drawing one tree ----------

const branchPaths: Path2D[] = [];
let leafPaths: Path2D[] = [];
let blossomPath = new Path2D();
let frostPath = new Path2D();

// Where each leaf was last frame (in tree pixels) and whether it was there: falling leaves start from these.
const tips = new Float32Array(NODES * 3);
let lastLeaves = -1;

function drawTree(b: Blend, breath: number): void {
  const w = tree.width;
  const h = tree.height;
  tx.clearRect(0, 0, w, h);
  for (let d = 0; d <= DEPTH; d++) branchPaths[d] = new Path2D();
  leafPaths = b.palette.map(() => new Path2D());
  blossomPath = new Path2D();
  frostPath = new Path2D();

  const spread = b.spread * character.open * (1 + 0.1 * breath) + (0.5 - pointer.y) * 0.18;
  const trunk = R * 0.2;
  const leafBase = R * 0.011 * b.leafSize;
  const { wild, ratio, lean, curl } = character;
  const leaning = lean + (pointer.x - 0.5) * 0.3 + wind * 0.4;

  // Breadth-first: the node i has children 2i+1 and 2i+2.
  const xs = new Float32Array(NODES);
  const ys = new Float32Array(NODES);
  const an = new Float32Array(NODES);
  const ln = new Float32Array(NODES);
  xs[0] = w / 2;
  ys[0] = h;
  an[0] = -Math.PI / 2;
  ln[0] = trunk;

  for (let i = 0; i < NODES; i++) {
    const d = Math.floor(Math.log2(i + 1));
    const g = i * GENES;
    // How much of this branch has grown: the trunk first, then each level after it.
    const grown = Math.min(1, Math.max(0, growth * (DEPTH + 3) - d));
    if (grown <= 0) continue;
    const len = (ln[i] as number) * grown;
    const sway = Math.sin(time * 0.8 + d * 0.55 + (genes[g + 4] as number) * 6) * 0.035 * (d / DEPTH);
    const a = (an[i] as number) + sway + leaning * (d / DEPTH) * 0.5;
    const x0 = xs[i] as number;
    const y0 = ys[i] as number;
    const x1 = x0 + Math.cos(a) * len;
    const y1 = y0 + Math.sin(a) * len;
    const p = branchPaths[d] as Path2D;
    p.moveTo(x0, y0);
    p.lineTo(x1, y1);

    // Leaves, blossoms and frost near the ends.
    if (d >= DEPTH - 3 && grown > 0.3) {
      const gl = genes[g + 1] as number;
      const here = gl < b.leaves;
      tips[i * 3] = x1;
      tips[i * 3 + 1] = y1;
      if (lastLeaves >= 0 && gl < lastLeaves && !here && growth >= 1) tips[i * 3 + 2] = 1; // it falls now
      else tips[i * 3 + 2] = 0;
      if (here) {
        const k = Math.floor((genes[g + 2] as number) * leafPaths.length);
        const s = leafBase * (0.6 + (genes[g + 3] as number) * 0.8) * Math.min(1, grown * 1.5) * (1 + 0.25 * (DEPTH - d) / 3);
        const lp = leafPaths[k] as Path2D;
        const la = a + ((genes[g + 5] as number) - 0.5) * 1.5;
        const lx = x1 + Math.cos(la) * s;
        const ly = y1 + Math.sin(la) * s;
        lp.moveTo(lx + Math.cos(la) * s * 1.6, ly + Math.sin(la) * s * 1.6);
        lp.ellipse(lx, ly, s * 1.6, s * 0.7, la, 0, Math.PI * 2);
      }
      if ((genes[g + 5] as number) < b.blossom && d >= DEPTH - 1) {
        const s = leafBase * 0.9;
        blossomPath.moveTo(x1 + s, y1);
        blossomPath.arc(x1, y1, s, 0, Math.PI * 2);
      }
      if (b.frost > 0.02 && d >= DEPTH - 2 && (genes[g + 3] as number) < b.frost * 0.8) {
        const s = leafBase * 0.7 * b.frost;
        frostPath.moveTo(x1 - s, y1);
        frostPath.lineTo(x1 + s, y1);
        frostPath.moveTo(x1, y1 - s);
        frostPath.lineTo(x1, y1 + s);
      }
    }

    // Children.
    const c1 = 2 * i + 1;
    if (c1 + 1 >= NODES || grown < 1) continue;
    const r1 = genes[g] as number;
    const r2 = genes[g + 4] as number;
    const asym = (r1 - 0.5) * wild;
    xs[c1] = x1;
    ys[c1] = y1;
    xs[c1 + 1] = x1;
    ys[c1 + 1] = y1;
    an[c1] = a - spread * (1 + asym) + curl;
    an[c1 + 1] = a + spread * (1 - asym) + curl;
    ln[c1] = len * (ratio + (r2 - 0.5) * 0.12 * wild);
    ln[c1 + 1] = len * (ratio - (r2 - 0.5) * 0.12 * wild);
  }
  lastLeaves = b.leaves;

  // Branches: light, thinner and fainter toward the twigs.
  tx.lineCap = 'round';
  for (let d = 0; d <= DEPTH; d++) {
    tx.strokeStyle = css(b.branch, 0.85 - (d / DEPTH) * 0.45);
    tx.lineWidth = Math.max(0.6 * dpr, R * 0.014 * Math.pow(0.7, d));
    tx.stroke(branchPaths[d] as Path2D);
  }
  b.palette.forEach((col, k) => {
    tx.fillStyle = css(col, 0.42);
    tx.fill(leafPaths[k] as Path2D);
  });
  if (b.blossom > 0.01) {
    tx.fillStyle = `hsl(340 90% 86% / ${Math.min(0.9, b.blossom * 1.6)})`;
    tx.fill(blossomPath);
  }
  if (b.frost > 0.02) {
    tx.strokeStyle = `hsl(195 80% 92% / ${b.frost})`;
    tx.lineWidth = 0.9 * dpr;
    tx.stroke(frostPath);
  }
}

// ---------- Drawing the mandala ----------

const flower = layer(); // the flower of life, drawn once per size
let flowerFor = 0;

function drawFlower(): void {
  const [c, x] = flower;
  const size = Math.ceil(R * 2.4);
  if (flowerFor === size) return;
  flowerFor = size;
  c.width = c.height = size;
  x.clearRect(0, 0, size, size);
  x.strokeStyle = 'rgba(255,255,255,1)';
  x.lineWidth = Math.max(1, dpr * 0.8);
  const m = size / 2;
  const r = R * 0.2;
  // Nineteen circles on a hexagonal grid: the old "flower of life".
  for (let q = -2; q <= 2; q++)
    for (let s = -2; s <= 2; s++) {
      if (Math.abs(q + s) > 2) continue;
      const px = m + r * (q + s / 2) * 1;
      const py = m + r * s * (Math.sqrt(3) / 2);
      x.beginPath();
      x.arc(px, py, r, 0, Math.PI * 2);
      x.stroke();
    }
  x.beginPath();
  x.arc(m, m, r * 3, 0, Math.PI * 2);
  x.stroke();
  x.beginPath();
  x.arc(m, m, r * 3.08, 0, Math.PI * 2);
  x.stroke();
}

function copies(k: number, alpha: number, rot: number, scale: number, mirror: boolean): void {
  if (alpha < 0.005) return;
  const tw = tree.width;
  const th = tree.height;
  const r0 = R * 0.05;
  for (let i = 0; i < k; i++) {
    const a = rot + (i * Math.PI * 2) / k;
    for (const m of mirror ? [1, -1] : [1]) {
      gx.setTransform(Math.cos(a) * scale * m, Math.sin(a) * scale * m, -Math.sin(a) * scale, Math.cos(a) * scale, cx, cy);
      gx.globalAlpha = alpha * (mirror ? 0.5 : 1);
      gx.drawImage(tree, -tw / 2, -th - r0);
    }
  }
  gx.setTransform(1, 0, 0, 1, 0, 0);
  gx.globalAlpha = 1;
}

/** Where a point of the tree lands on screen in copy number i of k. */
function onScreen(x: number, y: number, i: number, k: number, rot: number, m: number): [number, number] {
  const a = rot + (i * Math.PI * 2) / k;
  const lx = (x - tree.width / 2) * m;
  const ly = y - tree.height - R * 0.05;
  return [cx + lx * Math.cos(a) - ly * Math.sin(a), cy + lx * Math.sin(a) + ly * Math.cos(a)];
}

function frame(b: Blend, breath: number, dt: number): void {
  const rot = reduced ? 0 : time * 0.025;
  const ka = b.a.symmetry;
  const kb = b.b.symmetry;

  drawTree(b, breath);

  // Background: a deep radial glow in the season's colors.
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(W, H) * 0.6);
  bg.addColorStop(0, css(b.bgInner));
  bg.addColorStop(1, css(b.bgOuter));
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Sacred geometry, turning slowly the other way.
  drawFlower();
  const [fc] = flower;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-rot * 0.5);
  ctx.globalAlpha = 0.045 + 0.02 * breath;
  ctx.drawImage(fc, -fc.width / 2, -fc.height / 2);
  ctx.restore();

  // The year ring.
  const ringR = R * 1.16;
  ctx.globalAlpha = 1;
  ctx.strokeStyle = css(b.branch, 0.16);
  ctx.lineWidth = dpr;
  ctx.beginPath();
  ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
  ctx.stroke();
  for (let s = 0; s < 4; s++) {
    const a = (s / 4) * Math.PI * 2 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (ringR - 5 * dpr), cy + Math.sin(a) * (ringR - 5 * dpr));
    ctx.lineTo(cx + Math.cos(a) * (ringR + 5 * dpr), cy + Math.sin(a) * (ringR + 5 * dpr));
    ctx.stroke();
  }
  // Beads on the inner rings, one for each tree.
  ctx.fillStyle = css(b.branch, 0.25);
  for (const [rr, k, dir] of [
    [0.62, ka * 2, 1],
    [0.98, ka * 3, -1],
  ] as const) {
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + rot * dir * 0.7;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * R * rr, cy + Math.sin(a) * R * rr, 1.3 * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Everything that shines goes on its own layer, so it can glow.
  gx.clearRect(0, 0, W, H);
  gx.globalCompositeOperation = 'lighter';

  // A large faint ghost of the mandala behind, turning against it.
  copies(ka, (1 - b.t) * 0.07, -rot * 0.8 + Math.PI / ka, 1.45, false);
  if (kb !== ka) copies(kb, b.t * 0.07, -rot * 0.8 + Math.PI / kb, 1.45, false);
  // The mandala: the same tree, k times around and mirrored, crossfading as the number changes with the season.
  if (ka === kb) copies(ka, 0.8, rot, 1, true);
  else {
    copies(ka, (1 - b.t) * 0.8, rot, 1, true);
    copies(kb, b.t * 0.8, rot, 1, true);
  }

  // Leaves that let go this frame: they fall from where they were, in one of the copies.
  if (growth >= 1) {
    for (let i = 0; i < NODES; i++) {
      if (tips[i * 3 + 2] !== 1) continue;
      const k = b.t < 0.5 ? ka : kb;
      const [x, y] = onScreen(tips[i * 3] as number, tips[i * 3 + 1] as number, Math.floor(Math.random() * k), k, rot, Math.random() < 0.5 ? 1 : -1);
      const col = b.palette[Math.floor((genes[i * GENES + 2] as number) * b.palette.length)] as Hsl;
      spawnLeaf(x, y, css(col, 0.9), R * 0.014 * (0.7 + Math.random() * 0.6));
    }
  }

  // Motes: pollen, fireflies, embers or snow.
  const rate = (b.frost > 0.5 ? 40 : 22) * dt * (W * H) / (1600 * 900 * dpr * dpr) * 2;
  for (let n = rate + Math.random(); n >= 1 && motes.length < MAX_MOTES; n--) spawnMote(b);
  for (let i = motes.length - 1; i >= 0; i--) {
    const m = motes[i] as Mote;
    m.life += dt;
    if (m.life > m.max || m.x < -50 || m.x > W + 50 || m.y > H + 50 || m.y < -60) {
      motes.splice(i, 1);
      continue;
    }
    const fade = Math.min(1, m.life * 2, (m.max - m.life) * 0.8);
    if (m.kind === 'leaf') {
      m.vy += 6 * dpr * dt; // a little gravity
      m.vx *= 0.995;
      m.rot += m.spin * dt;
      m.x += (m.vx + Math.sin(m.life * 2 + m.rot) * 8 * dpr) * dt;
      m.y += m.vy * dt;
      gx.globalAlpha = fade * 0.9;
      gx.fillStyle = m.color;
      gx.beginPath();
      gx.ellipse(m.x, m.y, m.size * 1.6, m.size * 0.7 * Math.abs(Math.cos(m.life * 3 + m.rot)) + 0.3, m.rot, 0, Math.PI * 2);
      gx.fill();
    } else if (m.kind === 'ring') {
      const r = m.life * R * 0.9;
      gx.globalAlpha = (1 - m.life / m.max) * 0.5;
      gx.strokeStyle = m.color;
      gx.lineWidth = 2 * dpr;
      gx.beginPath();
      gx.arc(cx, cy, r, 0, Math.PI * 2);
      gx.stroke();
    } else {
      m.x += (m.vx + (m.kind === 'snow' ? Math.sin(m.life + m.tw) * 10 * dpr : 0)) * dt;
      m.y += m.vy * dt;
      const tw = 0.55 + 0.45 * Math.sin(m.life * 3 + m.tw);
      gx.globalAlpha = fade * tw * (m.kind === 'snow' ? 0.8 : 0.9);
      gx.fillStyle = m.color;
      gx.beginPath();
      gx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
      gx.fill();
    }
  }
  gx.globalAlpha = 1;

  // The seed at the center.
  const orbR = R * (0.13 + 0.015 * breath);
  const og = gx.createRadialGradient(cx, cy, 0, cx, cy, orbR * 2.2);
  og.addColorStop(0, 'rgba(255,255,255,0.95)');
  og.addColorStop(0.12, css(b.orb, 0.9));
  og.addColorStop(0.4, css(b.orb, 0.25));
  og.addColorStop(1, css(b.orb, 0));
  gx.fillStyle = og;
  gx.fillRect(cx - orbR * 2.2, cy - orbR * 2.2, orbR * 4.4, orbR * 4.4);

  // The current moment on the year ring.
  const ya = (year / 4) * Math.PI * 2 - Math.PI / 2;
  const dx = cx + Math.cos(ya) * ringR;
  const dy = cy + Math.sin(ya) * ringR;
  const dg = gx.createRadialGradient(dx, dy, 0, dx, dy, 14 * dpr);
  dg.addColorStop(0, 'rgba(255,255,255,1)');
  dg.addColorStop(0.3, css(b.orb, 0.8));
  dg.addColorStop(1, css(b.orb, 0));
  gx.fillStyle = dg;
  gx.fillRect(dx - 14 * dpr, dy - 14 * dpr, 28 * dpr, 28 * dpr);
  gx.globalCompositeOperation = 'source-over';

  // Put the light on the sky, then blur copies of it on top for the glow.
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 1;
  ctx.drawImage(glow, 0, 0);
  b1x.clearRect(0, 0, b1.width, b1.height);
  b1x.drawImage(glow, 0, 0, b1.width, b1.height);
  b2x.clearRect(0, 0, b2.width, b2.height);
  b2x.drawImage(b1, 0, 0, b2.width, b2.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = 0.4;
  ctx.drawImage(b1, 0, 0, W, H);
  ctx.globalAlpha = 0.5;
  ctx.drawImage(b2, 0, 0, W, H);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  // Vignette.
  const vg = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.45, cx, cy, Math.hypot(W, H) * 0.62);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

// ---------- Words ----------

const nameEl = $('#season-name');
const lineEl = $('#season-line');
let shown = '';

function words(b: Blend): void {
  const s = b.t < 0.5 ? b.a : b.b;
  if (s.name === shown) return;
  const first = shown === '';
  shown = s.name;
  const label = $('#season');
  label.classList.add('fade');
  setTimeout(() => {
    nameEl.textContent = s.name;
    lineEl.textContent = s.line;
    label.classList.remove('fade');
  }, first ? 0 : 600);
}

// ---------- Loop ----------

let last = performance.now();
let soundIsOn = false;
let chordTimer = 0;

function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  if (!paused) year = (year + (4 / YEAR) * dt) % 4;
  growth = Math.min(1, growth + dt / 3.2);
  wind *= Math.pow(0.08, dt);
  const ease = 1 - Math.pow(0.02, dt);
  pointer = { x: pointer.x + (target.x - pointer.x) * ease, y: pointer.y + (target.y - pointer.y) * ease };
  const b = at(year);
  const breath = Math.sin((time * Math.PI * 2) / 10); // one breath every 10 seconds
  frame(b, breath, dt);
  words(b);
  chordTimer += dt;
  if (soundIsOn && chordTimer > 0.5) {
    chordTimer = 0;
    setChord(b.chord);
  }
  requestAnimationFrame(loop);
}

// ---------- Hands ----------

function reseed(): void {
  plant(Math.floor(Math.random() * 1e9));
  growth = 0;
  lastLeaves = -1;
  const b = at(year);
  motes.push({ x: cx, y: cy, vx: 0, vy: 0, life: 0, max: 1.6, size: 0, color: css(b.orb, 1), kind: 'ring', rot: 0, spin: 0, tw: 0 });
  bell(b.chord[0] as number * 2);
  hideHint();
}

let dragging = false;
let dragX = 0;
let moved = 0;

canvas.addEventListener('pointerdown', (e) => {
  if (!touching) target = { x: e.clientX / innerWidth, y: e.clientY / innerHeight };
  touching = true;
  dragging = true;
  dragX = e.clientX;
  moved = 0;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  const nx = e.clientX / innerWidth;
  if (touching) wind = Math.max(-1.5, Math.min(1.5, wind + (nx - target.x) * 3));
  touching = true;
  target = { x: nx, y: e.clientY / innerHeight };
  if (dragging) {
    const dx = e.clientX - dragX;
    dragX = e.clientX;
    moved += Math.abs(dx);
    year = (((year + dx * 0.004) % 4) + 4) % 4;
  }
});
canvas.addEventListener('pointerup', () => {
  dragging = false;
  if (moved < 6) reseed();
});
canvas.addEventListener('pointerleave', () => {
  touching = false;
  target = { x: 0.5, y: 0.5 };
});
canvas.addEventListener('pointercancel', () => {
  dragging = false;
});
addEventListener(
  'wheel',
  (e) => {
    year = (((year + e.deltaY * 0.0015) % 4) + 4) % 4;
    hideHint();
  },
  { passive: true },
);
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof HTMLButtonElement && (e.key === ' ' || e.key === 'Enter')) return;
  if (e.key === ' ') {
    e.preventDefault();
    togglePause();
  } else if (e.key === 'ArrowRight') year = (year + 0.1) % 4;
  else if (e.key === 'ArrowLeft') year = (year + 3.9) % 4;
  else if (e.key === 'Enter' || e.key === 'n') reseed();
  else if (e.key === 's') toggleSound();
});

const soundBtn = $<HTMLButtonElement>('#sound');
const pauseBtn = $<HTMLButtonElement>('#pause');

function toggleSound(): void {
  soundIsOn = !soundIsOn;
  if (soundIsOn) soundOn(at(year).chord);
  else soundOff();
  soundBtn.setAttribute('aria-pressed', String(soundIsOn));
  soundBtn.textContent = soundIsOn ? 'sound on' : 'sound off';
}
function togglePause(): void {
  paused = !paused;
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseBtn.textContent = paused ? 'let it turn' : 'stay here';
}
soundBtn.addEventListener('click', toggleSound);
pauseBtn.addEventListener('click', togglePause);
$('#seed').addEventListener('click', reseed);

const hint = $('#hint');
function hideHint(): void {
  hint.classList.add('gone');
}
setTimeout(hideHint, 9000);
if (hash.has('clean')) hint.remove(); // for screenshots

if (paused) {
  pauseBtn.setAttribute('aria-pressed', 'true');
  pauseBtn.textContent = 'let it turn';
}
requestAnimationFrame(loop);
