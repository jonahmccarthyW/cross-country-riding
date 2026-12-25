// Network messages shared by client and server. Types only (no runtime code),
// so Node can run the server with native type stripping.
import type { CoopClientMsg, CoopServerMsg, StageAt } from './coop.ts';
import type { HorseChoice } from './horses.ts';
import type { Blow, Riding } from './joust.ts';
import type { Kit } from './kit.ts';
import type { RiderId } from './riders.ts';
import type { CourseSettings } from './settings.ts';

export interface PlayerInfo {
  id: number;
  name: string;
  horse: HorseChoice;
  rider: RiderId;
  kit: Kit;
}

/** Where a horse stands: on the ground at (x, z), facing h. */
export interface Spot {
  x: number;
  y: number;
  z: number;
  h: number;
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
  /** On foot, riding double or knocked off: where their own horse is waiting (ground height, heading). */
  hx?: number;
  hy?: number;
  hz?: number;
  hh?: number;
  /** Riding double: whose horse they're on. */
  c?: number;
  /** In the air (Ride Together: over the top of what's on the ground). */
  j?: 1;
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
export type RoomGame = 'race' | 'joust' | 'coop';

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
  | { t: 'create'; game: RoomGame; name: string; horse: HorseChoice; rider: RiderId; kit: Kit }
  /** Join the room with this code. */
  | { t: 'join'; code: string; name: string; horse: HorseChoice; rider: RiderId; kit: Kit }
  /** Pick a different horse (used from the next race). */
  | { t: 'horse'; horse: HorseChoice }
  /** Pick a different rider (used from the next race). */
  | { t: 'rider'; rider: RiderId }
  /** Pick a different weapon or armour (used from the next race). */
  | { t: 'kit'; kit: Kit }
  /** On foot, beside this racer's horse: climb on behind them. */
  | { t: 'mount'; target: number }
  /** On foot, beside this racer's horse while they're off it: take it. */
  | { t: 'steal'; target: number }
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
  /** I used my weapon, on this racer if there's one (checked the same way), or this animal or person (by its number on the course). */
  | { t: 'attack'; target: number | null; animal: number | null }
  | { t: 'finish'; time: number; penalty: number }
  /** Jousting: where my knight is this pass... */
  | ({ t: 'ride'; pass: number } & Riding)
  /** ...and as my lance lands. */
  | ({ t: 'strike'; pass: number } & Riding)
  | CoopClientMsg;

export type ServerMsg =
  | { t: 'welcome'; id: number; code: string }
  | { t: 'lobby'; game: RoomGame; code: string; players: PlayerInfo[]; hostId: number | null; phase: ServerPhase; settings: CourseSettings; /** Ride Together: where it starts. */ from: StageAt; vote: HostVote }
  | { t: 'countdown'; seed: number; settings: CourseSettings; racers: PlayerInfo[]; /** Ride Together: which stage. */ coop?: StageAt }
  /** Ride Together: a friend has jumped in, from the start line. */
  | { t: 'joined'; racer: PlayerInfo }
  | ({ t: 'state'; id: number } & Snapshot)
  /** Racer `by`, at (x, z), kicked racer `target`. Everyone sees the kick; the target's game is knocked away. */
  | { t: 'kick'; by: number; target: number; x: number; z: number }
  /** Racer `by`, at (x, z), used their weapon. It takes timeToHit to land; the target's game does the rest. */
  | { t: 'attack'; by: number; target: number | null; animal: number | null; x: number; z: number }
  /** Racer `id` took `from`'s horse, and theirs is `from`'s now: the two are swapped. Where each horse is standing. */
  | { t: 'steal'; id: number; from: number; taken: Spot; left: Spot }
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
  | CoopServerMsg
  /** The host cancelled the race: everyone back to the lobby. */
  | { t: 'cancelled' }
  /** For this player only, such as why the server ignored a button. */
  | { t: 'notice'; message: string }
  /** The server turned this connection away (no such room, the room is full, the host removed you); it closes next. */
  | { t: 'error'; message: string };
