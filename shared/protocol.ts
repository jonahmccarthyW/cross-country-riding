// Network messages shared by client and server. Types only (no runtime code),
// so Node can run the server with native type stripping.
import type { HorseChoice } from './horses.ts';
import type { Blow, Riding } from './joust.ts';
import type { RiderId } from './riders.ts';
import type { CourseSettings } from './settings.ts';

export interface PlayerInfo {
  id: number;
  name: string;
  horse: HorseChoice;
  rider: RiderId;
}

/** One position sample of a horse, in race time (seconds since GO). */
export interface Snapshot {
  /** race time */
  rt: number;
  x: number;
  y: number;
  z: number;
  /** heading */
  h: number;
  /** speed */
  s: number;
  /** penalty seconds so far */
  p: number;
  /** 0 riding, 1 on foot, 2 riding double, 3 thrown off (absent = riding). x... are the rider's when on foot. */
  m?: number;
  /** On foot or riding double: where their own horse is waiting (ground height, heading). */
  hx?: number;
  hy?: number;
  hz?: number;
  hh?: number;
  /** Riding double: whose horse they're on. */
  c?: number;
}

export interface ResultRow {
  id: number;
  name: string;
  /** null until the player finishes. */
  time: number | null;
  /** Penalty seconds; final time = time + penalty. */
  penalty: number;
  /** Left the race (or disconnected) before finishing. */
  left: boolean;
}

/** What a room is for. */
export type RoomGame = 'race' | 'joust';

export type ServerPhase = 'lobby' | 'racing';

/**
 * The vote to hand the host role to the next player, as one player sees it.
 * Counted by network, so several tabs or phones on one network have one vote between them.
 */
export interface HostVote {
  /** Votes so far. */
  count: number;
  /** Votes it takes: a majority of the networks that may vote. */
  needed: number;
  /** False for the host, and for players on the host's own network. */
  canVote: boolean;
  /** This player has voted. */
  voted: boolean;
}

export type ClientMsg =
  /** Make a new room and be its host (and a player in it). */
  | { t: 'create'; game: RoomGame; name: string; horse: HorseChoice; rider: RiderId }
  /** Join the room with this code. */
  | { t: 'join'; code: string; name: string; horse: HorseChoice; rider: RiderId }
  /** Pick a different horse (used from the next race). */
  | { t: 'horse'; horse: HorseChoice }
  /** Pick a different rider (used from the next race). */
  | { t: 'rider'; rider: RiderId }
  /** On foot, beside this racer's horse: climb on behind them. */
  | { t: 'mount'; target: number }
  /** Get off the horse I'm riding double on. */
  | { t: 'dismount' }
  | { t: 'start' }
  | { t: 'settings'; settings: CourseSettings }
  /** Host only: change the room's code. */
  | { t: 'code'; code: string }
  /** Leave the current race (counts as not finished). */
  | { t: 'withdraw' }
  /** Host only: stop the race for everyone. */
  | { t: 'cancel' }
  /** Host only: put this player out of the room, and out of the race if one is on. */
  | { t: 'remove'; id: number }
  /** Vote for a new host, or take the vote back. */
  | { t: 'vote-host' }
  | ({ t: 'state' } & Snapshot)
  /** I kicked this racer (my game found them in reach; the server checks it too). */
  | { t: 'kick'; target: number }
  | { t: 'finish'; time: number; penalty: number }
  /** Jousting: where my knight is this pass... */
  | ({ t: 'ride'; pass: number } & Riding)
  /** ...and as my lance lands. */
  | ({ t: 'strike'; pass: number } & Riding);

export type ServerMsg =
  | { t: 'welcome'; id: number; code: string }
  | { t: 'lobby'; game: RoomGame; code: string; players: PlayerInfo[]; hostId: number | null; phase: ServerPhase; settings: CourseSettings; vote: HostVote }
  | { t: 'countdown'; seed: number; settings: CourseSettings; racers: PlayerInfo[] }
  | ({ t: 'state'; id: number } & Snapshot)
  /** Racer `by`, at (x, z), kicked racer `target`. Everyone sees the kick; the target's game is knocked away. */
  | { t: 'kick'; by: number; target: number; x: number; z: number }
  /** Racer `id` is now riding double on `carrier`'s horse. */
  | { t: 'mount'; id: number; carrier: number }
  /** Racer `id` got off (or fell off) the horse they were riding double on. */
  | { t: 'dismount'; id: number }
  | { t: 'results'; results: ResultRow[] }
  /** Jousting: line up for this pass (1: a new bout). */
  | { t: 'joust'; pass: number; knights: PlayerInfo[] }
  | ({ t: 'ride'; id: number; pass: number } & Riding)
  /** What each knight's lance did, and their score now. */
  | { t: 'blows'; pass: number; blows: { id: number; points: number; blow: Blow }[] }
  /** `left`: the other player has gone. */
  | { t: 'joust-over'; winner: number; left: boolean }
  /** The host cancelled the race: everyone back to the lobby. */
  | { t: 'cancelled' }
  /** For this player only, such as why the server ignored a button. */
  | { t: 'notice'; message: string }
  /** The server turned this connection away (no such room, the room is full, the host removed you); it closes next. */
  | { t: 'error'; message: string };
