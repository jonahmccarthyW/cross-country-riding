// Course settings chosen by the host in the lobby. Shared by client and
// server (runtime code, no imports, erasable TypeScript only).

export type CourseKind = 'steeplechase' | 'xc';

export interface CourseSettings {
  kind: CourseKind;
  /** Course length in metres. */
  length: number;
  /** Obstacle frequency level, 1 (very few) to 5 (lots). */
  obstacles: number;
  /** Route curviness level, 0 (straight) to 6 (extreme). */
  curves: number;
  /** Terrain level for cross country, 0 (gentle) to 6 (extreme). */
  hills: number;
}

type NumericSetting = Exclude<keyof CourseSettings, 'kind'>;

export const DEFAULT_SETTINGS: CourseSettings = { kind: 'steeplechase', length: 1200, obstacles: 3, curves: 2, hills: 2 };

export const SETTING_LIMITS: Record<NumericSetting, { min: number; max: number; step: number }> = {
  length: { min: 600, max: 2400, step: 200 },
  obstacles: { min: 1, max: 5, step: 1 },
  curves: { min: 0, max: 6, step: 1 },
  hills: { min: 0, max: 6, step: 1 },
};

export const KIND_LABELS: Record<CourseKind, string> = { steeplechase: 'Steeplechase', xc: 'Cross country' };
export const OBSTACLE_LABELS = ['Very few', 'Few', 'Normal', 'Many', 'Lots'];
export const CURVE_LABELS = ['Straight', 'Gentle', 'Normal', 'Twisty', 'Wild', 'Very wild', 'Extreme'];
export const HILL_LABELS = ['Gentle', 'Rolling', 'Hilly', 'Steep', 'Mountain', 'Alpine', 'Extreme'];

function clampOne(key: NumericSetting, raw: unknown): number {
  const { min, max, step } = SETTING_LIMITS[key];
  const v = typeof raw === 'number' && Number.isFinite(raw) ? raw : DEFAULT_SETTINGS[key];
  const snapped = min + Math.round((v - min) / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

/** Makes any input (e.g. from the network) into valid settings. */
export function clampSettings(raw: unknown): CourseSettings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof CourseSettings, unknown>>;
  return {
    kind: r.kind === 'xc' ? 'xc' : 'steeplechase',
    length: clampOne('length', r.length),
    obstacles: clampOne('obstacles', r.obstacles),
    curves: clampOne('curves', r.curves),
    hills: clampOne('hills', r.hills),
  };
}
