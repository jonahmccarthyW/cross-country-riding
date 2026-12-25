// Bulls paw the ground, then charge straight and knock down all in the way. Only one that’s held can be hurt.
import { away } from '../fight.ts';
import type { MobDef } from './types.ts';

export const bull: MobDef = {
  health: () => 10,
  radius: 0.5,
  room: 1.3,
  push: 0,
  recover: 1.6,
  ropable: true,
  guards: (m) => m.mode !== 'held',
  act(f, m, dt) {
    const r = f.quarry(m);
    if (!r) return;
    const d = away(m, r);
    if (m.mode === 'windup') {
      m.speed = 0;
      m.heading = Math.atan2(r.x - m.x, r.z - m.z);
      if (m.t > 1) f.leap(m, { x: r.x + Math.sin(r.heading) * r.speed * 0.4, z: r.z + Math.cos(r.heading) * r.speed * 0.4 }, 16, false);
      return;
    }
    if (m.mode === 'leap') {
      f.fly(m, dt);
      for (const o of f.standing()) {
        if (o.air || m.struck.includes(o.id) || away(m, o) > 2.3) continue;
        m.struck.push(o.id);
        f.hurt(o, 30, m, true);
      }
      if (m.t > 1.7) f.rest(m);
      return;
    }
    if (d < 26 && m.wait <= 0) return f.turn(m, 'windup');
    if (d > 10) f.go(m, r.x, r.z, 7, 2, dt);
    else m.speed = 0;
  },
};
