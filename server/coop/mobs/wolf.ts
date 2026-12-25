// Wolves circle, then crouch and spring two at a time. One that lands pins its rider until a friend hits it.
import { OK, PINNED } from '../../../shared/coop.ts';
import { away } from '../fight.ts';
import type { MobDef } from './types.ts';

export const wolf: MobDef = {
  health: () => 3,
  radius: 0,
  room: 0.75,
  push: 9,
  recover: 0.9,
  act(f, m, dt) {
    if (m.mode === 'pin') {
      const r = f.rider(m.target);
      if (r?.state !== PINNED || r.on !== m.id) return f.turn(m, 'recover');
      m.x = r.x + 0.9;
      m.z = r.z;
      m.speed = 0;
      return;
    }
    const r = f.quarry(m);
    if (!r) {
      m.speed = 0;
      return;
    }
    const d = away(m, r);
    if (m.mode === 'windup') {
      // Alongside, crouched, looking at them.
      f.fly(m, dt);
      m.heading = Math.atan2(r.x - m.x, r.z - m.z);
      if (m.t > 0.6) {
        if (d > 9) f.turn(m, 'roam');
        else f.leap(m, r, 11, true);
      }
      return;
    }
    if (m.mode === 'leap') {
      f.fly(m, dt);
      if (d < 1.8 && !r.air) {
        const others = f.standing().some((o) => o !== r && o.state !== PINNED);
        f.hurt(r, 10, m);
        // `hurt` may have made them let go, or put them down.
        if (r.state === OK && f.time > r.pinSafe && (others || f.alone)) {
          r.state = PINNED;
          r.on = m.id;
          f.turn(m, 'pin');
        } else f.rest(m);
      } else if (m.t > 0.45) f.rest(m);
      return;
    }
    const going = f.alive('wolf').filter((o) => o !== m && o.target === r.id && (o.mode === 'windup' || o.mode === 'leap' || (o.mode === 'roam' && o.wait <= 0 && o.id < m.id))).length;
    if (m.wait <= 0 && going < 2 && d < 16) {
      f.go(m, r.x + Math.sin(r.heading) * r.speed * 0.2, r.z + Math.cos(r.heading) * r.speed * 0.2, 18, 6, dt);
      if (d < 4.5) f.windUp(m, r);
      return;
    }
    // Circling, each in its own place, keeping up.
    const angle = m.id * 2.4 + f.time * (m.id % 2 ? 0.5 : -0.5);
    const far = d > 14;
    f.go(m, r.x + Math.sin(angle) * 8, r.z + Math.cos(angle) * 8, far ? 18 : Math.max(5, Math.min(17, r.speed + 2)), 5, dt);
  },
};
