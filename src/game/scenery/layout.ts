// Works out where all the scenery goes: the props the horse can reach (course.props), and everything that's
// only for looks: trees beyond the field, undergrowth, farm buildings, the crowd, flags and marquees.
import * as THREE from 'three';
import { PROPS } from '../../sim/content/props';
import { OBSTACLES } from '../../sim/content/obstacles';
import { centerX, fencePoint, FINISH_HALF_WIDTH, groundY, nearPatch, routeHeading, terrainY, type Course } from '../../sim/course';
import { inFinishArea, marqueeSpots, nearFence, standSpot } from '../../sim/props';
import { createRng, range, type Rng } from '../../sim/rng';
import { landY } from '../land';
import type { BiomeLook } from '../content/biomes';
import { placeProp, SHIRT_COLOURS } from '../content/props';
import type { QualitySettings } from '../quality';
import type { Placed } from './Scatter';

const Z_BEFORE = 40;
const Z_AFTER = 80;

export interface Spot {
  x: number;
  y: number;
  z: number;
  rot: number;
}

/** A building or other landmark beyond the field. */
export interface Landmark extends Spot {
  model: string;
  scale: number;
}

export interface Layout {
  placed: Placed[];
  landmarks: Landmark[];
  flags: (Spot & { color: THREE.Color })[];
  marquees: Spot[];
  /** The grandstand, on its floor's level. */
  stand: Spot;
}

/** The grandstand (m): how long it is, and its tiers. */
export const STAND = { long: 24, tiers: 4, deep: 1.4, rise: 0.5 };

/** Where people stand on a tier: this far behind the stand's front, and this far up. */
export const standTier = (row: number) => ({ back: (row + 0.5) * STAND.deep, up: STAND.rise * (row + 1) });

/** The grandstand stands level on the highest ground under it, however that slopes (its boarding hides the rest). */
function placeStand(course: Course): Spot {
  const at = standSpot(course);
  const cos = Math.cos(at.rot);
  const sin = Math.sin(at.rot);
  let top = -Infinity;
  for (let row = 0; row <= STAND.tiers; row++) for (let lx = -row * STAND.deep, lz = -STAND.long / 2; lz <= STAND.long / 2; lz += 2) top = Math.max(top, terrainY(course, at.x + lx * cos + lz * sin, at.z - lx * sin + lz * cos));
  return { ...at, y: top - 0.2 };
}

const sideOf = (rng: Rng) => (rng() < 0.5 ? -1 : 1);

/** Rocks this many times their size stand as crags. */
const CRAGS: Record<string, number> = { rock1: 7, rock3: 8, redrock: 8 };

/** Trees and buildings beyond the field keep this far apart (m). */
const LANDMARK_CLEAR = 12;

export function layout(course: Course, q: QualitySettings, look: BiomeLook): Layout {
  const rng = createRng(course.seed ^ 0x5bd1e995);
  const xc = course.kind === 'xc';
  const hw = course.halfWidth;
  const z0 = -Z_BEFORE;
  const z1 = course.length + Z_AFTER;
  const out: Layout = { placed: [], landmarks: [], flags: [], marquees: [], stand: placeStand(course) };
  const blocked = (x: number, z: number, margin: number) => nearFence(course, x, z, margin) || inFinishArea(course, x, z);
  const add = (type: string, x: number, z: number, s: number, rot = rng() * Math.PI * 2, y = landY(course, x, z)) => {
    const def = PROPS[type];
    const p = placeProp({ type, x, y, z, s, rot, r: def ? def.radius * s : 0, shade: rng() * 2 - 1 });
    if (p) out.placed.push(p);
  };
  const pickFrom = <T>(list: T[]): T => list[Math.floor(rng() * list.length)];

  for (const p of course.props) {
    const at = placeProp(p);
    if (at) out.placed.push(at);
  }

  // Small firs, bushes and flowers beside both flags of every fence, on the take-off side. Their own
  // random numbers, so the rest of the scenery stays where it was. Low graphics: only the first kind.
  if (xc) {
    const dress = createRng(course.seed ^ 0x71374491);
    const kinds = q.detail ? look.dressing : look.dressing.slice(0, 1);
    for (const o of course.obstacles) {
      if (OBSTACLES[o.type].flagged === false) continue;
      for (const s of [-1, 1]) {
        for (const k of kinds) {
          for (let n = 0; n < k.count; n++) {
            const { x, z } = fencePoint(o, s * (o.width / 2 + range(dress, 0.95, 1.9)), o.z + range(dress, -0.5, 0.9));
            const size = range(dress, k.scale[0], k.scale[1]);
            const rot = dress() * Math.PI * 2;
            const shade = dress() * 2 - 1;
            const off = x - centerX(course, z);
            if (Math.abs(off) > hw - 1) continue; // past the field's edge (maybe over the cliff)
            const p = placeProp({ type: k.type, x, y: groundY(course, x, z), z, s: size, rot, r: 0, shade });
            if (p) out.placed.push(p);
          }
        }
      }
    }
  }

  // Out of reach: beyond the cross-country field edge, or outside the steeplechase rails.
  const reach = xc ? hw + 3 : 12;
  /** The side to put scenery: never over the cliff. */
  const side = (from = rng) => (course.cliffSide !== 0 ? -course.cliffSide : sideOf(from));

  // Landmarks, spaced out along the course: each entry is one building or a small group.
  const nLandmarks = Math.round((look.landmarks.perKm * course.length) / 1000);
  const landmark = (rng: Rng, s: number, z: number, off: number) => {
    const group = look.landmarks.groups[Math.floor(rng() * look.landmarks.groups.length)];
    group.forEach((model, k) => {
      const lz = z + k * 13;
      const x = centerX(course, lz) + s * (off + (k % 2) * 4);
      if (inFinishArea(course, x, lz) || marqueeSpots(course).some((m) => Math.hypot(m.x - x, m.z - lz) < 16)) return;
      // Stand it on the lowest ground under it.
      const y = Math.min(...[-4, 0, 4].flatMap((dx) => [-4, 0, 4].map((dz) => landY(course, x + dx, lz + dz))));
      out.landmarks.push({ model, scale: (CRAGS[model] ?? 1) * range(rng, 0.9, 1.2), x, y, z: lz, rot: routeHeading(course, lz) - (s * Math.PI) / 2 + range(rng, -0.35, 0.35) });
    });
  };
  for (let n = 0; n < nLandmarks; n++) {
    const s = side();
    landmark(rng, s, 40 + ((n + range(rng, 0.2, 0.8)) / nLandmarks) * (course.length - 60), reach + range(rng, 9, 24));
  }
  const nearLandmark = (x: number, z: number) => out.landmarks.some((l) => Math.hypot(l.x - x, l.z - z) < LANDMARK_CLEAR);

  // Trees: single trees and small copses.
  const nTrees = Math.floor((course.length / (xc ? 5 : 6)) * q.scenery * look.decorAmount);
  for (let n = 0; n < nTrees; ) {
    const z = range(rng, z0, z1);
    const x = centerX(course, z) + side() * range(rng, reach, xc ? 130 : 95);
    const copse = rng() < 0.25 ? 3 + Math.floor(rng() * 4) : 1;
    for (let k = 0; k < copse && n < nTrees; k++, n++) {
      const tx = x + (copse > 1 ? range(rng, -7, 7) : 0);
      const tz = z + (copse > 1 ? range(rng, -7, 7) : 0);
      if (Math.abs(tx - centerX(course, tz)) < reach || blocked(tx, tz, 8) || nearLandmark(tx, tz)) continue;
      add(pickFrom(look.decorTrees), tx, tz, range(rng, 0.8, 1.5));
    }
  }

  // Woods and a few buildings on the hills, all round the course. Their own random numbers again.
  const hills = createRng(course.seed ^ 0x2748774c);
  for (let n = Math.floor((course.length / 400) * q.scenery); n > 0; n--) landmark(hills, side(hills), range(hills, 60, course.length), reach + range(hills, 70, 170));
  for (let n = Math.floor(((course.length + 500) / 16) * q.scenery * Math.min(look.decorAmount, 1.3)); n > 0; n--) {
    const z = range(hills, -250, course.length + 330);
    // Past the ends they stand across the way as well.
    const past = z < -120 || z > course.length + 150;
    const x = centerX(course, z) + side(hills) * (past ? range(hills, 0, 250) : reach + 60 + 210 * hills());
    const kind = look.decorTrees[Math.floor(hills() * look.decorTrees.length)];
    for (let k = 3 + Math.floor(hills() * 6); k > 0; k--) {
      const tx = x + range(hills, -13, 13);
      const tz = z + range(hills, -13, 13);
      if (!nearLandmark(tx, tz)) add(kind, tx, tz, range(hills, 0.9, 1.8), hills() * Math.PI * 2);
    }
  }

  // Bushes along the rails (steeplechase) or just outside the field edge.
  const nBush = look.decorBush ? Math.floor((course.length / (xc ? 12 : 7)) * q.scenery) : 0;
  for (let n = 0; n < nBush; n++) {
    const z = range(rng, z0, z1);
    const x = centerX(course, z) + sideOf(rng) * (xc ? range(rng, hw + 1.5, hw + 6) : range(rng, hw + 1.2, hw + 10));
    if (!blocked(x, z, 4)) add(look.decorBush!, x, z, range(rng, 0.7, 1.5));
  }

  if (xc) {
    // Rocks beyond the field.
    for (let n = Math.floor((course.length / 40) * q.scenery); n > 0; n--) {
      const z = range(rng, z0, z1);
      const x = centerX(course, z) + sideOf(rng) * range(rng, hw + 2, 80);
      if (!nearLandmark(x, z)) add(look.decorRock, x, z, range(rng, 0.5, 1.6));
    }
    // Farm fences along stretches of the field's edge.
    if (look.edgeFence) {
      for (const s of [-1, 1]) {
        let up = rng() < 0.5;
        for (let z = 30, left = range(rng, 40, 120); z < course.length - 100; z += 4) {
          if ((left -= 4) < 0) {
            up = !up;
            left = range(rng, 40, 120);
          }
          const x = centerX(course, z) + s * (hw + 0.8);
          if (up && !blocked(x, z, 2)) add('fence', x, z, 1, routeHeading(course, z) + Math.PI / 2, terrainY(course, x, z) - 0.05);
        }
      }
    }
  }

  // Undergrowth: grass, ferns, flowers..., in clumps with bare ground between them.
  const plant = (perMetre: number, put: (x: number, z: number) => void) => {
    const want = Math.floor(course.length * perMetre);
    for (let n = 0; n < want; ) {
      const cz = range(rng, z0, course.length + Z_AFTER * 0.5);
      const cx = centerX(course, cz) + sideOf(rng) * (xc ? 5.5 + 45 * rng() ** 2 : range(rng, hw + 0.45, hw + 24));
      for (let k = 4 + Math.floor(rng() * 9); k > 0 && n < want; k--, n++) {
        const x = cx + range(rng, -2.6, 2.6);
        const z = cz + range(rng, -2.6, 2.6);
        if (Math.abs(x - centerX(course, z)) > (xc ? 4.6 : hw + 0.45) && !nearFence(course, x, z, 1.5) && !nearPatch(course, x, z, 1)) put(x, z); // nothing grows on ice or mud: it would hide them
      }
    }
  };
  const tuft = `tuft:${look.grass.root}:${look.grass.tip}`;
  plant(q.grassPerMetre * look.grass.amount, (x, z) => {
    const s = range(rng, 0.6, 1.35);
    out.placed.push({ model: tuft, x, y: terrainY(course, x, z), z, rot: rng() * Math.PI * 2, scale: [s, s, s], color: new THREE.Color().setScalar(range(rng, 0.85, 1.15)) });
  });
  for (const u of look.undergrowth) plant(u.perMetre * q.scenery, (x, z) => add(u.type, x, z, range(rng, 0.7, 1.3)));

  // Spectators: in the grandstand, then (steeplechase) behind the rails along the run-in. The
  // cross-country run-in crowd moves about: it's with the animals (sim/content/animals/people).
  const { stand } = out;
  const cos = Math.cos(stand.rot);
  const sin = Math.sin(stand.rot);
  const person = (x: number, z: number, faceX: number, faceZ: number, y?: number) => add('spectator', x, z, range(rng, 0.92, 1.08), Math.atan2(faceX, faceZ) + range(rng, -0.4, 0.4), y);
  const seated = Math.min(Math.floor(q.spectators * 0.5), STAND.tiers * 32);
  for (let i = 0; i < seated; i++) {
    const row = i % STAND.tiers;
    if (rng() < 0.15) continue;
    // Local (stand faces +x): row back along −x, seats spread along z.
    const { back, up } = standTier(row);
    const lx = -back;
    const lz = -11 + (Math.floor(i / STAND.tiers) + 0.5) * (22 / Math.ceil(seated / STAND.tiers)) + range(rng, -0.1, 0.1);
    person(stand.x + lx * cos + lz * sin, stand.z - lx * sin + lz * cos, cos, -sin, stand.y + up);
  }
  if (!xc) {
    for (let i = seated; i < q.spectators; i++) {
      const z = course.length - range(rng, 2, 75);
      const s = sideOf(rng);
      const x = centerX(course, z) + s * range(rng, hw + 0.9, hw + 3.2);
      if (!inFinishArea(course, x, z) && !nearFence(course, x, z, 2)) person(x, z, -s, 0);
    }
  }

  // Flags along the run-in, both sides.
  for (let i = 0; i < 9; i++) {
    for (const s of [-1, 1]) {
      const z = course.length - 6 - i * 8;
      const x = centerX(course, z) + s * (xc ? FINISH_HALF_WIDTH + 0.5 : hw + 0.6);
      if (inFinishArea(course, x, z)) continue;
      out.flags.push({ x, y: terrainY(course, x, z), z, rot: Math.PI / 2 + s * 0.3, color: SHIRT_COLOURS[(i * 3 + (s > 0 ? 1 : 0)) % SHIRT_COLOURS.length] });
    }
  }

  // Marquees by the start.
  out.marquees = marqueeSpots(course).map((m) => ({ ...m, rot: 0 }));
  return out;
}
