// Graphics quality: High (shadows, dense grass, crowds) or Low (for older phones). Saved on the device.

export type Quality = 'high' | 'low';

const KEY = 'steeplechase.quality';

export interface QualitySettings {
  shadows: boolean;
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
  high: { shadows: true, shadowMapSize: 2048, dpr: 2, grassPerMetre: 7, scenery: 1, spectators: 260, particles: 320 },
  low: { shadows: false, shadowMapSize: 1024, dpr: 1.25, grassPerMetre: 2, scenery: 0.5, spectators: 90, particles: 120 },
};

export function loadQuality(): Quality {
  try {
    return localStorage.getItem(KEY) === 'low' ? 'low' : 'high';
  } catch {
    return 'high';
  }
}

export function saveQuality(q: Quality): void {
  try {
    localStorage.setItem(KEY, q);
  } catch {
    // storage unavailable: choice lasts this visit only
  }
}
