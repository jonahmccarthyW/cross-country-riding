// How ice and mud patches look. To add a patch type: add it in src/sim/content/patches and here.

export interface PatchLook {
  colour: string;
  opacity: number;
  /** Shiny (ice) or dull (mud). */
  shininess: number;
}

export const PATCH_LOOKS: Record<string, PatchLook> = {
  ice: { colour: '#d6ecf7', opacity: 0.85, shininess: 80 },
  mud: { colour: '#5a4330', opacity: 0.92, shininess: 4 },
};
