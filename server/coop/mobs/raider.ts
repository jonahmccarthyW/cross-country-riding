// Raiders carry torches to whatever the riders look after, and pay the riders no heed.
import { away } from '../fight.ts';
import { footman } from './soldier.ts';
import type { MobDef } from './types.ts';

const BURNS = 0.032; // of its health, with each go of the torch
const REACH = 5; // m from the middle of it

export const raider: MobDef = {
  health: () => 3,
  radius: 0,
  room: 0.7,
  push: 8,
  recover: 0.9,
  kicked: true,
  act(f, m, dt) {
    // Their own one first, then the nearest still standing.
    let prey = f.wards[m.prey];
    if (!prey || prey.health <= 0) prey = f.wards.filter((w) => w.health > 0).sort((a, b) => away(a, m) - away(b, m))[0];
    if (!prey) return footman(f, m, dt);
    m.prey = f.wards.indexOf(prey);
    const d = away(m, prey);
    if (d > REACH) {
      if (m.mode !== 'roam') f.turn(m, 'roam');
      return f.go(m, prey.x, prey.z, 6.2, 5, dt);
    }
    m.speed = 0;
    m.heading = Math.atan2(prey.x - m.x, prey.z - m.z);
    if (m.mode === 'roam') return f.turn(m, 'windup');
    if (m.mode === 'windup' && m.t > 1.1) {
      prey.health = Math.max(0, prey.health - (f.alone ? BURNS / 2 : BURNS));
      f.turn(m, 'leap');
    } else if (m.mode === 'leap' && m.t > 0.4) f.turn(m, 'roam');
  },
};
