// Runs a Ride Together mission for one room: the screens between stages, each stage's fight, and the awards.
// The room itself is server.ts's, the same as for a race; where the riders are comes from their races' messages.
import { MISSIONS, type Award, type CoopServerMsg, type StageAt } from '../../shared/coop.ts';
import type { WeaponId } from '../../shared/kit.ts';
import { Fight, newRider, newScore, type Score } from './fight.ts';

const TICK_MS = 1000 / 15;
const BREAK_SECS = 14; // to read what's next and pick a weapon
const RETRY_SECS = 8;
const COUNTDOWN_MS = 3000;
const MISSION_MS = 45 * 60 * 1000; // nobody's playing any more

export interface CoopRider {
  id: number;
  name: string;
  weapon: WeaponId;
}

export interface CoopRoom {
  say(msg: CoopServerMsg): void;
  /** Send everyone off on this stage: who's riding, and where they stand. */
  begin(at: StageAt): CoopRider[];
  /** Tell just this one. */
  tell(id: number, msg: CoopServerMsg): void;
  /** The mission is over. */
  end(): void;
}

export interface Coop {
  /** The fight, once it's on. */
  fight(): Fight | null;
  /** One more rider: into the fight that's on (true), or else from the next stage. */
  join(rider: CoopRider): boolean;
  leave(id: number): void;
  stop(): void;
}

export function startCoop(room: CoopRoom, { mission, stage: from }: StageAt): Coop {
  const { stages } = MISSIONS[mission];
  const began = Date.now();
  const scores = new Map<number, { name: string; score: Score }>();
  let stage = from;
  let retries = 0;
  /** How often they've lost the stage they're on: it gets easier each time. */
  let losses = 0;
  let secs = 0;
  let fight: Fight | null = null;
  /** What they were told of this break, and when the stage after it starts. */
  let resting: Extract<CoopServerMsg, { t: 'coop-break' }>;
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ticker: ReturnType<typeof setInterval> | undefined;

  const rest = (why: 'intro' | 'clear' | 'retry', note = '') => {
    if (Date.now() - began > MISSION_MS) return room.end();
    const wait = why === 'retry' ? RETRY_SECS : BREAK_SECS;
    next = Date.now() + wait * 1000;
    resting = { t: 'coop-break', why, mission, stage, secs: wait, note };
    room.say(resting);
    timer = setTimeout(ride, wait * 1000);
  };

  const rider = ({ id, name, weapon }: CoopRider) => {
    const mine = scores.get(id) ?? { name, score: newScore() };
    scores.set(id, mine);
    return newRider(id, name, weapon, 0, 0, mine.score);
  };

  const ride = () => {
    const riders = room.begin({ mission, stage }).map(rider);
    const now = (fight = new Fight(stages[stage], riders, room.say, Math.random, losses));
    timer = setTimeout(() => {
      let last = performance.now();
      ticker = setInterval(() => {
        const t = performance.now();
        now.step(Math.min(0.2, (t - last) / 1000));
        last = t;
        room.say(now.picture());
        if (now.over) done(now);
      }, TICK_MS);
    }, COUNTDOWN_MS);
  };

  const done = (was: Fight) => {
    clearInterval(ticker);
    fight = null;
    secs += was.time;
    if (was.over === 'lost') {
      losses++;
      retries++;
      return rest('retry', was.note);
    }
    losses = 0;
    stage++;
    if (stage < stages.length) return rest('clear');
    room.say({ t: 'coop-end', mission, secs: Math.round(secs), tries: retries, awards: awards([...scores.values()]) });
    room.end();
  };

  rest('intro');
  return {
    fight: () => fight,
    join: (r) => {
      if (!fight) room.tell(r.id, { ...resting, secs: Math.max(0, Math.round((next - Date.now()) / 1000)) });
      // The way's open and they're riding out: not worth starting now.
      if (!fight || fight.open) return false;
      fight.join(rider(r));
      return true;
    },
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

