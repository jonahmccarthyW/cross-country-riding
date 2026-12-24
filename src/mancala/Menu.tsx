import type { ReactNode } from 'react';
import { BeadRow, savedLook, savedWood } from './Bead';

/** A screen of buttons under the name of the game and a few beads, in the player's own beads and wood. */
export function Menu({ children }: { children: ReactNode }) {
  return (
    <div className={`mancala menu ${savedWood.load()}`}>
      <h1>
        <BeadRow look={savedLook.load()} count={6} />
        Mancala
      </h1>
      {children}
    </div>
  );
}
