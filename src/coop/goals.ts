// The words for each kind of job, and where its rope is. The rules are the server's (server/coop/goals).
import { HOLD, PULL, WAGON_START, type GoalKind, type GoalWire, type MobKind } from '../../shared/coop';
import type { RaceState } from '../sim/race';
import type { CoopRiderView } from './view';

export interface GoalWords {
  /** What it is, and how full its bar is (0..1). */
  title(goal: GoalWire): { text: string; part: number };
  /** What to do now. `someone`: is anyone doing this (PULL...)? */
  todo(someone: (state: number) => boolean, goal: GoalWire): string;
  /** Where there's a rope to take. */
  ropes?(goal: GoalWire, race: RaceState, riders: CoopRiderView[]): { x: number; z: number }[];
  /** What to point at when it's out of sight: animals of these kinds, by this name... */
  finds?: Partial<Record<MobKind, string>>;
  /** ...and what they look after, by this one. */
  keeps?: string;
  /** For the one with the rope. */
  pulling?: string;
  /** Not to be hit, only roped. */
  toRope?: MobKind;
  /** Your blow did nothing: why. */
  blocked?: string;
}

const taken = (riders: CoopRiderView[], state: number) => riders.some((r) => r.state === state);

export const GOAL_WORDS: Record<GoalKind, GoalWords> = {
  pack: {
    title: ({ n, of }) => (n ? { text: `Wolves: wave ${n} of ${of}`, part: (n - 1) / of } : { text: 'Wolves ahead', part: 0 }),
    todo: () => 'HIT THE WOLVES!',
  },
  gate: {
    title: ({ part }) => ({ text: 'Gate', part }),
    todo: () => 'HIT THE WINCHES: ONE SIDE EACH!',
    finds: { winch: 'WINCH' },
  },
  wagon: {
    title: ({ part }) => ({ text: 'Wagon', part }),
    todo: (someone) => (someone(PULL) ? 'HIT THE CROCODILES!' : 'SOMEONE GRAB THE WAGON’S ROPE!'),
    ropes: ({ wards: [[x, z]] = [[0, WAGON_START, 0, 1]] }, _race, riders) => (taken(riders, PULL) ? [] : [{ x, z }]),
    keeps: 'WAGON',
    pulling: 'RIDE TO THE GATE WITH IT!',
  },
  bulls: {
    title: ({ n, of }) => (of ? { text: `Bulls left: ${n}`, part: 1 - n / of } : { text: 'Bulls ahead', part: 0 }),
    todo: (someone) => (someone(HOLD) ? 'HIT THE HELD BULL!' : 'SOMEONE GRAB A BULL’S ROPE!'),
    ropes: (_goal, race, riders) => race.animals.filter((a) => a.type === 'bull' && !a.hidden && a.mode !== 'dead' && !riders.some((r) => r.state === HOLD && r.on === a.id)),
    blocked: 'ROPE IT FIRST!',
  },
  boss: {
    title: ({ part }) => ({ text: 'The Great Bear', part }),
    todo: () => 'GET BEHIND IT AND HIT ITS BACK!',
    blocked: 'HIT ITS BACK!',
  },
  raid: {
    title: ({ n, of }) => (n ? { text: `Raiders: wave ${n} of ${of}`, part: (n - 1) / of } : { text: 'Raiders ahead', part: 0 }),
    todo: (_someone, { wards = [] }) => (wards.some(([, , , health]) => health <= 0) ? 'LOSE ONE MORE HOUSE AND IT’S OVER!' : 'HIT THE TORCH MEN: A HOUSE EACH!'),
    keeps: 'HOUSE',
    blocked: 'GET ROUND HIS SHIELD!',
  },
  catapults: {
    title: ({ part, n, of }) => (of ? { text: `Castle wall · catapults left: ${n}`, part } : { text: 'Catapults ahead', part: 1 }),
    todo: (someone) => (someone(PULL) ? 'GUARD WHOEVER’S PULLING!' : 'GRAB A CATAPULT’S ROPE!'),
    pulling: 'RIDE AWAY WITH IT! DODGE THE CIRCLES',
    ropes: (_goal, race) => race.animals.filter((a) => a.type === 'catapult' && !a.hidden && a.mode !== 'dead'),
    finds: { catapult: 'CATAPULT' },
    blocked: 'GET ROUND HIS SHIELD!',
    toRope: 'catapult',
  },
  ram: {
    title: ({ part, n }) => (n ? { text: `Break the gate: ${n} to go`, part } : { text: 'Ram to the gate', part }),
    todo: (_someone, { n }) => (n ? 'STAY NEXT TO THE RAM!' : 'ONE STAYS NEXT TO THE RAM, REST FIGHT!'),
    keeps: 'RAM',
    blocked: 'GET ROUND HIS SHIELD!',
  },
  champions: {
    title: ({ part }) => ({ text: 'The Two Champions', part }),
    todo: (_someone, { n }) => (n ? 'TOO CLOSE! HIT ONE AND RIDE AWAY' : 'THEY’RE APART: HIT THEM!'),
    finds: { champion: 'CHAMPION' },
    blocked: 'TOO CLOSE TOGETHER: LEAD HIM AWAY!',
  },
  blackknight: {
    title: ({ part }) => ({ text: 'The Black Knight', part }),
    todo: (_someone, { n }) => (n ? 'BREAK BOTH BANNERS: ONE SIDE EACH!' : 'DODGE HIM, THEN HIT HIM!'),
    finds: { banner: 'BANNER' },
    blocked: 'HIT HIS BACK, OR WHEN HE’S DIZZY!',
  },
};
