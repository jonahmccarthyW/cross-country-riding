// Pack hunters (wolves, coyotes). They roam and rest like any animal until a horse comes near. Then the
// pack stalks: spreads out and runs alongside, before going in one after another to bite. A gallop
// outruns them; the horse kicks any that get close, but only so often.
import { range } from '../../rng';
import { distTo, distToBody, headingTo, nearestHorse, roam, separate, settle, spotsBesideLane, travel } from './behaviour';
import type { Animal, AnimalDef, AnimalWorld } from './types';

export interface HunterOptions {
  id: string;
  radius: number;
  /** Starts the hunt when a horse comes this close (m). */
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
  /** Distance from the lane's middle where packs live (m). */
  near: number;
  far: number;
}

const BITE_REACH = 0.9; // m from the horse's body circles, beyond the hunter's own radius
const BITE_COOLDOWN = 4;
const PACK_WAIT = 3.2;
const SPOOK_AT = 12;
const REST_TIME = 18; // s before it'll hunt again
/** Stalking: this far out to the side of the horse (m), for about this long (s) before the first goes in. */
const FLANK = 9;
const STALK_TIME = 1.8;
const QUIET = { walk: 1.2, spread: 8, gap: 1.6 };

export function hunter(o: HunterOptions): AnimalDef {
  const startHunt = (a: Animal, w: AnimalWorld, target: number) => {
    let place = 0;
    for (const m of w.animals) {
      if (m.group !== a.group || m.type !== a.type || HUNTING.has(m.mode) || m.cooldown > 0) continue;
      m.mode = 'stalk';
      m.timer = STALK_TIME + place++ * 0.9 * m.nerve; // they go in one after another
      m.target = target;
    }
    if (target === 0) w.alert(o.alert);
  };
  const rest = (a: Animal) => {
    a.target = -1;
    a.cooldown = REST_TIME;
    settle(a, 'look', 2);
  };
  return {
    id: o.id,
    radius: o.radius,
    solid: false,
    hunts: true,
    spawn: (course, rng, perKm) => spotsBesideLane(course, rng, perKm, o.pack, o.near, o.far),
    update(a, w, dt) {
      a.cooldown = Math.max(0, a.cooldown - dt);
      const run = { speed: o.speed, turn: 4, accel: 9 };
      if (a.mode === 'stalk' || a.mode === 'chase') {
        const h = w.horses.find((o) => o.id === a.target);
        if (!h || h.down) return rest(a);
        a.timer -= dt;
        const far = distTo(a, h);
        const lead = Math.min(0.6, far / 20);
        let tx = h.x + Math.sin(h.heading) * h.speed * lead;
        let tz = h.z + Math.cos(h.heading) * h.speed * lead;
        if (a.mode === 'stalk') {
          // Out to the side it's on, some ahead of the others.
          const side = (a.x - h.x) * Math.cos(h.heading) - (a.z - h.z) * Math.sin(h.heading) > 0 ? 1 : -1;
          const ahead = ((a.id % 3) - 1) * 4;
          tx += Math.cos(h.heading) * side * FLANK + Math.sin(h.heading) * ahead;
          tz += -Math.sin(h.heading) * side * FLANK + Math.cos(h.heading) * ahead;
          // Low and slow while it's still far off; keeping pace once it's alongside.
          run.speed = Math.min(o.speed, Math.max(3.5, h.speed + (far - FLANK) * 0.3));
          if (a.timer <= 0) {
            a.mode = 'chase';
            a.timer = o.giveUp;
          }
        }
        travel(a, w, headingTo(a, tx, tz), run, dt);
        separate(a, w, 1.6);
        if (a.target === 0 && a.mode === 'chase') {
          const d = distToBody(a, h);
          if (d < SPOOK_AT) w.spook(a);
          if (d < o.radius + 0.5 + BITE_REACH && a.cooldown <= 0 && h.air < 0.6) {
            // The rest of the pack hangs back a moment: time to gallop clear, or for the horse to kick.
            for (const m of w.animals) if (m.group === a.group) m.cooldown = Math.max(m.cooldown, PACK_WAIT);
            a.cooldown = BITE_COOLDOWN;
            w.bite(a, o.throws);
          }
        }
        if ((a.mode === 'chase' && a.timer <= 0) || far > 70) rest(a);
        return;
      }
      if (a.mode === 'flee') {
        travel(a, w, headingTo(w.horses[0], a.x, a.z), { ...run, speed: o.speed + 1 }, dt);
        a.timer -= dt;
        if (a.timer <= 0) rest(a);
        return;
      }
      const t = a.cooldown > 0 ? -1 : nearestHorse(a, w, o.sense);
      if (t >= 0) return startHunt(a, w, w.horses[t].id);
      roam(a, w, QUIET, dt);
    },
    comesRound(a, w) {
      a.mode = 'flee';
      a.timer = range(w.rng, 2.5, 4);
      a.target = -1;
    },
  };
}

const HUNTING = new Set(['stalk', 'chase', 'flee']);
