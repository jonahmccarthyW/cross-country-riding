// The daily course's leaderboard, from this device's side: its best ride of the day, sent to the server.
import { type DailyBoard, type DailyRide, total } from '../../shared/daily';
import { storedJson } from '../stored';

const deviceId = storedJson<string>('steeplechase.device', (raw) => (typeof raw === 'string' ? raw : ''));

/** This device's id for the leaderboard: random, made the first time it's needed. */
function myId(): string {
  let id = deviceId.load();
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    deviceId.save(id);
  }
  return id;
}

export type DailyBest = Omit<DailyRide, 'id'>;

const saved = storedJson<DailyBest | null>('steeplechase.daily', (raw) => {
  const r = raw as DailyBest | null;
  return r && typeof r.day === 'string' && typeof r.name === 'string' && Number.isFinite(r.time) && Number.isFinite(r.penalty) ? r : null;
});

/** This device's best ride on that day's course, or null. */
export function dailyBest(day: string): DailyBest | null {
  const best = saved.load();
  return best?.day === day ? best : null;
}

/** Keeps the ride if it's the best of its day so far. Returns the best. */
export function keepBest(ride: DailyBest): DailyBest {
  const old = dailyBest(ride.day);
  if (old && total(old) <= total(ride)) return old;
  saved.save(ride);
  return ride;
}

/**
 * That day's leaderboard, or null if the server can't be reached. Sends this device's best along each
 * time, so the board fills up again if the server has lost it.
 */
export async function dailyBoard(day: string): Promise<DailyBoard | null> {
  const id = myId();
  const best = dailyBest(day);
  try {
    if (best) {
      const res = await fetch('/api/daily', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...best, id }) });
      if (res.ok) return (await res.json()) as DailyBoard;
    }
    const res = await fetch(`/api/daily?id=${id}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const board = (await res.json()) as DailyBoard;
    return board.day === day ? board : null;
  } catch {
    return null;
  }
}
