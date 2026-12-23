// The daily course's leaderboard: each device's best ride of the day. Kept in a small file, so a restart
// doesn't lose it, and only for today and yesterday (for rides that finish just after midnight).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { type DailyBoard, dailyCourse, type DailyRide, dayOf, total } from '../shared/daily.ts';

const DAY_MS = 86_400_000;
const TOP = 10; // rows shown
const MAX_RIDERS = 2000; // a day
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

export class DailyBoards {
  /** Day, then device id. */
  private days = new Map<string, Map<string, Entry>>();
  private saving: ReturnType<typeof setTimeout> | null = null;
  private readonly file: string;

  constructor(file: string) {
    this.file = file;
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8')) as Record<string, Record<string, Entry>>;
      this.days = new Map(Object.entries(saved).map(([day, riders]) => [day, new Map(Object.entries(riders))]));
    } catch {
      // nothing saved yet
    }
  }

  private open(day: string): boolean {
    const now = Date.now();
    return day === dayOf(now) || day === dayOf(now - DAY_MS);
  }

  /** The names on a day's board, other than this device's own. */
  names(day: string, id: string): string[] {
    return [...(this.days.get(day) ?? [])].filter(([k]) => k !== id).map(([, e]) => e.name);
  }

  /** Put a ride on its day's board if it's this device's best. False if it can't be real, or there's no room. */
  add(ride: DailyRide, net: string): boolean {
    if (!this.open(ride.day) || ride.time < dailyCourse(ride.day).settings.length / TOP_SPEED) return false;
    const riders = this.days.get(ride.day) ?? new Map<string, Entry>();
    const old = riders.get(ride.id);
    if (old && total(old) <= total(ride)) return true;
    if (!old && (riders.size >= MAX_RIDERS || [...riders.values()].filter((e) => e.net === net).length >= MAX_RIDERS_PER_NET)) return false;
    riders.set(ride.id, { name: ride.name, time: ride.time, penalty: ride.penalty, net });
    this.days.set(ride.day, riders);
    for (const day of this.days.keys()) if (!this.open(day)) this.days.delete(day);
    this.save();
    return true;
  }

  /** A day's best rides, and this device's own if it's further down. */
  board(day: string, id: string): DailyBoard {
    const riders = [...(this.days.get(day) ?? [])].sort(([, a], [, b]) => total(a) - total(b));
    const rows = riders.map(([k, e], i) => ({ place: i + 1, name: e.name, time: e.time, penalty: e.penalty, you: k === id }));
    return { day, riders: rows.length, rows: rows.filter((r) => r.place <= TOP || r.you) };
  }

  private save(): void {
    this.saving ??= setTimeout(() => {
      this.saving = null;
      try {
        mkdirSync(dirname(this.file), { recursive: true });
        writeFileSync(this.file, JSON.stringify(Object.fromEntries([...this.days].map(([day, riders]) => [day, Object.fromEntries(riders)]))));
      } catch (e) {
        console.error('Could not save the daily leaderboard:', e instanceof Error ? e.message : e);
      }
    }, SAVE_AFTER_MS);
  }
}
