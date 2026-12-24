// A joust between two players. Each player's own game rides their knight, so the controls feel instant;
// this passes on where each knight is, judges the blows, keeps the score and starts each pass. The room
// (code, players, lobby) is server.ts's, the same as for a race.
import { land, MAX_AIM, PLAYER_SEAT, settle, START_GAP, TOP_SPEED, type Blow, type Riding } from '../shared/joust.ts';
import type { PlayerInfo, ServerMsg } from '../shared/protocol.ts';

const PASS_MS = 45_000; // a pass takes under 20 s; by now someone's game has stopped
const LATE_MS = 1500; // after one lance lands, how long to wait for the other player's
const REST_MS = 6000; // from the blows to the next pass, or the result

interface Knight {
  info: PlayerInfo;
  points: number;
  /** Last heard of, this pass. */
  last: Riding | null;
  struck: boolean;
  blow: Blow | null;
}

export interface Joust {
  /** Where a knight is; `struck`: their lance has just landed. */
  ride(id: number, pass: unknown, riding: Riding, struck: boolean): void;
  /** This player is out: the other one wins. */
  leave(id: number): void;
  /** Stop its timers. */
  stop(): void;
}

/** What a client says about its knight, if it could be true. */
export function readRiding(msg: Record<keyof Riding, unknown>, inRange: (v: unknown, min: number, max: number) => v is number): Riding | null {
  const { d, speed, x, y, bracing } = msg;
  if (!inRange(d, 0, START_GAP * 2) || !inRange(speed, 0, TOP_SPEED) || !inRange(x, -MAX_AIM, MAX_AIM) || !inRange(y, -MAX_AIM, MAX_AIM)) return null;
  return { d, speed, x, y, bracing: bracing === true };
}

export function startJoust(players: PlayerInfo[], send: (msg: ServerMsg, except?: number) => void, onOver: () => void): Joust {
  const knights = players.map((info): Knight => ({ info, points: 0, last: null, struck: false, blow: null }));
  const [a, b] = knights;
  let pass = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let riding = false;

  const wait = (ms: number, then: () => void) => {
    clearTimeout(timer);
    timer = setTimeout(then, ms);
  };
  const nextPass = () => {
    pass++;
    riding = true;
    for (const k of knights) Object.assign(k, { last: null, struck: false, blow: null });
    send({ t: 'joust', pass, knights: knights.map((k) => k.info) });
    wait(PASS_MS, judge);
  };
  const over = (winner: Knight, left: boolean) => {
    riding = false;
    clearTimeout(timer);
    send({ t: 'joust-over', winner: winner.info.id, left });
    onOver();
  };
  const judge = () => {
    riding = false;
    for (const [by, on] of [[a, b], [b, a]]) {
      // Never heard from: they miss, and sit there.
      by.blow = land(by.last ?? { x: MAX_AIM, y: MAX_AIM, speed: 0 }, { seat: PLAYER_SEAT, bracing: !!on.last?.bracing }, Math.random());
      by.points += by.blow.points;
    }
    send({ t: 'blows', pass, blows: knights.map((k) => ({ id: k.info.id, points: k.points, blow: k.blow! })) });
    const won = settle(pass, a, b);
    wait(REST_MS, won === null ? nextPass : () => over(won ? a : b, false));
  };

  nextPass();
  return {
    ride(id, of, now, struck) {
      const k = knights.find((k) => k.info.id === id);
      if (!k || !riding || of !== pass || k.struck) return;
      k.last = now;
      k.struck = struck;
      send({ t: 'ride', id, pass, ...now }, id);
      if (!struck) return;
      if (knights.every((k) => k.struck)) judge();
      else wait(LATE_MS, judge);
    },
    leave(id) {
      if (a.info.id === id || b.info.id === id) over(a.info.id === id ? b : a, true);
    },
    stop: () => clearTimeout(timer),
  };
}
