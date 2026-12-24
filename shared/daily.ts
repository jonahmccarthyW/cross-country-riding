// The daily courses: a short and a medium one each day, the same for everyone, worked out from the date
// alone. And their leaderboards' messages. Shared by client and server (runtime code, erasable TypeScript only).
import { BIOME_IDS, SKY_IDS, type CourseSettings } from './settings.ts';

/** The day (UTC, YYYY-MM-DD) at `ms` since 1970: everyone's course changes at the same moment. */
export function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export const DAILY_RACES = ['short', 'medium'] as const;
export type DailyRace = (typeof DAILY_RACES)[number];
export const DAILY_LABELS: Record<DailyRace, string> = { short: 'Short', medium: 'Medium' };
const DAILY_LENGTH: Record<DailyRace, number> = { short: 600, medium: 1200 }; // m

/** A whole number from 0 up to (not including) `n`, always the same for a day and what it's for. */
function roll(day: string, what: string, n: number): number {
  let h = 2166136261;
  for (const c of `${what}:${day}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

export function dailyCourse(date: string, race: DailyRace): { seed: number; settings: CourseSettings } {
  const day = `${race}:${date}`; // each race has its own course
  return {
    seed: 1 + roll(day, 'seed', 999_999),
    settings: {
      kind: roll(day, 'kind', 5) === 0 ? 'steeplechase' : 'xc',
      length: DAILY_LENGTH[race],
      obstacles: 2 + roll(day, 'obstacles', 3),
      curves: 1 + roll(day, 'curves', 3),
      hills: 1 + roll(day, 'hills', 3),
      biome: BIOME_IDS[roll(day, 'biome', BIOME_IDS.length)],
      sky: SKY_IDS[roll(day, 'sky', SKY_IDS.length)],
    },
  };
}

/** What a ride counts as: its time with the penalties on. */
export const total = (r: { time: number; penalty: number }): number => r.time + r.penalty;

/** A finished ride, sent for the leaderboard. */
export interface DailyRide {
  day: string;
  race: DailyRace;
  /** Made up on each device and never shown to anyone, so a better ride replaces that device's last one. */
  id: string;
  name: string;
  time: number;
  penalty: number;
}

export interface DailyRow {
  place: number;
  name: string;
  time: number;
  penalty: number;
  you: boolean;
}

/** The best rides of one of the day's races, and yours if it isn't among them. */
export interface DailyBoard {
  day: string;
  race: DailyRace;
  riders: number;
  rows: DailyRow[];
}
