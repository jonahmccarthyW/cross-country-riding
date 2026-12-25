// How each fence type looks. To add one: make a file with its ObstacleLook, then add it here.
import { OBSTACLES } from '../../../sim/content/obstacles';
import type { Course } from '../../../sim/course';
import { createRng, pick } from '../../../sim/rng';
import { bank } from './bank';
import { battlement, spikes, supplies } from './castle';
import { ditch } from './ditch';
import { drop } from './drop';
import { hedge } from './hedge';
import { log } from './log';
import { oxer } from './oxer';
import { pond } from './pond';
import { ramp } from './ramp';
import { river } from './river';
import { table } from './table';
import type { FenceStyle, ObstacleLook } from './types';
import { water } from './water';

export const OBSTACLE_LOOKS: Record<string, ObstacleLook> = { log, hedge, oxer, water, table, ramp, ditch, bank, drop, pond, river, battlement, spikes, supplies };

export interface FenceCard {
  style: FenceStyle;
  /** Fence number on the course (both ways over a route choice share one), or 0 for a river. */
  number: number;
}

const cards = new WeakMap<Course, FenceCard[]>();

/** The style and number of every fence on a course, in the order of course.obstacles. */
export function fenceCards(course: Course): FenceCard[] {
  let list = cards.get(course);
  if (list) return list;
  list = [];
  const rng = createRng(course.seed ^ 0x3b9aca07); // its own, so the course stays the same
  const made: string[] = [];
  let number = 0;
  let group: number | undefined;
  for (const o of course.obstacles) {
    const { styles } = OBSTACLE_LOOKS[o.type];
    if (OBSTACLES[o.type].flagged === false) {
      list.push({ style: styles[0], number: 0 });
      continue;
    }
    if (o.group === undefined || o.group !== group) number++;
    group = o.group;
    // Different from the last two (a route choice is two fences side by side), or at least from the last one.
    const other = (n: number) => styles.filter((s) => !made.slice(-n).includes(s.made));
    const fresh = other(2);
    const style = pick(rng, fresh.length > 0 ? fresh : other(1));
    made.push(style.made);
    list.push({ style, number });
  }
  cards.set(course, list);
  return list;
}
