// Ride Together as this player's game sees it: what the server last said, the mobs moved smoothly between, and
// what happened that needs showing. Plain mutable objects, never React state.
import {
  BARRIER, BIG_FROM, COOP_WEAPONS, DOWN, FIGHT_FROM, GRAB_REACH, HOLD, MOB_MODES, OK, PERFECT, PINNED, PULL, stageAt, swingEvery,
  type CoopServerMsg, type DropKind, type GoalWire, type MobMode, type MobWire, type Stage, type StageAt,
} from '../../shared/coop';
import type { WeaponId } from '../../shared/kit';
import { clock } from '../net/session';
import type { Animal } from '../sim/content/animals';
import { kicked, type RaceState } from '../sim/race';
import { play } from '../game/sound/player';
import { GOAL_WORDS } from './goals';
import { lookOfMob } from './mobs';

/** Mobs are drawn where they were this long ago (s), to always have news either side. */
const DELAY = 0.1;
/** Further than this between two messages (m), it didn't run there. */
const JUMP = 6;
/** Everything stops this long as your hit lands (s). */
const HIT_STOP = 0.055;

export interface CoopRiderView {
  health: number;
  state: number;
  on: number;
  help: number;
  tired: number;
}

export interface Burst {
  at: number;
  mob: number;
  big: boolean;
  colour: string;
}

/** Coming down on a marked spot, or just landed. */
export interface Drop {
  what: DropKind;
  x: number;
  z: number;
  r: number;
  /** Local clock when it lands, and how long it's in the air (s). */
  at: number;
  secs: number;
  from: [number, number];
}
/** Kept this long after landing (s). */
const DROP_KEPT = 4;

export interface CoopView {
  stage: Stage;
  snaps: { at: number; mobs: Map<number, MobWire> }[];
  /** Local clock minus the server's, for the least delayed message. */
  offset: number;
  riders: Map<number, CoopRiderView>;
  goal: GoalWire;
  /** The mob your weapon would go for. */
  target: number | null;
  /** Local clock when the weapon button went down (null: it's up), and when you last let it go. */
  heldAt: number | null;
  swungAt: number;
  wait: number;
  /** The words in the middle, and when they came. */
  pop: string;
  popKind: 'perfect' | 'good' | 'early' | 'help';
  popAt: number;
  bursts: Burst[];
  drops: Drop[];
  /** The game stands still until then (local clock), and the camera is knocked until a little after. */
  stopTo: number;
  hitAt: number;
  /** The last jump the server was told of (race time). */
  jumpedAt: number;
}

export function createCoopView(at: StageAt): CoopView {
  return {
    stage: stageAt(at), snaps: [], offset: NaN, riders: new Map(), goal: { open: false, part: 0, n: 0, of: 0 },
    target: null, heldAt: null, swungAt: -Infinity, wait: 0, pop: '', popKind: 'good', popAt: -Infinity, bursts: [], drops: [], stopTo: 0, hitAt: -Infinity, jumpedAt: 0,
  };
}

function popUp(v: CoopView, pop: string, popKind: CoopView['popKind']): void {
  Object.assign(v, { pop, popKind, popAt: clock() });
}

/** Someone came or went. */
export function tellOf(v: CoopView, who: string, what: 'JOINED' | 'LEFT'): void {
  popUp(v, `${who.toUpperCase()} ${what}`, 'good');
}

export const needsHelp = (r: CoopRiderView | undefined) => r?.state === PINNED || r?.state === DOWN;

/** A friend is in trouble: said so nobody misses it, wherever they're looking. */
function callForHelp(v: CoopView, who: string, state: number): void {
  popUp(v, `${who.toUpperCase()} IS ${state === PINNED ? 'PINNED' : 'DOWN'}! HELP!`, 'help');
  play('alarm', { gain: 0.7 });
  buzz([60, 50, 60, 50, 60]);
}

const buzz = (ms: number | number[]) => void navigator.vibrate?.(ms);

/** What the server said, for this player (`me`) in this race. `name`: a rider's name. */
export function hearCoop(v: CoopView, msg: CoopServerMsg, me: number, race: RaceState, name: (id: number) => string): void {
  switch (msg.t) {
    case 'coop': {
      const opened = msg.goal.open && !v.goal.open;
      v.snaps.push({ at: msg.at, mobs: new Map(msg.mobs.map((m) => [m[0], m])) });
      if (v.snaps.length > 12) v.snaps.shift();
      const sample = clock() - msg.at;
      if (!(sample >= v.offset)) v.offset = sample;
      else v.offset += (sample - v.offset) * 0.03;
      const was = v.riders;
      const before = was.get(me)?.state;
      v.riders = new Map(msg.riders.map(([id, health, state, on, help, tired]) => [id, { health, state, on, help, tired }]));
      v.goal = msg.goal;
      const now = v.riders.get(me)?.state;
      if (now === PINNED && before !== PINNED) {
        popUp(v, 'PINNED!', 'early');
        buzz([40, 40, 80]);
      }
      if (now === DOWN && before !== DOWN) buzz(150);
      for (const [id, r] of v.riders) if (id !== me && needsHelp(r) && !needsHelp(was.get(id))) callForHelp(v, name(id), r.state);
      if (opened) {
        popUp(v, 'THE WAY IS OPEN!', 'perfect');
        play('fanfare', { gain: 0.8 });
      }
      break;
    }
    case 'coop-hit': {
      const big = msg.how === 'kill' || msg.team || msg.counter || msg.perfect;
      v.bursts.push({ at: clock(), mob: msg.mob, big, colour: msg.how === 'block' ? '#9fb3c8' : msg.team ? '#6fe3ff' : big ? '#ffd23f' : '#ffffff' });
      if (v.bursts.length > 12) v.bursts.shift();
      if (msg.how === 'block') play('clang', { gain: msg.by === me ? 0.7 : 0.25, rate: 0.7 });
      else if (msg.how !== 'kick') play('land', { gain: msg.by === me ? 1 : 0.35, rate: big ? 0.75 : 1.1 });
      if (msg.team && msg.by !== me) popUp(v, `TEAM HIT WITH ${name(msg.by).toUpperCase()}!`, 'good');
      if (msg.by !== me) break;
      if (msg.how === 'block') popUp(v, GOAL_WORDS[v.stage.goal].blocked ?? '', 'early');
      else if (msg.team) popUp(v, 'TEAM HIT!', 'perfect');
      else if (msg.counter) popUp(v, 'COUNTER!', 'perfect');
      else if (msg.perfect) popUp(v, 'PERFECT!', 'perfect');
      if (msg.how === 'kick') break;
      v.hitAt = clock();
      v.stopTo = v.hitAt + (big ? HIT_STOP * 1.5 : HIT_STOP);
      buzz(big ? 35 : 18);
      break;
    }
    case 'coop-drop': {
      const { what, x, z, r, secs, from } = msg;
      v.drops = v.drops.filter((d) => clock() - d.at < DROP_KEPT);
      v.drops.push({ what, x, z, r, secs, from, at: clock() + secs });
      break;
    }
    case 'coop-hurt':
      if (msg.id !== me) break;
      race.lastBiteTime = race.time;
      if (msg.shove) kicked(race, msg.x, msg.z, 'KNOCKED');
      buzz(60);
      break;
    case 'coop-saved':
      if (msg.id === me && msg.by >= 0) popUp(v, `SAVED BY ${name(msg.by).toUpperCase()}!`, 'good');
      else if (msg.by === me) popUp(v, `YOU SAVED ${name(msg.id).toUpperCase()}!`, 'perfect');
      break;
  }
}

// ---------- Mobs ----------

/** Put the race's animals where the server's mobs are now. */
export function moveMobs(v: CoopView, race: RaceState, dt: number): void {
  const { snaps } = v;
  if (snaps.length === 0) return;
  const t = clock() - v.offset - DELAY;
  let i = snaps.length - 1;
  while (i > 0 && snaps[i - 1].at > t) i--;
  const b = snaps[i];
  const a = snaps[Math.max(0, i - 1)];
  const f = b.at > a.at ? Math.min(1.5, Math.max(0, (t - a.at) / (b.at - a.at))) : 1;
  for (const animal of race.animals) {
    if (!animal.remote) break; // they come first
    const to = b.mobs.get(animal.id);
    animal.hidden = !to;
    if (!to) {
      animal.mode = 'gone';
      continue;
    }
    const from = a.mobs.get(animal.id);
    const [, x, z, h, speed, mode, health, safe] = to;
    const near = from && Math.hypot(from[1] - x, from[2] - z) < JUMP;
    animal.x = near ? from[1] + (x - from[1]) * f : x;
    animal.z = near ? from[2] + (z - from[2]) * f : z;
    let turn = near ? h - from[3] : 0;
    turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
    animal.heading = h - turn * (1 - Math.min(1, f));
    animal.speed = speed;
    animal.health = health;
    animal.safe = safe === 1;
    showMode(animal, MOB_MODES[mode], dt);
  }
}

function showMode(a: Animal, mode: MobMode, dt: number): void {
  const look = lookOfMob(a.type);
  const next = mode === 'dead' ? 'dead' : (look.modes[mode] ?? 'idle');
  // The dead count down from 0 as they fall; a bear rears up over the first moments of this.
  if (a.mode !== next) a.timer = next === 'dead' ? 0 : 0.8;
  a.timer -= dt;
  a.mode = next;
  a.killed = next === 'dead';
  a.winding = mode === 'windup' || mode === 'slam';
  a.cooldown = next === 'chase' ? 4 : 0; // biting
  a.alt = look.lift ?? 0;
}

// ---------- This rider ----------

/** What the server says you're doing, for the sim. */
export function ruleRider(v: CoopView, race: RaceState, me: number): void {
  const coop = race.coop;
  const mine = v.riders.get(me);
  if (!coop) return;
  coop.barrier = v.goal.open ? Infinity : BARRIER;
  if (!mine) return;
  race.health = mine.health;
  const alone = v.riders.size < 2;
  coop.held = mine.state === PINNED || (mine.state === HOLD && !alone);
  coop.pulling = mine.state === PULL;
  if (mine.state === DOWN && !coop.down) {
    race.thrown = 1; // until someone gets you up
    race.lastThrownTime = race.time;
    race.thrownCause = 'KNOCKED OFF';
    race.speed = 0;
  }
  coop.down = mine.state === DOWN;
}

/** The most pressing mob in reach: one on a friend, one about to spring, else the nearest, those in front first. */
export function findTarget(v: CoopView, race: RaceState, weapon: WeaponId): void {
  const w = COOP_WEAPONS[weapon];
  let best = Infinity;
  v.target = null;
  const { toRope } = GOAL_WORDS[v.stage.goal];
  for (const a of race.animals) {
    if (!a.remote) break;
    if (a.hidden || a.mode === 'dead' || a.type === toRope) continue;
    const dx = a.x - race.x;
    const dz = a.z - race.z;
    const d = Math.hypot(dx, dz);
    const ahead = d < 0.1 ? 1 : (dx * Math.sin(race.heading) + dz * Math.cos(race.heading)) / d;
    if (d > w.reach + lookOfMob(a.type).radius || (ahead < w.ahead && d > 3.5)) continue;
    const pinning = [...v.riders.values()].some((r) => r.state === PINNED && r.on === a.id);
    const score = d - ahead * 3 - (pinning ? 20 : 0) - (a.winding ? 5 : 0);
    if (score < best) {
      best = score;
      v.target = a.id;
    }
  }
}

export const canSwing = (v: CoopView, me: number): boolean => {
  const mine = v.riders.get(me);
  if (clock() - v.swungAt < v.wait) return false;
  return !mine || mine.state === OK || (v.riders.size < 2 && mine.state !== PINNED && mine.state !== DOWN);
};

/** The weapon button, each frame. A blow, as it's let go of. */
export function chargeWeapon(v: CoopView, weapon: WeaponId, down: boolean, me: number): { big: boolean; perfect: boolean } | null {
  const now = clock();
  if (down) {
    if (v.heldAt === null && canSwing(v, me)) v.heldAt = now;
    return null;
  }
  if (v.heldAt === null) return null;
  const held = now - v.heldAt;
  v.heldAt = null;
  if (!canSwing(v, me)) return null;
  const big = held >= BIG_FROM;
  v.swungAt = now;
  v.wait = swingEvery(weapon, big);
  return { big, perfect: big && held >= PERFECT[0] && held <= PERFECT[1] };
}

/** What the rope button would do now, or '' for nothing. */
export function ropeAction(v: CoopView, race: RaceState, me: number): '' | 'rope' | 'let go' {
  const mine = v.riders.get(me);
  if (!mine || v.goal.open || race.z < FIGHT_FROM - 20) return '';
  if (mine.state === PULL || mine.state === HOLD) return 'let go';
  if (mine.state !== OK || mine.tired > 0) return '';
  const ropes = GOAL_WORDS[v.stage.goal].ropes?.(v.goal, race, [...v.riders.values()]) ?? [];
  return ropes.some((at) => Math.hypot(at.x - race.x, at.z - race.z) <= GRAB_REACH) ? 'rope' : '';
}

/** The one line that matters most, for the HUD. */
export function coopStatus(v: CoopView, race: RaceState, me: number, name: (id: number) => string): string {
  const mine = v.riders.get(me);
  if (mine?.state === DOWN) return mine.help > 0 ? 'HOLD ON…' : 'YOU’RE DOWN: A FRIEND CAN GET YOU UP';
  if (mine?.state === PINNED) return 'PINNED: A FRIEND MUST HIT IT!';
  const inNeed = [...v.riders].find(([id, r]) => id !== me && (r.state === DOWN || r.state === PINNED));
  if (inNeed) return `${inNeed[1].state === DOWN ? 'GET' : 'FREE'} ${name(inNeed[0]).toUpperCase()}${inNeed[1].state === DOWN ? ' UP: RIDE BESIDE THEM' : ': HIT WHAT’S ON THEM!'}`;
  if (mine?.state === PULL) return GOAL_WORDS[v.stage.goal].pulling ?? '';
  if (mine?.state === HOLD) return v.riders.size > 1 ? 'HOLD IT WHILE A FRIEND HITS IT!' : 'YOU’VE GOT IT: NOW HIT IT!';
  if (race.nearCliff) return 'CLIFF EDGE!';
  if (v.goal.open) return race.z < BARRIER ? 'RIDE THROUGH THE GATE' : 'RIDE ON TOGETHER';
  const { steps, goal } = v.stage;
  if (race.z < FIGHT_FROM) return steps[Math.max(0, Math.floor((race.z / FIGHT_FROM) * steps.length))];
  return GOAL_WORDS[goal].todo((state) => [...v.riders.values()].some((r) => r.state === state), v.goal);
}

/** The job, and how far it's got. */
export const goalTitle = (v: CoopView) => (v.goal.open ? { text: 'Done!', part: 1 } : GOAL_WORDS[v.stage.goal].title(v.goal));
