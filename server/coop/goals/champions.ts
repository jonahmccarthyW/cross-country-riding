// Beat two knights who can't be hurt while they're near each other.
import { FIGHT_FROM } from '../../../shared/coop.ts';
import { away } from '../fight.ts';
import type { MakeGoal } from './types.ts';

const APART = 18; // m

export const champions: MakeGoal = (f) => {
  let here = false;
  let part = 1;
  return {
    step(dt) {
      if (!here) {
        here = true;
        for (const s of [-1, 1]) f.spawn('champion', s * 7, FIGHT_FROM + 140);
      }
      const all = f.alive('champion');
      if (all.length === 0) return f.done();
      if (f.fought > 15) f.keep('soldier', Math.floor(f.riders.length / 2), 6, dt);
      const [a, b] = all;
      a.rage = b ? 0 : 1;
      for (const m of all) m.safe = !!b && !f.alone && away(a, b) < APART;
      part = all.reduce((s, m) => s + m.health / m.most / 2, 0);
    },
    score: () => ({ part, n: f.alive('champion').filter((m) => m.safe).length, of: 2 }),
  };
};
