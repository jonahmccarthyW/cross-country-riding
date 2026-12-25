// A stage's job. One file per kind in this folder; index.ts lists them all. Each is made anew for a fight and
// keeps its own count of how it's going.
import type { Fight, Rider } from '../fight.ts';

export interface Goal {
  /** Each moment once the fight's on: bring on the mobs, and say when it's done (f.done()). */
  step(dt: number): void;
  /** A free rider wants a rope. */
  grab?(r: Rider): void;
  /** For the players to see: how far along (0..1), and a count out of so many. */
  score(): { part: number; n?: number; of?: number };
  /** Why the stage is lost if what they look after is broken. */
  broken?: string;
}

export type MakeGoal = (f: Fight) => Goal;
