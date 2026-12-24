// A joust against another player, as this game sees it: my knight is ridden here, theirs follows what
// their game says, and the server judges the blows and starts each pass.
import type { ClientMsg, PlayerInfo, ServerMsg } from '../../shared/protocol';
import { CONTACT_GAP, createBout, gapOf, nextPass, type Bout } from './sim';

const SEND_GAP = 1 / 20; // s between saying where my knight is
/** How much of the way to where they say they are, each time they say it. */
const CATCH_UP = 0.3;

export interface Duel {
  /** When it began: tells one bout from the next. */
  startedAt: number;
  bout: Bout;
  myId: number;
  foe: PlayerInfo;
  /** They left, so I won. */
  left: boolean;
  send: (msg: ClientMsg) => void;
  lastSent: number;
  /** The last pass my lance landed in. */
  struck: number;
}

type Msg<T extends ServerMsg['t']> = Extract<ServerMsg, { t: T }>;

export function createDuel(myId: number, knights: PlayerInfo[], send: Duel['send']): Duel | null {
  const foe = knights.find((k) => k.id !== myId);
  if (!foe || knights.length !== 2) return null;
  return { startedAt: performance.now(), bout: createBout(null, Math.floor(Math.random() * 2 ** 31)), myId, foe, left: false, send, lastSent: -Infinity, struck: 0 };
}

/** News from the server. */
export function hear(duel: Duel, msg: Msg<'joust' | 'ride' | 'blows' | 'joust-over'>): void {
  const b = duel.bout;
  switch (msg.t) {
    case 'joust':
      if (msg.pass > b.pass) nextPass(b);
      break;
    case 'ride': {
      if (msg.pass !== b.pass || b.phase !== 'charge') break;
      const { foe } = b;
      foe.speed = msg.speed;
      foe.d += (msg.d - foe.d) * CATCH_UP;
      foe.aimX = msg.x;
      foe.aimY = msg.y;
      foe.brace = msg.bracing ? 1 : 0;
      break;
    }
    case 'blows':
      if (msg.pass !== b.pass) break;
      if (b.phase !== 'past') {
        // My game is behind: bring them level.
        b.foe.d += Math.max(0, gapOf(b) - CONTACT_GAP);
        b.phase = 'past';
        b.t = 0;
      }
      for (const { id, points, blow } of msg.blows) Object.assign(id === duel.myId ? b.me : b.foe, { points, blow });
      break;
    case 'joust-over':
      duel.left = msg.left;
      b.won = msg.winner === duel.myId;
      b.phase = 'over';
      b.t = 0;
      break;
  }
}

/** Tell the other player and the server where my knight is; called every frame. `now`: s. */
export function report(duel: Duel, now: number): void {
  const b = duel.bout;
  const landed = b.phase === 'past' && !b.me.blow && duel.struck !== b.pass;
  if (!landed && (b.phase !== 'charge' || now - duel.lastSent < SEND_GAP)) return;
  duel.lastSent = now;
  if (landed) duel.struck = b.pass;
  const { d, speed, x, y, brace } = b.me;
  duel.send({ t: landed ? 'strike' : 'ride', pass: b.pass, d, speed, x, y, bracing: brace > 0 });
}
