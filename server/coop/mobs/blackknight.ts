// The Black Knight. Angrier with each third of his health gone (`rage`: 0, 1, 2; goals/blackknight.ts). His front
// can't be hurt unless he's dazed. Close to, he strikes the ground: jump it, or get clear.
import { away, facing } from '../fight.ts';
import { joust, type Joust } from './joust.ts';
import type { MobDef } from './types.ts';

const CHARGES: Joust[] = [
  { warns: 0.95, gallop: 19, hurt: 26, dazed: 2.6, runs: 1 },
  { warns: 0.8, gallop: 21, hurt: 26, dazed: 2.6, runs: 2 },
  { warns: 0.6, gallop: 23, hurt: 26, dazed: 3, runs: 3 },
];
const SLAM = 8; // m round him
const SLAM_WARNS = 1; // s

export const blackknight: MobDef = {
  health: (riders) => 16 + 24 * riders,
  radius: 1,
  room: 1.8,
  push: 0,
  recover: 1.2,
  big: true,
  guards: (m, by) => m.mode !== 'recover' && facing(m, by) > 0.2,
  act(f, m, dt) {
    if (m.mode === 'slam') {
      m.speed = 0;
      if (m.t < SLAM_WARNS) return;
      m.wait = 1.5;
      return f.daze(m, 1.6);
    }
    const r = f.quarry(m);
    // He changes his mind now and then, so everyone gets a turn.
    if (m.mode === 'roam' && m.wait < -6) {
      m.target = -1;
      m.wait = 0;
    }
    if (r && m.mode === 'roam' && m.wait <= 0 && away(m, r) < 6.5) {
      f.turn(m, 'slam');
      return f.drop('slam', m, m.x, m.z, SLAM, 26, SLAM_WARNS);
    }
    joust(f, m, CHARGES[m.rage], dt);
  },
};
