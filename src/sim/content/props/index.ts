// Every kind of prop. To add one: make a file with its PropDef, then add it to this list.
import { bush, drybush, reeds } from './bush';
import { building, flagpost, spectator } from './people';
import { boulder, redrock, rock } from './rock';
import { birch, cactus, deadtree, oak, pine, snowpine } from './trees';
import type { PropDef } from './types';

const ALL: PropDef[] = [oak, pine, birch, snowpine, deadtree, cactus, rock, redrock, boulder, bush, drybush, reeds, spectator, flagpost, building];

export const PROPS: Record<string, PropDef> = Object.fromEntries(ALL.map((d) => [d.id, d]));
export type { Prop, PropDef } from './types';
