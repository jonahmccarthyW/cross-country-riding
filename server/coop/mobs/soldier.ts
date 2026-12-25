// Soldiers on foot run in and jab. They're slower than a horse, but grab the reins of anyone standing about.
import type { Fight, Mob } from '../fight.ts';
import { away, facing } from '../fight.ts';
import type { MobDef } from './types.ts';

const REACH = 3.4; // m
const GRABS = 3; // m/s: slower than this, and they have your reins

/** Run at a rider and jab. */
export function footman(f: Fight, m: Mob, dt: number): void {
  if (m.mode === 'pin') return f.cling(m);
  const r = f.quarry(m);
  if (!r) {
    m.speed = 0;
    return;
  }
  if (m.mode === 'windup') {
    m.speed = 0;
    if (m.t < 0.6) m.heading = Math.atan2(r.x - m.x, r.z - m.z);
    else f.turn(m, 'leap');
    return;
  }
  if (m.mode === 'leap') {
    // The jab: all in front of the point.
    for (const o of f.standing()) {
      if (o.air || m.struck.includes(o.id) || away(m, o) > REACH + 0.6 || facing(m, o) < 0.5) continue;
      m.struck.push(o.id);
      f.hurt(o, 13, m);
      if (o.speed < GRABS && f.pin(m, o)) return;
    }
    if (m.t > 0.3) f.rest(m);
    return;
  }
  const d = away(m, r);
  if (d < REACH && m.wait <= 0) return f.turn(m, 'windup');
  if (d > 2.4) f.go(m, r.x + Math.sin(r.heading) * r.speed * 0.4, r.z + Math.cos(r.heading) * r.speed * 0.4, 7.5, 5, dt);
  else m.speed = 0;
}

export const soldier: MobDef = { health: () => 4, radius: 0, room: 0.7, push: 7, recover: 0.8, kicked: true, act: footman };
