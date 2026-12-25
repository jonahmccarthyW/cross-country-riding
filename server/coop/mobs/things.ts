// Things to hit, that stand where they are: the gate's winches, catapults, and the Black Knight's banners.
import { PULL } from '../../../shared/coop.ts';
import { away, type Rider } from '../fight.ts';
import type { MobDef } from './types.ts';

const thing = (health: MobDef['health'], radius: number, act: MobDef['act'] = () => {}): MobDef => ({ health, radius, room: radius + 0.6, push: 0, recover: 0, fixed: true, act });

export const winch = thing((riders) => 18 * riders, 0.6);
export const banner = thing((riders) => 5 + 3 * riders, 0.4);

const RELOADS = 5.6; // s
const FLIES = 2.2; // s
const STEADIES = 1.5; // s after being dragged before it throws again
const SMASHES = 0.026; // of the wall, with each rock
const BUNCH = 10; // m

/** Every other rock is for the wall, the rest for the riders: wherever most of them are together, and harder the more there are. */
const throws: MobDef['act'] = (f, m) => {
  const [wall] = f.wards;
  if (f.riders.some((r) => r.state === PULL && r.on === m.id)) m.wait = Math.max(m.wait, STEADIES);
  if (m.wait > 0 || !wall) return;
  m.wait = RELOADS / 2;
  m.move = 1 - m.move;
  if (m.move) return f.drop('rock', m, wall.x + (f.random() - 0.5) * 30, wall.z, 18, 0, FLIES, SMASHES);
  const riders = f.standing();
  const bunch = (r: Rider) => riders.filter((o) => away(o, r) < BUNCH).length;
  const r = riders.sort((a, b) => bunch(b) - bunch(a) || f.random() - 0.5)[0];
  if (r && (bunch(r) > 1 || f.random() < 0.25)) f.drop('rock', m, r.x + Math.sin(r.heading) * r.speed * FLIES * 0.8, r.z + Math.cos(r.heading) * r.speed * FLIES * 0.8, 5, Math.min(40, 12 + 6 * bunch(r)), FLIES);
};

/** Its health is how far it can be dragged (m); blows do nothing. */
export const catapult: MobDef = { ...thing((riders) => 16 + 2 * riders, 1.6, throws), guards: () => true };
