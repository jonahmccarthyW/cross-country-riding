// The words for each kind of job, and where its rope is. The rules are the server's (server/coop/goals).
import { HOLD, PULL, WAGON_START, type GoalKind, type GoalWire, type MobKind } from '../../shared/coop';
import type { RaceState } from '../sim/race';
import type { CoopRiderView } from './view';

export interface GoalWords {
  /** What it is, and how full its bar is (0..1). */
  title(goal: GoalWire): { text: string; part: number };
  /** What to do now. `someone`: is anyone doing this (PULL...)? */
  todo?(someone: (state: number) => boolean, goal: GoalWire): string;
  /** Where there's a rope to take. */
  ropes?(goal: GoalWire, race: RaceState, riders: CoopRiderView[]): { x: number; z: number }[];
  /** What to point at when it's out of sight: animals of these kinds, by this name... */
  finds?: Partial<Record<MobKind, string>>;
  /** ...and what they look after, by this one. */
  keeps?: string;
  /** Your blow did nothing: why. */
  blocked?: string;
}

const taken = (riders: CoopRiderView[], state: number) => riders.some((r) => r.state === state);

export const GOAL_WORDS: Record<GoalKind, GoalWords> = {
  pack: {
    title: ({ n, of }) => (n ? { text: `Wolves: wave ${n} of ${of}`, part: (n - 1) / of } : { text: 'Wolves ahead', part: 0 }),
  },
  gate: {
    title: ({ part }) => ({ text: 'Gate', part }),
    todo: () => 'HIT BOTH WINCHES: SPLIT UP!',
    finds: { winch: 'WINCH' },
  },
  wagon: {
    title: ({ part }) => ({ text: 'Wagon', part }),
    todo: (someone) => (someone(PULL) ? 'GUARD THE WAGON!' : 'TAKE THE WAGON’S ROPE'),
    ropes: ({ wards: [[x, z]] = [[0, WAGON_START, 0, 1]] }, _race, riders) => (taken(riders, PULL) ? [] : [{ x, z }]),
    keeps: 'WAGON',
  },
  bulls: {
    title: ({ n, of }) => (of ? { text: `Bulls left: ${n}`, part: 1 - n / of } : { text: 'Bulls ahead', part: 0 }),
    todo: (someone) => (someone(HOLD) ? 'HIT THE HELD BULL!' : 'ROPE A BULL'),
    ropes: (_goal, race, riders) => race.animals.filter((a) => a.type === 'bull' && !a.hidden && a.mode !== 'dead' && !riders.some((r) => r.state === HOLD && r.on === a.id)),
    blocked: 'ROPE IT FIRST!',
  },
  boss: {
    title: ({ part }) => ({ text: 'The Great Bear', part }),
    blocked: 'HIT ITS BACK!',
  },
  raid: {
    title: ({ n, of }) => (n ? { text: `Raiders: wave ${n} of ${of}`, part: (n - 1) / of } : { text: 'Raiders ahead', part: 0 }),
    todo: (_someone, { wards = [] }) => (wards.some(([, , , health]) => health <= 0) ? 'LOSE ONE MORE HOUSE AND IT’S OVER!' : 'GUARD EVERY HOUSE: SPLIT UP!'),
    keeps: 'HOUSE',
    blocked: 'GET ROUND HIS SHIELD!',
  },
  catapults: {
    title: ({ part, n }) => ({ text: `Castle wall · catapults left: ${n}`, part }),
    todo: () => 'SMASH THE CATAPULTS: DON’T BUNCH UP!',
    finds: { catapult: 'CATAPULT' },
    blocked: 'GET ROUND HIS SHIELD!',
  },
  ram: {
    title: ({ part, n }) => (n ? { text: `Break the gate: ${n} to go`, part } : { text: 'Ram to the gate', part }),
    todo: (_someone, { n }) => (n ? 'STAY BY THE RAM!' : 'ONE BY THE RAM, THE REST CLEAR ITS ROAD'),
    keeps: 'RAM',
    blocked: 'GET ROUND HIS SHIELD!',
  },
  champions: {
    title: ({ part }) => ({ text: 'The Two Champions', part }),
    todo: (_someone, { n }) => (n ? 'PULL THEM APART!' : 'NOW! KEEP THEM APART!'),
    finds: { champion: 'CHAMPION' },
    blocked: 'TOO CLOSE TOGETHER: LEAD HIM AWAY!',
  },
  blackknight: {
    title: ({ part }) => ({ text: 'The Black Knight', part }),
    todo: (_someone, { n }) => (n ? 'SMASH BOTH BANNERS TOGETHER!' : 'DODGE HIS CHARGE, THEN HIT HIM'),
    finds: { banner: 'BANNER' },
    blocked: 'HIT HIS BACK, OR WHEN HE’S DAZED!',
  },
};
