// How each kind of prop looks. To add one: make a file with its PropLook, then add it here.
// Props without a look here (flag posts, building blocks) are drawn by something else.
import { boulder, cactus, deadtree, drybush, redrock, reeds, snowpine } from './biomeProps';
import { bush } from './bush';
import { spectator } from './people';
import { rock } from './rock';
import { birch, oak, pine } from './trees';
import type { PropLook } from './types';

export const PROP_LOOKS: Record<string, PropLook> = { oak, pine, birch, snowpine, deadtree, cactus, rock, redrock, boulder, bush, drybush, reeds, spectator };
export type { PropLook } from './types';
