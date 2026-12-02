// How each fence type looks. To add one: make a file with its ObstacleLook, then add it here.
import { bank } from './bank';
import { ditch } from './ditch';
import { drop } from './drop';
import { hedge } from './hedge';
import { log } from './log';
import { oxer } from './oxer';
import { pond } from './pond';
import { ramp } from './ramp';
import { river } from './river';
import { table } from './table';
import type { ObstacleLook } from './types';
import { water } from './water';

export const OBSTACLE_LOOKS: Record<string, ObstacleLook> = { log, hedge, oxer, water, table, ramp, ditch, bank, drop, pond, river };
export type { ObstacleLook } from './types';
