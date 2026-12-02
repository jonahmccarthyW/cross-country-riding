import { build, cone, cyl, ico } from '../../lowpoly';
import type { PropLook } from './types';

const TRUNK = '#5b4028';

export const oak: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: cyl(0.3, 0.2, 2.6), color: TRUNK, at: [0, 1.3, 0] },
        { geo: ico(1.7), color: '#3f7030', at: [0, 3.6, 0] },
        { geo: ico(1.25), color: '#467a33', at: [1.0, 3.2, 0.3] },
        { geo: ico(1.15), color: '#3a682c', at: [-0.9, 3.3, -0.4] },
        { geo: ico(1.05), color: '#4d8338', at: [0.2, 4.6, 0.2] },
        { geo: ico(0.9), color: '#416f31', at: [-0.2, 3.0, 1.0] },
      ]),
    },
  ],
};

export const pine: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: cyl(0.22, 0.16, 1.6), color: TRUNK, at: [0, 0.8, 0] },
        { geo: cone(1.7, 2.6), color: '#2c5a30', at: [0, 2.4, 0] },
        { geo: cone(1.35, 2.2), color: '#2f6034', at: [0, 3.6, 0], rotY: 0.4 },
        { geo: cone(0.95, 1.8), color: '#336838', at: [0, 4.8, 0], rotY: 0.8 },
      ]),
    },
  ],
};

export const birch: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: cyl(0.14, 0.1, 3.8), color: '#e9e5da', at: [0, 1.9, 0] },
        { geo: cyl(0.145, 0.145, 0.12), color: '#2b2b2b', at: [0, 1.1, 0] },
        { geo: cyl(0.135, 0.135, 0.1), color: '#2b2b2b', at: [0, 2.2, 0] },
        { geo: ico(1.0), color: '#7aa443', at: [0, 4.1, 0], scale: [1, 1.3, 1] },
        { geo: ico(0.75), color: '#86b04a', at: [0.45, 4.8, 0.2] },
        { geo: ico(0.7), color: '#6f9a3c', at: [-0.4, 3.5, 0.3] },
      ]),
    },
  ],
};
