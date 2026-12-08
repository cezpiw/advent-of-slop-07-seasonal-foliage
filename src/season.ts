// The four seasons as numbers. The year runs from 0 to 4: 0 is the heart of spring, 1 summer, 2 autumn, 3 winter,
// and everything in between is a blend of the two seasons on either side.

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export interface Season {
  name: string;
  line: string;
  symmetry: number; // how many trees in the mandala
  leaves: number; // 0 bare, 1 full
  leafSize: number;
  blossom: number; // how many blossoms among the leaves
  frost: number; // frost crystals on the twigs
  spread: number; // angle between branches, radians
  palette: Hsl[]; // leaf colors
  branch: Hsl;
  bgInner: Hsl;
  bgOuter: Hsl;
  orb: Hsl;
  motes: Hsl; // the drifting particles
  chord: number[]; // the drone, in Hz
}

const c = (h: number, s: number, l: number): Hsl => ({ h, s, l });

export const seasons: Season[] = [
  {
    name: 'Spring',
    line: 'the opening',
    symmetry: 5,
    leaves: 0.55,
    leafSize: 0.65,
    blossom: 0.55,
    frost: 0,
    spread: 0.42,
    palette: [c(95, 70, 62), c(110, 65, 55), c(125, 60, 66), c(80, 75, 70), c(140, 55, 60)],
    branch: c(30, 45, 78),
    bgInner: c(200, 45, 16),
    bgOuter: c(250, 45, 5),
    orb: c(340, 90, 80),
    motes: c(330, 90, 85),
    chord: [110, 165, 247.5, 277.2, 330],
  },
  {
    name: 'Summer',
    line: 'the fullness',
    symmetry: 8,
    leaves: 1,
    leafSize: 1,
    blossom: 0.05,
    frost: 0,
    spread: 0.5,
    palette: [c(145, 70, 42), c(160, 65, 38), c(130, 60, 48), c(50, 90, 58), c(170, 60, 46)],
    branch: c(45, 70, 72),
    bgInner: c(170, 60, 12),
    bgOuter: c(210, 60, 4),
    orb: c(48, 100, 70),
    motes: c(60, 100, 70),
    chord: [98, 147, 220, 247, 370],
  },
  {
    name: 'Autumn',
    line: 'the letting go',
    symmetry: 7,
    leaves: 0.8,
    leafSize: 0.95,
    blossom: 0,
    frost: 0,
    spread: 0.56,
    palette: [c(5, 85, 52), c(22, 95, 55), c(38, 95, 55), c(350, 70, 45), c(30, 80, 40)],
    branch: c(25, 60, 65),
    bgInner: c(345, 55, 13),
    bgOuter: c(280, 50, 4),
    orb: c(28, 100, 62),
    motes: c(20, 95, 58),
    chord: [92.5, 138.6, 220, 277.2, 329.6],
  },
  {
    name: 'Winter',
    line: 'the stillness',
    symmetry: 6,
    leaves: 0,
    leafSize: 0.5,
    blossom: 0,
    frost: 1,
    spread: 0.6,
    palette: [c(10, 35, 82), c(25, 40, 85), c(40, 40, 85), c(350, 30, 82), c(30, 30, 80)],
    branch: c(205, 50, 85),
    bgInner: c(220, 50, 14),
    bgOuter: c(240, 60, 3),
    orb: c(200, 70, 90),
    motes: c(200, 60, 95),
    chord: [82.4, 123.5, 164.8, 246.9, 370],
  },
];

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

function toRgb({ h, s, l }: Hsl): [number, number, number] {
  const S = s / 100;
  const L = l / 100;
  const k = (n: number): number => (n + h / 30) % 12;
  const a = S * Math.min(L, 1 - L);
  const f = (n: number): number => L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0), f(8), f(4)];
}

function toHsl([r, g, b]: [number, number, number]): Hsl {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: s * 100, l: l * 100 };
}

/** Blends two colors through RGB, so red to ice blue passes through pale rose and not through magenta and green. */
export function mix(a: Hsl, b: Hsl, t: number): Hsl {
  const x = toRgb(a);
  const y = toRgb(b);
  return toHsl([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]);
}

export const css = (k: Hsl, a = 1): string => `hsl(${k.h.toFixed(1)} ${k.s.toFixed(1)}% ${k.l.toFixed(1)}% / ${a})`;

const smooth = (t: number): number => t * t * (3 - 2 * t);

export interface Blend {
  a: Season;
  b: Season;
  t: number; // 0 is all a, 1 is all b
  // The blended values.
  leaves: number;
  leafSize: number;
  blossom: number;
  frost: number;
  spread: number;
  palette: Hsl[];
  branch: Hsl;
  bgInner: Hsl;
  bgOuter: Hsl;
  orb: Hsl;
  motes: Hsl;
  chord: number[];
}

/** The year at y (0 to 4). Each season holds for a while around its heart, then turns quickly into the next. */
export function at(y: number): Blend {
  const yy = ((y % 4) + 4) % 4;
  const i = Math.floor(yy);
  const a = seasons[i] as Season;
  const b = seasons[(i + 1) % 4] as Season;
  const f = yy - i;
  // Hold the first 35% of the way, turn in the rest.
  const t = smooth(Math.min(1, Math.max(0, (f - 0.35) / 0.65)));
  return {
    a,
    b,
    t,
    leaves: lerp(a.leaves, b.leaves, t),
    leafSize: lerp(a.leafSize, b.leafSize, t),
    blossom: lerp(a.blossom, b.blossom, t),
    frost: lerp(a.frost, b.frost, t),
    spread: lerp(a.spread, b.spread, t),
    palette: a.palette.map((p, k) => mix(p, b.palette[k] as Hsl, t)),
    branch: mix(a.branch, b.branch, t),
    bgInner: mix(a.bgInner, b.bgInner, t),
    bgOuter: mix(a.bgOuter, b.bgOuter, t),
    orb: mix(a.orb, b.orb, t),
    motes: mix(a.motes, b.motes, t),
    chord: a.chord.map((h, k) => Math.exp(lerp(Math.log(h), Math.log(b.chord[k] as number), t))),
  };
}
