import { BeadRow, savedLook } from './Bead';

/** The name of the game, with a few beads. */
export function Title() {
  return (
    <h1>
      <BeadRow look={savedLook.load()} count={6} />
      Mancala
    </h1>
  );
}
