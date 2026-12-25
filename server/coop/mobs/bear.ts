// The Great Bear turns slowly, swipes at all in front of it, and charges those far off. Its front can’t be hurt.
import { away, facing } from '../fight.ts';
import type { MobDef } from './types.ts';

export const bear: MobDef = {
  health: (riders) => 16 + 14 * riders,
  radius: 2,
  room: 1.8,
  push: 0,
  recover: 1.3,
  big: true,
  guards: (m, by) => facing(m, by) > 0.2,
  act(f, m, dt) {
    // It changes its mind now and then, so everyone gets a turn.
    if (m.mode === 'roam' && m.wait <= -8) {
      m.target = -1;
      m.wait = 0;
    }
    const r = f.quarry(m);
    if (!r) return;
    const d = away(m, r);
    if (m.mode === 'windup') {
      m.speed = 0;
      if (m.t < 0.9) return;
      if (d > 8) return f.leap(m, r, 15, false);
      // A swipe at everyone in front of it.
      for (const o of f.standing()) if (away(m, o) < 7 && facing(m, o) > 0.3) f.hurt(o, 28, m, true);
      return f.rest(m);
    }
    if (m.mode === 'leap') {
      f.fly(m, dt);
      for (const o of f.standing()) {
        if (m.struck.includes(o.id) || o.air || away(m, o) > 3.2) continue;
        m.struck.push(o.id);
        f.hurt(o, 28, m, true);
      }
      if (m.t > 1.2) f.rest(m);
      return;
    }
    // It turns slowly: time for the others to get round behind it.
    f.go(m, r.x, r.z, d > 5 ? 7 : 1, 1.1, dt);
    if (m.wait <= 0 && (d < 6 || d > 14) && facing(m, r) > 0.7) f.turn(m, 'windup');
  },
};
