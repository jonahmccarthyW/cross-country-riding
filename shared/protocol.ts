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

export type ClientMsg =
  | { t: 'join'; name: string; horse: HorseChoice }
  /** Pick a different horse (used from the next race). */
  | { t: 'horse'; horse: HorseChoice }
  | { t: 'start' }
  | { t: 'settings'; settings: CourseSettings }
  /** Leave the current race (counts as not finished). */
  | { t: 'withdraw' }
  /** Host only: stop the race for everyone. */
  | { t: 'cancel' }
  | ({ t: 'state' } & Snapshot)
  | { t: 'finish'; time: number; penalty: number };

export type ServerMsg =
  | { t: 'welcome'; id: number }
  | { t: 'lobby'; players: PlayerInfo[]; hostId: number | null; phase: ServerPhase; settings: CourseSettings }
  | { t: 'countdown'; seed: number; settings: CourseSettings; racers: PlayerInfo[] }
  | ({ t: 'state'; id: number } & Snapshot)
  | { t: 'results'; results: ResultRow[] }
  /** The host cancelled the race: everyone back to the lobby. */
  | { t: 'cancelled' };
