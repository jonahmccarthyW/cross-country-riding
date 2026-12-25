// Every fence type. To add one: make a file with its ObstacleDef (and a look in
// src/game/content/obstacles), then add it to this list. The order matters for which fences a course
// number builds, so add new ones at the end.
import { bank } from './bank';
import { battlement } from './battlement';
import { ditch } from './ditch';
import { drop } from './drop';
import { hedge } from './hedge';
import { log } from './log';
import { oxer } from './oxer';
import { pond } from './pond';
import { ramp } from './ramp';
import { river } from './river';
import { spikes } from './spikes';
import { supplies } from './supplies';
import { table } from './table';
import type { ObstacleDef } from './types';
import { water } from './water';

export const OBSTACLE_LIST: ObstacleDef[] = [log, hedge, oxer, water, table, ramp, ditch, bank, drop, pond, river, battlement, spikes, supplies];

export const OBSTACLES: Record<string, ObstacleDef> = Object.fromEntries(OBSTACLE_LIST.map((d) => [d.type, d]));
export type { ObstacleDef, SolidPart } from './types';
