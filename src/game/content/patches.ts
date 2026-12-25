// How ice and mud patches look. To add a patch type: add it in src/sim/content/patches and here.

export interface PatchLook {
  colour: string;
  opacity: number;
  /** Very shiny (ice) or just wet (mud). */
  shininess: number;
}

export const PATCH_LOOKS: Record<string, PatchLook> = {
  ice: { colour: '#d6ecf7', opacity: 0.85, shininess: 80 },
  mud: { colour: '#3b2818', opacity: 0.97, shininess: 25 },
};
