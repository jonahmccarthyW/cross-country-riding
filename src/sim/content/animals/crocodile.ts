// Crocodiles lie hidden in ponds, water jumps and rivers. Splash through within reach and one lunges
// after a moment: if it gets you, you're thrown. Get through the water quickly, or away from it.
import { OBSTACLES } from '../obstacles';
import { range } from '../../rng';
import { distToBody, headingTo, speedToward, turnToward } from './behaviour';
import type { AnimalDef, SpawnSpot } from './types';

const REACH = 5; // m: it goes for a horse in the water this close
const WINDUP = 0.6;
const LUNGE_SPEED = 9;
const LUNGE_TIME = 0.4;
const COOLDOWN = 6;

export const crocodile: AnimalDef = {
  id: 'crocodile',
  radius: 0.5,
  solid: false,
  spawn(course, rng, perKm) {
    // perKm here: crocodiles per stretch of water (fractions are a chance).
    const out: SpawnSpot[] = [];
    let group = 0;
    for (const o of course.obstacles) {
      const inside = OBSTACLES[o.type].inside;
      if (!inside?.water) continue;
      const wide = o.width > course.halfWidth; // a river: room for more
      let n = Math.floor(perKm * (wide ? 3 : 1));
      if (rng() < perKm * (wide ? 3 : 1) - n) n++;
      const half = Math.min(o.width / 2, course.halfWidth) - 1;
      for (let k = 0; k < n; k++) {
        out.push({ x: o.cx + range(rng, -half, half), z: o.z + inside.from + range(rng, 1, o.depth - inside.from - 1), heading: range(rng, -Math.PI, Math.PI), group: group++ });
      }
    }
    return out;
  },
  update(a, w, dt) {
    a.cooldown = Math.max(0, a.cooldown - dt);
    const me = w.horses[0];
    const d = distToBody(a, me);
    if (a.mode === 'idle') {
      if (a.cooldown <= 0 && w.inWater && !me.down && d < REACH) {
        a.mode = 'windup';
        a.timer = WINDUP;
        w.alert('CROC!');
      }
    } else if (a.mode === 'windup') {
      turnToward(a, headingTo(a, me.x, me.z), 6, dt);
      a.timer -= dt;
      if (!w.inWater || me.down) a.mode = 'idle';
      else if (a.timer <= 0) {
        a.mode = 'lunge';
        a.timer = LUNGE_TIME;
      }
    } else if (a.mode === 'lunge') {
      turnToward(a, headingTo(a, me.x, me.z), 4, dt);
      speedToward(a, LUNGE_SPEED, 60, dt);
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      if (!me.down && d < crocodile.radius + 0.6) {
        w.throwOff('CROC');
        a.timer = 0;
      }
      a.timer -= dt;
      if (a.timer <= 0) {
        a.mode = 'back';
        a.cooldown = COOLDOWN;
      }
    } else {
      // back: slide back to its spot in the water
      turnToward(a, headingTo(a, a.homeX, a.homeZ), 3, dt);
      speedToward(a, 1.5, 4, dt);
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      if (Math.hypot(a.x - a.homeX, a.z - a.homeZ) < 0.5) {
        a.mode = 'idle';
        a.speed = 0;
      }
    }
  },
};
