import type { JSX } from 'react';
import type { Obstacle } from '../../../sim/course';
import type { Look } from './parts';

/** One way a fence type can be built. */
export interface FenceStyle {
  /** Shown as you ride up to it. */
  name: string;
  /** What it looks made of: fences near each other are never made of the same thing (see fenceCards). */
  made: string;
  /** Drawn centred on the fence, on its take-off ground; `w` is its width. */
  Mesh: (props: { o: Obstacle; w: number; look: Look }) => JSX.Element;
}

/**
 * How a fence type looks. Every style fills the same solid shape the sim uses, so they all jump the
 * same. Cross-country types need three or more differently made styles, others two.
 */
export interface ObstacleLook {
  styles: FenceStyle[];
  /** Height of its highest point above the take-off ground (for the flags). Default: its height, at least 0.5. */
  top?: (o: Obstacle) => number;
}
