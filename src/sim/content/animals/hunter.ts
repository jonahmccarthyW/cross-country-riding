// Pack hunters (wolves, coyotes): they lie beside the lane, chase a horse that comes near, and bite
// if they catch it. A gallop outruns them; a kick sends one running.
import { distTo, distToBody, headingTo, move, nearestHorse, separate, speedToward, spotsBesideLane, turnToward } from './behaviour';
import type { Animal, AnimalDef, AnimalWorld } from './types';

export interface HunterOptions {
  id: string;
  radius: number;
  /** Starts the chase when a horse comes this close (m). */
  sense: number;
  /** Top speed (m/s): canter is 11, gallop 16. */
  speed: number;
  /** Gives up after chasing this long (s). */
  giveUp: number;
  /** Two quick bites throw the rider. */
  throws: boolean;
  /** HUD warning when they come for you. */
  alert: string;
  pack: [number, number];
  /** Distance from the lane's middle where packs lie (m). */
  near: number;
  far: number;
}

const BITE_REACH = 0.9; // m from the horse's body circles, beyond the hunter's own radius
const BITE_COOLDOWN = 1.5;
const SPOOK_AT = 12;
const REST_TIME = 18; // s before it'll chase again

export function hunter(o: HunterOptions): AnimalDef {
  const startChase = (a: Animal, w: AnimalWorld, target: number) => {
    for (const m of w.animals) {
      if (m.group !== a.group || m.type !== a.type || m.mode !== 'idle' || m.cooldown > 0) continue;
      m.mode = 'chase';
      m.timer = o.giveUp;
      m.target = target;
    }
    if (target === 0) w.alert(o.alert);
  };
  const rest = (a: Animal) => {
    a.mode = 'rest';
    a.target = -1;
    a.cooldown = REST_TIME;
  };
  return {
    id: o.id,
    radius: o.radius,
    solid: false,
    spawn: (course, rng, perKm) => spotsBesideLane(course, rng, perKm, o.pack, o.near, o.far),
    update(a, w, dt) {
      a.cooldown = Math.max(0, a.cooldown - dt);
      if (a.mode === 'idle') {
        speedToward(a, 0, 8, dt);
        const t = a.cooldown > 0 ? -1 : nearestHorse(a, w, o.sense);
        if (t >= 0) startChase(a, w, t);
      } else if (a.mode === 'chase') {
        const h = w.horses[a.target];
        if (!h || h.down) return rest(a);
        // Head for where the horse is going to be.
        const lead = Math.min(0.5, distTo(a, h) / 20);
        const tx = h.x + Math.sin(h.heading) * h.speed * lead;
        const tz = h.z + Math.cos(h.heading) * h.speed * lead;
        turnToward(a, headingTo(a, tx, tz), 5, dt);
        speedToward(a, o.speed, 10, dt);
        move(a, w, dt);
        separate(a, w, 1.1);
        const d = distToBody(a, h);
        if (a.target === 0) {
          if (d < SPOOK_AT) w.spook(a);
          if (d < o.radius + 0.5 + BITE_REACH && a.cooldown <= 0) {
            a.cooldown = BITE_COOLDOWN;
            w.bite(a, o.throws);
          }
        }
        a.timer -= dt;
        if (a.timer <= 0 || d > 80) rest(a);
      } else if (a.mode === 'flee') {
        const h = w.horses[0];
        turnToward(a, headingTo(h, a.x, a.z), 6, dt);
        speedToward(a, o.speed + 1, 12, dt);
        move(a, w, dt);
        a.timer -= dt;
        if (a.timer <= 0) rest(a);
      } else {
        // rest: trot home, then lie down again
        turnToward(a, headingTo(a, a.homeX, a.homeZ), 3, dt);
        speedToward(a, distTo(a, { x: a.homeX, z: a.homeZ }) > 1 ? 3 : 0, 6, dt);
        move(a, w, dt);
        if (distTo(a, { x: a.homeX, z: a.homeZ }) < 1.2) a.mode = 'idle';
        const t = a.cooldown > 0 ? -1 : nearestHorse(a, w, o.sense);
        if (t >= 0) startChase(a, w, t);
      }
    },
    kicked(a) {
      a.mode = 'flee';
      a.timer = 3;
      a.target = -1;
    },
  };
}
