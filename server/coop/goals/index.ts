// Every kind of job. To add one: a file here, its name in GoalKind (shared/coop.ts), and its words (src/coop/goals.ts).
import type { GoalKind } from '../../../shared/coop.ts';
import { blackknight } from './blackknight.ts';
import { boss } from './boss.ts';
import { bulls } from './bulls.ts';
import { catapults } from './catapults.ts';
import { champions } from './champions.ts';
import { gate } from './gate.ts';
import { pack } from './pack.ts';
import { raid } from './raid.ts';
import { ram } from './ram.ts';
import type { MakeGoal } from './types.ts';
import { wagon } from './wagon.ts';

export type { Goal } from './types.ts';

export const GOALS: Record<GoalKind, MakeGoal> = { pack, gate, wagon, bulls, boss, raid, catapults, ram, champions, blackknight };
