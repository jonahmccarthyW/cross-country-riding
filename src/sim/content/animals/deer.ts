// Deer graze in herds beside the lane. When a horse comes near they bolt across the lane to the other
// side. Harmless, but they're solid: bump one and your horse spooks. A kick sends one off.
import { centerX } from '../../course';
import { range } from '../../rng';
import { distTo, headingTo, move, nearestHorse, separate, speedToward, spotsBesideLane, turnToward } from './behaviour';
import type { AnimalDef } from './types';

const SENSE = 25;
const RUN = 10;

export const deer: AnimalDef = {
  id: 'deer',
  radius: 0.45,
  solid: true,
  spawn: (course, rng, perKm) => spotsBesideLane(course, rng, perKm, [4, 6], 12, 30),
  update(a, w, dt) {
    a.cooldown = Math.max(0, a.cooldown - dt);
    if (a.mode === 'idle') {
      speedToward(a, 0, 6, dt);
      if (a.cooldown <= 0 && nearestHorse(a, w, SENSE) >= 0) {
        // The whole herd bolts across to the other side.
        const cx = centerX(w.course, a.z);
        const side = a.x > cx ? -1 : 1;
        const tz = a.z + range(w.rng, 10, 25);
        const tx = centerX(w.course, tz) + side * range(w.rng, 14, 28);
        for (const m of w.animals) {
          if (m.group !== a.group || m.mode !== 'idle') continue;
          m.mode = 'bolt';
          m.homeX = tx + range(w.rng, -3, 3);
          m.homeZ = tz + range(w.rng, -3, 3);
        }
      }
    } else if (a.mode === 'bolt' || a.mode === 'flee') {
      turnToward(a, headingTo(a, a.homeX, a.homeZ), 4, dt);
      speedToward(a, a.mode === 'flee' ? RUN + 2 : RUN, 12, dt);
      move(a, w, dt);
      separate(a, w, 1.2);
      if (distTo(a, { x: a.homeX, z: a.homeZ }) < 1.5) {
        a.mode = 'idle';
        a.cooldown = 20;
      }
    }
  },
  kicked(a, w) {
    a.mode = 'flee';
    const h = w.horses[0];
    const away = headingTo(h, a.x, a.z);
    a.homeX = a.x + Math.sin(away) * 25;
    a.homeZ = a.z + Math.cos(away) * 25;
  },
  bumped(a, w) {
    w.spook(a);
  },
};
