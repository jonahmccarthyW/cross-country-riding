// Things that have to be broken at about the same time: one that's down gets up again if the rest take too long.
// Too far apart for one group, so they have to split up.
import type { MobKind } from '../../../shared/coop.ts';
import type { Fight } from '../fight.ts';

/** Call each moment: true once all are down together. `within`: seconds they stay down waiting for the others. */
export function together(f: Fight, kind: MobKind, within: number): boolean {
  const all = f.mobs.filter((m) => m.kind === kind && m.mode !== 'gone');
  if (all.every((m) => m.mode === 'dead')) return true;
  for (const m of all) if (m.mode === 'dead' && m.t > within * (f.alone ? 3 : 1)) f.raise(m, 0.5);
  return false;
}
