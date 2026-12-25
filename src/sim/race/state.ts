// The state of one race, and what every part of the sim shares. Plain TypeScript, no React or Three.
// Coordinates: z = distance along course, x = lateral, y = absolute height.
// Heading 0 points along +z; positive heading turns toward +x.
// With the chase camera looking down +z, +x is on screen-left, so "right" lowers heading.
import { BARRIER, GATE_HALF } from '../../../shared/coop';
import type { WeaponId } from '../../../shared/kit';
import { type Animal, type AnimalWorld } from '../content/animals';
import { type PatchDef } from '../content/patches';
import { centerX, FINISH_HALF_WIDTH, type Course, groundY, type Obstacle, routeHeading } from '../course';
import { wrapAngle } from '../math';
import { createRng, type Rng } from '../rng';

export const STEP = 1 / 60;
/** Paces, slowest first. The rider moves one pace at a time (joystick up / down, or keys). */
export const GAITS = ['halt', 'walk', 'trot', 'canter', 'gallop'] as const;

export type Gait = (typeof GAITS)[number];

export const SPEED: Record<Gait, number> = { halt: 0, walk: 2, trot: 4.5, canter: 11, gallop: 16 };
/** Stamina per second at each pace (negative = drain). */
export const STAMINA_RATE: Record<Gait, number> = { halt: 20, walk: 15, trot: 10, canter: 3, gallop: -3 };
export const HEALTH_MAX = 100;
export const STAMINA_MAX = 100;
export const BLOWN_RECOVER = 30;
export const GRAVITY = 15;
export const HIT_SPEED_FACTOR = 0.45;
export const STUMBLE_TIME = 0.8; // s: no jumping, pace held to trot
export const HORSE_HALF_WIDTH = 0.4;
// Other horses (online): each horse is three circles along its body, so they can't ride through each other.
export const BODY_RADIUS = 0.5;
export const BUMP_HEIGHT = 1; // m: a horse this far above another (jumping) passes over it
export const PROP_SLOW = 0.25; // share of speed lost per step pushing straight into one
export const SHOVE_DECAY = 6; // per second
/** Within this of a cliff edge (m), the HUD warns you. */
export const CLIFF_WARN = 4;
// On foot (got off the horse): slow, but can hop logs and other small fences.
/** Stand, walk, run (m/s): index = pace. */
export const FOOT_SPEED = [0, 1.6, 5];
export const FOOT_RADIUS = 0.3;
export const DROP_OFF = 0.3; // a sudden fall bigger than this sends the horse airborne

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
  /** Set true on a tap of the weapon; the game loop clears it. */
  attack: boolean;
  /** The weapon button is down (Ride Together: hold for a big hit). */
  charge: boolean;
  /** Set true on a GET OFF / GET ON tap; the game loop clears it. */
  mount: boolean;
}

export function createInput(): RaceInput {
  return { left: false, right: false, steer: 0, faster: false, slower: false, jump: false, attack: false, charge: false, mount: false };
}

export interface Circle {
  /** The fence it refused. */
  fence: Obstacle;
  /** 1 = turning left, −1 = right. */
  dir: number;
  /** 0: turn away, 1: go back, 2: turn back toward the fence. */
  phase: 0 | 1 | 2;
  /** Turn back once the horse is this far along the course (see alongFence). */
  turnAt: number;
  /** The line the horse comes back to the fence on: this far across it. */
  line: number;
}

/** How well the last jump at a fence was timed. */
export type JumpTiming = 'perfect' | 'good' | 'early' | 'late';

/** Riding your own horse, on foot, or riding double behind another player. */
export type RiderMode = 'ride' | 'foot' | 'double';

/** A weapon's blow on its way: it lands at this race time. */
export interface Blow {
  at: number;
  weapon: WeaponId;
  /** Where it comes from. */
  x: number;
  z: number;
  /** The animal it'll hit, or null: this horse. */
  animal: Animal | null;
}

/** Ride Together: what the server says this rider can do (see src/coop/view.ts). */
export interface CoopRide {
  /** Off, until a friend gets them up. */
  down: boolean;
  /** Pinned, or holding a rope: can't move. */
  held: boolean;
  /** Pulling the wagon: no faster than a trot. */
  pulling: boolean;
  /** Can't get past here (m along the course). */
  barrier: number;
  /** Rode over the cliff: for the server to be told. */
  fell: boolean;
}

export interface RaceState {
  coop: CoopRide | null;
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
  mountAction: '' | 'off' | 'on' | 'with' | 'take' | 'rope' | 'let go';
  /** Name of the rider you'd ride with, or whose horse you'd take. */
  mountName: string;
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
  /** How fast the rider is turning it (rad/s, + = right). */
  turning: number;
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
  /** Timing of the last jump at a fence, and when it took off. */
  jumpTiming: JumpTiming | null;
  lastJumpTime: number;
  /** In the air after a jump at a fence: how it will land, if nothing is hit first. */
  landing: 'smooth' | 'rough' | null;
  /** Seconds of extra speed left after a perfect jump. */
  boost: number;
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
  /** What was done to you then (KICKED...). */
  kickedHow: string;
  /** When you last used your weapon, and what's been set going at this horse or an animal and hasn't landed yet. */
  lastAttackTime: number;
  blows: Blow[];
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
  /** Knocked off by another rider: you get up beside your horse, not back at the checkpoint. */
  pulledOff: boolean;
  lastThrownTime: number;
  /** Seconds left of a spook (the horse shies), which way it veers, and when it last spooked. */
  spook: number;
  spookDir: number;
  spookRate: number;
  lastSpookTime: number;
  lastBiteTime: number;
  /** 0..HEALTH_MAX: none left, and the rider's off. */
  health: number;
  lastWoundTime: number;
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

/** Room between horses lined up at the start: this if there's space, and never less than LINE_MIN (m). */
const LINE_GAP = 1.7;
const LINE_MIN = 1.2;
const ROW_GAP = 4;

/**
 * Where racer `index` of `count` stands at the start: side by side across the start line. If they
 * don't all fit between the rails, the rest line up in rows behind.
 */
export function startSpot(course: Course, index: number, count: number): { x: number; z: number } {
  const width = 2 * (course.halfWidth - HORSE_HALF_WIDTH - 0.2);
  const perRow = Math.floor(width / LINE_MIN) + 1;
  const row = Math.floor(index / perRow);
  const inRow = Math.min(perRow, count - row * perRow);
  const gap = inRow > 1 ? Math.min(LINE_GAP, width / (inRow - 1)) : 0;
  return { x: ((index % perRow) - (inRow - 1) / 2) * gap, z: -row * ROW_GAP };
}

export function createRace(course: Course, start = startSpot(course, 0, 1)): RaceState {
  const ground = groundY(course, start.x, start.z);
  return {
    coop: null,
    course,
    mode: 'ride',
    horseX: start.x,
    horseY: ground,
    horseZ: start.z,
    horseHeading: 0,
    carrier: -1,
    loaded: false,
    mountAction: '',
    mountName: '',
    time: 0,
    x: start.x,
    y: ground,
    z: start.z,
    vy: 0,
    ground,
    slope: 0,
    heading: 0,
    turning: 0,
    speed: 0,
    stamina: STAMINA_MAX,
    blown: false,
    pace: GAITS.length - 1, // stands till GO, then it's off at a gallop
    gait: 'halt',
    grounded: true,
    scraping: false,
    inWater: false,
    inDitch: false,
    jumpBuffer: 0,
    jumpTiming: null,
    lastJumpTime: -Infinity,
    landing: null,
    boost: 0,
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
    kickedHow: '',
    lastAttackTime: -Infinity,
    blows: [],
    lastPropHit: -Infinity,
    propCap: Infinity,
    checkpoint: 0,
    patch: null,
    nearCliff: false,
    thrown: 0,
    thrownCause: '',
    lastThrownTime: -Infinity,
    pulledOff: false,
    spook: 0,
    spookDir: 1,
    spookRate: 1,
    lastSpookTime: -Infinity,
    lastBiteTime: -Infinity,
    health: HEALTH_MAX,
    lastWoundTime: -Infinity,
    lastRearTime: -Infinity,
    rearCause: '',
    alert: '',
    alertTime: -Infinity,
    animals: course.animals.map((a, id) => ({
      type: a.type,
      id,
      x: a.x,
      z: a.z,
      heading: a.heading,
      speed: 0,
      homeX: a.x,
      homeZ: a.z,
      mode: 'idle',
      timer: 0,
      target: -1,
      cooldown: 0,
      group: a.group,
      alarm: 0,
      nerve: 0.75 + ((id * 0.618) % 1) * 0.5,
      goalX: a.x,
      goalZ: a.z,
      alt: 0,
      water: a.water,
      sign: a.sign,
      remote: a.remote,
      hidden: a.remote,
      size: a.size,
    })),
    others: [],
    prevDoubleZ: 0,
    rng: createRng(course.seed ^ 0x9e3779b9),
    world: null,
    finished: false,
    finishTime: null,
  };
}

/** Went by the finish outside its posts: has to go back and through it. */
export function pastFinish(s: RaceState): boolean {
  return !s.finished && s.z >= s.course.length;
}

/** Facing more than ~100° away from the route direction: going the wrong way. */
export function isWrongWay(s: RaceState): boolean {
  if (pastFinish(s) || s.coop) return false; // going back is right; and there's no wrong way in a fight
  return Math.cos(wrapAngle(s.heading - routeHeading(s.course, s.z))) < -0.17;
}

/** From the end of the finish line to the inside of its post (m). */
const POST_ROOM = 0.3;
/** Past the finish the field stops here (m). */
const OVERRUN = 70;

/** Checkpoints passed, and the finish line. */
export function passMarkers(s: RaceState, prevZ: number): void {
  if (s.coop) {
    // The server says when it's over, once everyone's across.
    s.z = Math.min(s.z, s.coop.barrier, s.course.length + OVERRUN);
    // The fence each side of the gate.
    if (prevZ <= BARRIER && s.z > BARRIER && Math.abs(s.x) > GATE_HALF) s.z = prevZ;
    return;
  }
  for (const cz of s.course.checkpoints) if (prevZ < cz && s.z >= cz && cz > s.checkpoint) s.checkpoint = cz;
  const end = s.course.length;
  if (prevZ < end && s.z >= end && Math.abs(s.x - centerX(s.course, end)) <= FINISH_HALF_WIDTH + POST_ROOM) {
    s.finished = true;
    s.finishTime = s.time;
    for (const a of s.animals) a.speed = 0; // the race stops here
  }
  s.z = Math.min(s.z, end + OVERRUN);
}

/** The horse rests while you're off it. */
export function restHorse(s: RaceState, dt: number): void {
  s.turning = 0;
  s.stamina = Math.min(STAMINA_MAX, s.stamina + STAMINA_RATE.halt * dt);
  if (s.blown && s.stamina >= BLOWN_RECOVER) s.blown = false;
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
  /** Where their horse is, and whether it's waiting with nobody on it. */
  horseX: number;
  horseZ: number;
  waits: boolean;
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
