// The daily courses' leaderboards, from this device's side: its best rides of the day, sent to the server.
import { type DailyBoard, type DailyRace, type DailyRide, total } from '../../shared/daily';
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

const savedBest = (race: DailyRace) =>
  storedJson<DailyBest | null>(`steeplechase.daily.${race}`, (raw) => {
    const r = raw as DailyBest | null;
    return r && r.race === race && typeof r.day === 'string' && typeof r.name === 'string' && Number.isFinite(r.time) && Number.isFinite(r.penalty) ? r : null;
  });
const saved: Record<DailyRace, ReturnType<typeof savedBest>> = { short: savedBest('short'), medium: savedBest('medium') };

/** This device's best ride in that race that day, or null. */
export function dailyBest(day: string, race: DailyRace): DailyBest | null {
  const best = saved[race].load();
  return best?.day === day ? best : null;
}

/** Keeps the ride if it's the best of its race so far. Returns the best. */
export function keepBest(ride: DailyBest): DailyBest {
  const old = dailyBest(ride.day, ride.race);
  if (old && total(old) <= total(ride)) return old;
  saved[ride.race].save(ride);
  return ride;
}

/**
 * That race's leaderboard, or null if the server can't be reached. Sends this device's best along each
 * time, so the board fills up again if the server has lost it.
 */
export async function dailyBoard(day: string, race: DailyRace): Promise<DailyBoard | null> {
  const id = myId();
  const best = dailyBest(day, race);
  try {
    if (best) {
      const res = await fetch('/api/daily', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...best, id }) });
      if (res.ok) return (await res.json()) as DailyBoard;
    }
    const res = await fetch(`/api/daily?race=${race}&id=${id}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const board = (await res.json()) as DailyBoard;
    return board.day === day ? board : null;
  } catch {
    return null;
  }
}
