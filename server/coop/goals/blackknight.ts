// Beat the Black Knight. At two thirds and one third of his health two banners go up at the ends of the field, and
// nothing hurts him till both are down together. From then on he calls fire down, too.
import { FIGHT_FROM } from '../../../shared/coop.ts';
import type { MakeGoal } from './types.ts';
import { together } from './together.ts';

const BANNERS = [{ x: -18, z: FIGHT_FROM + 60 }, { x: 18, z: FIGHT_FROM + 165 }];
const WAITS = 14; // s a banner stays down for the other
const STUNNED = 6; // s once his shield breaks
const FIRE_EVERY = 7; // s
const THIRDS = 3;

export const blackknight: MakeGoal = (f) => {
  let here = false;
  let part = 1;
  let fire = FIRE_EVERY;
  return {
    step(dt) {
      if (!here) here = f.spawn('blackknight', 0, FIGHT_FROM + 160) !== null;
      const knight = f.alive('blackknight')[0];
      if (!knight) return f.done();
      const floor = 1 - (knight.rage + 1) / THIRDS;
      if (!knight.safe && knight.rage < THIRDS - 1 && knight.health / knight.most <= floor) {
        knight.health = knight.most * floor;
        knight.rage++;
        knight.safe = true;
        for (const b of f.mobs) if (b.kind === 'banner') f.turn(b, 'gone');
        for (const { x, z } of BANNERS) f.spawn('banner', x, z);
      } else if (knight.safe && together(f, 'banner', WAITS)) {
        knight.safe = false;
        f.daze(knight, STUNNED);
      }
      part = Math.max(0, knight.health / knight.most);
      if (!knight.rage) return;
      f.keep('soldier', Math.ceil(f.riders.length / 2), 5, dt);
      fire -= dt;
      if (fire > 0) return;
      fire = FIRE_EVERY;
      for (const r of f.standing()) f.drop('fire', knight, r.x + Math.sin(r.heading) * r.speed * 1.2, r.z + Math.cos(r.heading) * r.speed * 1.2, 3.6, 16, 1.6);
    },
    score: () => ({ part, n: f.alive('banner').length, of: BANNERS.length }),
  };
};
