// Crocodiles are slow, hiss before they lunge, and go for what the riders look after as much as for the riders.
import { away } from '../fight.ts';
import type { MobDef } from './types.ts';

export const crocodile: MobDef = {
  health: () => 5,
  radius: 0.5,
  room: 1.3,
  push: 5,
  recover: 0.9,
  act(f, m, dt) {
    // Half of them want what the riders are looking after.
    const wagon = f.wards[0];
    const r = m.id % 2 === 0 ? null : f.quarry(m);
    const prey = r ?? wagon;
    if (!prey) return;
    const d = away(m, prey);
    if (m.mode === 'windup') {
      m.speed = 0;
      m.heading = Math.atan2(prey.x - m.x, prey.z - m.z);
      if (m.t > 0.8) f.leap(m, prey, 13, false);
      return;
    }
    if (m.mode === 'leap') {
      f.fly(m, dt);
      if (r ? d < 2 && !r.air : d < 2.4) {
        if (r) f.hurt(r, 22, m);
        else wagon.health -= 0.07;
        f.rest(m);
      } else if (m.t > 0.4) f.rest(m);
      return;
    }
    if (d < 4.8 && m.wait <= 0) return f.turn(m, 'windup');
    if (d > 3.5) f.go(m, prey.x, prey.z, 7.5, 3, dt);
    else m.speed = 0;
  },
};
