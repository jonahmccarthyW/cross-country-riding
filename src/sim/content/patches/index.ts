// Ground patches: flat areas of the field that change how the horse goes (ice, mud). To add one:
// add it here (and its colour in src/game/content/patches.ts).

export interface PatchDef {
  id: string;
  /** Fastest the horse can go on it (m/s). */
  maxSpeed?: number;
  /** Ice: the horse turns less sharply, slides (speeds up and slows down slowly), and its pace can't be changed. */
  slippery?: boolean;
  /** HUD note while on it. */
  label: string;
}

export interface Patch {
  type: string;
  x: number;
  z: number;
  r: number;
}

const ALL: PatchDef[] = [
  { id: 'ice', slippery: true, label: 'ON ICE!' },
  { id: 'mud', maxSpeed: 7, label: 'DEEP MUD' },
];

export const PATCHES: Record<string, PatchDef> = Object.fromEntries(ALL.map((d) => [d.id, d]));
