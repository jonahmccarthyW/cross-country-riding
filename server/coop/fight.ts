// One stage of Ride Together: the mobs, the riders' health and the job to do. Everything is decided here, so
// it's the same on every phone. No timers or sockets (coop.ts has those), so it can be tried without them.
// The course is straight: x is across it from the middle, z along it. Heading 0 is +z, and turns toward +x.
import {
  BARRIER, COOP_WEAPONS, DOWN, FIGHT_FROM, HELP_REACH, HELP_SPEED, HOLD, JUMPS_AT, MOB_MODES, OK, PINNED, poolOf, PULL, STAGE_END, swingEvery,
  type CoopServerMsg, type DropKind, type MobKind, type MobMode, type Stage,
} from '../../shared/coop.ts';
import { timeToHit, type WeaponId } from '../../shared/kit.ts';
import { GOALS, type Goal } from './goals/index.ts';
import { MOBS } from './mobs/index.ts';
import type { MobDef } from './mobs/types.ts';

export const LAG_REACH = 3; // m past a weapon's reach, for lag both ways
const LAG_TIME = 0.15; // s hits may arrive closer together than they were made
// How hard it all is. fight.test.ts tells how clumsy riders get on.
const FIERCE = 0.6; // how hard everything hits riders, and what they look after...
const TOUGH = 0.7; // how much of its health each mob has
const EASIER = 0.8; // both times this for each time they've lost the stage...
const EASIEST = 0.4; // ...down to this
const WARNS = 0.75; // how fast they wind up to strike

const STAGE_TIME = 540; // s of fighting, so nobody's stuck for ever: nothing on the screen tells of it
const LEAVE_TIME = 60; // s to ride out once the way is open...
const WAIT_TIME = 20; // ...and to wait for the others once one has
/** No ride of a stage is longer than this (s), the way in and out and all. */
export const STAGE_MAX = 2 * STAGE_TIME;
const EDGE = 4; // m mobs keep from the field's edge
const FULL = 100;
const HEAL_AFTER = 3.5; // s unhurt
const HEAL = 6; // health a second...
const HEAL_NEAR = 14; // ...and with a friend this near...
const NEAR = 12; // m
const HELP_TIME = 1; // s beside a friend to get them up
const HELPED = 75; // health they get up with
const PIN_HURT = 5; // health a second
const PIN_SAFE = 9; // s before the same rider can be pinned again
const ALONE_PIN = 3; // s before you shake one off by yourself, with nobody to help
const ALONE_HURT = 0.6; // as hard, with nobody to help you up
const TEAM_TIME = 1; // s between two riders' hits for a team hit
const HOLD_TIME = 5; // s you can hold a mob before your arms tire
const TIRED = 8; // s before you can take a rope again then...
const KNOCKED = 1.5; // ...or you've been knocked off it
const ROPED = 3; // s a roped mob is held still...
const ROPED_HURT = 2; // ...and hits on it are this much harder
const SHIELDLESS = 6; // s after a shield is broken

export interface Rider {
  id: number;
  name: string;
  weapon: WeaponId;
  x: number;
  z: number;
  heading: number;
  speed: number;
  air: boolean;
  health: number;
  state: number;
  /** The mob on them, or that they hold. */
  on: number;
  help: number;
  helper: number;
  hurtAt: number;
  swungAt: number;
  swingWait: number;
  kickAt: number;
  pinSafe: number;
  ropeAt: number;
  ropeAgain: number;
  /** Fences jumped well this stage. */
  jumped: number;
  score: Score;
}

/** What each rider did, for the awards. Kept from stage to stage. */
export interface Score {
  hits: number;
  saves: number;
  team: number;
  ropes: number;
  jumps: number;
}
export const newScore = (): Score => ({ hits: 0, saves: 0, team: 0, ropes: 0, jumps: 0 });

export interface Mob {
  id: number;
  kind: MobKind;
  /** How its kind behaves (mobs/). */
  def: MobDef;
  mode: MobMode;
  x: number;
  z: number;
  heading: number;
  speed: number;
  health: number;
  most: number;
  /** Seconds in this mode. */
  t: number;
  /** Until it goes in again. */
  wait: number;
  target: number;
  /** Way and speed of its leap. */
  vx: number;
  vz: number;
  /** Knocked back (m/s, dying away). */
  kx: number;
  kz: number;
  /** Roped: slow, or held still, until then. Its shield is broken until then. */
  slowTo: number;
  heldTo: number;
  openTo: number;
  /** Nothing can hurt it now. */
  safe: boolean;
  /** Dazed this long (s) this time, if not as long as its kind usually is. */
  dazed: number;
  /** Where it keeps to. */
  homeX: number;
  homeZ: number;
  /** What it goes for (a place in `wards`), or -1: riders. */
  prey: number;
  /** Which of its moves it's at, and how angry it is: each kind has its own. */
  move: number;
  rage: number;
  /** Already struck in this leap. */
  struck: number[];
  lastBy: number;
  lastAt: number;
}

/** Something to look after, that mobs may go for. */
export interface Ward {
  x: number;
  z: number;
  heading: number;
  /** 1 as new .. 0 broken. */
  health: number;
}

/** Coming down on a marked spot. */
interface Drop {
  at: number;
  what: DropKind;
  x: number;
  z: number;
  r: number;
  hurt: number;
  harm: number;
}

interface Swing {
  at: number;
  by: Rider;
  mob: Mob;
  hurt: number;
  spread: number;
  perfect: boolean;
  big: boolean;
}

export const newRider = (id: number, name: string, weapon: WeaponId, x: number, z: number, score: Score): Rider => ({
  id, name, weapon, x, z, heading: 0, speed: 0, air: false, health: FULL, state: OK, on: -1, help: 0, helper: -1,
  hurtAt: -Infinity, swungAt: -Infinity, swingWait: 0, kickAt: -Infinity, pinSafe: 0, ropeAt: 0, ropeAgain: 0, jumped: 0, score,
});

export const away = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
/** How far `m` faces (x, z): 1 straight at it, −1 straight away. */
export const facing = (m: { x: number; z: number; heading: number }, to: { x: number; z: number }) => {
  const d = away(m, to) || 1;
  return ((to.x - m.x) * Math.sin(m.heading) + (to.z - m.z) * Math.cos(m.heading)) / d;
};

export class Fight {
  time = 0;
  open = false;
  over: 'clear' | 'lost' | null = null;
  note = '';
  readonly riders: Rider[];
  readonly mobs: Mob[];
  private readonly stage: Stage;
  private readonly say: (msg: CoopServerMsg) => void;
  readonly random: () => number;
  private readonly fierce: number;
  private readonly toughness: number;
  /** When the first rider got to the fight. */
  private startedAt = Infinity;
  private swings: Swing[] = [];
  private drops: Drop[] = [];
  private spawnIn = 0;
  /** The job here (goals/), and what there is to look after, if that's it. */
  private readonly goal: Goal;
  wards: Ward[] = [];
  private openAt = 0;
  private firstOut = Infinity;

  /** `losses`: how often they've lost this stage. */
  constructor(stage: Stage, riders: Rider[], say: (msg: CoopServerMsg) => void, random: () => number = Math.random, losses = 0) {
    const ease = Math.max(EASIEST, EASIER ** losses);
    this.fierce = FIERCE * ease;
    this.toughness = TOUGH * ease;
    this.stage = stage;
    this.riders = riders;
    this.say = say;
    this.random = random;
    this.mobs = poolOf(stage).map((kind, id) => ({
      id, kind, def: MOBS[kind], mode: 'gone', x: 0, z: 0, heading: Math.PI, speed: 0, health: 1, most: 1, t: 0, wait: 0, target: -1, vx: 0, vz: 0, kx: 0, kz: 0, slowTo: 0, heldTo: 0, openTo: 0, safe: false, dazed: 0, homeX: 0, homeZ: 0, prey: -1, move: 0, rage: 0, struck: [], lastBy: -1, lastAt: -Infinity,
    }));
    this.goal = GOALS[stage.goal](this);
  }

  /** Playing alone (the others left): nobody can help, so nothing needs help. */
  get alone(): boolean {
    return this.riders.length < 2;
  }

  /** How long they've been fighting (s); 0 or less: not yet. */
  get fought(): number {
    return this.time + 1e-9 - this.startedAt;
  }

  rider(id: number): Rider | undefined {
    return this.riders.find((r) => r.id === id);
  }

  standing(): Rider[] {
    return this.riders.filter((r) => r.state !== DOWN);
  }

  alive(kind?: MobKind): Mob[] {
    return this.mobs.filter((m) => m.mode !== 'gone' && m.mode !== 'dead' && (!kind || m.kind === kind));
  }

  // ---------- What players do ----------

  move(id: number, x: number, z: number, heading: number, speed: number, air: boolean): void {
    const r = this.rider(id);
    if (r) Object.assign(r, { x, z, heading, speed, air });
  }

  /** Can this rider use their weapon? Alone, you can with a rope in your hand. */
  private canSwing(r: Rider): boolean {
    return r.state === OK || (this.alone && (r.state === PULL || r.state === HOLD));
  }

  /** The mob it goes for, if it's in reach; `undefined`: not allowed now. */
  swing(id: number, big: boolean, perfect: boolean, mobId: number | null): Mob | null | undefined {
    const r = this.rider(id);
    if (!r || !this.canSwing(r) || this.time - r.swungAt < r.swingWait - LAG_TIME) return undefined;
    r.swungAt = this.time;
    r.swingWait = swingEvery(r.weapon, big);
    const w = COOP_WEAPONS[r.weapon];
    const mob = this.alive().find((m) => m.id === mobId && away(m, r) <= w.reach + LAG_REACH + m.def.radius);
    const hurt = (big ? w.big : w.tap) * (big && perfect ? 1.5 : 1);
    if (big) {
      const { round = 0, line = 0 } = w;
      const way = mob ? Math.atan2(mob.x - r.x, mob.z - r.z) : r.heading;
      const inLine = (m: Mob) => {
        const [dx, dz] = [m.x - r.x, m.z - r.z];
        const along = dx * Math.sin(way) + dz * Math.cos(way);
        return along > 0 && along <= line + LAG_REACH && Math.abs(dx * Math.cos(way) - dz * Math.sin(way)) < 2 + m.def.radius;
      };
      for (const m of this.alive()) if (m !== mob && ((round && away(m, r) <= round + LAG_REACH / 2 + m.def.radius) || (line && inLine(m)))) this.strike(m, r, hurt, perfect, w.breaks);
    }
    if (!mob) return null;
    // What flies takes a moment to get there; the rest lands now (its message has taken long enough).
    const flies = r.weapon === 'book' || r.weapon === 'bow' ? timeToHit(r.weapon, away(mob, r)) : 0;
    this.swings.push({ at: this.time + flies, by: r, mob, hurt, spread: big ? w.spread : 0, perfect: big && perfect, big });
    return mob;
  }

  grab(id: number): void {
    const r = this.rider(id);
    if (!r || this.open) return;
    if (r.state === PULL || r.state === HOLD) return this.letGo(r);
    if (r.state !== OK || this.time < r.ropeAgain) return;
    this.goal.grab?.(r);
  }

  /** Give this rider a rope to hold. */
  take(r: Rider, state: number, on = -1): void {
    r.state = state;
    r.on = on;
    r.ropeAt = this.time;
    r.score.ropes++;
  }

  /** Hold this mob still, if it's a kind that can be. */
  rope(r: Rider, mob: Mob): void {
    if (!mob.def.ropable || r.state !== OK || mob.mode === 'held' || this.time < r.ropeAgain) return;
    this.take(r, HOLD, mob.id);
    this.turn(mob, 'held');
  }

  /** Dragged in and held a moment, if it's not too big; else slowed. */
  private lasso(r: Rider, m: Mob): void {
    if (m.mode === 'dead' || m.def.fixed || m.safe) return;
    if (m.def.big || m.def.ropable) {
      m.slowTo = this.time + 4;
      return;
    }
    const d = away(m, r) || 1;
    const pull = Math.max(0, d - 4) * 4; // it slides this fast at first, to end up 4 m off
    m.kx = ((r.x - m.x) / d) * pull;
    m.kz = ((r.z - m.z) / d) * pull;
    m.heldTo = this.time + ROPED;
    this.turn(m, 'held');
  }

  jumped(id: number): void {
    const r = this.rider(id);
    if (!r || r.state !== OK || r.jumped >= JUMPS_AT.length) return;
    r.jumped++;
    r.score.jumps++;
  }

  letGo(r: Rider): void {
    if (r.state === HOLD) {
      const held = this.mobs[r.on];
      if (held?.mode === 'held') this.turn(held, 'recover');
    }
    if (r.state === HOLD) r.ropeAgain = this.time + (this.alone ? 2 : TIRED);
    r.state = OK;
    r.on = -1;
  }

  fell(id: number): void {
    const r = this.rider(id);
    if (r && r.state !== DOWN) this.down(r);
  }

  /** One more: they're in it from here, and the job grows. */
  join(r: Rider): void {
    this.riders.push(r);
    this.resize();
  }

  /** This rider has gone: whatever had them, or they had, is free, and the job shrinks. */
  leave(id: number): void {
    const r = this.rider(id);
    if (!r) return;
    this.free(r);
    this.riders.splice(this.riders.indexOf(r), 1);
    this.swings = this.swings.filter((s) => s.by !== r);
    for (const m of this.mobs) if (m.target === id) m.target = -1;
    this.resize();
  }

  /** Everything has as much health as this many riders need, with the same share of it left. How many come follows by itself (goals/). */
  private resize(): void {
    for (const m of this.mobs) {
      const was = m.most;
      m.most = this.tough(m);
      m.health *= m.most / was;
    }
  }

  // ---------- Hurting ----------

  /** Off whatever is on them, or that they hold. */
  private free(r: Rider): void {
    if (r.state === PINNED) {
      const m = this.mobs[r.on];
      if (m?.mode === 'pin') this.turn(m, 'recover');
      r.pinSafe = this.time + PIN_SAFE;
      r.state = OK;
      r.on = -1;
    } else if (r.state !== DOWN) this.letGo(r);
  }

  private down(r: Rider): void {
    this.free(r);
    r.state = DOWN;
    r.health = 0;
    r.help = 0;
  }

  hurt(r: Rider, amount: number, from: { x: number; z: number }, shove = false): void {
    if (r.state === DOWN || this.open) return;
    r.health -= amount * this.fierce * (this.alone ? ALONE_HURT : 1);
    r.hurtAt = this.time;
    // A knock makes them let go (not alone: nobody could keep the mobs off them), but not for long.
    if (!this.alone && (r.state === PULL || r.state === HOLD)) {
      this.letGo(r);
      r.ropeAgain = this.time + KNOCKED;
    }
    this.say({ t: 'coop-hurt', id: r.id, x: from.x, z: from.z, shove });
    if (r.health <= 0) this.down(r);
  }

  /** Broken for good, by this rider: whoever has a rope on it is loose. */
  wreck(m: Mob, by: Rider): void {
    m.health = 0;
    this.turn(m, 'dead');
    by.score.hits++;
    for (const r of this.riders) if (r.state === PULL && r.on === m.id) this.letGo(r);
    this.say({ t: 'coop-hit', by: by.id, mob: m.id, how: 'kill', team: false, counter: false, perfect: false });
  }

  /** Damage what they look after. */
  wear(w: Ward, amount: number): void {
    w.health = Math.max(0, w.health - amount * this.fierce * (this.alone ? 0.5 : 1));
  }

  /** Hold onto this rider till a friend hits it off them, if there's anyone to. False: it can't now. */
  pin(m: Mob, r: Rider): boolean {
    const others = this.standing().some((o) => o !== r && o.state !== PINNED);
    if (r.state !== OK || this.time <= r.pinSafe || !(others || this.alone)) return false;
    r.state = PINNED;
    r.on = m.id;
    m.target = r.id;
    this.turn(m, 'pin');
    return true;
  }

  /** Stay on whoever it has pinned. */
  cling(m: Mob): void {
    const r = this.rider(m.target);
    if (r?.state !== PINNED || r.on !== m.id) return this.turn(m, 'recover');
    m.x = r.x + 0.9;
    m.z = r.z;
    m.speed = 0;
  }

  /** Something comes down here in `secs`: everyone within `r` is hurt, and what they look after loses `harm`. A blow on the ground can be jumped. */
  drop(what: DropKind, from: { x: number; z: number }, x: number, z: number, r: number, hurt: number, secs: number, harm = 0): void {
    this.drops.push({ at: this.time + secs, what, x, z, r, hurt, harm });
    const r1 = (v: number) => Math.round(v * 10) / 10;
    this.say({ t: 'coop-drop', what, x: r1(x), z: r1(z), r, secs, from: [r1(from.x), r1(from.z)] });
  }

  private land(d: Drop): void {
    for (const r of this.standing()) if (away(r, d) <= d.r && !(d.what === 'slam' && r.air)) this.hurt(r, d.hurt, d, d.what !== 'arrows');
    if (d.harm) for (const w of this.wards) if (away(w, d) <= d.r) this.wear(w, d.harm);
  }

  private strike(m: Mob, by: Rider, hurt: number, perfect: boolean, breaks = false): void {
    if (m.mode === 'gone' || m.mode === 'dead') return;
    if (breaks && m.def.shield) m.openTo = this.time + SHIELDLESS;
    const guarded = m.safe || (m.mode !== 'held' && m.openTo <= this.time && (m.def.guards?.(m, by) ?? false)) || (m.mode !== 'held' && !!m.def.ropable);
    const tell = (how: 'hit' | 'kill' | 'block', team = false, counter = false) => this.say({ t: 'coop-hit', by: by.id, mob: m.id, how, team, counter, perfect });
    if (guarded) {
      m.target = by.id; // it goes for whoever stands up to it
      if (m.safe || !this.alone) return tell('block');
    }
    const counter = m.mode === 'windup';
    const team = m.lastBy !== by.id && m.lastBy >= 0 && this.time - m.lastAt < TEAM_TIME;
    m.lastBy = by.id;
    m.lastAt = this.time;
    m.health -= hurt * (counter ? 2 : 1) * (team ? 1.5 : 1) * (guarded ? 0.5 : 1) * (this.time < m.heldTo ? ROPED_HURT : 1);
    by.score.hits++;
    if (team) by.score.team++;
    if (m.mode === 'pin') {
      const r = this.rider(m.target);
      if (r?.state === PINNED) {
        this.free(r);
        if (r !== by) {
          by.score.saves++;
          this.say({ t: 'coop-saved', id: r.id, by: by.id });
        }
      }
    }
    const killed = m.health <= 0;
    if (killed) {
      this.turn(m, 'dead');
      for (const r of this.riders) if (r.state === HOLD && r.on === m.id) this.letGo(r);
    }
    // The small ones are knocked back; the big ones only if you catch them winding up.
    const push = breaks && !m.def.big && !m.def.fixed ? 14 : m.def.push;
    const d = away(m, by) || 1;
    m.kx = ((m.x - by.x) / d) * push;
    m.kz = ((m.z - by.z) / d) * push;
    if (!killed && m.mode !== 'held' && (push || counter)) this.turn(m, 'recover');
    tell(killed ? 'kill' : 'hit', team, counter);
  }

  // ---------- Each moment ----------

  step(dt: number): void {
    if (this.over) return;
    this.time += dt;
    if (this.startedAt === Infinity && this.riders.some((r) => r.z > FIGHT_FROM)) this.startedAt = this.time;
    for (const s of this.swings.filter((s) => s.at <= this.time)) {
      const { ropes, breaks } = COOP_WEAPONS[s.by.weapon];
      if (s.spread) for (const m of this.alive()) if (m !== s.mob && away(m, s.mob) <= s.spread) this.strike(m, s.by, s.hurt / 2, false);
      if (s.big && ropes) this.rope(s.by, s.mob);
      this.strike(s.mob, s.by, s.hurt, s.perfect, s.big && breaks);
      if (s.big && ropes) this.lasso(s.by, s.mob);
    }
    this.swings = this.swings.filter((s) => s.at > this.time);
    for (const d of this.drops.filter((d) => d.at <= this.time)) this.land(d);
    this.drops = this.drops.filter((d) => d.at > this.time);
    for (const r of this.riders) this.look(r, dt);
    if (this.fought > 0 && !this.open) this.goal.step(dt);
    for (const m of this.mobs) this.act(m, dt);
    this.spread();
    this.judge();
  }

  private judge(): void {
    if (this.open) {
      const out = this.riders.filter((r) => r.z >= STAGE_END).length;
      if (out && this.firstOut === Infinity) this.firstOut = this.time;
      if (out === this.riders.length || this.time - this.firstOut > WAIT_TIME || this.time - this.openAt > LEAVE_TIME) this.over = 'clear';
      return;
    }
    const lose = (note: string) => {
      this.over = 'lost';
      this.note = note;
    };
    const lost = this.goal.lost?.();
    if (this.standing().length === 0) lose('Everyone was knocked off.');
    else if (lost) lose(lost);
    else if (Math.max(this.fought, this.time - STAGE_TIME) > STAGE_TIME) lose('Time ran out.');
  }

  private look(r: Rider, dt: number): void {
    if (r.state === DOWN) {
      const by = this.riders.find((o) => o.state === OK && o.speed < HELP_SPEED && away(o, r) <= HELP_REACH);
      r.help = clamp(r.help + (by ? dt / HELP_TIME : -dt), 0, 1);
      if (by && r.help >= 1) {
        by.score.saves++;
        this.up(r, by.id);
      }
      return;
    }
    if (r.state === PINNED) {
      r.health -= PIN_HURT * this.fierce * dt;
      r.hurtAt = this.time;
      if (r.health <= 0) this.down(r);
      else if (this.standing().every((o) => o.state === PINNED) && this.mobs[r.on].t > ALONE_PIN) this.free(r);
      return;
    }
    if (r.state === HOLD && this.time - r.ropeAt > HOLD_TIME) this.letGo(r);
    if (this.time - r.hurtAt > HEAL_AFTER) {
      const friend = this.riders.some((o) => o !== r && o.state !== DOWN && away(o, r) < NEAR);
      r.health = Math.min(FULL, r.health + (friend ? HEAL_NEAR : HEAL) * dt);
    }
    // The horse kicks by itself: it only knocks them back, the rest is up to its rider.
    if (r.state === OK && this.time - r.kickAt > 4) {
      const m = this.alive().find((m) => m.def.kicked && m.mode === 'roam' && away(m, r) < 2.4);
      if (m) {
        r.kickAt = this.time;
        const d = away(m, r) || 1;
        m.kx = ((m.x - r.x) / d) * 10;
        m.kz = ((m.z - r.z) / d) * 10;
        this.turn(m, 'recover');
        this.say({ t: 'coop-hit', by: r.id, mob: m.id, how: 'kick', team: false, counter: false, perfect: false });
      }
    }
  }

  private up(r: Rider, by: number): void {
    r.state = OK;
    r.health = HELPED;
    r.help = 0;
    r.pinSafe = this.time + PIN_SAFE;
    r.hurtAt = this.time;
    this.say({ t: 'coop-saved', id: r.id, by });
  }

  // ---------- The job ----------

  /** Bring one of these on, at the edge of the field near the riders (or here). */
  private tough(m: Mob): number {
    return Math.max(1, Math.round(m.def.health(this.riders.length) * this.toughness));
  }

  spawn(kind: MobKind, x?: number, z?: number): Mob | null {
    const m = this.mobs.find((m) => m.kind === kind && m.mode === 'gone');
    if (!m) return null;
    const near = this.standing();
    const middle = near.reduce((s, r) => s + r.z, 0) / Math.max(1, near.length);
    m.x = x ?? (this.random() < 0.5 ? -1 : 1) * (this.stage.halfWidth - EDGE);
    m.z = clamp(z ?? middle + (this.random() - 0.35) * 50, FIGHT_FROM + 5, BARRIER - 5);
    m.heading = m.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    m.health = m.most = this.tough(m);
    m.wait = 0.5 + this.random() * 2;
    m.target = -1;
    m.lastBy = -1;
    m.prey = -1;
    m.safe = false;
    m.homeX = m.x;
    m.homeZ = m.z;
    m.slowTo = m.heldTo = m.openTo = m.kx = m.kz = m.speed = m.dazed = m.move = m.rage = 0;
    this.turn(m, 'roam');
    return m;
  }

  /** Something broken stands again, with this share of its health. */
  raise(m: Mob, part: number): void {
    m.health = m.most * part;
    this.turn(m, 'roam');
  }

  /** Keep this many of a kind coming, one every `gap` seconds. */
  keep(kind: MobKind, most: number, gap: number, dt: number): boolean {
    this.spawnIn -= dt;
    if (this.spawnIn > 0 || this.alive(kind).length >= most) return false;
    this.spawnIn = gap;
    return this.spawn(kind) !== null;
  }

  /** The job's done: the way is open, and everyone's up. */
  done(): void {
    this.open = true;
    this.openAt = this.time;
    for (const m of this.mobs) if (m.mode !== 'dead' && !m.def.fixed) this.turn(m, 'gone');
    for (const r of this.riders) {
      if (r.state === DOWN) this.up(r, -1);
      else this.free(r);
    }
  }

  // ---------- Mobs ----------

  turn(m: Mob, mode: MobMode): void {
    m.mode = mode;
    m.t = 0;
    m.struck = [];
  }

  /** Run toward (x, z), turning no faster than `turn` (rad/s). */
  go(m: Mob, x: number, z: number, speed: number, turn: number, dt: number): void {
    let off = Math.atan2(x - m.x, z - m.z) - m.heading;
    off -= Math.PI * 2 * Math.round(off / (Math.PI * 2));
    m.heading += clamp(off, -turn * dt, turn * dt);
    m.speed = speed * (this.time < m.slowTo ? 0.35 : 1);
    m.x += Math.sin(m.heading) * m.speed * dt;
    m.z += Math.cos(m.heading) * m.speed * dt;
  }

  private act(m: Mob, dt: number): void {
    if (m.mode === 'gone') return;
    m.t += m.mode === 'windup' ? dt * WARNS : dt;
    m.wait -= dt;
    if (!m.def.fixed) {
      m.x += m.kx * dt;
      m.z += m.kz * dt;
    }
    const decay = Math.exp(-4 * dt);
    m.kx *= decay;
    m.kz *= decay;
    if (m.mode === 'dead') {
      if (m.t > 2.5 && !m.def.fixed) this.turn(m, 'gone'); // what's broken lies there
      return;
    }
    if (m.mode === 'held') {
      m.speed = 0;
      if (m.heldTo && this.time > m.heldTo) this.daze(m, 0.3);
    } else if (m.mode === 'recover') {
      m.speed = 0;
      if (m.t > (m.dazed || m.def.recover)) {
        m.dazed = 0;
        this.turn(m, 'roam');
      }
    } else m.def.act(this, m, dt);
    const side = this.stage.halfWidth - EDGE;
    m.x = clamp(m.x, -side, side);
    m.z = clamp(m.z, FIGHT_FROM - 20, BARRIER - 2);
  }

  /** Who to go for: near, on their own, and not already beset. */
  private choose(m: Mob): Rider | null {
    let best: Rider | null = null;
    let least = Infinity;
    for (const r of this.standing()) {
      if (r.state === PINNED) continue;
      const lone = !this.riders.some((o) => o !== r && o.state !== DOWN && away(o, r) < NEAR);
      const crowd = this.alive(m.kind).filter((o) => o !== m && o.target === r.id).length;
      const score = away(m, r) + crowd * 7 - (lone ? 10 : 0);
      if (score < least) {
        least = score;
        best = r;
      }
    }
    m.target = best?.id ?? -1;
    return best;
  }

  quarry(m: Mob): Rider | null {
    const r = this.rider(m.target);
    return r && r.state !== DOWN && r.state !== PINNED ? r : this.choose(m);
  }

  /** Mark where it'll spring: the way they're going now, so turning (or jumping) gets them clear. */
  windUp(m: Mob, r: Rider): void {
    this.turn(m, 'windup');
    m.vx = Math.sin(r.heading) * r.speed;
    m.vz = Math.cos(r.heading) * r.speed;
  }

  leap(m: Mob, r: { x: number; z: number }, speed: number, along: boolean): void {
    this.turn(m, 'leap');
    const d = away(m, r) || 1;
    m.vx = (along ? m.vx : 0) + ((r.x - m.x) / d) * speed;
    m.vz = (along ? m.vz : 0) + ((r.z - m.z) / d) * speed;
    m.heading = Math.atan2(m.vx, m.vz);
  }

  fly(m: Mob, dt: number): void {
    m.x += m.vx * dt;
    m.z += m.vz * dt;
    m.speed = Math.hypot(m.vx, m.vz);
  }

  /** Dazed for this long. */
  daze(m: Mob, secs: number): void {
    this.turn(m, 'recover');
    m.dazed = secs;
    m.heldTo = 0;
  }

  /** Back off a moment before the next go. */
  rest(m: Mob): void {
    this.turn(m, 'recover');
    m.wait = 1.5 + this.random() * 2;
    if (this.random() < 0.5) m.target = -1;
  }

  /** Mobs don't stand in each other. */
  private spread(): void {
    const all = this.alive().filter((m) => m.mode !== 'pin' && m.mode !== 'leap');
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        const min = a.def.room + b.def.room;
        const d = away(a, b);
        if (d >= min || d < 1e-3) continue;
        // Half each, or all of it if the other can't move.
        const [ka, kb] = a.def.fixed ? [0, b.def.fixed ? 0 : 1] : b.def.fixed ? [1, 0] : [0.5, 0.5];
        const [dx, dz] = [((a.x - b.x) / d) * (min - d), ((a.z - b.z) / d) * (min - d)];
        a.x += dx * ka;
        a.z += dz * ka;
        b.x -= dx * kb;
        b.z -= dz * kb;
      }
    });
  }

  // ---------- To tell the players ----------

  picture(): CoopServerMsg {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const { part, n = 0, of = 0 } = this.goal.score();
    return {
      t: 'coop',
      at: r2(this.time),
      mobs: this.mobs.filter((m) => m.mode !== 'gone').map((m) => [m.id, r2(m.x), r2(m.z), r2(m.heading), r2(m.speed), MOB_MODES.indexOf(m.mode), r2(Math.max(0, m.health / m.most)), m.safe ? 1 : 0]),
      riders: this.riders.map((r) => [r.id, Math.ceil(r.health), r.state, r.on, r2(r.help), Math.max(0, Math.ceil(r.ropeAgain - this.time))]),
      goal: { open: this.open, part: r2(this.open ? 1 : part), n, of, ...(this.wards.length && { wards: this.wards.map((w): [number, number, number, number] => [r2(w.x), r2(w.z), r2(w.heading), r2(w.health)]) }) },
    };
  }
}
