import { build, ico } from '../../lowpoly';
import type { PropLook } from './types';

export const bush: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: ico(0.75), color: '#3f6f2e', at: [0, 0.5, 0] },
        { geo: ico(0.6), color: '#477a33', at: [0.6, 0.38, 0.2] },
        { geo: ico(0.55), color: '#3a6629', at: [-0.55, 0.35, -0.1] },
      ]),
    },
  ],
};
