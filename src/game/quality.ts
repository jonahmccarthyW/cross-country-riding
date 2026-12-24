// Graphics quality: High (shadows, dense grass, crowds) or Low (phones start on it). Saved on the device.

import { stored } from '../stored';

export type Quality = 'high' | 'low';

export interface QualitySettings {
  shadows: boolean;
  /** Full models up close (otherwise the light ones everywhere). */
  detail: boolean;
  shadowMapSize: number;
  /** Max device pixel ratio. */
  dpr: number;
  /** Grass tufts per metre of course. */
  grassPerMetre: number;
  /** Multiplier on trees, bushes and rocks. */
  scenery: number;
  spectators: number;
  particles: number;
}

export const QUALITY: Record<Quality, QualitySettings> = {
  high: { shadows: true, detail: true, shadowMapSize: 2048, dpr: 2, grassPerMetre: 7, scenery: 1, spectators: 260, particles: 320 },
  low: { shadows: false, detail: false, shadowMapSize: 1024, dpr: 1.25, grassPerMetre: 2, scenery: 0.5, spectators: 90, particles: 120 },
};

export const qualitySetting = stored<Quality>('steeplechase.quality', ['high', 'low'], matchMedia('(pointer: coarse)').matches ? 'low' : 'high');
