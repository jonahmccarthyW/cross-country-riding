// Every kind of prop. To add one: make a file with its PropDef, then add it to this list.
import { bush } from './bush';
import { building, flagpost, spectator } from './people';
import { rock } from './rock';
import { birch, oak, pine } from './trees';
import type { PropDef } from './types';

const ALL: PropDef[] = [oak, pine, birch, rock, bush, spectator, flagpost, building];

export const PROPS: Record<string, PropDef> = Object.fromEntries(ALL.map((d) => [d.id, d]));
export type { Prop, PropDef } from './types';
