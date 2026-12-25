// Animals that charge. Come too close and one warns you (a bear rears up, a bull paws the ground), then
// goes for you: if it reaches you, you're thrown. They're solid and can't be kicked away: go round.
import { centerX, type Course } from '../../course';
import { range, type Rng } from '../../rng';
import { OBSTACLES } from '../obstacles';
import { distTo, distToBody, headingTo, move, roam, settle, speedToward, spotsBesideLane, turnToward, type Roaming } from './behaviour';
import type { AnimalDef, SpawnSpot } from './types';

const CHARGE_TIME = 3;
const REST_TIME = 15;

interface ChargerOptions {
  id: string;
  radius: number;
  /** Goes for a horse this close (m), after warning it for `warn` seconds in the mode `warning`. */
  sense: number;
  warning: string;
  warn: number;
  speed: number;
  /** How sharply it can turn as it charges (rad/s). */
  turn: number;
  roaming: Roaming;
  hunts?: boolean;
  spawn(course: Course, rng: Rng, perKm: number): SpawnSpot[];
}

function charger(o: ChargerOptions): AnimalDef {
  const cause = o.id.toUpperCase();
  return {
    id: o.id,
    radius: o.radius,
    solid: true,
    hunts: o.hunts,
    tough: true,
    ahead: `${cause} AHEAD`,
    spawn: o.spawn,
    update(a, w, dt) {
      a.cooldown = Math.max(0, a.cooldown - dt);
      const me = w.horses[0];
      if (a.mode === o.warning) {
        speedToward(a, 0, 6, dt);
        turnToward(a, headingTo(a, me.x, me.z), 4, dt);
        a.timer -= dt;
        if (a.timer <= 0) {
          a.mode = 'charge';
          a.timer = CHARGE_TIME;
        }
      } else if (a.mode === 'charge') {
        turnToward(a, headingTo(a, me.x, me.z), o.turn, dt); // heavy: can't turn sharply
        speedToward(a, o.speed, 9, dt);
        move(a, w, dt);
        if (!me.down && distToBody(a, me) < o.radius + 0.5) {
          w.throwOff(cause);
          a.timer = 0;
        }
        a.timer -= dt;
        if (a.timer <= 0) {
          settle(a, 'look', 3);
          a.cooldown = REST_TIME;
        }
      } else if (a.cooldown <= 0 && !me.down && distTo(a, me) < o.sense) {
        a.mode = o.warning;
        a.timer = o.warn;
        a.target = 0;
        w.alert(`${cause}!`);
        w.spook(a);
      } else roam(a, w, o.roaming, dt);
    },
  };
}

/** Forages near the lane, often by a route choice's direct fence. */
export const bear = charger({
  id: 'bear',
  radius: 0.8,
  sense: 15,
  warning: 'rear',
  warn: 0.8,
  speed: 14,
  turn: 2.2,
  roaming: { walk: 1, spread: 5, gap: 2 },
  hunts: true,
  spawn(course, rng, perKm) {
    const out: SpawnSpot[] = [];
    // Half of them guard a direct fence at a route choice: the quick way past a bear, or the long way round.
    let group = 0;
    for (const o of course.obstacles) {
      if (o.option !== 'direct' || rng() > perKm * 0.5) continue;
      const side = rng() < 0.5 ? -1 : 1;
      const z = o.z - (OBSTACLES[o.type].runUp ?? 0) - range(rng, 12, 22);
      out.push({ x: centerX(course, z) + side * range(rng, 6, 9), z, heading: Math.atan2(-side, 0), group: 500 + group++ });
    }
    return [...out, ...spotsBesideLane(course, rng, perKm * 0.5, [1, 1], 8, 20)];
  },
});

/** Grazes out in the field. Gives you longer to get clear than a bear does, and turns wider. */
export const bull = charger({
  id: 'bull',
  radius: 0.8,
  sense: 13,
  warning: 'paw',
  warn: 1.2,
  speed: 12.5,
  turn: 1.5,
  roaming: { walk: 0.8, spread: 8, gap: 3 },
  spawn: (course, rng, perKm) => spotsBesideLane(course, rng, perKm, [1, 1], 11, 24),
});
