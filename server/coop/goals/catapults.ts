// Smash the catapults before they bring down the castle's wall. Each has its guards.
import { BARRIER } from '../../../shared/coop.ts';
import type { MakeGoal } from './types.ts';

const AT = [{ x: -18, z: 138 }, { x: 18, z: 215 }, { x: -16, z: 295 }];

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
          f.spawn('catapult', x, z);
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
      if (left().length === 0) f.done();
    },
    score: () => ({ part: wall.health, n: here ? left().length : AT.length, of: AT.length }),
  };
};
