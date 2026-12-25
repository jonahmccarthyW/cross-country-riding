// Every kind of job. To add one: a file here, its name in GoalKind (shared/coop.ts), and its words (src/coop/goals.ts).
import type { GoalKind } from '../../../shared/coop.ts';
import { boss } from './boss.ts';
import { bulls } from './bulls.ts';
import { gate } from './gate.ts';
import { pack } from './pack.ts';
import type { MakeGoal } from './types.ts';
import { wagon } from './wagon.ts';

export type { Goal } from './types.ts';

export const GOALS: Record<GoalKind, MakeGoal> = { pack, gate, wagon, bulls, boss };
