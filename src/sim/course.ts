// Course generator: plain TypeScript, deterministic from a seed + settings.
// The course runs along +z. The route centreline is x = centerX(course, z).
// Steeplechase: flat railed track. Cross country (xc): open hilly field,
// flagged fences on a mown lane, ground features (banks, drops, ditches, ponds).
import { clampSettings, DEFAULT_SETTINGS, type BiomeId, type CourseKind, type CourseSettings, type SkyId } from '../../shared/settings';
import { BIOMES } from './content/biomes';
import { OBSTACLE_LIST, OBSTACLES } from './content/obstacles';
import { ANIMALS, type SpawnSpot } from './content/animals';
import { signHolders } from './content/animals/people';
import type { Patch } from './content/patches';
import type { Prop } from './content/props';
import { smoothstep } from './math';
import { buildPropGrid, generateProps, type PropPlacement } from './props';
import { createRng, pick, range, type Rng } from './rng';

/** Fence type: an id in OBSTACLES (src/sim/content/obstacles). */
export type ObstacleType = string;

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
  /**
   * Route choice (cross country): fences with the same group are alternatives at the same point.
   * 'direct' is on the lane and harder; 'long' is off to the side, easier but further to ride.
   * Jumping any one of them counts.
   */
  group?: number;
  option?: 'direct' | 'long';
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
  /** Where it is (steeplechase: always meadow). Sets the look; what's in the field is already placed. */
  biome: BiomeId;
  /** Time of day and weather (looks and sounds only). */
  sky: SkyId;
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
  /** Cross country: distances (z) of the checkpoints. A thrown rider starts again from the last one passed. */
  checkpoints: number[];
  /** Animals at the start (see content/animals), placed from the course number. */
  animals: AnimalSpawn[];
  /** Ice and mud on the field (see content/patches). */
  patches: Patch[];
  /** Cross country: which side of the field is a cliff edge (−1 = −x, 1 = +x), or 0 for none. */
  cliffSide: number;
}

/**
 * What a cross-country field has in it. Biomes set these (src/sim/content/biomes); tests can pass
 * their own.
 */
export interface CourseFeatures {
  /** Half the field's width (m). */
  halfWidth: number;
  /** Multiplies the hills setting. */
  hillScale: number;
  /** One side of the field is a cliff edge: ride over it and you're thrown. */
  cliff: boolean;
  /** Rivers right across the field. */
  rivers: number;
  /** Fence types to leave out. */
  noFences?: string[];
  props: PropPlacement[];
  animals: AnimalPlacement[];
  patches: PatchPlacement[];
}

/** Ice or mud patches: `perKm` per km, radius range, distance from the lane's middle. */
export interface PatchPlacement {
  type: string;
  perKm: number;
  radius: [number, number];
  near: number;
  far: number;
}

/** Animals on cross country: groups (packs, herds) per km. */
export interface AnimalPlacement {
  type: string;
  perKm: number;
}



export interface AnimalSpawn extends SpawnSpot {
  type: string;
}

/** Fence types built on each kind of course, in list order. */
function typesFor(kind: CourseKind): string[] {
  return OBSTACLE_LIST.filter((d) => d.kinds.includes(kind)).map((d) => d.type);
}

const STEEPLE_HALF_WIDTH = 5;
/** The finish line reaches this far each side of the middle (m), with a post just outside each end. You have to go between them. */
export const FINISH_HALF_WIDTH = 5;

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

/**
 * Builds a course from its number and settings. Cross country takes what's in the field from the
 * biome (or from `override`, for tests); steeplechase is always a racecourse.
 */
export function generateCourse(seed = DEFAULT_SEED, rawSettings: CourseSettings = DEFAULT_SETTINGS, override?: CourseFeatures): Course {
  const settings = clampSettings(rawSettings);
  const { length, kind } = settings;
  const xc = kind === 'xc';
  const biome: BiomeId = xc ? settings.biome : 'meadow';
  const features = override ?? BIOMES[biome].features;
  const rng = createRng(seed);

  const bend = CURVE_FACTOR[settings.curves];
  const waves: CurveWave[] = [
    { amp: range(rng, 10, 18) * bend, freq: (Math.PI * 2) / range(rng, 280, 420), phase: range(rng, 0, Math.PI * 2) },
    { amp: range(rng, 3, 7) * bend, freq: (Math.PI * 2) / range(rng, 110, 180), phase: range(rng, 0, Math.PI * 2) },
  ];

  const terrain: TerrainWave[] = [];
  if (xc) {
    const hill = HILL_FACTOR[settings.hills] * features.hillScale;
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
    biome,
    sky: settings.sky,
    length,
    halfWidth: xc ? features.halfWidth : STEEPLE_HALF_WIDTH,
    waves,
    terrain,
    obstacles: [],
    padFade: xc ? PAD_FADE * Math.max(1, HILL_FACTOR[settings.hills] * features.hillScale * 0.75) : PAD_FADE,
    props: [],
    propGrid: new Map(),
    checkpoints: [],
    animals: [],
    patches: [],
    cliffSide: 0,
  };
  // Its own random numbers, so the fences are the same with or without a cliff.
  if (xc && features.cliff) course.cliffSide = createRng(seed ^ 0x510e527f)() < 0.5 ? -1 : 1;

  const [gapMin, gapMax] = OBSTACLE_SPACING[settings.obstacles - 1];
  const types = typesFor(kind).filter((t) => !features.noFences?.includes(t));
  let z = 80;
  let lastEnd = 0;
  while (z < length - 60) {
    const type = pick(rng, types);
    const spec = OBSTACLES[type];
    // A fence with a run-up (a drop's ramp) needs room for it after the previous fence.
    if (spec.runUp && z - spec.runUp - 8 < lastEnd) z = lastEnd + spec.runUp + 8;
    if (z + spec.depth > length - 40) break;
    const mid = z + spec.depth / 2;
    const cx = centerX(course, mid);
    const [wMin, wMax] = spec.xcWidth ?? [5, 8];
    const width = xc ? range(rng, wMin, wMax) : STEEPLE_HALF_WIDTH * 2;
    // The ground around each fence is levelled to this height (see terrainY).
    const base = rawTerrainY(course, cx, mid);
    course.obstacles.push({ type, z, depth: spec.depth, height: spec.height, cx, width, base });
    lastEnd = z + spec.depth;
    // Steeplechase spaces from fence start (keeps the original courses identical).
    z = (xc ? lastEnd : z) + range(rng, gapMin, gapMax);
  }

  if (xc) {
    addRouteChoices(course, createRng(seed ^ 0x6a09e667));
    addRivers(course, features.rivers, createRng(seed ^ 0x9b05688c));
    course.checkpoints = placeCheckpoints(course);
    course.patches = placePatches(course, features.patches, createRng(seed ^ 0x1f83d9ab));
  }
  course.props = generateProps(course, features.props);
  course.propGrid = buildPropGrid(course.props);
  if (xc) course.animals = placeAnimals(course, [...features.animals, ...CROWD], createRng(seed ^ 0x3c6ef372));
  // Last, with their own random numbers, so everything else stays as it was.
  course.animals.push(...signHolders(course, createRng(seed ^ 0x243185be)));
  return course;
}

/** Rivers right across the field, in the biggest gaps between fences. */
function addRivers(course: Course, count: number, rng: Rng): void {
  for (let n = 0; n < count; n++) {
    const fences = course.obstacles;
    let best = -1;
    let bestGap = 0;
    let prevEnd = 40;
    for (let i = 0; i <= fences.length; i++) {
      const start = i < fences.length ? fences[i].z - (OBSTACLES[fences[i].type].runUp ?? 0) : course.length - 90;
      const gap = start - prevEnd;
      if (gap > bestGap && prevEnd > 120) {
        bestGap = gap;
        best = prevEnd;
      }
      if (i < fences.length) prevEnd = Math.max(prevEnd, fences[i].z + fences[i].depth);
    }
    const depth = range(rng, 7, 10);
    if (best < 0 || bestGap < depth + 50) return;
    const z = best + (bestGap - depth) / 2 + range(rng, -5, 5);
    const mid = z + depth / 2;
    const cx = centerX(course, mid);
    const river: Obstacle = { type: 'river', z, depth, height: 0, cx, width: course.halfWidth * 2 + 30, base: rawTerrainY(course, cx, mid) };
    course.obstacles = [...fences.filter((f) => f.z < z), river, ...fences.filter((f) => f.z >= z)];
  }
}

/** Ice and mud patches, kept off the fences and the start. */
function placePatches(course: Course, list: PatchPlacement[], rng: Rng): Patch[] {
  const out: Patch[] = [];
  for (const p of list) {
    const count = Math.round((p.perKm * course.length) / 1000);
    for (let n = 0; n < count; n++) {
      const z = range(rng, 60, course.length - 60);
      const r = range(rng, p.radius[0], p.radius[1]);
      const side = rng() < 0.5 ? -1 : 1;
      const off = range(rng, p.near, Math.max(p.near, Math.min(p.far, course.halfWidth - r)));
      const x = centerX(course, z) + side * off;
      if (course.obstacles.some((o) => z + r > o.z - (OBSTACLES[o.type].runUp ?? 0) - 15 && z - r < o.z + o.depth + 10 && Math.abs(x - o.cx) < o.width / 2 + r + 4)) continue;
      out.push({ type: p.type, x, z, r });
    }
  }
  return out;
}

/** The people at the finish, wherever it is. */
const CROWD: AnimalPlacement[] = [{ type: 'man', perKm: 1 }, { type: 'woman', perKm: 1 }];

function placeAnimals(course: Course, list: AnimalPlacement[], rng: Rng): AnimalSpawn[] {
  const out: AnimalSpawn[] = [];
  list.forEach((p, k) => {
    const def = ANIMALS[p.type];
    if (!def || p.perKm <= 0) return;
    for (const spot of def.spawn(course, rng, p.perKm)) out.push({ ...spot, group: spot.group + (k + 1) * 1000, type: p.type });
  });
  return out;
}

const CHECKPOINT_GAP = 250;

/** Every CHECKPOINT_GAP m, moved on past any fence (and its run-up) so you never start again in one. */
function placeCheckpoints(course: Course): number[] {
  const out: number[] = [];
  for (let z = CHECKPOINT_GAP; z < course.length - 100; z += CHECKPOINT_GAP) {
    let cz = z;
    for (let k = 0; k < 10; k++) {
      const f = course.obstacles.find((o) => cz > o.z - (OBSTACLES[o.type].runUp ?? 0) - 12 && cz < o.z + o.depth + 6);
      if (!f) break;
      cz = f.z + f.depth + 6;
    }
    if (cz < course.length - 60) out.push(cz);
  }
  return out;
}

// Route choices: about a third of cross-country fences get an easier way round to one side.
const CHOICE_SHARE = 0.35;
const LONG_OFFSET: [number, number] = [24, 28]; // m to the side of the lane
const LONG_CLEAR = 25; // m along the course from any other fence
/** Fences the direct route makes taller (and they're all made narrow: a "skinny"). */
const TALLER: Record<string, number> = { log: 0.65, hedge: 0.88, table: 0.84, ramp: 0.9 };

function addRouteChoices(course: Course, rng: Rng): void {
  const out: Obstacle[] = [];
  let group = 0;
  const fences = course.obstacles;
  for (const o of fences) {
    out.push(o);
    if (o.z < 120 || o.z > course.length - 110 || rng() >= CHOICE_SHARE) continue;
    const z0 = o.z - (OBSTACLES[o.type].runUp ?? 0);
    const crowded = fences.some((f) => f !== o && f.z + f.depth > z0 - LONG_CLEAR && f.z - (OBSTACLES[f.type].runUp ?? 0) < o.z + o.depth + LONG_CLEAR);
    const far = Math.min(LONG_OFFSET[1], course.halfWidth - 6);
    const near = Math.min(LONG_OFFSET[0], far - 2);
    if (crowded || near < 9) continue; // no room (or the field's too narrow for a way round)
    // Direct: the same fence, narrow (and taller where that makes sense).
    group++;
    o.group = group;
    o.option = 'direct';
    if (TALLER[o.type] !== undefined) o.height = TALLER[o.type];
    if (o.type !== 'pond') o.width = range(rng, 3.2, 4.2);
    // Long: a small log well off to one side (never the cliff side).
    const pickSide = rng() < 0.5 ? -1 : 1;
    const side = course.cliffSide === pickSide ? -pickSide : pickSide;
    const lz = o.z + o.depth / 2 - 0.25;
    const cx = centerX(course, lz) + side * range(rng, near, far);
    out.push({ type: 'log', z: lz, depth: 0.5, height: 0.4, cx, width: range(rng, 5, 6), base: rawTerrainY(course, cx, lz + 0.25), group, option: 'long' });
  }
  course.obstacles = out;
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
  y *= smoothstep((z + 20) / 60);
  if (course.cliffSide !== 0) {
    // Beyond the field edge on the cliff side the ground falls away.
    const out = (x - centerX(course, z)) * course.cliffSide - course.halfWidth;
    if (out > 0) y -= CLIFF_DROP * smoothstep(out / CLIFF_EDGE);
  }
  return y;
}

/** The cliff: this far down, over this distance past the field edge (m). */
export const CLIFF_DROP = 30;
const CLIFF_EDGE = 5;

// Levelled pad around each fence: fully flat within PAD_FULL of its footprint,
// blending back into the hills over PAD_FADE (course.padFade, longer on big hills).
const PAD_FULL = 2;
const LONGEST_RUN_UP = Math.max(...Object.values(OBSTACLES).map((d) => d.runUp ?? 0));
const PAD_FADE = 6;

/** Footprint of an obstacle on the ground (z0..z1 along, halfW across). */
export function footprint(o: Obstacle): { z0: number; z1: number; halfW: number } {
  const def = OBSTACLES[o.type];
  return { z0: o.z - (def.runUp ?? 0), z1: o.z + o.depth, halfW: o.width / 2 + (def.padSpread ?? 0) };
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
    if (z < o.z - LONGEST_RUN_UP - reach || z > o.z + o.depth + reach) continue; // most of them, quickly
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

/** Written by groundY: index of the ground feature under the point, or -1. */
export const groundHit = { index: -1 };

/** Ground height including banks, drop ramps, pond beds and ditches (each fence's `ground`). */
export function groundY(course: Course, x: number, z: number): number {
  let g = terrainY(course, x, z);
  groundHit.index = -1;
  if (course.kind !== 'xc') return g;
  const obstacles = course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const def = OBSTACLES[o.type];
    if (!def.ground || z < o.z - (def.runUp ?? 0) || z > o.z + o.depth) continue;
    const dx = x - o.cx;
    if (Math.abs(dx) > o.width / 2 + (def.groundSpread ?? 0)) continue;
    const h = def.ground(o, dx, z);
    if (h !== null) {
      g = h;
      groundHit.index = i;
    }
  }
  return g;
}
