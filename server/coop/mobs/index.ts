// Every kind of mob. To add one: a file here, its name in MobKind (shared/coop.ts), and how it looks (src/coop/mobs.ts).
import type { MobKind } from '../../../shared/coop.ts';
import { archer } from './archer.ts';
import { bear } from './bear.ts';
import { blackknight } from './blackknight.ts';
import { bull } from './bull.ts';
import { champion } from './champion.ts';
import { crocodile } from './crocodile.ts';
import { raider } from './raider.ts';
import { shieldman } from './shieldman.ts';
import { soldier } from './soldier.ts';
import { banner, catapult, winch } from './things.ts';
import type { MobDef } from './types.ts';
import { wolf } from './wolf.ts';

export const MOBS: Record<MobKind, MobDef> = { wolf, crocodile, bull, bear, raider, soldier, shieldman, archer, champion, blackknight, winch, catapult, banner };
