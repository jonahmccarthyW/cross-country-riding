// Props the horse can reach (trees, rocks, bushes, spectators, flag posts...), placed from the course
// number so every player gets the same ones. The race uses them for collisions and the scenery draws
// them. Things outside the field (which the horse can't reach) are only scenery, see Scenery.tsx.
import { PROPS, type Prop } from './content/props';
import { OBSTACLES } from './content/obstacles';
import { centerX, routeHeading, terrainY, type Course } from './course';
import { createRng, range, type Rng } from './rng';

/** How one kind of prop is scattered over the field. */
export interface PropPlacement {
  /** Prop ids, picked at random (repeat one to make it more common). */
  types: string[];
  /** How many per km of course. */
  perKm: number;
  /** Distance from the route centreline (m); `far` is capped at the field edge. */
  near: number;
  far: number;
  scale: [number, number];
  /** Chance that one placement is a small group of 3–6 instead. */
  copse?: number;
}

/** The open field's props (meadow). */
export const FIELD_PROPS: PropPlacement[] = [
  { types: ['oak', 'oak', 'pine', 'birch'], perKm: 45, near: 12, far: 44, scale: [0.8, 1.5], copse: 0.3 },
  { types: ['rock'], perKm: 30, near: 8, far: 44, scale: [0.5, 1.6] },
  { types: ['bush'], perKm: 25, near: 9, far: 44, scale: [0.7, 1.5] },
];

/** Spectators along the cross-country run-in. */
const RUN_IN = 75;
const SPECTATORS = 110;

// ---------- Places to keep clear ----------

/** Near a fence (or a drop fence's run-up). */
export function nearFence(course: Course, x: number, z: number, margin: number): boolean {
  return course.obstacles.some((o) => {
    const z0 = o.z - (OBSTACLES[o.type].runUp ?? 0) - margin;
    const z1 = o.z + o.depth + margin;
    return z > z0 && z < z1 && Math.abs(x - o.cx) < o.width / 2 + margin;
  });
}

/** Grandstand placement: right-hand side (−x) of the run-in, just before the finish line. Faces +x locally. */
export function standSpot(course: Course) {
  const z = course.length - 12;
  const off = course.kind === 'xc' ? 18 : course.halfWidth + 13;
  const cx = centerX(course, z);
  return { x: cx - off, z, y: terrainY(course, cx - off, z) - 0.2, rot: routeHeading(course, z) };
}

export function inFinishArea(course: Course, x: number, z: number): boolean {
  const s = standSpot(course);
  return Math.abs(z - s.z) < 22 && Math.abs(x - s.x) < 14;
}

/** Marquees by the start, on the left (+x). */
export function marqueeSpots(course: Course): { x: number; y: number; z: number }[] {
  const off = course.kind === 'xc' ? 18 : course.halfWidth + 14;
  return [-14, -3].map((z) => {
    const x = centerX(course, z) + off;
    return { x, y: terrainY(course, x, z) - 0.05, z };
  });
}

function inStartArea(x: number, z: number): boolean {
  return z < 25 && z > -45 && Math.abs(x) < 24;
}

// ---------- Placement ----------

function scatter(course: Course, rng: Rng, p: PropPlacement, add: (type: string, x: number, z: number, s: number) => void): void {
  const z0 = -40;
  const z1 = course.length + 40;
  const far = Math.min(p.far, course.halfWidth - 1);
  const count = Math.round((p.perKm * (z1 - z0)) / 1000);
  for (let n = 0; n < count; ) {
    const z = range(rng, z0, z1);
    const side = rng() < 0.5 ? -1 : 1;
    const x = centerX(course, z) + side * range(rng, p.near, far);
    const group = p.copse && rng() < p.copse ? 3 + Math.floor(rng() * 4) : 1;
    for (let k = 0; k < group && n < count; k++, n++) {
      const px = x + (group > 1 ? range(rng, -7, 7) : 0);
      const pz = z + (group > 1 ? range(rng, -7, 7) : 0);
      const off = Math.abs(px - centerX(course, pz));
      const type = p.types[Math.floor(rng() * p.types.length)];
      const s = range(rng, p.scale[0], p.scale[1]);
      if (off < p.near || off > course.halfWidth - 1) continue;
      if (nearFence(course, px, pz, 8) || inFinishArea(course, px, pz) || inStartArea(px, pz)) continue;
      if (pz > course.length - RUN_IN - 5 && off < 12) continue; // keep the run-in clear for the crowd
      add(type, px, pz, s);
    }
  }
}

/** All props the horse can reach on this course. Cross country only: steeplechase rails keep you on the track. */
export function generateProps(course: Course, placements: PropPlacement[] = FIELD_PROPS): Prop[] {
  const out: Prop[] = [];
  if (course.kind !== 'xc') return out;
  const rng = createRng(course.seed ^ 0x2c1b3c6d);
  const add = (type: string, x: number, z: number, s: number, rot = rng() * Math.PI * 2) => {
    const def = PROPS[type];
    if (!def) return;
    out.push({ type, x, y: terrainY(course, x, z), z, s, rot, r: def.radius * s, shade: rng() * 2 - 1 });
  };

  for (const p of placements) scatter(course, rng, p, add);

  // Flag posts at both ends of every fence.
  for (const o of course.obstacles) {
    if (OBSTACLES[o.type].flagged === false) continue;
    for (const side of [-1, 1]) add('flagpost', o.cx + side * (o.width / 2 + 0.35), o.z, 1, 0);
  }

  // Checkpoint posts, each side of the lane.
  for (const cz of course.checkpoints) {
    for (const side of [-1, 1]) add('flagpost', centerX(course, cz) + side * 5.6, cz, 1, 0);
  }

  // Spectators along the run-in.
  for (let i = 0; i < SPECTATORS; i++) {
    const z = course.length - range(rng, 2, RUN_IN);
    const side = rng() < 0.5 ? -1 : 1;
    const x = centerX(course, z) + side * range(rng, 6.5, 10);
    if (inFinishArea(course, x, z) || nearFence(course, x, z, 2)) continue;
    add('spectator', x, z, range(rng, 0.92, 1.08), Math.atan2(-side, 0) + range(rng, -0.4, 0.4));
  }

  // Grandstand and marquees are solid: a row of blocks along each.
  const stand = standSpot(course);
  const cos = Math.cos(stand.rot);
  const sin = Math.sin(stand.rot);
  for (let lz = -11; lz <= 11; lz += 2.75) {
    const lx = -2.5;
    add('building', stand.x + lx * cos + lz * sin, stand.z - lx * sin + lz * cos, 3.4, 0);
  }
  for (const m of marqueeSpots(course)) add('building', m.x, m.z, 3.2, 0);
  return out;
}

// ---------- Finding props near a point ----------

const CELL = 8;
const cellKey = (cx: number, cz: number) => (cx + 32768) * 65536 + (cz + 32768);

/** Grid of prop indices by 8 m cell; each prop is in every cell its circle touches. */
export function buildPropGrid(props: Prop[]): Map<number, number[]> {
  const grid = new Map<number, number[]>();
  props.forEach((p, i) => {
    for (let cx = Math.floor((p.x - p.r) / CELL); cx <= Math.floor((p.x + p.r) / CELL); cx++) {
      for (let cz = Math.floor((p.z - p.r) / CELL); cz <= Math.floor((p.z + p.r) / CELL); cz++) {
        const k = cellKey(cx, cz);
        const list = grid.get(k);
        if (list) list.push(i);
        else grid.set(k, [i]);
      }
    }
  });
  return grid;
}

const EMPTY: number[] = [];

/** Indices of props whose circle might touch the point (x, z): those in its grid cell. */
export function propsAt(course: Course, x: number, z: number): readonly number[] {
  return course.propGrid.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL))) ?? EMPTY;
}
