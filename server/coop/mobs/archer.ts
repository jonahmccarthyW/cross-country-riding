// Archers keep to their place and shoot where you're about to be: the mark on the ground says where.
import { away } from '../fight.ts';
import type { MobDef } from './types.ts';

const RANGE = 75; // m
const AIMS = 0.9; // s
const FLIES = 1.1; // s
const SPREAD = 2.8; // m

export const archer: MobDef = {
  health: () => 2,
  radius: 0,
  room: 0.8,
  push: 8,
  recover: 1,
  kicked: true,
  act(f, m) {
    m.speed = 0;
    const ward = f.wards[m.prey];
    const r = ward ? null : f.quarry(m);
    const at = ward ?? r;
    if (!at || away(m, at) > RANGE) {
      m.target = -1;
      return;
    }
    m.heading = Math.atan2(at.x - m.x, at.z - m.z);
    if (m.mode === 'roam' && m.wait <= 0) f.turn(m, 'windup');
    if (m.mode !== 'windup' || m.t < AIMS) return;
    const lead = r ? r.speed * FLIES : 0;
    f.drop('arrows', m, at.x + (r ? Math.sin(r.heading) * lead : 0), at.z + (r ? Math.cos(r.heading) * lead : 0), SPREAD, 11, FLIES, ward ? 0.018 : 0);
    f.turn(m, 'roam');
    m.wait = 2.4 + f.random() * 1.5;
    m.target = -1;
  },
};
