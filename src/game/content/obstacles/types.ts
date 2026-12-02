import type { JSX } from 'react';
import type { Obstacle } from '../../../sim/course';
import type { Look } from './parts';

/** How a fence type looks. Drawn centred on the fence, on its take-off ground; `w` is its width. */
export interface ObstacleLook {
  Mesh: (props: { o: Obstacle; w: number; look: Look }) => JSX.Element;
  /** Height of its highest point above the take-off ground (for the flags). Default: its height, at least 0.5. */
  top?: (o: Obstacle) => number;
}
