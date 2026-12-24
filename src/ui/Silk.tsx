import type { CSSProperties } from 'react';
import { RIDER_COLOURS, type Pattern, type RiderColour } from '../../shared/riders';

/** A piece of a jockey's silks (the patterns are in styles.css). */
export function Silk({ pattern, silks, accent }: { pattern: Pattern; silks: RiderColour; accent: RiderColour }) {
  return <span className="silk" data-pattern={pattern} style={{ '--a': RIDER_COLOURS[silks], '--b': RIDER_COLOURS[accent] } as CSSProperties} />;
}
