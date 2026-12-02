// Race simulation: plain TypeScript, no React/Three. Fixed time step.
// Coordinates: z = distance along course, x = lateral, y = absolute height.
// Heading 0 points along +z; positive heading turns toward +x.
// With the chase camera looking down +z, +x is on screen-left, so "right" lowers heading.
import { centerX, groundHit, groundY, routeHeading, terrainY, type Course, type Obstacle } from './course';
import { ANIMALS, type Animal, type AnimalWorld } from './content/animals';
import { OBSTACLES, type SolidPart } from './content/obstacles';
import { PATCHES, type PatchDef } from './content/patches';
import { PROPS } from './content/props';
import { propsAt } from './props';
import { createRng, range, type Rng } from './rng';
import { NO_MODIFIERS, type HorseModifiers } from '../../shared/horses';

export const STEP = 1 / 60;

/** Paces, slowest first. The rider moves one pace at a time (joystick up / down, or keys). */
export const GAITS = ['halt', 'walk', 'trot', 'canter', 'gallop'] as const;
export type Gait = (typeof GAITS)[number];
export const SPEED: Record<Gait, number> = { halt: 0, walk: 2, trot: 4.5, canter: 11, gallop: 16 };
/** Stamina per second at each pace (negative = drain). */
const STAMINA_RATE: Record<Gait, number> = { halt: 20, walk: 15, trot: 10, canter: 3, gallop: -3 };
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
export const PENALTY_MISSED = 10; // seconds for running past a fence outside its flags
const STUMBLE_TIME = 0.8; // s: no jumping, pace held to trot
export const PENALTY_REFUSAL = 4; // seconds per refusal
/** Slower than this at a fence and the horse refuses it (m/s; trot is 4.5, canter 11). */
export const REFUSE_SPEED = 7;
const REFUSE_TIME = 0.6; // s the horse stands after a refusal, before circling back
// After a refusal the horse circles back by itself: turns away, goes back CIRCLE_BACK metres from the
// fence, turns again and comes back at it straight, at a canter. Then the rider has it again.
const CIRCLE_TURN = 3; // rad/s
const CIRCLE_SPEED = 8; // m/s: a steady canter, so the loop fits between steeplechase rails
const CIRCLE_BACK = 14;
const CANTER = GAITS.indexOf('canter');
/** A jump asked for this close in front of a fence (m) counts as jumping that fence. */
const TAKEOFF_REACH = 4;
/** Slower than this (m/s) at a fence the horse stops and circles back without a penalty: it was never really trying. */
const NUDGE_SPEED = 2.5;
const RAIL_SPEED = 6;
const HORSE_HALF_WIDTH = 0.4;
/** Chest distance in front of the horse's middle (m): where it meets a fence it doesn't jump. */
const CHEST = 1;
/** The body reaches this far sideways (and along, less than the chest) when checking fence ends (m). */
const SIDE_REACH = 0.4;
const END_REACH = 0.15;
// Other horses (online): each horse is three circles along its body, so they can't ride through each other.
const BODY_POINTS = [-0.8, 0, 0.8]; // m along the heading
const BODY_RADIUS = 0.5;
const BUMP_HEIGHT = 1; // m: a horse this far above another (jumping) passes over it
const BUMP_SLOW = 0.92; // speed kept per frame while pushing into another horse
// Props (trees, rocks, people...): the horse slides round them; hitting one head-on at speed is a stumble.
const PROP_KNOCK_SPEED = 9; // m/s
const PROP_HEAD_ON = 0.6; // how square on (0..1) counts as running into it
const PROP_SLOW = 0.25; // share of speed lost per step pushing straight into one
// Kicks (online)
export const KICK_REACH = 3.2; // m between horses' middles
export const KICK_COOLDOWN = 1.2; // s between kicks
const KICK_SLOW = 0.5; // speed kept when kicked
const KICK_SHOVE = 5; // m/s sideways shove from a kick (dies away quickly)
const SHOVE_DECAY = 6; // per second
// Animals
/** After you're back on, animals within this distance (m, along the course) leave you alone for CALM_TIME s. */
const CALM_RANGE = 350;
const CALM_TIME = 10;
const CALM_PACE = 7; // m/s
const THROWN_TIME = 2.5; // s on the ground after being thrown, then back at the last checkpoint
const SPOOK_TIME = 1.5; // s the horse won't slow below a canter or jump
const SPOOK_VEER = 0.6; // s of that it veers away
const SPOOK_COOLDOWN = 5;
const BITE_SLOW = 0.6; // speed kept when bitten
const BITE_THROW_WINDOW = 4; // a second throwing bite within this many seconds throws the rider
const REAR_TIME = 1; // s the horse stands rearing
// Ice: weaker turning, slow to speed up or slow down
const ICE_TURN = 0.45;
const ICE_GRIP = 0.3;
/** Within this of a cliff edge (m), the HUD warns you. */
const CLIFF_WARN = 4;
// On foot (got off the horse): slow, but can hop logs and other small fences.
/** Stand, walk, run (m/s): index = pace. */
export const FOOT_SPEED = [0, 1.6, 5];
const FOOT_ACCEL = 8;
const FOOT_TURN = 3; // rad/s
const FOOT_JUMP_VY = 4.3; // up about 0.6 m: logs, not hedges or tables
const FOOT_RADIUS = 0.3;
const FOOT_WADE = 2; // fastest through water on foot (m/s)
/** Slowest-moving enough to get off (m/s): a walk. */
const DISMOUNT_SPEED = 2.5;
/** How close (m) to a horse you must be to get on it. */
export const MOUNT_REACH = 2.6;
/** A horse going faster than this (m/s) can't be got onto (a trot is 4.5). */
export const MOUNT_MAX_SPEED = 5;
// Riding double: the horse carrying a passenger is a little slower and tires faster.
const LOADED_SPEED = 0.9;
const LOADED_DRAIN = 1.35;
// Ground following
const STEP_UP = 0.35; // a sudden rise bigger than this is a step you must jump
const DROP_OFF = 0.3; // a sudden fall bigger than this sends the horse airborne
// Hills: uphill slows the horse and costs stamina
const SLOPE_SPEED = 1.5; // target speed × (1 − SLOPE_SPEED × slope)
const SLOPE_DRAIN = 20; // extra stamina/s per unit of uphill slope, galloping only (you can canter all day)

// Hit parts per obstacle (bitmask), so a pond can be hit going in and coming out.
const PART_FENCE = 1;
const PART_GROUND = 2;

export interface RaceInput {
  left: boolean;
  right: boolean;
  /** Joystick steering, −1 (full left) to 1 (full right); added to left / right. */
  steer: number;
  /** Set true on a FASTER tap (one pace up); the sim clears it. */
  faster: boolean;
  /** Set true on a SLOWER tap (one pace down); the sim clears it. */
  slower: boolean;
  /** Set true on a JUMP tap; the sim clears it. */
  jump: boolean;
  /** Set true on a KICK tap (online); the game loop clears it. */
  kick: boolean;
  /** Set true on a GET OFF / GET ON tap; the game loop clears it. */
  mount: boolean;
}

export function createInput(): RaceInput {
  return { left: false, right: false, steer: 0, faster: false, slower: false, jump: false, kick: false, mount: false };
}

export interface Circle {
  /** 1 = turning left, −1 = right. */
  dir: number;
  /** 0: turn away, 1: go back, 2: turn back toward the fence. */
  phase: 0 | 1 | 2;
  /** Turn back once the horse is this far along the course (z). */
  turnAt: number;
  /** x of the line the horse comes back to the fence on. */
  lineX: number;
}

/** Riding your own horse, on foot, or riding double behind another player. */
export type RiderMode = 'ride' | 'foot' | 'double';

export interface RaceState {
  course: Course;
  /**
   * Riding: x, y, z, heading and speed are the horse's. On foot or riding double they're the
   * rider's, and the horse waits where you got off (horseX...).
   */
  mode: RiderMode;
  horseX: number;
  horseY: number;
  horseZ: number;
  horseHeading: number;
  /** Riding double: the id of the player whose horse you're on (−1 otherwise). */
  carrier: number;
  /** Carrying a passenger (online): slower, and tires faster. Set by the game loop. */
  loaded: boolean;
  /** What GET OFF / GET ON would do now, for the button ('' = nothing). Set by the game loop. */
  mountAction: '' | 'off' | 'on' | 'with';
  /** Name of the rider you'd ride with ('with'). */
  mountName: string;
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
  /** Time of the last refusal that cost a penalty. */
  lastRefusalTime: number;
  /** Circling back after a refusal (the horse steers itself), or null. */
  circle: Circle | null;
  /** Push from a kick (m/s), dying away. */
  shoveX: number;
  shoveZ: number;
  /** When this horse last kicked out, and when it was last kicked. */
  lastKickTime: number;
  lastKickedTime: number;
  /** When it last ran into a tree, rock or the like. */
  lastPropHit: number;
  /** Speed cap from a soft prop it's in (a bush), or Infinity. */
  propCap: number;
  /** Distance (z) of the last checkpoint passed: a thrown rider starts again here (0 = the start). */
  checkpoint: number;
  /** Ice or mud under the horse, or null. */
  patch: PatchDef | null;
  /** Near the cliff edge (mountain): for the HUD. */
  nearCliff: boolean;
  /** Seconds left on the ground after being thrown (0 = riding). */
  thrown: number;
  thrownCause: string;
  lastThrownTime: number;
  /** Seconds left of a spook (the horse shies), which way it veers, and when it last spooked. */
  spook: number;
  spookDir: number;
  spookRate: number;
  lastSpookTime: number;
  lastBiteTime: number;
  lastRearTime: number;
  rearCause: string;
  /** Latest warning for the HUD (WOLVES!...), and when. */
  alert: string;
  alertTime: number;
  /** Animals on this course, as this player's game sees them. */
  animals: Animal[];
  /** Other riders' horses (online), set by the game loop each frame, for animals and collisions. */
  others: OtherHorse[];
  /** Riding double: z at the last step, for checkpoints and the finish. */
  prevDoubleZ: number;
  /** Seeded randomness for spooks, so a race replays the same. */
  rng: Rng;
  /** What animals see and can do (built once per race). */
  world: AnimalWorld | null;
  finished: boolean;
  finishTime: number | null;
}

export function createRace(course: Course, mods: HorseModifiers = NO_MODIFIERS): RaceState {
  const ground = groundY(course, 0, 0);
  return {
    course,
    mode: 'ride',
    horseX: 0,
    horseY: ground,
    horseZ: 0,
    horseHeading: 0,
    carrier: -1,
    loaded: false,
    mountAction: '',
    mountName: '',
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
    circle: null,
    shoveX: 0,
    shoveZ: 0,
    lastKickTime: -Infinity,
    lastKickedTime: -Infinity,
    lastPropHit: -Infinity,
    propCap: Infinity,
    checkpoint: 0,
    patch: null,
    nearCliff: false,
    thrown: 0,
    thrownCause: '',
    lastThrownTime: -Infinity,
    spook: 0,
    spookDir: 1,
    spookRate: 1,
    lastSpookTime: -Infinity,
    lastBiteTime: -Infinity,
    lastRearTime: -Infinity,
    rearCause: '',
    alert: '',
    alertTime: -Infinity,
    animals: course.animals.map((a, id) => ({ type: a.type, id, x: a.x, z: a.z, heading: a.heading, speed: 0, homeX: a.x, homeZ: a.z, mode: 'idle', timer: 0, target: -1, cooldown: 0, group: a.group })),
    others: [],
    prevDoubleZ: 0,
    rng: createRng(course.seed ^ 0x9e3779b9),
    world: null,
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
  s.speed *= HIT_SPEED_FACTOR; // no time penalty for a knock: just the stumble
  s.stumble = STUMBLE_TIME;
}

/** At a route choice: is the horse between the flags of another way through? */
function throughOther(s: RaceState, o: Obstacle): boolean {
  if (o.group === undefined) return false;
  return s.course.obstacles.some((f) => f !== o && f.group === o.group && Math.abs(s.x - f.cx) <= f.width / 2);
}

/** Height a horse must clear over the solid part of a fence, and that part's z range. */
function solidPart(o: Obstacle): SolidPart | null {
  const def = OBSTACLES[o.type];
  return def.solid ? def.solid(o) : null;
}

/**
 * Index of the fence whose solid part a body part at (x, z) touches below its top, or -1. The part
 * reaches `rx` sideways and `rz` along the course.
 */
function solidAt(course: Course, x: number, z: number, y: number, rx = 0, rz = 0): number {
  const obstacles = course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (Math.abs(x - o.cx) > o.width / 2 + rx) continue;
    const solid = solidPart(o);
    if (solid && z >= solid.z0 - rz && z <= solid.z1 + rz && y < solid.top) return i;
  }
  return -1;
}

/** Fences touched by the horse at (x, z) facing h: by its chest, or by its body circles. */
function fencesTouched(s: RaceState, x: number, z: number, h: number): { chest: number; body: number[] } {
  const course = s.course;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const body: number[] = [];
  for (const b of BODY_POINTS) {
    const i = solidAt(course, x + fx * b, z + fz * b, s.y, SIDE_REACH, END_REACH);
    if (i >= 0 && !body.includes(i)) body.push(i);
  }
  return { chest: solidAt(course, x + fx * CHEST, z + fz * CHEST, s.y), body };
}

/**
 * Has the horse moved into a fence it wasn't touching before? Checks its chest (the point that meets
 * a fence head-on) and its body circles, so its sides and quarters can't go into a fence end either.
 * A fence it's already in (say after knocking it) doesn't stop it. Returns that fence and whether it
 * was the chest, or null.
 */
function fenceContact(s: RaceState, x: number, z: number, h: number, px: number, pz: number, ph: number): { i: number; chest: boolean } | null {
  const now = fencesTouched(s, x, z, h);
  if (now.chest < 0 && now.body.length === 0) return null;
  const before = fencesTouched(s, px, pz, ph);
  const was = (i: number) => before.chest === i || before.body.includes(i);
  if (now.chest >= 0 && !was(now.chest)) return { i: now.chest, chest: true };
  for (const i of now.body) if (!was(i)) return { i, chest: false };
  return null;
}

/**
 * Trees, rocks, people and other props: push the horse out of solid ones (it slides round them; head
 * on at speed it stumbles), and note any soft one it's in (a bush slows it).
 */
function collideProps(s: RaceState): void {
  const course = s.course;
  s.propCap = Infinity;
  if (course.props.length === 0) return;
  const air = s.y - s.ground;
  const fx = Math.sin(s.heading);
  const fz = Math.cos(s.heading);
  for (const b of BODY_POINTS) {
    const bx = s.x + fx * b;
    const bz = s.z + fz * b;
    for (const i of propsAt(course, bx, bz)) {
      const p = course.props[i];
      const def = PROPS[p.type];
      if (air > def.height * p.s) continue; // jumped over it
      let dx = s.x + fx * b - p.x;
      let dz = s.z + fz * b - p.z;
      const min = p.r + BODY_RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      if (!def.solid) {
        if (def.maxSpeed !== undefined) s.propCap = Math.min(s.propCap, def.maxSpeed);
        continue;
      }
      const d = Math.sqrt(d2);
      if (d < 1e-4) {
        dx = fz;
        dz = -fx;
      } else {
        dx /= d;
        dz /= d;
      }
      s.x += dx * (min - d);
      s.z += dz * (min - d);
      const into = -(fx * dx + fz * dz); // 1 = straight into it
      if (into <= 0) continue;
      if (into > PROP_HEAD_ON && s.speed > PROP_KNOCK_SPEED && s.time - s.lastPropHit > 1) {
        s.lastPropHit = s.time;
        s.lastHitTime = s.time;
        s.speed *= HIT_SPEED_FACTOR;
        s.stumble = STUMBLE_TIME;
      } else {
        s.speed *= 1 - PROP_SLOW * into * into;
      }
    }
  }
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

/**
 * The horse stops in front of fence i, stands a moment, then circles back to come at it again.
 * It loops toward the middle of the course, so it has room to turn.
 */
function refuse(s: RaceState, i: number, penalty: boolean): void {
  s.speed = 0;
  s.refusal = REFUSE_TIME;
  s.jumpBuffer = 0;
  if (penalty) {
    s.lastRefusalTime = s.time;
    s.penalty += PENALTY_REFUSAL;
  }
  const course = s.course;
  const o = course.obstacles[i];
  // Facing +z, turning left (heading up) swings the horse toward +x. Loop toward the middle.
  const mid = centerX(course, o.z);
  const dir = s.x > mid ? -1 : 1;
  // Come back on the same line, moved in if needed so the whole loop fits inside the rails / field.
  const half = course.halfWidth - HORSE_HALF_WIDTH - 0.2;
  const loop = (2 * CIRCLE_SPEED) / CIRCLE_TURN;
  const lo = mid - half + (dir < 0 ? loop : 0);
  const hi = mid + half - (dir > 0 ? loop : 0);
  const lineX = Math.min(Math.max(s.x, Math.min(lo, hi)), Math.max(lo, hi));
  s.circle = { dir, phase: 0, turnAt: o.z - CIRCLE_BACK, lineX };
}

/** Turn the horse toward `target` in direction `dir` (never the short way back). True once it's there. */
function turnTo(s: RaceState, target: number, dir: number, dt: number): boolean {
  let left = wrapAngle(target - s.heading) * dir; // how far to go in direction dir, −π..π
  if (left < -0.01) left += Math.PI * 2;
  const stepAngle = CIRCLE_TURN * dt;
  if (left <= stepAngle) {
    s.heading = target;
    return true;
  }
  s.heading = wrapAngle(s.heading + dir * stepAngle);
  return false;
}

/** Circling back after a refusal: steer the horse round; hand it back at a canter, straight at the fence. */
function steerCircle(s: RaceState, c: Circle, dt: number): void {
  if (s.refusal > 0) return; // still standing
  if (c.phase === 0) {
    if (turnTo(s, Math.PI, c.dir, dt)) c.phase = 1;
  } else if (c.phase === 1) {
    // Going back: line up so the turn back (radius speed / turn rate) ends on lineX.
    const target = c.lineX + (c.dir * 2 * s.speed) / CIRCLE_TURN;
    s.heading = Math.PI - Math.max(-0.5, Math.min(0.5, 0.5 * (target - s.x)));
    if (s.z <= c.turnAt) c.phase = 2;
  } else if (turnTo(s, 0, c.dir, dt)) {
    s.circle = null;
    s.pace = Math.max(s.pace, CANTER);
  }
}

/** The ice or mud patch at (x, z), or null. */
function patchAt(course: Course, x: number, z: number): PatchDef | null {
  for (const p of course.patches) {
    if (Math.abs(p.z - z) < p.r && Math.hypot(p.x - x, p.z - z) < p.r) return PATCHES[p.type] ?? null;
  }
  return null;
}

/** Solid animals (deer, bears): the horse can't ride through them, and bumping one may spook it. */
function collideAnimals(s: RaceState): void {
  if (s.y - s.ground > BUMP_HEIGHT) return;
  const fx = Math.sin(s.heading);
  const fz = Math.cos(s.heading);
  for (const a of s.animals) {
    const def = ANIMALS[a.type];
    if (!def.solid || Math.abs(a.z - s.z) > 4 || Math.abs(a.x - s.x) > 4) continue;
    for (const b of BODY_POINTS) {
      let dx = s.x + fx * b - a.x;
      let dz = s.z + fz * b - a.z;
      const min = def.radius + BODY_RADIUS;
      const d = Math.hypot(dx, dz);
      if (d >= min) continue;
      if (d < 1e-4) {
        dx = fz;
        dz = -fx;
      } else {
        dx /= d;
        dz /= d;
      }
      s.x += dx * (min - d);
      s.z += dz * (min - d);
      const into = -(fx * dx + fz * dz);
      if (into > 0) s.speed *= 1 - PROP_SLOW * into * into;
      def.bumped?.(a, animalWorld(s));
    }
  }
}

/** Back on, standing at the last checkpoint, facing along the course. */
function remount(s: RaceState): void {
  const course = s.course;
  s.thrown = 0;
  s.mode = 'ride';
  s.carrier = -1;
  s.z = s.checkpoint;
  s.x = centerX(course, s.z);
  s.heading = routeHeading(course, s.z);
  s.y = s.ground = groundY(course, s.x, s.z);
  s.feature = groundHit.index;
  s.vy = 0;
  s.grounded = true;
  s.speed = 0;
  s.pace = 0;
  s.stumble = 0;
  s.refusal = 0;
  s.spook = 0;
  s.circle = null;
  s.shoveX = s.shoveZ = 0;
  // The animals nearby settle back at their spots for a while, so you get a fair go at them again
  // instead of being caught over and over at the checkpoint.
  for (const a of s.animals) {
    if (Math.abs(a.homeZ - s.z) > CALM_RANGE) continue;
    const def = ANIMALS[a.type];
    if (def.calm) def.calm(a);
    else {
      a.x = a.homeX;
      a.z = a.homeZ;
      a.speed = 0;
      a.mode = 'idle';
    }
    // Long enough to get past it from the checkpoint, even at a trot-canter.
    a.cooldown = Math.max(a.cooldown, CALM_TIME + Math.max(0, a.homeZ - s.z) / CALM_PACE);
  }
}

/** Thrown off: the rider falls, and starts again from the last checkpoint. */
export function throwOff(s: RaceState, cause: string): void {
  if (s.thrown > 0 || s.finished) return;
  s.thrown = THROWN_TIME;
  s.thrownCause = cause;
  s.lastThrownTime = s.time;
  s.speed = 0;
  s.pace = 0;
  s.circle = null;
  s.refusal = 0;
  s.spook = 0;
  s.jumpBuffer = 0;
  s.shoveX = s.shoveZ = 0;
}

/** The animals' view of the race and what they can do to this horse (made once per race). */
function animalWorld(s: RaceState): AnimalWorld {
  if (s.world) return s.world;
  const w: AnimalWorld = {
    course: s.course,
    horses: [],
    animals: s.animals,
    rng: s.rng,
    time: 0,
    inWater: false,
    bite(_a, throws) {
      if (s.thrown > 0 || s.finished) return;
      if (s.mode === 'foot') {
        throwOff(s, 'BITTEN'); // no horse to carry you away: back to the checkpoint
        return;
      }
      const again = s.time - s.lastBiteTime < BITE_THROW_WINDOW;
      s.lastBiteTime = s.time;
      s.speed *= BITE_SLOW;
      s.stumble = STUMBLE_TIME;
      if (throws && again) throwOff(s, 'BITTEN');
    },
    throwOff: (cause) => throwOff(s, cause),
    spook(a) {
      if (s.mode !== 'ride' || s.thrown > 0 || s.finished || s.time - s.lastSpookTime < SPOOK_COOLDOWN) return;
      s.lastSpookTime = s.time;
      s.spook = SPOOK_TIME;
      // Veer away from the animal (which side is it on?), a random amount.
      const side = (a.x - s.x) * Math.cos(s.heading) - (a.z - s.z) * Math.sin(s.heading);
      s.spookDir = side > 0 ? -1 : 1;
      s.spookRate = range(s.rng, 0.9, 1.7);
      s.circle = null;
    },
    rear(cause) {
      if (s.mode === 'foot') s.speed = 0; // you stop dead
      if (s.mode !== 'ride' || s.thrown > 0 || s.finished || s.refusal > 0 || !s.grounded) return;
      s.refusal = REAR_TIME;
      s.speed = 0;
      s.jumpBuffer = 0;
      s.lastRearTime = s.time;
      s.rearCause = cause;
    },
    alert(text) {
      s.alert = text;
      s.alertTime = s.time;
    },
  };
  s.world = w;
  return w;
}

/** Move every animal one step. */
function stepAnimals(s: RaceState, dt: number): void {
  if (s.animals.length === 0) return;
  const w = animalWorld(s);
  w.time = s.time;
  w.inWater = s.inWater;
  const horses = w.horses;
  horses.length = 0;
  // Riding double, the other player's game has the animals go for that horse.
  horses.push({ x: s.x, z: s.z, heading: s.heading, speed: s.speed, down: s.thrown > 0 || s.finished || s.mode === 'double' });
  for (const o of s.others) if (o.mode !== MODE_DOUBLE) horses.push({ x: o.x, z: o.z, heading: o.heading, speed: o.speed, down: o.mode === MODE_THROWN });
  for (const a of s.animals) {
    // Far from every horse nothing happens: skip it.
    let near = false;
    for (const h of horses) if (Math.abs(h.z - a.z) < 120) near = true;
    if (near || a.mode !== 'idle') ANIMALS[a.type].update(a, w, dt);
  }
}

/** Kick out at the nearest animal that can be kicked away, if one is in reach. True if one was. */
export function kickAnimal(s: RaceState): boolean {
  let best: Animal | null = null;
  let bestD = Infinity;
  for (const a of s.animals) {
    const def = ANIMALS[a.type];
    if (!def.kicked) continue;
    const d = Math.hypot(a.x - s.x, a.z - s.z) - def.radius;
    if (d <= KICK_REACH && d < bestD) {
      best = a;
      bestD = d;
    }
  }
  if (!best) return false;
  ANIMALS[best.type].kicked!(best, animalWorld(s));
  return true;
}

export function step(s: RaceState, input: RaceInput, dt = STEP): void {
  if (s.finished) return;
  s.time += dt;
  const course = s.course;
  const mods = s.mods;

  // Thrown off: on the ground for a moment (the clock keeps running), then back at the last checkpoint.
  if (s.thrown > 0) {
    input.faster = input.slower = input.jump = false;
    s.speed = 0;
    s.thrown -= dt;
    if (s.thrown <= 0) remount(s);
    stepAnimals(s, dt);
    return;
  }
  if (s.mode === 'foot') {
    stepFoot(s, input, dt);
    return;
  }
  if (s.mode === 'double') {
    stepDouble(s, input, dt);
    return;
  }

  s.patch = patchAt(course, s.x, s.z);
  const ice = !!s.patch?.slippery;
  if (ice) input.faster = input.slower = false; // no changing pace on ice

  // Pace: one step per input; a blown or stumbling horse is held to trot. After a refusal the horse
  // stands, then canters round by itself (the rider's pace, steering and jump wait till it's done).
  const circling = s.circle !== null;
  if (!circling) {
    if (input.faster) s.pace = Math.min(GAITS.length - 1, s.pace + 1);
    if (input.slower) s.pace = Math.max(0, s.pace - 1);
  }
  input.faster = input.slower = false;
  let paceNow = circling ? CANTER : s.pace;
  if (s.blown || s.stumble > 0) paceNow = Math.min(paceNow, TIRED_PACE);
  if (s.spook > 0 && !s.blown) paceNow = Math.max(paceNow, CANTER); // bolting: won't slow down
  if (s.refusal > 0) paceNow = 0;
  const gait = GAITS[paceNow];
  s.gait = gait;
  if (s.stumble > 0) s.stumble = Math.max(0, s.stumble - dt);
  if (s.refusal > 0) s.refusal = Math.max(0, s.refusal - dt);

  // Stamina (uphill costs extra)
  const rate = STAMINA_RATE[gait];
  s.stamina += (rate < 0 ? rate * mods.drain * (s.loaded ? LOADED_DRAIN : 1) : rate) * dt;
  if (gait === 'gallop' && s.grounded && s.slope > 0) s.stamina -= SLOPE_DRAIN * mods.drain * s.slope * (s.speed / (SPEED.gallop * mods.speed)) * dt;
  if (s.stamina <= 0) {
    s.stamina = 0;
    s.blown = true;
  }
  if (s.stamina > STAMINA_MAX) s.stamina = STAMINA_MAX;
  if (s.blown && s.stamina >= BLOWN_RECOVER) s.blown = false;

  // Speed toward gait target (slower uphill, quicker downhill)
  let target: number = SPEED[gait] * mods.speed * (s.loaded ? LOADED_SPEED : 1);
  if (s.circle) target = Math.min(target, CIRCLE_SPEED * mods.speed);
  target = Math.min(target, s.propCap, s.patch?.maxSpeed ?? Infinity);
  if (s.grounded) target *= Math.min(1.2, Math.max(0.65, 1 - SLOPE_SPEED * s.slope));
  const grip = ice ? ICE_GRIP : 1;
  if (s.speed < target) s.speed = Math.min(target, s.speed + ACCEL * mods.agility * grip * dt);
  else s.speed = Math.max(target, s.speed - DECEL * grip * dt);

  // Steering: tighter at slow paces
  const prevHeading = s.heading;
  const turn = TURN_RATE * mods.agility * (1 + SLOW_TURN_BONUS * Math.max(0, 1 - s.speed / SPEED.canter)) * (ice ? ICE_TURN : 1);
  const steer = Math.max(-1, Math.min(1, input.steer + (input.right ? 1 : 0) - (input.left ? 1 : 0)));
  if (s.circle) steerCircle(s, s.circle, dt);
  else s.heading -= turn * steer * dt;
  if (s.spook > 0) {
    if (s.spook > SPOOK_TIME - SPOOK_VEER) s.heading += s.spookDir * s.spookRate * dt; // shies away
    s.spook = Math.max(0, s.spook - dt);
    s.jumpBuffer = 0;
    input.jump = false;
  }
  s.heading = wrapAngle(s.heading);

  // Jump
  if (input.jump) {
    if (!s.circle) s.jumpBuffer = JUMP_BUFFER;
    input.jump = false;
  }
  if (s.jumpBuffer > 0) {
    if (s.grounded && s.stumble === 0 && s.refusal === 0) {
      // Asked to jump a fence too slowly: the horse refuses (it stops in front of the fence).
      const ahead = s.speed < REFUSE_SPEED ? fenceAhead(s, TAKEOFF_REACH) : -1;
      if (ahead >= 0) {
        refuse(s, ahead, s.speed > NUDGE_SPEED);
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
  s.x += (s.speed * Math.sin(s.heading) + s.shoveX) * dt;
  s.z += (s.speed * Math.cos(s.heading) + s.shoveZ) * dt;
  const decay = Math.exp(-SHOVE_DECAY * dt);
  s.shoveX *= decay;
  s.shoveZ *= decay;

  // Fences are solid: a horse on the ground can't walk (or turn) into one. Met head-on, that's a refusal.
  if (s.grounded) {
    const contact = fenceContact(s, s.x, s.z, s.heading, prevX, prevZ, prevHeading);
    if (contact) {
      s.x = prevX;
      s.z = prevZ;
      const o = course.obstacles[contact.i];
      if (contact.chest && prevZ + Math.cos(prevHeading) * CHEST < o.z && Math.cos(s.heading) > 0 && !s.circle) {
        refuse(s, contact.i, s.speed > NUDGE_SPEED);
      } else if (s.circle) {
        // Circling away from a fence it's standing against: let it turn on the spot, or it'd be stuck.
      } else {
        s.heading = prevHeading; // into its side or end: can't turn into it either
        s.speed = 0;
      }
    }
  }

  collideProps(s);
  collideAnimals(s);

  // Rails (steeplechase) / field edge (xc)
  const limit = course.halfWidth - HORSE_HALF_WIDTH;
  const cx = centerX(course, s.z);
  const offset = s.x - cx;
  s.scraping = Math.abs(offset) > limit;
  if (s.scraping) {
    s.x = cx + Math.sign(offset) * limit;
    s.speed = Math.min(s.speed, RAIL_SPEED);
  }
  // Mountain: one edge of the field is a cliff.
  s.nearCliff = course.cliffSide !== 0 && offset * course.cliffSide > limit - CLIFF_WARN;
  if (s.scraping && course.cliffSide !== 0 && Math.sign(offset) === course.cliffSide) {
    throwOff(s, 'OVER THE EDGE');
    return;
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

    const def = OBSTACLES[o.type];
    if (xc) missedFence(s, i, prevZ, inSpan);

    if (!inSpan || s.z < o.z - 1 || s.z > o.z + o.depth) continue;

    const solid = solidPart(o);
    if (solid && s.z >= solid.z0 && s.z <= solid.z1 && s.y < solid.top) hit(s, i, PART_FENCE);

    const inside = def.inside;
    if (inside && s.grounded && s.z >= o.z + inside.from) {
      if (inside.water) s.inWater = true;
      if (inside.ditch) {
        s.inDitch = true;
        hit(s, i, PART_GROUND);
      }
      s.speed = Math.min(s.speed, inside.maxSpeed);
    }
  }

  // Checkpoints
  for (const cz of course.checkpoints) if (prevZ < cz && s.z >= cz && cz > s.checkpoint) s.checkpoint = cz;

  stepAnimals(s, dt);

  // Finish
  if (s.z >= course.length) {
    s.finished = true;
    s.finishTime = s.time;
  }
}

/** Ran past fence i outside its flags (and outside every other way through, at a route choice)? */
function missedFence(s: RaceState, i: number, prevZ: number, inSpan: boolean): void {
  const obstacles = s.course.obstacles;
  const o = obstacles[i];
  if (OBSTACLES[o.type].flagged === false || s.missed[i] || !(prevZ < o.z && s.z >= o.z) || inSpan || throughOther(s, o)) return;
  s.missed[i] = true;
  s.lastMissTime = s.time;
  s.penalty += PENALTY_MISSED;
  if (o.group !== undefined) obstacles.forEach((f, k) => f.group === o.group && (s.missed[k] = true)); // one penalty per choice
}

/** Checkpoints passed, and the finish line. */
function passMarkers(s: RaceState, prevZ: number): void {
  for (const cz of s.course.checkpoints) if (prevZ < cz && s.z >= cz && cz > s.checkpoint) s.checkpoint = cz;
  if (s.z >= s.course.length) {
    s.finished = true;
    s.finishTime = s.time;
  }
}

/** The horse rests while you're off it. */
function restHorse(s: RaceState, dt: number): void {
  s.stamina = Math.min(STAMINA_MAX, s.stamina + STAMINA_RATE.halt * dt);
  if (s.blown && s.stamina >= BLOWN_RECOVER) s.blown = false;
}

const FOOT_GAITS: Gait[] = ['halt', 'walk', 'trot'];

/** On foot: walk or run, hop small fences; big fences are walls. Missed fences still count. */
function stepFoot(s: RaceState, input: RaceInput, dt: number): void {
  const course = s.course;
  restHorse(s, dt);
  s.patch = null;
  s.circle = null;
  s.stumble = s.refusal = s.spook = 0;
  if (input.faster) s.pace = Math.min(FOOT_SPEED.length - 1, s.pace + 1);
  if (input.slower) s.pace = Math.max(0, s.pace - 1);
  input.faster = input.slower = false;
  s.pace = Math.min(s.pace, FOOT_SPEED.length - 1);
  s.gait = FOOT_GAITS[s.pace];

  let target = FOOT_SPEED[s.pace];
  if (s.inWater) target = Math.min(target, FOOT_WADE);
  target = Math.min(target, s.propCap);
  if (s.speed < target) s.speed = Math.min(target, s.speed + FOOT_ACCEL * dt);
  else s.speed = Math.max(target, s.speed - FOOT_ACCEL * dt);

  const steer = Math.max(-1, Math.min(1, input.steer + (input.right ? 1 : 0) - (input.left ? 1 : 0)));
  s.heading = wrapAngle(s.heading - FOOT_TURN * steer * dt);
  if (input.jump && s.grounded) {
    s.vy = FOOT_JUMP_VY;
    s.grounded = false;
  }
  input.jump = false;
  s.jumpBuffer = 0;

  const prevX = s.x;
  const prevZ = s.z;
  s.x += (s.speed * Math.sin(s.heading) + s.shoveX) * dt;
  s.z += (s.speed * Math.cos(s.heading) + s.shoveZ) * dt;
  const decay = Math.exp(-SHOVE_DECAY * dt);
  s.shoveX *= decay;
  s.shoveZ *= decay;

  // Fences you can't get over block you (one you're already in, say after landing on it, doesn't).
  const fence = solidAt(course, s.x, s.z, s.y, FOOT_RADIUS, FOOT_RADIUS);
  if (fence >= 0 && solidAt(course, prevX, prevZ, s.y, FOOT_RADIUS, FOOT_RADIUS) !== fence) {
    s.x = prevX;
    s.z = prevZ;
  }

  // Trees and rocks: step round them. Bushes slow you.
  s.propCap = Infinity;
  for (const i of propsAt(course, s.x, s.z)) {
    const p = course.props[i];
    const def = PROPS[p.type];
    if (s.y - s.ground > def.height * p.s) continue;
    const dx = s.x - p.x;
    const dz = s.z - p.z;
    const min = p.r + FOOT_RADIUS;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    if (!def.solid) {
      if (def.maxSpeed !== undefined) s.propCap = Math.min(s.propCap, FOOT_SPEED[1]);
      continue;
    }
    if (d < 1e-4) continue;
    s.x += (dx / d) * (min - d);
    s.z += (dz / d) * (min - d);
  }

  const limit = course.halfWidth - FOOT_RADIUS;
  const cx = centerX(course, s.z);
  const offset = s.x - cx;
  s.scraping = Math.abs(offset) > limit;
  if (s.scraping) s.x = cx + Math.sign(offset) * limit;
  s.nearCliff = course.cliffSide !== 0 && offset * course.cliffSide > limit - CLIFF_WARN;
  if (s.scraping && course.cliffSide !== 0 && Math.sign(offset) === course.cliffSide) {
    throwOff(s, 'OVER THE EDGE');
    return;
  }

  // Ground: you can climb banks and steps; you fall off drops.
  const g = groundY(course, s.x, s.z);
  if (s.grounded) {
    if (g < s.y - DROP_OFF) {
      s.grounded = false;
      s.vy = 0;
    } else s.y = g;
  }
  if (!s.grounded) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= g) {
      s.y = g;
      s.vy = 0;
      s.grounded = true;
    }
  }
  s.ground = g;
  s.feature = groundHit.index;
  s.slope = 0;

  s.inWater = false;
  s.inDitch = false;
  const obstacles = course.obstacles;
  const xc = course.kind === 'xc';
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const inSpan = Math.abs(s.x - o.cx) <= o.width / 2;
    if (xc) missedFence(s, i, prevZ, inSpan);
    const inside = OBSTACLES[o.type].inside;
    if (inSpan && inside?.water && s.grounded && s.z >= o.z + inside.from && s.z <= o.z + o.depth) s.inWater = true;
  }

  stepAnimals(s, dt);
  if (s.thrown <= 0) passMarkers(s, prevZ);
}

/**
 * Riding double: the game loop puts you where the other player's horse is each frame; here the clock
 * runs, the animals move, and checkpoints and the finish count. Missed fences don't: you're not steering.
 */
function stepDouble(s: RaceState, input: RaceInput, dt: number): void {
  input.faster = input.slower = input.jump = false;
  restHorse(s, dt);
  s.circle = null;
  s.stumble = s.refusal = s.spook = 0;
  s.patch = null;
  s.scraping = s.inDitch = false;
  const prevZ = s.prevDoubleZ;
  s.prevDoubleZ = s.z;
  stepAnimals(s, dt);
  if (s.thrown <= 0) passMarkers(s, prevZ);
}

// ---------- Getting off and on ----------

/** Slow enough, on the ground and in control: you can get off. */
export function canDismount(s: RaceState): boolean {
  return s.mode === 'ride' && s.grounded && s.thrown <= 0 && !s.circle && s.refusal <= 0 && s.spook <= 0 && !s.finished && s.speed <= DISMOUNT_SPEED;
}

/** Put the rider down beside the horse (its left), inside the field. */
function stepAside(s: RaceState, x: number, z: number, heading: number): void {
  const course = s.course;
  let nx = x + Math.cos(heading) * 1.1;
  let nz = z - Math.sin(heading) * 1.1;
  const cx = centerX(course, nz);
  const limit = course.halfWidth - FOOT_RADIUS;
  if (Math.abs(nx - cx) > limit) {
    nx = x - Math.cos(heading) * 1.1; // no room on the left: the other side
    nz = z + Math.sin(heading) * 1.1;
  }
  s.x = nx;
  s.z = nz;
  s.y = s.ground = groundY(course, nx, nz);
  s.vy = 0;
  s.grounded = true;
  s.speed = 0;
  s.pace = 0;
  s.gait = 'halt';
  s.heading = heading;
  s.shoveX = s.shoveZ = 0;
}

/** Get off: the horse stays where it is and you're on foot beside it. */
export function dismount(s: RaceState): void {
  if (!canDismount(s)) return;
  s.horseX = s.x;
  s.horseY = s.ground;
  s.horseZ = s.z;
  s.horseHeading = s.heading;
  s.mode = 'foot';
  s.jumpBuffer = 0;
  stepAside(s, s.x, s.z, s.heading);
}

/** On foot, close enough to your own horse to get on. */
export function nearOwnHorse(s: RaceState): boolean {
  return s.mode === 'foot' && s.grounded && s.thrown <= 0 && Math.hypot(s.horseX - s.x, s.horseZ - s.z) <= MOUNT_REACH;
}

/** Back on your own horse, standing. */
export function mountOwn(s: RaceState): void {
  if (!nearOwnHorse(s)) return;
  s.mode = 'ride';
  s.x = s.horseX;
  s.z = s.horseZ;
  s.heading = s.horseHeading;
  s.y = s.ground = groundY(s.course, s.x, s.z);
  s.feature = groundHit.index;
  s.vy = 0;
  s.grounded = true;
  s.speed = 0;
  s.pace = 0;
}

/** Up behind another player (their game steers; see stepDouble). */
export function joinDouble(s: RaceState, carrier: number): void {
  if (s.mode !== 'foot' || s.thrown > 0 || s.finished) return;
  s.mode = 'double';
  s.carrier = carrier;
  s.pace = 0;
  s.prevDoubleZ = s.z;
}

/** Off the other player's horse, on foot beside it. */
export function leaveDouble(s: RaceState): void {
  if (s.mode !== 'double') return;
  s.mode = 'foot';
  s.carrier = -1;
  stepAside(s, s.x, s.z, s.heading);
}

/** Another rider's horse, where it's drawn right now. */
export interface OtherHorse {
  id: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  /** What that player is doing (see MODE_RIDE...): only a ridden horse bumps and kicks. */
  mode: number;
}

/** A player's state on the wire: riding, on foot, riding double, thrown off. */
export const MODE_RIDE = 0;
export const MODE_FOOT = 1;
export const MODE_DOUBLE = 2;
export const MODE_THROWN = 3;

export function modeCode(s: RaceState): number {
  if (s.thrown > 0) return MODE_THROWN;
  return s.mode === 'foot' ? MODE_FOOT : s.mode === 'double' ? MODE_DOUBLE : MODE_RIDE;
}

/** A horse there to bump into or kick: one being ridden (or standing after throwing its rider). */
function solidHorse(o: OtherHorse): boolean {
  return o.mode === MODE_RIDE || o.mode === MODE_THROWN;
}

/**
 * Horses are solid to each other: push this horse out of any it overlaps, and slow it while it
 * pushes into one. Each player's game moves only its own horse, so both sides move apart.
 */
export function bumpHorses(s: RaceState, others: readonly OtherHorse[]): void {
  if (s.finished || s.mode !== 'ride') return;
  const sx = Math.sin(s.heading);
  const sz = Math.cos(s.heading);
  for (const o of others) {
    if (!solidHorse(o) || Math.abs(o.y - s.y) > BUMP_HEIGHT) continue;
    if (Math.abs(o.x - s.x) > 4 || Math.abs(o.z - s.z) > 4) continue;
    const ox = Math.sin(o.heading);
    const oz = Math.cos(o.heading);
    // Deepest overlap between my body circles and theirs.
    let best = 0;
    let nx = 0;
    let nz = 0;
    for (const a of BODY_POINTS) {
      for (const b of BODY_POINTS) {
        const dx = s.x + sx * a - (o.x + ox * b);
        const dz = s.z + sz * a - (o.z + oz * b);
        const d = Math.hypot(dx, dz);
        const pen = BODY_RADIUS * 2 - d;
        if (pen > best) {
          best = pen;
          // Exactly on top of each other: push sideways.
          nx = d > 1e-4 ? dx / d : sz;
          nz = d > 1e-4 ? dz / d : -sx;
        }
      }
    }
    if (best <= 0) continue;
    s.x += nx * best * 0.6;
    s.z += nz * best * 0.6;
    if (sx * nx + sz * nz < 0) s.speed *= BUMP_SLOW; // pushing into them
  }
  const limit = s.course.halfWidth - HORSE_HALF_WIDTH;
  const cx = centerX(s.course, s.z);
  s.x = Math.min(cx + limit, Math.max(cx - limit, s.x));
}

/** Can this horse kick now? On the ground, riding, and not too soon after the last kick. */
export function canKick(s: RaceState): boolean {
  return s.mode !== 'foot' && s.grounded && !s.circle && !s.finished && s.thrown <= 0 && s.time - s.lastKickTime >= KICK_COOLDOWN;
}

/** The nearest other horse in kicking reach, or null. */
export function kickTarget(s: RaceState, others: readonly OtherHorse[]): OtherHorse | null {
  let best: OtherHorse | null = null;
  let bestD = KICK_REACH;
  for (const o of others) {
    if (o.mode !== MODE_RIDE || o.id === s.carrier) continue;
    const d = Math.hypot(o.x - s.x, o.z - s.z);
    if (d <= bestD && Math.abs(o.y - s.y) <= BUMP_HEIGHT) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/** Kicked by a horse at (fromX, fromZ): knocked away from it, slowed and stumbling (no time penalty). */
export function kicked(s: RaceState, fromX: number, fromZ: number): void {
  if (s.finished || s.mode === 'double') return;
  let dx = s.x - fromX;
  let dz = s.z - fromZ;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) {
    dx = Math.cos(s.heading);
    dz = -Math.sin(s.heading);
  } else {
    dx /= d;
    dz /= d;
  }
  s.shoveX = dx * KICK_SHOVE;
  s.shoveZ = dz * KICK_SHOVE;
  s.speed *= KICK_SLOW;
  s.stumble = STUMBLE_TIME;
  s.lastKickedTime = s.time;
}
