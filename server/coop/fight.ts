// One stage of Ride Together: the mobs, the riders' health and the job to do. Everything is decided here, so
// it's the same on every phone. No timers or sockets (coop.ts has those), so it can be tried without them.
// The course is straight: x is across it from the middle, z along it. Heading 0 is +z, and turns toward +x.
import {
  BARRIER, BIG_EVERY, COOP_WEAPONS, DOWN, FIGHT_FROM, HELP_REACH, HELP_SPEED, HOLD, MOB_MODES, OK, PINNED, poolOf, PULL, ROPE, STAGE_END, TAP_EVERY,
  type CoopServerMsg, type MobKind, type MobMode, type Stage,
} from '../../shared/coop.ts';
import { timeToHit, type WeaponId } from '../../shared/kit.ts';
import { GOALS, type Goal } from './goals/index.ts';
import { MOBS } from './mobs/index.ts';
import type { MobDef } from './mobs/types.ts';

export const LAG_REACH = 3; // m past a weapon's reach, for lag both ways
const LAG_TIME = 0.15; // s hits may arrive closer together than they were made
const STAGE_TIME = 300; // s; the players' games can't tell of a longer ride
const LEAVE_TIME = 45; // s to ride out once the way is open...
const WAIT_TIME = 20; // ...and to wait for the others once one has
const EDGE = 4; // m mobs keep from the field's edge
const FULL = 100;
const HEAL_AFTER = 5; // s unhurt
const HEAL = 4; // health a second...
const HEAL_NEAR = 10; // ...and with a friend this near...
const NEAR = 12; // m
const HELP_TIME = 1.2; // s beside a friend to get them up
const HELPED = 50; // health they get up with
const PIN_HURT = 5; // health a second
const PIN_SAFE = 9; // s before the same rider can be pinned again
const ALONE_PIN = 3; // s before you shake one off by yourself, with nobody to help
const TEAM_TIME = 1; // s between two riders' hits for a team hit
const HOLD_TIME: Record<number, number> = { [ROPE]: 8, [HOLD]: 5 }; // s before your arms tire: on a rope, holding a mob
const TIRED = 8; // s before you can take a rope again once your arms have tired...
const KNOCKED = 1.5; // ...or you've been knocked off it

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
  score: Score;
}

/** What each rider did, for the awards. Kept from stage to stage. */
export interface Score {
  hits: number;
  saves: number;
  team: number;
  ropes: number;
}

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
  /** Roped: slow until then. */
  slowTo: number;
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
  health: number;
}

interface Swing {
  at: number;
  by: Rider;
  mob: Mob;
  hurt: number;
  spread: number;
  perfect: boolean;
}

export const newRider = (id: number, name: string, weapon: WeaponId, x: number, z: number, score: Score): Rider => ({
  id, name, weapon, x, z, heading: 0, speed: 0, air: false, health: FULL, state: OK, on: -1, help: 0, helper: -1,
  hurtAt: -Infinity, swungAt: -Infinity, swingWait: 0, kickAt: -Infinity, pinSafe: 0, ropeAt: 0, ropeAgain: 0, score,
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
  private started = false;
  private swings: Swing[] = [];
  private spawnIn = 0;
  /** The job here (goals/), and what there is to look after, if that's it. */
  private readonly goal: Goal;
  ward: Ward | null = null;
  private openAt = 0;
  private firstOut = Infinity;

  constructor(stage: Stage, riders: Rider[], say: (msg: CoopServerMsg) => void, random: () => number = Math.random) {
    this.stage = stage;
    this.riders = riders;
    this.say = say;
    this.random = random;
    this.mobs = poolOf(stage).map((kind, id) => ({
      id, kind, def: MOBS[kind], mode: 'gone', x: 0, z: 0, heading: Math.PI, speed: 0, health: 1, most: 1, t: 0, wait: 0, target: -1, vx: 0, vz: 0, kx: 0, kz: 0, slowTo: 0, struck: [], lastBy: -1, lastAt: -Infinity,
    }));
    this.goal = GOALS[stage.goal](this);
  }

  /** Playing alone (the others left): nobody can help, so nothing needs help. */
  get alone(): boolean {
    return this.riders.length < 2;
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
    return r.state === OK || (this.alone && (r.state === ROPE || r.state === PULL || r.state === HOLD));
  }

  /** The mob it goes for, if it's in reach; `undefined`: not allowed now. */
  swing(id: number, big: boolean, perfect: boolean, mobId: number | null): Mob | null | undefined {
    const r = this.rider(id);
    if (!r || !this.canSwing(r) || this.time - r.swungAt < r.swingWait - LAG_TIME) return undefined;
    r.swungAt = this.time;
    r.swingWait = big ? BIG_EVERY : TAP_EVERY;
    const w = COOP_WEAPONS[r.weapon];
    const mob = this.alive().find((m) => m.id === mobId && away(m, r) <= w.reach + LAG_REACH + m.def.radius);
    const hurt = (big ? w.big : w.tap) * (big && perfect ? 1.5 : 1);
    if (big && r.weapon === 'sword') {
      for (const m of this.alive()) if (m !== mob && away(m, r) <= w.spread + LAG_REACH / 2) this.strike(m, r, hurt, perfect);
    }
    if (!mob) return null;
    if (big && r.weapon === 'lasso') {
      mob.slowTo = this.time + 4;
      this.rope(r, mob);
    }
    // What flies takes a moment to get there; the rest lands now (its message has taken long enough).
    const flies = r.weapon === 'book' ? timeToHit('book', away(mob, r)) : 0;
    this.swings.push({ at: this.time + flies, by: r, mob, hurt, spread: big && r.weapon === 'book' ? w.spread : 0, perfect: big && perfect });
    return mob;
  }

  grab(id: number): void {
    const r = this.rider(id);
    if (!r || this.open) return;
    if (r.state === ROPE || r.state === PULL || r.state === HOLD) return this.letGo(r);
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

  letGo(r: Rider): void {
    if (r.state === HOLD) {
      const held = this.mobs[r.on];
      if (held?.mode === 'held') this.turn(held, 'recover');
    }
    if (r.state === ROPE || r.state === HOLD) r.ropeAgain = this.time + (this.alone ? 2 : TIRED);
    r.state = OK;
    r.on = -1;
  }

  fell(id: number): void {
    const r = this.rider(id);
    if (r && r.state !== DOWN) this.down(r);
  }

  /** This rider has gone: whatever had them, or they had, is free, and the job is smaller. */
  leave(id: number): void {
    const r = this.rider(id);
    if (!r) return;
    this.free(r);
    const before = this.riders.length;
    this.riders.splice(this.riders.indexOf(r), 1);
    this.swings = this.swings.filter((s) => s.by !== r);
    for (const m of this.mobs) {
      if (m.target === id) m.target = -1;
      m.most = m.def.health(this.riders.length);
      m.health *= m.most / m.def.health(before);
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
    r.health -= amount;
    r.hurtAt = this.time;
    // A knock makes them let go (not alone: nobody could keep the mobs off them), but not for long.
    if (!this.alone && (r.state === ROPE || r.state === PULL || r.state === HOLD)) {
      this.letGo(r);
      r.ropeAgain = this.time + KNOCKED;
    }
    this.say({ t: 'coop-hurt', id: r.id, x: from.x, z: from.z, shove });
    if (r.health <= 0) this.down(r);
  }

  private strike(m: Mob, by: Rider, hurt: number, perfect: boolean): void {
    if (m.mode === 'gone' || m.mode === 'dead') return;
    const guarded = m.def.guards?.(m, by) ?? false;
    const tell = (how: 'hit' | 'kill' | 'block', team = false, counter = false) => this.say({ t: 'coop-hit', by: by.id, mob: m.id, how, team, counter, perfect });
    if (guarded) {
      m.target = by.id; // it goes for whoever stands up to it
      if (!this.alone) return tell('block');
    }
    const counter = m.mode === 'windup';
    const team = m.lastBy !== by.id && m.lastBy >= 0 && this.time - m.lastAt < TEAM_TIME;
    m.lastBy = by.id;
    m.lastAt = this.time;
    m.health -= hurt * (counter ? 2 : 1) * (team ? 1.5 : 1) * (guarded ? 0.5 : 1);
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
    const { push } = m.def;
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
    if (this.riders.some((r) => r.z > FIGHT_FROM)) this.started = true;
    for (const s of this.swings.filter((s) => s.at <= this.time)) {
      if (s.spread) for (const m of this.alive()) if (m !== s.mob && away(m, s.mob) <= s.spread) this.strike(m, s.by, s.hurt / 2, false);
      this.strike(s.mob, s.by, s.hurt, s.perfect);
    }
    this.swings = this.swings.filter((s) => s.at > this.time);
    for (const r of this.riders) this.look(r, dt);
    if (this.started && !this.open) this.goal.step(dt);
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
    if (this.standing().length === 0) lose('Everyone was knocked off.');
    else if (this.ward && this.ward.health <= 0) lose(this.goal.broken ?? '');
    else if (this.time > STAGE_TIME) lose('Time ran out.');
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
      r.health -= PIN_HURT * dt;
      r.hurtAt = this.time;
      if (r.health <= 0) this.down(r);
      else if (this.standing().every((o) => o.state === PINNED) && this.mobs[r.on].t > ALONE_PIN) this.free(r);
      return;
    }
    // Arms tire, except alone, when there's nobody to take over.
    if (!(this.alone && r.state === ROPE) && this.time - r.ropeAt > (HOLD_TIME[r.state] ?? Infinity)) this.letGo(r);
    if (this.time - r.hurtAt > HEAL_AFTER) {
      const friend = this.riders.some((o) => o !== r && o.state !== DOWN && away(o, r) < NEAR);
      r.health = Math.min(FULL, r.health + (friend ? HEAL_NEAR : HEAL) * dt);
    }
    // The horse kicks by itself: it only knocks a wolf back, the rest is up to its rider.
    if (r.state === OK && this.time - r.kickAt > 4) {
      const m = this.alive('wolf').find((m) => m.mode === 'roam' && away(m, r) < 2.4);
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
  spawn(kind: MobKind, x?: number, z?: number): Mob | null {
    const m = this.mobs.find((m) => m.kind === kind && m.mode === 'gone');
    if (!m) return null;
    const near = this.standing();
    const middle = near.reduce((s, r) => s + r.z, 0) / Math.max(1, near.length);
    m.x = x ?? (this.random() < 0.5 ? -1 : 1) * (this.stage.halfWidth - EDGE);
    m.z = clamp(z ?? middle + (this.random() - 0.35) * 50, FIGHT_FROM + 5, BARRIER - 5);
    m.heading = m.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    m.health = m.most = m.def.health(this.riders.length);
    m.wait = 0.5 + this.random() * 2;
    m.target = -1;
    m.lastBy = -1;
    m.slowTo = m.kx = m.kz = m.speed = 0;
    this.turn(m, 'roam');
    return m;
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
    for (const m of this.mobs) if (m.mode !== 'dead') this.turn(m, 'gone');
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
    m.t += dt;
    m.wait -= dt;
    m.x += m.kx * dt;
    m.z += m.kz * dt;
    const decay = Math.exp(-4 * dt);
    m.kx *= decay;
    m.kz *= decay;
    if (m.mode === 'dead') {
      if (m.t > 2.5) this.turn(m, 'gone');
      return;
    }
    if (m.mode === 'held') m.speed = 0;
    else if (m.mode === 'recover') {
      m.speed = 0;
      if (m.t > m.def.recover) this.turn(m, 'roam');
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
      const score = away(m, r) + crowd * 7 - (lone ? 10 : 0) - (r.state === ROPE ? 12 : 0);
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
        const push = (min - d) / 2 / d;
        const [dx, dz] = [(a.x - b.x) * push, (a.z - b.z) * push];
        a.x += dx;
        a.z += dz;
        b.x -= dx;
        b.z -= dz;
      }
    });
  }

  // ---------- To tell the players ----------

  picture(): CoopServerMsg {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const { part, n = 0, of = 0 } = this.goal.score();
    const { ward } = this;
    return {
      t: 'coop',
      at: r2(this.time),
      mobs: this.mobs.filter((m) => m.mode !== 'gone').map((m) => [m.id, r2(m.x), r2(m.z), r2(m.heading), r2(m.speed), MOB_MODES.indexOf(m.mode), r2(Math.max(0, m.health / m.most))]),
      riders: this.riders.map((r) => [r.id, Math.ceil(r.health), r.state, r.on, r2(r.help), Math.max(0, Math.ceil(r.ropeAgain - this.time))]),
      goal: { open: this.open, part: r2(this.open ? 1 : part), n, of, ...(ward && { ward: [r2(ward.x), r2(ward.z), r2(ward.heading)] }) },
    };
  }
}
