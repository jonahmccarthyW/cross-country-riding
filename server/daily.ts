// The daily courses' leaderboards, one for each race: each device's best ride of the day. Kept in a small file, so a restart
// doesn't lose it, and only for today and yesterday (for rides that finish just after midnight).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { type DailyBoard, dailyCourse, type DailyRace, type DailyRide, dayOf, total } from '../shared/daily.ts';

const DAY_MS = 86_400_000;
const TOP = 10; // rows shown
const MAX_RIDERS = 2000; // a race
const MAX_RIDERS_PER_NET = 40; // a whole school can share one address
const SAVE_AFTER_MS = 1000;
/** Nobody rides faster than this (m/s): a downhill gallop straight after a perfect jump. */
const TOP_SPEED = 22;

interface Entry {
  name: string;
  time: number;
  penalty: number;
  net: string;
}

/** A race's key: its day comes first. */
const keyOf = (day: string, race: DailyRace) => `${day}:${race}`;

export class DailyBoards {
  /** Race (see keyOf), then device id. */
  private races = new Map<string, Map<string, Entry>>();
  private saving: ReturnType<typeof setTimeout> | null = null;
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, Entry>>;
      this.races = new Map(Object.entries(saved).map(([key, riders]) => [key, new Map(Object.entries(riders))]));
    } catch {
      // nothing saved yet
    }
  }

  private open(day: string): boolean {
    const now = Date.now();
    return day === dayOf(now) || day === dayOf(now - DAY_MS);
  }

  /** The names on a race's board, other than this device's own. */
  names(day: string, race: DailyRace, id: string): string[] {
    return [...(this.races.get(keyOf(day, race)) ?? [])].filter(([k]) => k !== id).map(([, e]) => e.name);
  }

  /** Put a ride on its race's board if it's this device's best. False if it can't be real, or there's no room. */
  add(ride: DailyRide, net: string): boolean {
    if (!this.open(ride.day) || ride.time < dailyCourse(ride.day, ride.race).settings.length / TOP_SPEED) return false;
    const key = keyOf(ride.day, ride.race);
    const riders = this.races.get(key) ?? new Map<string, Entry>();
    const old = riders.get(ride.id);
    if (old && total(old) <= total(ride)) return true;
    if (!old && (riders.size >= MAX_RIDERS || [...riders.values()].filter((e) => e.net === net).length >= MAX_RIDERS_PER_NET)) return false;
    riders.set(ride.id, { name: ride.name, time: ride.time, penalty: ride.penalty, net });
    this.races.set(key, riders);
    for (const k of this.races.keys()) if (!this.open(k.split(':')[0])) this.races.delete(k);
    this.save();
    return true;
  }

  /** A race's best rides, and this device's own if it's further down. */
  board(day: string, race: DailyRace, id: string): DailyBoard {
    const riders = [...(this.races.get(keyOf(day, race)) ?? [])].sort(([, a], [, b]) => total(a) - total(b));
    const rows = riders.map(([k, e], i) => ({ place: i + 1, name: e.name, time: e.time, penalty: e.penalty, you: k === id }));
    return { day, race, riders: rows.length, rows: rows.filter((r) => r.place <= TOP || r.you) };
  }

  private save(): void {
    this.saving ??= setTimeout(() => {
      this.saving = null;
      try {
        mkdirSync(dirname(this.file), { recursive: true });
        writeFileSync(this.file, JSON.stringify(Object.fromEntries([...this.races].map(([key, riders]) => [key, Object.fromEntries(riders)]))));
      } catch (e) {
        console.error('Could not save the daily leaderboard:', e instanceof Error ? e.message : e);
      }
    }, SAVE_AFTER_MS);
  }
}
