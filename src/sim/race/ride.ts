// One fixed step of the race, riding your own horse (on foot and riding double are in foot.ts).
import { OBSTACLES } from '../content/obstacles';
import { type PatchDef, PATCHES } from '../content/patches';
import { alongFence, centerX, type Course, groundHit, groundY, nearPatch, terrainY } from '../course';
import { heal, remount, SPOOK_TIME, SPOOK_VEER, stepAnimals, throwOff } from './animals';
import { collideAnimals, collideProps, takeBlows } from './collisions';
import { between, CANTER, CHEST, CIRCLE_SPEED, fenceAhead, fenceContact, hit, judgeJump, missedFence, refuse, REFUSE_SPEED, solidPart, steerCircle } from './fences';
import { getUp, stepDouble, stepFoot } from './foot';
import { ease, wrapAngle } from '../math';
import { BLOWN_RECOVER, CLIFF_WARN, DROP_OFF, GAITS, GRAVITY, HEALTH_MAX, HORSE_HALF_WIDTH, passMarkers, type RaceInput, type RaceState, SHOVE_DECAY, SPEED, STAMINA_MAX, STAMINA_RATE, STEP } from './state';

/** Fastest pace a blown or stumbling horse can go. */
const TIRED_PACE = GAITS.indexOf('trot');
const ACCEL = 6;
// Off the start line: at a gallop in half a second
const START_TIME = 1;
const START_ACCEL = 32;
const DECEL = 10;
const TURN_RATE = 1.4; // rad/s at canter and gallop; no limit, the horse can turn right round
const SLOW_TURN_BONUS = 1; // up to +100% turn rate, so slow paces turn tighter...
const STANDING_TURN = 0.55; // ...but this much less standing still
const JUMP_VY = 5.5;
const JUMP_BUFFER = 0.12; // s a jump tap is remembered while airborne
/** A jump asked for this close in front of a fence (m) counts as jumping that fence. */
const TAKEOFF_REACH = 4;
/** Slower than this (m/s) at a fence the horse stops and circles back without a penalty: it was never really trying. */
const NUDGE_SPEED = 2.5;
const RAIL_SPEED = 6;
/** Ride Together: how far back from the cliff edge a rider who goes over it lies (m). */
const CLIFF_CATCH = 4;
// A perfectly timed jump lands running: quicker for a moment, and a little breath back. A badly timed one lands in a heap.
const BOOST_TIME = 2; // s
const BOOST_SPEED = 1.12;
const BOOST_STAMINA = 5;
const ROUGH_STUMBLE = 0.35; // s
// Ice: weaker turning, slow to speed up or slow down
const ICE_TURN = 0.45;
const ICE_GRIP = 0.3;
// Riding double: the horse carrying a passenger is a little slower and tires faster.
const LOADED_SPEED = 0.9;
const LOADED_DRAIN = 1.35;
// Ground following
const STEP_UP = 0.35; // a sudden rise bigger than this is a step you must jump
// Hills: uphill slows the horse and costs stamina
const SLOPE_SPEED = 1.5; // target speed × (1 − SLOPE_SPEED × slope)
const SLOPE_DRAIN = 20; // extra stamina/s per unit of uphill slope, galloping only (you can canter all day)
// Hit parts per obstacle (bitmask), so a pond can be hit going in and coming out.
const PART_FENCE = 1;
const PART_GROUND = 2;

/** The ice or mud patch at (x, z), or null. */
function patchAt(course: Course, x: number, z: number): PatchDef | null {
  const p = nearPatch(course, x, z);
  return p ? (PATCHES[p.type] ?? null) : null;
}

export function step(s: RaceState, input: RaceInput, dt = STEP): void {
  if (s.finished) return;
  s.time += dt;
  const course = s.course;
  takeBlows(s);
  if (!s.coop) heal(s, dt); // the server keeps their health

  // Thrown off: on the ground for a moment (the clock keeps running), then back at the last checkpoint.
  if (s.thrown > 0) {
    input.faster = input.slower = input.jump = false;
    s.speed = 0;
    if (s.coop) {
      // Off until a friend gets them up, and then on again right there.
      if (!s.coop.down) {
        s.thrown = s.pace = 0;
        s.y = s.ground;
        s.vy = 0;
        s.grounded = true;
        s.circle = null;
      }
      stepAnimals(s, dt);
      return;
    }
    s.thrown -= dt;
    if (s.thrown <= 0) {
      s.health = HEALTH_MAX;
      if (s.pulledOff) getUp(s);
      else remount(s);
    }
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
  if (s.coop?.pulling) paceNow = Math.min(paceNow, TIRED_PACE);
  if (s.coop?.held) {
    paceNow = s.speed = 0;
    input.jump = false;
  }
  const gait = GAITS[paceNow];
  s.gait = gait;
  if (s.stumble > 0) s.stumble = Math.max(0, s.stumble - dt);
  if (s.refusal > 0) s.refusal = Math.max(0, s.refusal - dt);
  if (s.boost > 0) s.boost = Math.max(0, s.boost - dt);

  // Stamina (uphill costs extra)
  const rate = STAMINA_RATE[gait];
  s.stamina += (rate < 0 ? rate * (s.loaded ? LOADED_DRAIN : 1) : rate) * dt;
  if (gait === 'gallop' && s.grounded && s.slope > 0) s.stamina -= SLOPE_DRAIN * s.slope * (s.speed / SPEED.gallop) * dt;
  if (s.stamina <= 0) {
    s.stamina = 0;
    s.blown = true;
  }
  if (s.stamina > STAMINA_MAX) s.stamina = STAMINA_MAX;
  if (s.blown && s.stamina >= BLOWN_RECOVER) s.blown = false;

  // Speed toward gait target (slower uphill, quicker downhill)
  let target: number = SPEED[gait] * (s.loaded ? LOADED_SPEED : 1) * (s.boost > 0 ? BOOST_SPEED : 1);
  if (s.circle) target = Math.min(target, CIRCLE_SPEED);
  target = Math.min(target, s.propCap, s.patch?.maxSpeed ?? Infinity);
  if (s.grounded) target *= Math.min(1.2, Math.max(0.65, 1 - SLOPE_SPEED * s.slope));
  const grip = ice ? ICE_GRIP : 1;
  if (s.speed < target) s.speed = Math.min(target, s.speed + (s.time < START_TIME ? START_ACCEL : ACCEL) * grip * dt);
  else s.speed = Math.max(target, s.speed - DECEL * grip * dt);

  // Steering: tighter at slow paces
  const prevHeading = s.heading;
  const turn = TURN_RATE * (1 + SLOW_TURN_BONUS * Math.max(0, 1 - s.speed / SPEED.canter)) * (ice ? ICE_TURN : 1);
  const steer = Math.max(-1, Math.min(1, input.steer + (input.right ? 1 : 0) - (input.left ? 1 : 0)));
  if (s.circle) {
    steerCircle(s, s.circle, Math.abs(steer) > 0.2, dt);
    s.turning = 0;
  } else {
    // Standing, it steps round: slower, and the turn builds up. The faster it goes, the quicker it answers.
    const standing = Math.max(0, 1 - s.speed / SPEED.trot);
    s.turning += (turn * (1 - STANDING_TURN * standing) * steer - s.turning) * ease(4 + 5 * s.speed, dt);
    s.heading -= s.turning * dt;
  }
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
        s.vy = JUMP_VY;
        s.grounded = false;
        s.jumpBuffer = 0;
        judgeJump(s);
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
      if (contact.chest && alongFence(o, prevX, prevZ) + Math.cos(prevHeading - o.turn) * CHEST < o.z && Math.cos(s.heading - o.turn) > 0 && !s.circle) {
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
    if (s.coop) {
      // Caught on the brink, where a friend can reach.
      s.x -= course.cliffSide * CLIFF_CATCH;
      s.speed = s.shoveX = s.shoveZ = 0;
      s.coop.fell = true;
      return;
    }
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
      if (s.landing === 'rough') s.stumble = Math.max(s.stumble, ROUGH_STUMBLE);
      else if (s.landing === 'smooth') {
        s.boost = BOOST_TIME;
        s.stamina = Math.min(STAMINA_MAX, s.stamina + BOOST_STAMINA);
      }
      s.landing = null;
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
    const def = OBSTACLES[o.type];
    if (xc) missedFence(s, i, prevX, prevZ);

    const z = alongFence(o, s.x, s.z);
    if (z < o.z - 1 || z > o.z + o.depth || !between(o, s.x, s.z)) continue;

    const solid = solidPart(o);
    if (solid && z >= solid.z0 && z <= solid.z1 && s.y < solid.top) hit(s, i, PART_FENCE);

    const inside = def.inside;
    if (inside && s.grounded && z >= o.z + inside.from) {
      if (inside.water) s.inWater = true;
      if (inside.ditch) {
        s.inDitch = true;
        hit(s, i, PART_GROUND);
      }
      s.speed = Math.min(s.speed, inside.maxSpeed);
    }
  }

  stepAnimals(s, dt);
  passMarkers(s, prevZ);
}
