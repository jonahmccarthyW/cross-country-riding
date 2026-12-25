// Every kind of mob. To add one: a file here, its name in MobKind (shared/coop.ts), and how it looks (src/coop/mobs.ts).
import type { MobKind } from '../../../shared/coop.ts';
import { bear } from './bear.ts';
import { bull } from './bull.ts';
import { crocodile } from './crocodile.ts';
import type { MobDef } from './types.ts';
import { wolf } from './wolf.ts';

export const MOBS: Record<MobKind, MobDef> = { wolf, crocodile, bull, bear };
