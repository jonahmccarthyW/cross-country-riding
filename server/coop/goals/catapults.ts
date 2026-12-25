// Drag the catapults to bits before they bring down the castle's wall: rope one and ride away with it. The more
// pull, the faster. Each has its guards, and whoever pulls can't fight them.
import { BARRIER, FIGHT_FROM, GRAB_REACH, PULL } from '../../../shared/coop.ts';
import { away, LAG_REACH } from '../fight.ts';
import { tow } from './tow.ts';
import type { MakeGoal } from './types.ts';

const AT = [{ x: -18, z: FIGHT_FROM + 28 }, { x: 18, z: FIGHT_FROM + 105 }, { x: -16, z: FIGHT_FROM + 185 }];

export const catapults: MakeGoal = (f) => {
  const wall = { x: 0, z: BARRIER, heading: 0, health: 1 };
  f.wards = [wall];
  /** Until more archers come. */
  let more = 0;
  let here = false;
  const left = () => f.alive('catapult');
  return {
    lost: () => wall.health <= 0 && 'The castle’s wall came down.',
    step(dt) {
      if (!here) {
        here = true;
        const guards = f.riders.length > 4 ? 2 : 1;
        for (const { x, z } of AT) {
          const c = f.spawn('catapult', x, z);
          if (c) c.heading = 0; // at the wall
          for (let i = 0; i < guards; i++) f.spawn('shieldman', x * 0.6, z + (i ? 6 : -6));
          f.spawn('archer', x * 1.2, z + 9);
        }
      }
      more -= dt;
      if (more <= 0) {
        more = f.alone ? 20 : 9;
        const c = left()[Math.floor(f.random() * left().length)];
        if (c && f.alive('archer').length < 2 + Math.ceil(f.riders.length / 2)) f.spawn('archer', c.x * 1.2, c.z + (f.random() - 0.5) * 24);
      }
      for (const r of f.riders) {
        const c = r.state === PULL ? f.mobs[r.on] : undefined;
        if (!c) continue;
        c.health -= tow(f, r, c, dt);
        if (c.health <= 0) f.wreck(c, r);
      }
      if (left().length === 0) f.done();
    },
    grab(r) {
      const near = left().sort((a, b) => away(a, r) - away(b, r))[0];
      if (near && away(near, r) <= GRAB_REACH + LAG_REACH) f.take(r, PULL, near.id);
    },
    score: () => ({ part: wall.health, n: here ? left().length : AT.length, of: AT.length }),
  };
};
