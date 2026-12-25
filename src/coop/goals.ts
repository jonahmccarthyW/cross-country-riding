// The words for each kind of job, and where its rope is. The rules are the server's (server/coop/goals).
import { GATE_POST, HOLD, PULL, ROPE, WAGON_START, type GoalKind, type GoalWire } from '../../shared/coop';
import type { RaceState } from '../sim/race';
import type { CoopRiderView } from './view';

export interface GoalWords {
  /** What it is, and how full its bar is (0..1). */
  title(goal: GoalWire): { text: string; part: number };
  /** What to do now. `someone`: is anyone doing this (ROPE...)? */
  todo?(someone: (state: number) => boolean, mine: CoopRiderView | undefined): string;
  /** Where there's a rope to take. */
  ropes?(goal: GoalWire, race: RaceState, riders: CoopRiderView[]): { x: number; z: number }[];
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
    todo: (someone, mine) => (someone(ROPE) ? 'GUARD THE ROPE!' : mine?.tired ? 'ARMS TIRED: SOMEONE ELSE TAKE IT!' : 'TAKE THE ROPE BY THE GATE'),
    ropes: (_goal, _race, riders) => (taken(riders, ROPE) ? [] : [GATE_POST]),
  },
  wagon: {
    title: ({ part }) => ({ text: 'Wagon', part }),
    todo: (someone) => (someone(PULL) ? 'GUARD THE WAGON!' : 'TAKE THE WAGON’S ROPE'),
    ropes: ({ ward: [x, z] = [0, WAGON_START, 0] }, _race, riders) => (taken(riders, PULL) ? [] : [{ x, z }]),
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
};
