// Shieldmen guard a place. Their front can't be hurt: get round behind, rope them, or break the shield.
import { away, facing } from '../fight.ts';
import type { MobDef } from './types.ts';

const GUARDS = 24; // m from their place

export const shieldman: MobDef = {
  health: () => 5,
  radius: 0.2,
  room: 0.9,
  push: 0,
  recover: 1.2,
  shield: true,
  guards: (m, by) => m.mode !== 'recover' && facing(m, by) > 0.1,
  act(f, m, dt) {
    const home = { x: m.homeX, z: m.homeZ };
    const r = f.quarry(m);
    const near = r && away(r, home) < GUARDS ? r : null;
    if (m.mode === 'windup') {
      m.speed = 0;
      if (m.t > 0.7) f.leap(m, near ?? home, 9, false);
      return;
    }
    if (m.mode === 'leap') {
      // Shield first: it shoves the horse away.
      f.fly(m, dt);
      for (const o of f.standing()) {
        if (o.air || m.struck.includes(o.id) || away(m, o) > 2.2) continue;
        m.struck.push(o.id);
        f.hurt(o, 16, m, true);
      }
      if (m.t > 0.35) f.rest(m);
      return;
    }
    if (!near) {
      if (r === null || m.t > 6) m.target = -1;
      if (away(m, home) > 1.5) f.go(m, home.x, home.z, 5, 3, dt);
      else m.speed = 0;
      return;
    }
    const d = away(m, near);
    if (d < 4.5 && m.wait <= 0 && facing(m, near) > 0.6) return f.turn(m, 'windup');
    // Slow to turn: that's how to get behind one.
    f.go(m, near.x, near.z, d > 4 ? 4.5 : 0.6, 1.7, dt);
  },
};
