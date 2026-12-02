// Network messages shared by client and server. Types only (no runtime code),
// so Node can run the server with native type stripping.
import type { HorseChoice } from './horses.ts';
import type { CourseSettings } from './settings.ts';

export interface PlayerInfo {
  id: number;
  name: string;
  horse: HorseChoice;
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

export type ServerPhase = 'lobby' | 'racing';

/**
 * Online (Render) only: the vote to hand the host role to the next player, as one player sees it.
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
  | { t: 'create'; name: string; horse: HorseChoice }
  /** Join the room with this code. */
  | { t: 'join'; code: string; name: string; horse: HorseChoice }
  /** Pick a different horse (used from the next race). */
  | { t: 'horse'; horse: HorseChoice }
  | { t: 'start' }
  | { t: 'settings'; settings: CourseSettings }
  /** Leave the current race (counts as not finished). */
  | { t: 'withdraw' }
  /** Host only: stop the race for everyone. */
  | { t: 'cancel' }
  /** Online (Render) only: vote for a new host, or take the vote back. */
  | { t: 'vote-host' }
  | ({ t: 'state' } & Snapshot)
  /** I kicked this racer (my game found them in reach; the server checks it too). */
  | { t: 'kick'; target: number }
  | { t: 'finish'; time: number; penalty: number };

export type ServerMsg =
  | { t: 'welcome'; id: number; code: string }
  | { t: 'lobby'; code: string; players: PlayerInfo[]; hostId: number | null; phase: ServerPhase; settings: CourseSettings; vote: HostVote | null }
  | { t: 'countdown'; seed: number; settings: CourseSettings; racers: PlayerInfo[] }
  | ({ t: 'state'; id: number } & Snapshot)
  /** Racer `by`, at (x, z), kicked racer `target`. Everyone sees the kick; the target's game is knocked away. */
  | { t: 'kick'; by: number; target: number; x: number; z: number }
  | { t: 'results'; results: ResultRow[] }
  /** The host cancelled the race: everyone back to the lobby. */
  | { t: 'cancelled' }
  /** For this player only, such as why the server ignored a button. */
  | { t: 'notice'; message: string }
  /** The server turned this connection away (no such room, the room is full); it closes next. */
  | { t: 'error'; message: string };
