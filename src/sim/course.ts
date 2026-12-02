// Course generator: plain TypeScript, deterministic from a seed + settings.
// The course runs along +z. The route centreline is x = centerX(course, z).
// Steeplechase: flat railed track. Cross country (xc): open hilly field,
// flagged fences on a mown lane, ground features (banks, drops, ditches, ponds).
import { clampSettings, DEFAULT_SETTINGS, type CourseKind, type CourseSettings } from '../../shared/settings';
import type { Prop } from './content/props';
import { buildPropGrid, generateProps } from './props';
import { createRng, pick, range } from './rng';

export type ObstacleType =
  // steeplechase
  | 'log'
  | 'hedge'
  | 'oxer'
  | 'water'
  // cross country (also uses log + hedge)
  | 'table'
  | 'ramp'
  | 'ditch'
  | 'bank'
  | 'drop'
  | 'pond';

export interface Obstacle {
  type: ObstacleType;
  /** Distance along the course where the obstacle starts (m). */
  z: number;
  /** Depth along the course (m). */
  depth: number;
  /** Height to clear above `base` (m). For a drop it is the log on top of the ramp; for a pond, the entry log. */
  height: number;
  /** Lateral centre of the fence. */
  cx: number;
  /** Jumpable width: between the flags (xc) or rail to rail (steeplechase). */
  width: number;
  /** Ground height at take-off. */
  base: number;
}

export interface CurveWave {
  amp: number;
  freq: number; // radians per metre
  phase: number;
}

/** Plane wave over the field: amp * sin(kx * x + kz * z + phase). */
export interface TerrainWave {
  amp: number;
  kx: number;
  kz: number;
  phase: number;
}

export interface Course {
  seed: number;
  kind: CourseKind;
  length: number;
  /** Steeplechase: rail distance from the centreline. XC: field-edge distance. */
  halfWidth: number;
  waves: CurveWave[];
  terrain: TerrainWave[];
  obstacles: Obstacle[];
  /** Distance the levelled ground round each fence takes to blend back into the hills (longer on big hills). */
  padFade: number;
  /** Trees, rocks, people... the horse can reach (see props.ts), and a grid to find them quickly. */
  props: Prop[];
  propGrid: Map<number, number[]>;
}

export const OBSTACLE_SPECS: Record<ObstacleType, { depth: number; height: number }> = {
  log: { depth: 0.5, height: 0.5 },
  hedge: { depth: 1, height: 0.8 },
  oxer: { depth: 2, height: 0.8 },
  water: { depth: 3, height: 0 },
  table: { depth: 1.8, height: 0.75 },
  ramp: { depth: 1.6, height: 0.85 },
  ditch: { depth: 2.5, height: 0 },
  bank: { depth: 4, height: 0.8 },
  drop: { depth: 0.5, height: 0.45 },
  pond: { depth: 12, height: 0.5 },
};

/** Ramp up to a drop fence: rises DROP_HEIGHT over DROP_RAMP metres before the log. */
export const DROP_RAMP = 18;
export const DROP_HEIGHT = 1.2;
/** Pond bed is this far below the take-off ground; you jump in over a log and out up a step. */
export const POND_DEPTH = 0.6;
export const POND_ENTRY = 0.5; // depth of the entry log
export const DITCH_DEPTH = 1.0;

const STEEPLE_TYPES: readonly ObstacleType[] = ['log', 'hedge', 'oxer', 'water'];
const XC_TYPES: readonly ObstacleType[] = ['log', 'hedge', 'table', 'ramp', 'ditch', 'bank', 'drop', 'pond'];

const STEEPLE_HALF_WIDTH = 5;
const XC_HALF_WIDTH = 45;

export const DEFAULT_SEED = 1337;

/** Gap between obstacles (m), by obstacle level 1–5. Level 3 is the original 70–110. */
const OBSTACLE_SPACING: [number, number][] = [
  [130, 170],
  [95, 135],
  [70, 110],
  [50, 80],
  [35, 60],
];

/** Bend size multiplier, by curves level 0–6. Level 2 is the original curves. */
const CURVE_FACTOR = [0, 0.5, 1, 1.3, 1.6, 2, 2.5];
/** Hill size multiplier, by hills level 0–6. */
const HILL_FACTOR = [0.25, 0.6, 1, 1.5, 2, 2.7, 3.4];

export function generateCourse(seed = DEFAULT_SEED, rawSettings: CourseSettings = DEFAULT_SETTINGS): Course {
  const settings = clampSettings(rawSettings);
  const { length, kind } = settings;
  const xc = kind === 'xc';
  const rng = createRng(seed);

  const bend = CURVE_FACTOR[settings.curves];
  const waves: CurveWave[] = [
    { amp: range(rng, 10, 18) * bend, freq: (Math.PI * 2) / range(rng, 280, 420), phase: range(rng, 0, Math.PI * 2) },
    { amp: range(rng, 3, 7) * bend, freq: (Math.PI * 2) / range(rng, 110, 180), phase: range(rng, 0, Math.PI * 2) },
  ];

  const terrain: TerrainWave[] = [];
  if (xc) {
    const hill = HILL_FACTOR[settings.hills];
    const add = (amp: number, wavelength: number) => {
      const dir = range(rng, 0, Math.PI * 2);
      const k = (Math.PI * 2) / wavelength;
      terrain.push({ amp, kx: Math.cos(dir) * k, kz: Math.sin(dir) * k, phase: range(rng, 0, Math.PI * 2) });
    };
    // Rolling hills
    add(range(rng, 2.5, 4) * hill, range(rng, 220, 320));
    add(range(rng, 1.5, 2.5) * hill, range(rng, 120, 180));
    add(range(rng, 0.8, 1.4) * hill, range(rng, 60, 90));
    // Small natural bumps (same on every hills level)
    add(range(rng, 0.12, 0.2), range(rng, 14, 20));
    add(range(rng, 0.08, 0.14), range(rng, 8, 12));
    add(range(rng, 0.05, 0.08), range(rng, 5, 7));
  }

  const course: Course = {
    seed,
    kind,
    length,
    halfWidth: xc ? XC_HALF_WIDTH : STEEPLE_HALF_WIDTH,
    waves,
    terrain,
    obstacles: [],
    padFade: xc ? PAD_FADE * Math.max(1, HILL_FACTOR[settings.hills] * 0.75) : PAD_FADE,
    props: [],
    propGrid: new Map(),
  };

  const [gapMin, gapMax] = OBSTACLE_SPACING[settings.obstacles - 1];
  const types = xc ? XC_TYPES : STEEPLE_TYPES;
  let z = 80;
  let lastEnd = 0;
  while (z < length - 60) {
    const type = pick(rng, types);
    const spec = OBSTACLE_SPECS[type];
    // A drop needs room for its ramp after the previous fence.
    if (type === 'drop' && z - DROP_RAMP - 8 < lastEnd) z = lastEnd + DROP_RAMP + 8;
    if (z + spec.depth > length - 40) break;
    const mid = z + spec.depth / 2;
    const cx = centerX(course, mid);
    const width = xc ? (type === 'pond' ? range(rng, 8, 11) : range(rng, 5, 8)) : STEEPLE_HALF_WIDTH * 2;
    // The ground around each fence is levelled to this height (see terrainY).
    const base = rawTerrainY(course, cx, mid);
    course.obstacles.push({ type, z, depth: spec.depth, height: spec.height, cx, width, base });
    lastEnd = z + spec.depth;
    // Steeplechase spaces from fence start (keeps the original courses identical).
    z = (xc ? lastEnd : z) + range(rng, gapMin, gapMax);
  }

  course.props = generateProps(course);
  course.propGrid = buildPropGrid(course.props);
  return course;
}

function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Lateral position of the route centreline at distance z. Straight for the first stretch. */
export function centerX(course: Course, z: number): number {
  let x = 0;
  for (const w of course.waves) {
    x += w.amp * (Math.sin(w.freq * z + w.phase) - Math.sin(w.phase));
  }
  return x * smoothstep(z / 80);
}

/** Direction of the route at z, as a heading (0 = straight down +z). */
export function routeHeading(course: Course, z: number): number {
  return Math.atan2(centerX(course, z + 1) - centerX(course, z - 1), 2);
}

/** Hills + bumps before levelling. Flat around the start. */
function rawTerrainY(course: Course, x: number, z: number): number {
  const t = course.terrain;
  let y = 0;
  for (let i = 0; i < t.length; i++) {
    const w = t[i];
    y += w.amp * Math.sin(w.kx * x + w.kz * z + w.phase);
  }
  return y * smoothstep((z + 20) / 60);
}

// Levelled pad around each fence: fully flat within PAD_FULL of its footprint,
// blending back into the hills over PAD_FADE (course.padFade, longer on big hills).
const PAD_FULL = 2;
const PAD_FADE = 6;
/** Drop ramps have sloped sides this wide outside the flags. */
export const DROP_SIDE = 3;

/** Footprint of an obstacle on the ground (z0..z1 along, halfW across). */
function footprint(o: Obstacle): { z0: number; z1: number; halfW: number } {
  const z0 = o.type === 'drop' ? o.z - DROP_RAMP : o.z;
  const halfW = o.width / 2 + (o.type === 'drop' ? DROP_SIDE : o.type === 'pond' ? 1 : 0);
  return { z0, z1: o.z + o.depth, halfW };
}

/** Natural ground height (hills + bumps), levelled around fences. No fence features. */
export function terrainY(course: Course, x: number, z: number): number {
  if (course.terrain.length === 0) return 0;
  let y = rawTerrainY(course, x, z);
  const fade = course.padFade;
  const reach = PAD_FULL + fade;
  const obstacles = course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const f = footprint(o);
    const outZ = Math.max(f.z0 - z, z - f.z1, 0);
    if (outZ >= reach) continue;
    const outX = Math.max(Math.abs(x - o.cx) - f.halfW, 0);
    if (outX >= reach) continue;
    const wz = 1 - smoothstep((outZ - PAD_FULL) / fade);
    const wx = 1 - smoothstep((outX - PAD_FULL) / fade);
    y += (o.base - y) * wz * wx;
  }
  return y;
}

/**
 * Height of a drop fence's run-up above its base at (dx from centre, z).
 * Rises along the ramp to DROP_HEIGHT at the log; the sides slope away over DROP_SIDE.
 * Zero outside. Shared by the sim (groundY) and the 3D model.
 */
export function dropMoundHeight(o: Obstacle, dx: number, z: number): number {
  if (z < o.z - DROP_RAMP || z > o.z + o.depth) return 0;
  const along = z >= o.z ? 1 : smoothstep((z - (o.z - DROP_RAMP)) / DROP_RAMP);
  const side = 1 - smoothstep((Math.abs(dx) - o.width / 2) / DROP_SIDE);
  return DROP_HEIGHT * along * side;
}

/** Written by groundY: index of the ground feature under the point, or -1. */
export const groundHit = { index: -1 };

/** Ground height including banks, drop ramps, pond beds and ditches. */
export function groundY(course: Course, x: number, z: number): number {
  let g = terrainY(course, x, z);
  groundHit.index = -1;
  if (course.kind !== 'xc') return g;
  const obstacles = course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (z < o.z - DROP_RAMP || z > o.z + o.depth) continue;
    const dx = x - o.cx;
    if (o.type === 'drop') {
      const h = dropMoundHeight(o, dx, z);
      if (h > 0) {
        g = o.base + h;
        groundHit.index = i;
      }
      continue;
    }
    if (Math.abs(dx) > o.width / 2) continue;
    switch (o.type) {
      case 'bank':
        if (z >= o.z) {
          g = o.base + o.height;
          groundHit.index = i;
        }
        break;
      case 'pond':
        if (z >= o.z + POND_ENTRY) {
          g = o.base - POND_DEPTH;
          groundHit.index = i;
        }
        break;
      case 'ditch':
        if (z >= o.z) {
          g = o.base - DITCH_DEPTH * Math.sin((Math.PI * (z - o.z)) / o.depth);
          groundHit.index = i;
        }
        break;
    }
  }
  return g;
}
