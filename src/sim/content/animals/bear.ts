// Bears stand near the lane (often by a route choice's direct fence). Come within 15 m and one rears
// up, then charges: if it reaches you, you're thrown. It's solid and can't be kicked away: go round.
import { OBSTACLES } from '../obstacles';
import { centerX } from '../../course';
import { range } from '../../rng';
import { distTo, distToBody, headingTo, move, speedToward, spotsBesideLane, turnToward } from './behaviour';
import type { AnimalDef, SpawnSpot } from './types';

const SENSE = 15;
const REAR_TIME = 0.8;
const CHARGE_SPEED = 14;
const CHARGE_TIME = 3;
const REST_TIME = 15;

export const bear: AnimalDef = {
  id: 'bear',
  radius: 0.8,
  solid: true,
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
  update(a, w, dt) {
    a.cooldown = Math.max(0, a.cooldown - dt);
    const me = w.horses[0];
    if (a.mode === 'idle') {
      speedToward(a, 0, 6, dt);
      if (a.cooldown <= 0 && !me.down && distTo(a, me) < SENSE) {
        a.mode = 'rear';
        a.timer = REAR_TIME;
        a.target = 0;
        turnToward(a, headingTo(a, me.x, me.z), 10, dt);
        w.alert('BEAR!');
        w.spook(a);
      }
    } else if (a.mode === 'rear') {
      turnToward(a, headingTo(a, me.x, me.z), 4, dt);
      a.timer -= dt;
      if (a.timer <= 0) {
        a.mode = 'charge';
        a.timer = CHARGE_TIME;
      }
    } else if (a.mode === 'charge') {
      turnToward(a, headingTo(a, me.x, me.z), 2.2, dt); // heavy: can't turn sharply
      speedToward(a, CHARGE_SPEED, 9, dt);
      move(a, w, dt);
      if (!me.down && distToBody(a, me) < bear.radius + 0.5) {
        w.throwOff('BEAR');
        a.timer = 0;
      }
      a.timer -= dt;
      if (a.timer <= 0) {
        a.mode = 'rest';
        a.cooldown = REST_TIME;
      }
    } else {
      // rest: amble home
      turnToward(a, headingTo(a, a.homeX, a.homeZ), 2, dt);
      speedToward(a, distTo(a, { x: a.homeX, z: a.homeZ }) > 1 ? 2 : 0, 4, dt);
      move(a, w, dt);
      if (distTo(a, { x: a.homeX, z: a.homeZ }) < 1.2) a.mode = 'idle';
    }
  },
};
