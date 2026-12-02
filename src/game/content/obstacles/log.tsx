import { Log } from './parts';
import type { ObstacleLook } from './types';

export const log: ObstacleLook = {
  Mesh: ({ o, w, look }) => <Log w={w} r={o.height / 2} y={o.height / 2} look={look} />,
};
