// How a mounted knight fights: he turns to face someone, levels his lance, and gallops straight at where they're going.
import type { Fight, Mob } from '../fight.ts';
import { away, facing } from '../fight.ts';

export interface Joust {
  /** Seconds he levels the lance before he goes, and how fast then (m/s). */
  warns: number;
  gallop: number;
  hurt: number;
  /** Seconds he's dazed after one that hits nobody: the time to get at him. */
  dazed: number;
  /** Charges one after another. */
  runs: number;
}

const LANE = 1.5; // s a charge lasts

export function joust(f: Fight, m: Mob, j: Joust, dt: number): void {
  const r = f.quarry(m);
  if (!r) {
    m.speed = 0;
    return;
  }
  const d = away(m, r);
  if (m.mode === 'windup') {
    m.speed = 0;
    // His mind is made up a moment before he goes: that's when to turn.
    if (m.t < j.warns * 0.75) m.heading = Math.atan2(r.x + Math.sin(r.heading) * r.speed * 0.5 - m.x, r.z + Math.cos(r.heading) * r.speed * 0.5 - m.z);
    if (m.t > j.warns) f.leap(m, { x: m.x + Math.sin(m.heading) * 9, z: m.z + Math.cos(m.heading) * 9 }, j.gallop, false);
    return;
  }
  if (m.mode === 'leap') {
    f.fly(m, dt);
    for (const o of f.standing()) {
      if (m.struck.includes(o.id) || away(m, o) > 2.4) continue;
      m.struck.push(o.id);
      f.hurt(o, j.hurt, m, true);
    }
    if (m.t < LANE) return;
    const missed = m.struck.length === 0;
    m.move++;
    m.wait = 1 + f.random();
    if (m.move < j.runs) {
      m.wait = 0;
      f.turn(m, 'windup');
      return;
    }
    m.move = 0;
    f.daze(m, missed ? j.dazed : j.dazed / 3);
    return;
  }
  if (m.wait <= 0 && d > 8 && d < 34 && facing(m, r) > 0.85) return f.turn(m, 'windup');
  // Too close to charge: on past them, and round.
  if (d < 9 && m.wait <= 0) f.go(m, m.x + Math.sin(m.heading) * 9, m.z + Math.cos(m.heading) * 9, 10, 1.6, dt);
  else f.go(m, r.x, r.z, d > 14 ? 10 : 5, 1.8, dt);
}
