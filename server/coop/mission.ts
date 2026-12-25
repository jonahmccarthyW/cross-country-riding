// Runs a Ride Together mission for one room: the screens between stages, each stage's fight, and the awards.
// The room itself is server.ts's, the same as for a race; where the riders are comes from their races' messages.
import { MISSIONS, type Award, type CoopServerMsg, type StageAt } from '../../shared/coop.ts';
import type { WeaponId } from '../../shared/kit.ts';
import { Fight, newRider, newScore, type Score } from './fight.ts';

const TICK_MS = 1000 / 15;
const BREAK_SECS = 8; // to read what's next and pick a weapon
const RETRY_SECS = 5;
const COUNTDOWN_MS = 3000;
const MISSION_MS = 45 * 60 * 1000; // nobody's playing any more

export interface CoopRoom {
  say(msg: CoopServerMsg): void;
  /** Send everyone off on this stage: who's riding, and where they stand. */
  begin(at: StageAt): { id: number; name: string; weapon: WeaponId }[];
  /** The mission is over. */
  end(): void;
}

export interface Coop {
  /** The fight, once it's on. */
  fight(): Fight | null;
  leave(id: number): void;
  stop(): void;
}

export function startCoop(room: CoopRoom, mission: number): Coop {
  const { stages } = MISSIONS[mission];
  const began = Date.now();
  const scores = new Map<number, { name: string; score: Score }>();
  let stage = 0;
  let tries = 0;
  let secs = 0;
  let fight: Fight | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ticker: ReturnType<typeof setInterval> | undefined;

  const rest = (why: 'intro' | 'clear' | 'retry', note = '') => {
    if (Date.now() - began > MISSION_MS) return room.end();
    const wait = why === 'retry' ? RETRY_SECS : BREAK_SECS;
    room.say({ t: 'coop-break', why, mission, stage, secs: wait, note });
    timer = setTimeout(ride, wait * 1000);
  };

  const ride = () => {
    tries++;
    const riders = room.begin({ mission, stage }).map(({ id, name, weapon }) => {
      const mine = scores.get(id) ?? { name, score: newScore() };
      scores.set(id, mine);
      return newRider(id, name, weapon, 0, 0, mine.score);
    });
    const now = (fight = new Fight(stages[stage], riders, room.say));
    timer = setTimeout(() => {
      let last = performance.now();
      ticker = setInterval(() => {
        const t = performance.now();
        now.step(Math.min(0.2, (t - last) / 1000));
        last = t;
        room.say(now.picture());
        if (now.over) next(now);
      }, TICK_MS);
    }, COUNTDOWN_MS);
  };

  const next = (done: Fight) => {
    clearInterval(ticker);
    fight = null;
    secs += done.time;
    if (done.over === 'lost') return rest('retry', done.note);
    stage++;
    if (stage < stages.length) return rest('clear');
    room.say({ t: 'coop-end', mission, secs: Math.round(secs), tries: tries - stages.length, awards: awards([...scores.values()]) });
    room.end();
  };

  rest('intro');
  return {
    fight: () => fight,
    leave: (id) => {
      fight?.leave(id);
      scores.delete(id);
    },
    stop: () => {
      clearTimeout(timer);
      clearInterval(ticker);
      fight = null;
    },
  };
}

const PRIZES: [keyof Score, (n: number) => string][] = [
  ['saves', (n) => `Lifesaver: ${n} ${n === 1 ? 'rescue' : 'rescues'}`],
  ['team', (n) => `Best teammate: ${n} team hits`],
  ['ropes', (n) => `Strongest arms: ${n} times on the rope`],
  ['jumps', (n) => `Best jumper: ${n} clean ${n === 1 ? 'jump' : 'jumps'}`],
  ['hits', (n) => `Fiercest: ${n} hits`],
];

export function awards(riders: { name: string; score: Score }[]): Award[] {
  return PRIZES.flatMap(([key, what]) => {
    const best = [...riders].sort((a, b) => b.score[key] - a.score[key])[0];
    return best && best.score[key] > 0 ? [{ name: best.name, what: what(best.score[key]) }] : [];
  });
}

