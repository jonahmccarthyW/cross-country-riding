// Race simulation: plain TypeScript, no React/Three. Fixed time step.
// Coordinates: z = distance along course, x = lateral, y = absolute height.
// Heading 0 points along +z; positive heading turns toward +x.
// With the chase camera looking down +z, +x is on screen-left, so "right" lowers heading.
import {
  centerX,
  DROP_HEIGHT,
  groundHit,
  groundY,
  POND_ENTRY,
  routeHeading,
  terrainY,
  type Course,
  type Obstacle,
} from './course';
import { NO_MODIFIERS, type HorseModifiers } from '../../shared/horses';

export const STEP = 1 / 60;

export const SPEED = { collected: 7, canter: 11, gallop: 16 } as const;
export type Gait = keyof typeof SPEED;

const ACCEL = 6;
const DECEL = 10;
const TURN_RATE = 1.4; // rad/s; no limit, the horse can turn right round
const STAMINA_MAX = 100;
const GALLOP_DRAIN = 12;
const CANTER_REGEN = 3;
const COLLECTED_REGEN = 15;
const BLOWN_RECOVER = 30;
const JUMP_VY = 5.5;
const GRAVITY = 15;
const JUMP_BUFFER = 0.12; // s a jump tap is remembered while airborne
const HIT_SPEED_FACTOR = 0.45;
export const PENALTY_PER_HIT = 4; // seconds added to the final time per fence hit
export const PENALTY_MISSED = 20; // seconds for running past a fence outside its flags
const STUMBLE_TIME = 0.8; // s: no jumping, pace held to collected
const WATER_SPEED = 7;
const POND_SPEED = 6;
const DITCH_SPEED = 4;
const RAIL_SPEED = 6;
const HORSE_HALF_WIDTH = 0.4;
// Ground following
const STEP_UP = 0.35; // a sudden rise bigger than this is a step you must jump
const DROP_OFF = 0.3; // a sudden fall bigger than this sends the horse airborne
// Hills: uphill slows the horse and costs stamina
const SLOPE_SPEED = 1.5; // target speed × (1 − SLOPE_SPEED × slope)
const SLOPE_DRAIN = 40; // extra stamina/s per unit of uphill slope at full gallop

// Hit parts per obstacle (bitmask), so a pond can be hit going in and coming out.
const PART_FENCE = 1;
const PART_GROUND = 2;

export interface RaceInput {
  left: boolean;
  right: boolean;
  gallop: boolean;
  ease: boolean;
  /** Set true on a JUMP tap; the sim clears it. */
  jump: boolean;
}

export function createInput(): RaceInput {
  return { left: false, right: false, gallop: false, ease: false, jump: false };
}

export interface RaceState {
  course: Course;
  /** The chosen breed's effect on speed, stamina, jump and agility. */
  mods: HorseModifiers;
  time: number;
  x: number;
  /** Absolute height of the hooves. */
  y: number;
  z: number;
  vy: number;
  /** Ground height under the horse. */
  ground: number;
  /** Uphill (+) / downhill (−) gradient along the heading. */
  slope: number;
  heading: number;
  speed: number;
  stamina: number;
  blown: boolean;
  gait: Gait;
  grounded: boolean;
  scraping: boolean;
  inWater: boolean;
  inDitch: boolean;
  jumpBuffer: number;
  /** Per obstacle: bitmask of parts already hit. */
  hits: number[];
  /** Per obstacle (xc): ran past outside the flags. */
  missed: boolean[];
  lastHitTime: number;
  lastMissTime: number;
  /** Ground feature under the horse last step (-1 = plain terrain). */
  feature: number;
  /** Penalty seconds so far. Final time = finishTime + penalty. */
  penalty: number;
  /** Seconds of stumble left after hitting a fence. */
  stumble: number;
  finished: boolean;
  finishTime: number | null;
}

export function createRace(course: Course, mods: HorseModifiers = NO_MODIFIERS): RaceState {
  const ground = groundY(course, 0, 0);
  return {
    course,
    mods,
    time: 0,
    x: 0,
    y: ground,
    z: 0,
    vy: 0,
    ground,
    slope: 0,
    heading: 0,
    speed: 0,
    stamina: STAMINA_MAX,
    blown: false,
    gait: 'canter',
    grounded: true,
    scraping: false,
    inWater: false,
    inDitch: false,
    jumpBuffer: 0,
    hits: course.obstacles.map(() => 0),
    missed: course.obstacles.map(() => false),
    lastHitTime: -Infinity,
    lastMissTime: -Infinity,
    feature: -1,
    penalty: 0,
    stumble: 0,
    finished: false,
    finishTime: null,
  };
}

/** Angle into −π..π. */
export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
}

/** Facing more than ~100° away from the route direction: going the wrong way. */
export function isWrongWay(s: RaceState): boolean {
  return Math.cos(wrapAngle(s.heading - routeHeading(s.course, s.z))) < -0.17;
}

function hit(s: RaceState, i: number, part: number): void {
  if (i < 0 || s.hits[i] & part) return;
  s.hits[i] |= part;
  s.lastHitTime = s.time;
  s.speed *= HIT_SPEED_FACTOR;
  s.penalty += PENALTY_PER_HIT;
  s.stumble = STUMBLE_TIME;
}

/** Height a horse must clear over the solid part of a fence, and that part's z range. */
function solidPart(o: Obstacle): { z0: number; z1: number; top: number } | null {
  switch (o.type) {
    case 'log':
    case 'hedge':
    case 'oxer':
    case 'table':
    case 'ramp':
      return { z0: o.z, z1: o.z + o.depth, top: o.base + o.height };
    case 'drop':
      return { z0: o.z, z1: o.z + o.depth, top: o.base + DROP_HEIGHT + o.height };
    case 'pond':
      return { z0: o.z, z1: o.z + POND_ENTRY, top: o.base + o.height };
    default:
      return null;
  }
}

export function step(s: RaceState, input: RaceInput, dt = STEP): void {
  if (s.finished) return;
  s.time += dt;
  const course = s.course;
  const mods = s.mods;

  // Gait from input; a blown or stumbling horse is held to collected.
  let gait: Gait = 'canter';
  if (input.ease) gait = 'collected';
  else if (input.gallop) gait = 'gallop';
  if (s.blown || s.stumble > 0) gait = 'collected';
  s.gait = gait;
  if (s.stumble > 0) s.stumble = Math.max(0, s.stumble - dt);

  // Stamina (uphill costs extra)
  if (gait === 'gallop') s.stamina -= GALLOP_DRAIN * mods.drain * dt;
  else if (gait === 'canter') s.stamina += CANTER_REGEN * dt;
  else s.stamina += COLLECTED_REGEN * dt;
  if (s.grounded && s.slope > 0) s.stamina -= SLOPE_DRAIN * mods.drain * s.slope * (s.speed / (SPEED.gallop * mods.speed)) * dt;
  if (s.stamina <= 0) {
    s.stamina = 0;
    s.blown = true;
  }
  if (s.stamina > STAMINA_MAX) s.stamina = STAMINA_MAX;
  if (s.blown && s.stamina >= BLOWN_RECOVER) s.blown = false;

  // Speed toward gait target (slower uphill, quicker downhill)
  let target: number = SPEED[gait] * mods.speed;
  if (s.grounded) target *= Math.min(1.2, Math.max(0.65, 1 - SLOPE_SPEED * s.slope));
  if (s.speed < target) s.speed = Math.min(target, s.speed + ACCEL * mods.agility * dt);
  else s.speed = Math.max(target, s.speed - DECEL * dt);

  // Steering
  if (input.left) s.heading += TURN_RATE * mods.agility * dt;
  if (input.right) s.heading -= TURN_RATE * mods.agility * dt;
  s.heading = wrapAngle(s.heading);

  // Jump
  if (input.jump) {
    s.jumpBuffer = JUMP_BUFFER;
    input.jump = false;
  }
  if (s.jumpBuffer > 0) {
    if (s.grounded && s.stumble === 0) {
      s.vy = JUMP_VY * mods.jump;
      s.grounded = false;
      s.jumpBuffer = 0;
    } else {
      s.jumpBuffer -= dt;
    }
  }

  // Move
  const prevZ = s.z;
  const prevTerrain = terrainY(course, s.x, s.z);
  s.x += s.speed * Math.sin(s.heading) * dt;
  s.z += s.speed * Math.cos(s.heading) * dt;

  // Rails (steeplechase) / field edge (xc)
  const limit = course.halfWidth - HORSE_HALF_WIDTH;
  const cx = centerX(course, s.z);
  const offset = s.x - cx;
  s.scraping = Math.abs(offset) > limit;
  if (s.scraping) {
    s.x = cx + Math.sign(offset) * limit;
    s.speed = Math.min(s.speed, RAIL_SPEED);
  }

  // Ground: follow it, fall off drops, bump into steps. Steps and drops are measured against the
  // natural ground, so only fence features (banks, drops, ditches, ponds) count, however steep the hills.
  const g = groundY(course, s.x, s.z);
  const feature = groundHit.index;
  const terrain = terrainY(course, s.x, s.z);
  const rise = g - s.y - (terrain - prevTerrain);
  // A step met at the edge of a feature belongs to that feature (e.g. the pond's exit step).
  const stepOwner = feature >= 0 ? feature : s.feature;
  if (s.grounded) {
    if (rise > STEP_UP) {
      hit(s, stepOwner, PART_GROUND); // ran into a bank / step without jumping
      s.y = g;
    } else if (rise < -DROP_OFF) {
      s.grounded = false; // off the edge: fall
      s.vy = 0;
    } else {
      s.y = g;
    }
  }
  if (!s.grounded) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= g) {
      // Flew into the face of a bank (a raised feature, not just a hillside).
      if (g - s.y > STEP_UP && g - terrain > STEP_UP) hit(s, stepOwner, PART_GROUND);
      s.y = g;
      s.vy = 0;
      s.grounded = true;
    }
  }
  s.ground = g;
  s.feature = feature;

  // Slope along the heading, from natural terrain only (fence features would spike it).
  const fx = Math.sin(s.heading);
  const fz = Math.cos(s.heading);
  s.slope = terrainY(course, s.x + fx, s.z + fz) - terrainY(course, s.x, s.z);

  // Fences
  s.inWater = false;
  s.inDitch = false;
  const obstacles = course.obstacles;
  const xc = course.kind === 'xc';
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const inSpan = Math.abs(s.x - o.cx) <= o.width / 2;

    // Ran past the fence outside its flags
    if (xc && !s.missed[i] && prevZ < o.z && s.z >= o.z && !inSpan) {
      s.missed[i] = true;
      s.lastMissTime = s.time;
      s.penalty += PENALTY_MISSED;
    }

    if (!inSpan || s.z < o.z - 1 || s.z > o.z + o.depth) continue;

    const solid = solidPart(o);
    if (solid && s.z >= solid.z0 && s.z <= solid.z1 && s.y < solid.top) hit(s, i, PART_FENCE);

    if (s.grounded && s.z >= o.z) {
      if (o.type === 'water') {
        s.inWater = true;
        s.speed = Math.min(s.speed, WATER_SPEED);
      } else if (o.type === 'pond' && s.z >= o.z + POND_ENTRY) {
        s.inWater = true;
        s.speed = Math.min(s.speed, POND_SPEED);
      } else if (o.type === 'ditch') {
        s.inDitch = true;
        hit(s, i, PART_GROUND);
        s.speed = Math.min(s.speed, DITCH_SPEED);
      }
    }
  }

  // Finish
  if (s.z >= course.length) {
    s.finished = true;
    s.finishTime = s.time;
  }
}
