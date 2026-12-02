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

/** Paces, slowest first. The rider taps faster / slower to move one pace at a time. */
export const GAITS = ['halt', 'walk', 'trot', 'canter', 'gallop'] as const;
export type Gait = (typeof GAITS)[number];
export const SPEED: Record<Gait, number> = { halt: 0, walk: 2, trot: 4.5, canter: 11, gallop: 16 };
/** Stamina per second at each pace (negative = drain). */
const STAMINA_RATE: Record<Gait, number> = { halt: 20, walk: 15, trot: 10, canter: 3, gallop: -12 };
/** Fastest pace a blown or stumbling horse can go. */
const TIRED_PACE = GAITS.indexOf('trot');

const ACCEL = 6;
const DECEL = 10;
const TURN_RATE = 1.4; // rad/s at canter and gallop; no limit, the horse can turn right round
const SLOW_TURN_BONUS = 1; // up to +100% turn rate when standing still, so slow paces turn tighter
const STAMINA_MAX = 100;
const BLOWN_RECOVER = 30;
const JUMP_VY = 5.5;
const GRAVITY = 15;
const JUMP_BUFFER = 0.12; // s a jump tap is remembered while airborne
const HIT_SPEED_FACTOR = 0.45;
export const PENALTY_PER_HIT = 4; // seconds added to the final time per fence hit
export const PENALTY_MISSED = 20; // seconds for running past a fence outside its flags
const STUMBLE_TIME = 0.8; // s: no jumping, pace held to trot
export const PENALTY_REFUSAL = 4; // seconds per refusal
/** Slower than this at a fence and the horse refuses it (m/s; trot is 4.5, canter 11). */
export const REFUSE_SPEED = 7;
const REFUSE_TIME = 1; // s the horse stands after a refusal
/** A jump asked for this close in front of a fence (m) counts as jumping that fence. */
const TAKEOFF_REACH = 4;
/** Slower than this (m/s) the horse just stops at a fence, without a refusal: it was never really trying. */
const NUDGE_SPEED = 2.5;
const WATER_SPEED = 7;
const POND_SPEED = 6;
const DITCH_SPEED = 4;
const RAIL_SPEED = 6;
const HORSE_HALF_WIDTH = 0.4;
/** Chest distance in front of the horse's middle (m): where it meets a fence it doesn't jump. */
const CHEST = 1;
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
  /** Set true on a FASTER tap (one pace up); the sim clears it. */
  faster: boolean;
  /** Set true on a SLOWER tap (one pace down); the sim clears it. */
  slower: boolean;
  /** Set true on a JUMP tap; the sim clears it. */
  jump: boolean;
}

export function createInput(): RaceInput {
  return { left: false, right: false, faster: false, slower: false, jump: false };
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
  /** Pace the rider has asked for (index into GAITS). */
  pace: number;
  /** Pace the horse is actually going (lower than asked when blown or stumbling). */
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
  /** Seconds left standing after a refusal. */
  refusal: number;
  lastRefusalTime: number;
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
    pace: 0,
    gait: 'halt',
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
    refusal: 0,
    lastRefusalTime: -Infinity,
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

/** Index of the fence whose solid part contains (x, z) below its top, or -1. */
function solidAt(course: Course, x: number, z: number, y: number): number {
  const obstacles = course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (Math.abs(x - o.cx) > o.width / 2) continue;
    const solid = solidPart(o);
    if (solid && z >= solid.z0 && z <= solid.z1 && y < solid.top) return i;
  }
  return -1;
}

/** Index of a fence whose solid part starts within `reach` metres in front of the horse, or -1. */
function fenceAhead(s: RaceState, reach: number): number {
  if (Math.cos(s.heading) <= 0) return -1;
  const obstacles = s.course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const solid = solidPart(o);
    if (!solid || Math.abs(s.x - o.cx) > o.width / 2) continue;
    const d = solid.z0 - s.z - CHEST;
    if (d >= 0 && d <= reach) return i;
  }
  return -1;
}

/** The horse stops dead in front of a fence: a penalty, and it stands for a moment. */
function refuse(s: RaceState): void {
  s.speed = 0;
  s.pace = 0;
  s.refusal = REFUSE_TIME;
  s.lastRefusalTime = s.time;
  s.penalty += PENALTY_REFUSAL;
}

export function step(s: RaceState, input: RaceInput, dt = STEP): void {
  if (s.finished) return;
  s.time += dt;
  const course = s.course;
  const mods = s.mods;

  // Pace: one step per tap; a blown or stumbling horse is held to trot, and stands after a refusal.
  if (input.faster) s.pace = Math.min(GAITS.length - 1, s.pace + 1);
  if (input.slower) s.pace = Math.max(0, s.pace - 1);
  input.faster = input.slower = false;
  let paceNow = s.pace;
  if (s.blown || s.stumble > 0) paceNow = Math.min(paceNow, TIRED_PACE);
  if (s.refusal > 0) paceNow = 0;
  const gait = GAITS[paceNow];
  s.gait = gait;
  if (s.stumble > 0) s.stumble = Math.max(0, s.stumble - dt);
  if (s.refusal > 0) s.refusal = Math.max(0, s.refusal - dt);

  // Stamina (uphill costs extra)
  const rate = STAMINA_RATE[gait];
  s.stamina += (rate < 0 ? rate * mods.drain : rate) * dt;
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

  // Steering: tighter at slow paces
  const turn = TURN_RATE * mods.agility * (1 + SLOW_TURN_BONUS * Math.max(0, 1 - s.speed / SPEED.canter));
  if (input.left) s.heading += turn * dt;
  if (input.right) s.heading -= turn * dt;
  s.heading = wrapAngle(s.heading);

  // Jump
  if (input.jump) {
    s.jumpBuffer = JUMP_BUFFER;
    input.jump = false;
  }
  if (s.jumpBuffer > 0) {
    if (s.grounded && s.stumble === 0 && s.refusal === 0) {
      // Asked to jump a fence too slowly: the horse refuses (it stops in front of the fence).
      const ahead = s.speed < REFUSE_SPEED ? fenceAhead(s, TAKEOFF_REACH) : -1;
      if (ahead >= 0) {
        s.jumpBuffer = 0;
        if (s.speed > NUDGE_SPEED) refuse(s); // standing or walking: it just doesn't jump
      } else {
        s.vy = JUMP_VY * mods.jump;
        s.grounded = false;
        s.jumpBuffer = 0;
      }
    } else {
      s.jumpBuffer -= dt;
    }
  }

  // Move
  const prevX = s.x;
  const prevZ = s.z;
  const prevTerrain = terrainY(course, s.x, s.z);
  s.x += s.speed * Math.sin(s.heading) * dt;
  s.z += s.speed * Math.cos(s.heading) * dt;

  // Fences are solid: a horse on the ground can't walk into one. Met head-on, that's a refusal.
  if (s.grounded) {
    const fx = Math.sin(s.heading) * CHEST;
    const fz = Math.cos(s.heading) * CHEST;
    const blocked = solidAt(course, s.x + fx, s.z + fz, s.y);
    if (blocked >= 0 && solidAt(course, prevX + fx, prevZ + fz, s.y) !== blocked) {
      s.x = prevX;
      s.z = prevZ;
      const o = course.obstacles[blocked];
      if (prevZ + fz < o.z && Math.cos(s.heading) > 0 && s.speed > NUDGE_SPEED) refuse(s);
      else s.speed = 0; // walked up to it, or into its side or end
    }
  }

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
