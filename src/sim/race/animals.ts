// How animals and the horse affect each other: bites, spooks, rearing, and being thrown off.
import { ANIMALS, type AnimalWorld } from '../content/animals';
import { lie } from '../content/animals/behaviour';
import { centerX, groundHit, groundY, routeHeading } from '../course';
import { range } from '../rng';
import { HEALTH_MAX, MODE_DOUBLE, MODE_THROWN, type RaceState, STUMBLE_TIME } from './state';

// Animals
/** After you're back on, animals within this distance (m, along the course) leave you alone for CALM_TIME s. */
const CALM_RANGE = 350;
const CALM_TIME = 10;
const CALM_PACE = 7; // m/s
const THROWN_TIME = 2.5; // s on the ground after being thrown, then back at the last checkpoint
export const SPOOK_TIME = 1.1; // s the horse won't slow below a canter or jump
export const SPOOK_VEER = 0.5; // s of that it veers away
const SPOOK_COOLDOWN = 7;
const BITE_SLOW = 0.6; // speed kept when bitten
const HEAL_AFTER = 4; // s without a wound before you start to heal
const HEAL_RATE = 12; // health back a second
/** Animals this close to a horse, along the course, are alive (and drawn). */
export const ANIMAL_RANGE = 170; // m
const REAR_TIME = 1; // s the horse stands rearing

/** Back on, standing at the last checkpoint, facing along the course. */
export function remount(s: RaceState): void {
  const course = s.course;
  s.thrown = 0;
  s.mode = 'ride';
  s.carrier = -1;
  s.z = s.checkpoint;
  s.x = centerX(course, s.z);
  s.heading = routeHeading(course, s.z);
  s.turning = 0;
  s.y = s.ground = groundY(course, s.x, s.z);
  s.feature = groundHit.index;
  s.vy = 0;
  s.grounded = true;
  s.speed = 0;
  s.pace = 0;
  s.stumble = 0;
  s.pulledOff = false;
  s.refusal = 0;
  s.spook = 0;
  s.circle = null;
  s.shoveX = s.shoveZ = 0;
  // The animals nearby settle back at their spots for a while, so you get a fair go at them again
  // instead of being caught over and over at the checkpoint.
  for (const a of s.animals) {
    const def = ANIMALS[a.type];
    if (Math.abs(a.homeZ - s.z) > CALM_RANGE || (a.mode === 'dead' && (a.killed || def.staysDown))) continue;
    if (def.calm) def.calm(a);
    else {
      a.x = a.homeX;
      a.z = a.homeZ;
      a.speed = 0;
      a.mode = 'idle';
      a.timer = a.alarm = a.alt = 0;
      a.target = -1;
    }
    // Long enough to get past it from the checkpoint, even at a trot-canter.
    a.cooldown = Math.max(a.cooldown, CALM_TIME + Math.max(0, a.homeZ - s.z) / CALM_PACE);
  }
}

/** Hurt by this much: true if that was the last of your health, so the rider comes off. */
export function wound(s: RaceState, damage: number): boolean {
  s.health = Math.max(0, s.health - damage);
  s.lastWoundTime = s.time;
  return s.health === 0;
}

/** Health comes back once you've been left alone for a while. */
export function heal(s: RaceState, dt: number): void {
  if (s.thrown <= 0 && s.time - s.lastWoundTime >= HEAL_AFTER) s.health = Math.min(HEALTH_MAX, s.health + HEAL_RATE * dt);
}

/** Thrown off: the rider falls, and starts again from the last checkpoint. */
export function throwOff(s: RaceState, cause: string): void {
  if (s.thrown > 0 || s.finished || s.coop) return; // Ride Together: the server says who's off
  s.thrown = THROWN_TIME;
  s.health = 0;
  s.thrownCause = cause;
  s.lastThrownTime = s.time;
  s.speed = 0;
  s.pace = 0;
  s.circle = null;
  s.refusal = 0;
  s.spook = 0;
  s.jumpBuffer = 0;
  s.landing = null;
  s.boost = 0;
  s.shoveX = s.shoveZ = 0;
}

/** The animals' view of the race and what they can do to this horse (made once per race). */
export function animalWorld(s: RaceState): AnimalWorld {
  if (s.world) return s.world;
  const w: AnimalWorld = {
    course: s.course,
    horses: [],
    animals: s.animals,
    rng: s.rng,
    time: 0,
    inWater: false,
    hunts: (a) => !!ANIMALS[a.type].hunts,
    bite(_a, damage) {
      if (s.thrown > 0 || s.finished) return;
      if (s.mode === 'foot') {
        throwOff(s, 'BITTEN'); // no horse to carry you away: back to the checkpoint
        return;
      }
      s.lastBiteTime = s.time;
      s.speed *= BITE_SLOW;
      s.stumble = STUMBLE_TIME;
      if (wound(s, damage)) throwOff(s, 'BITTEN');
    },
    throwOff: (cause) => throwOff(s, cause),
    spook(a) {
      if (s.mode !== 'ride' || s.thrown > 0 || s.finished || s.time - s.lastSpookTime < SPOOK_COOLDOWN) return;
      s.lastSpookTime = s.time;
      s.spook = SPOOK_TIME;
      // Veer away from the animal (which side is it on?), a random amount.
      const side = (a.x - s.x) * Math.cos(s.heading) - (a.z - s.z) * Math.sin(s.heading);
      s.spookDir = side > 0 ? -1 : 1;
      s.spookRate = range(s.rng, 0.6, 1.1);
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
export function stepAnimals(s: RaceState, dt: number): void {
  if (s.animals.length === 0) return;
  const w = animalWorld(s);
  w.time = s.time;
  w.inWater = s.inWater;
  const horses = w.horses;
  horses.length = 0;
  // Riding double, the other player's game has the animals go for that horse.
  horses.push({ id: 0, x: s.x, z: s.z, heading: s.heading, speed: s.speed, air: s.y - s.ground, down: s.thrown > 0 || s.finished || s.mode === 'double' });
  for (const o of s.others) if (o.mode !== MODE_DOUBLE) horses.push({ id: o.id + 1, x: o.x, z: o.z, heading: o.heading, speed: o.speed, air: 0, down: o.mode === MODE_THROWN });
  for (const a of s.animals) {
    if (a.remote) continue;
    // Far from every horse nothing happens: skip it.
    if (!horses.some((h) => Math.abs(h.z - a.z) < ANIMAL_RANGE)) continue;
    const def = ANIMALS[a.type];
    if (a.mode === 'dead') lie(a, def, w, dt);
    else def.update(a, w, dt);
  }
}
