// The beads, in the looks a player can choose between. What each look is like is in beads.css.
import type { CSSProperties } from 'react';
import { stored } from '../stored';
import './beads.css';

export const LOOKS = ['brown', 'glass', 'gems', 'two-gems'] as const;
export type Look = (typeof LOOKS)[number];
export const LOOK_NAMES: Record<Look, string> = { glass: 'Glass', brown: 'Brown', gems: 'Gems', 'two-gems': 'Red & blue gems' };
export const savedLook = stored<Look>('mancala.beads', LOOKS);

/** The board's wood. */
export const WOODS = ['light', 'dark'] as const;
export type Wood = (typeof WOODS)[number];
export const savedWood = stored<Wood>('mancala.wood', WOODS);

const COLOURS = ['red', 'blue', 'green', 'gold', 'violet', 'teal'];

/** `id` sets its colour, and which way it lies if it isn't round. */
export function Bead({ id, look, style }: { id: number; look: Look; style?: CSSProperties }) {
  return <i data-marble={id} className={`bead ${look === 'two-gems' ? 'gems two' : look} ${COLOURS[id % COLOURS.length]}`} style={{ ...style, '--tilt': `${((id * 67) % 150) - 75}deg` } as CSSProperties} />;
}

/** A few beads side by side. */
export function BeadRow({ look, count }: { look: Look; count: number }) {
  return (
    <span className="bead-row" aria-hidden>
      {Array.from({ length: count }, (_, id) => (
        <Bead key={id} id={id} look={look} />
      ))}
    </span>
  );
}
