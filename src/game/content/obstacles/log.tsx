import { barStyles } from './bars';
import type { ObstacleLook } from './types';

export const log: ObstacleLook = {
  styles: barStyles({ bark: 'Fallen Oak', hollow: 'Hollow Oak', woodpile: 'Woodpile', straw: 'Straw Bales', boxes: 'White Boxes' }, ({ o, w, look, Bar }) => (
    <Bar w={w} d={o.depth} h={o.height} look={look} />
  )),
};
