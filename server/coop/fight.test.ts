// Simple computer riders play every stage: each can be won by two or more, and lost by standing still.
//   npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BARRIER, COOP_LENGTH, COOP_WEAPONS, DOWN, FIGHT_FROM, HOLD, MISSIONS, OK, PINNED, PULL, WAGON_START, type CoopServerMsg, type StageAt } from '../../shared/coop.ts';
import type { WeaponId } from '../../shared/kit.ts';
import { awards } from './mission.ts';
import { facing, Fight, newRider, newScore, type Mob, type Rider } from './fight.ts';

const DT = 1 / 15;
const WEAPONS: WeaponId[] = ['sword', 'lance', 'book', 'hammer', 'bow', 'lasso'];

/** The same numbers every time. */
function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function begin(at: StageAt, count: number, seed = 1, weapons = WEAPONS) {
  const said: CoopServerMsg[] = [];
  const riders = Array.from({ length: count }, (_, i) => newRider(i + 1, `R${i + 1}`, weapons[i % weapons.length], i * 2 - count, 0, newScore()));
  return { fight: new Fight(MISSIONS[at.mission].stages[at.stage], riders, (m) => void said.push(m), dice(seed)), said };
}

/** Ride toward (x, z) at a canter, stopping `near` it. */
function rideTo(f: Fight, r: Rider, x: number, z: number, near: number): void {
  const d = Math.hypot(x - r.x, z - r.z);
  const speed = d <= near ? 0 : r.state === PULL ? 4.5 : 11;
  const h = d <= near ? r.heading : Math.atan2(x - r.x, z - r.z);
  f.move(r.id, r.x + Math.sin(h) * speed * DT, Math.min(f.open ? COOP_LENGTH + 40 : BARRIER, r.z + Math.cos(h) * speed * DT), h, speed, false);
}

const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** What each kind of job needs of rider number `i`: something to do now, or somewhere to be, or nothing special. */
type Plan = { hit?: Mob; rope?: Mob; go?: { x: number; z: number; near: number } } | null;
function plan(f: Fight, goal: string, r: Rider, i: number, split: boolean): Plan {
  const by = (list: Mob[]) => [...list].sort((a, b) => gap(a, r) - gap(b, r));
  /** Each their own, or all the same one. */
  const share = (list: Mob[]) => list[split ? i % list.length : 0];
  switch (goal) {
    case 'gate': {
      const up = f.mobs.filter((m) => m.kind === 'winch' && m.mode !== 'dead');
      return by(f.alive('wolf')).some((w) => gap(w, r) < 5) || !up.length ? null : { hit: share(up) };
    }
    case 'raid': {
      const all = f.alive('raider');
      const mine = all.filter((m) => m.prey === (split ? i % 3 : 0));
      return all.length ? { hit: by(mine.length ? mine : all)[0] } : null;
    }
    case 'catapults': {
      const c = share(f.alive('catapult'));
      const guard = by([...f.alive('shieldman'), ...f.alive('archer')])[0];
      return guard && gap(guard, r) < 9 ? { hit: guard } : c ? { rope: c } : null;
    }
    case 'ram': {
      const [w] = f.wards;
      if (i === 0) return { go: { x: w.x + 4, z: w.z, near: 3 } };
      const m = by([...f.alive('raider').filter((m) => gap(m, w) < 25), ...f.alive('shieldman'), ...f.alive('archer')])[0];
      return m ? { hit: m } : { go: { x: w.x - 4, z: w.z, near: 3 } };
    }
    case 'champions': {
      const all = f.alive('champion');
      if (!all.length) return null;
      const m = share(all);
      // Hit him so he follows, then off to your own end.
      if (split && m.safe && m.target === r.id) return { go: { x: 0, z: FIGHT_FROM + (i % 2 ? 40 : 200), near: 3 } };
      return { hit: m };
    }
    case 'blackknight': {
      const banners = f.alive('banner');
      return banners.length ? { hit: share(banners) } : { hit: f.alive('blackknight')[0] };
    }
  }
  return null;
}

/**
 * `help`: do they get each other up, free each other and share the job? `split`: do they take different parts of it?
 * `clumsy`: do they play like people new to it: ride about for a third of the time, and hit half as often, not always hard? `until`: stop here (s).
 */
function play(f: Fight, goal: string, { help = true, split = true, clumsy = false, until = Infinity } = {}): void {
  const next = new Map(f.riders.map((r) => [r.id, 0]));
  const chance = dice(99);
  const dithers = new Map(f.riders.map((r) => [r.id, { on: false, till: 0 }]));
  while (!f.over && f.time < until) {
    const pic = f.picture();
    assert.equal(pic.t, 'coop');
    if (pic.t !== 'coop') return;
    for (const [i, r] of [...f.riders].entries()) {
      if (r.state === DOWN || r.state === PINNED || (f.riders.length > 1 && r.state === HOLD)) continue;
      if (f.open) {
        rideTo(f, r, 0, COOP_LENGTH + 40, 0);
        continue;
      }
      if (r.state === PULL) {
        // The wagon to the gate; a catapult the long way down the field.
        if (goal === 'wagon') rideTo(f, r, 0, BARRIER, 0);
        else rideTo(f, r, 0, f.mobs[r.on].homeZ < FIGHT_FROM + 110 ? BARRIER : FIGHT_FROM, 0);
        continue;
      }
      if (f.fought < 1 && r.z < FIGHT_FROM + 20) {
        rideTo(f, r, r.x, FIGHT_FROM + 25, 0);
        continue;
      }
      const mind = dithers.get(r.id)!;
      if (clumsy && f.time > mind.till) Object.assign(mind, { on: chance() < 1 / 3, till: f.time + 1.5 + chance() * 1.5 });
      if (clumsy && mind.on && r.state !== PULL) {
        rideTo(f, r, r.x * 0.5, r.z + (r.id % 2 ? 20 : -20), 0);
        continue;
      }
      const roped = r.state === HOLD; // alone: fighting with the rope in hand
      const near = (d: number) => !split || d < 45; // not from the other end of the field
      const fallen = help ? f.riders.find((o) => o.state === DOWN && near(gap(o, r))) : undefined;
      const mobs = f.alive().filter((m) => !m.def.fixed).sort((a, b) => gap(a, r) - gap(b, r));
      const pin = help ? mobs.find((m) => m.mode === 'pin' && near(gap(m, r))) : undefined;
      const held = mobs.find((m) => m.mode === 'held' && m.kind === 'bull');
      const job = plan(f, goal, r, i, split);
      const m = pin ?? held ?? job?.hit ?? (job?.go ? mobs.find((o) => gap(o, r) < 8) : mobs[0]);
      if (roped) {
        // Standing still.
      } else if (fallen) rideTo(f, r, fallen.x, fallen.z, 3);
      else if (goal === 'wagon' && !f.riders.some((o) => o.state === PULL)) {
        const [x, z] = pic.goal.wards?.[0] ?? [0, WAGON_START];
        rideTo(f, r, x, z, 5);
        f.grab(r.id);
        continue;
      } else if (job?.rope && !pin) {
        rideTo(f, r, job.rope.x, job.rope.z, 5);
        if (gap(job.rope, r) < 8) f.grab(r.id);
        continue;
      } else if (job?.go && !pin) rideTo(f, r, job.go.x, job.go.z, job.go.near);
      else if (m) {
        const reach = COOP_WEAPONS[r.weapon].reach;
        // Round behind what's guarded in front.
        if (m.def.guards && f.riders.length > 1 && m.target !== r.id) rideTo(f, r, m.x - Math.sin(m.heading) * 4, m.z - Math.cos(m.heading) * 4, 1);
        else rideTo(f, r, m.x, m.z, Math.min(reach - 1, 6));
        if (goal === 'bulls' && !held && help) f.grab(r.id);
      } else rideTo(f, r, r.x, FIGHT_FROM + 110, 5);
      if (m && f.time >= next.get(r.id)! && (!m.safe || m.target !== r.id)) {
        next.set(r.id, f.time + (r.weapon === 'hammer' ? 1.6 : 1) * (clumsy ? 2 : 1));
        f.swing(r.id, !clumsy || chance() < 0.5, false, m.id);
      }
    }
    f.step(DT);
    for (const m of f.mobs) assert.ok(Number.isFinite(m.x + m.z + m.heading + m.health), `mob ${m.id} is somewhere`);
    for (const r of f.riders) assert.ok(r.health <= 100 && (r.health >= 0 || r.state !== OK));
  }
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const tell = (runs: Fight[]) => {
  const won = runs.filter((f) => f.over === 'clear');
  return `won ${won.length}/${runs.length}, ${Math.round(won.reduce((s, f) => s + f.time, 0) / won.length)} s; lost: ${runs.filter((f) => f.over === 'lost').map((f) => `${f.note} ${Math.round(f.time)} s`).join(' | ')}`;
};
const STAGES = MISSIONS.flatMap((m, mission) => m.stages.map(({ name, goal }, stage) => ({ at: { mission, stage }, name, goal })));

for (const { at, name, goal } of STAGES) {
  const runs = (count: number, how = {}) =>
    SEEDS.map((seed) => {
      const { fight } = begin(at, count, seed);
      play(fight, goal, how);
      return fight;
    });
  for (const count of [2, 4, 8]) {
    test(`${name}: ${count} riders who work together win`, (t) => {
      const all = runs(count);
      t.diagnostic(tell(all));
      if (at.mission || goal === 'gate') t.diagnostic(`all in one bunch: ${tell(runs(count, { split: false }))}`);
      assert.ok(all.filter((f) => f.over === 'clear').length >= 5, 'too few won');
      const clumsy = runs(count, { clumsy: true });
      t.diagnostic(`clumsy: ${tell(clumsy)}`);
      assert.ok(clumsy.filter((f) => f.over === 'clear').length >= 7, 'too hard for clumsy riders');
    });
  }
  test(`${name}: standing about loses`, () => {
    const { fight } = begin(at, 2);
    for (const r of fight.riders) fight.move(r.id, r.x, FIGHT_FROM + 20, 0, 0, false);
    while (!fight.over) fight.step(DT);
    assert.equal(fight.over, 'lost');
  });
  test(`${name}: can be finished by the one who's left`, (t) => {
    const won = SEEDS.filter((seed) => {
      const { fight } = begin(at, 2, seed);
      fight.leave(2);
      play(fight, goal);
      return fight.over === 'clear';
    });
    t.diagnostic(`won ${won.length}/10`);
    assert.ok(won.length > 0);
  });
}

test('a pinned rider is freed by a friend, not by themselves', () => {
  const { fight, said } = begin({ mission: 0, stage: 0 }, 2);
  const [a, b] = fight.riders;
  for (const r of [a, b]) fight.move(r.id, r.x, FIGHT_FROM + 20, 0, 0, false);
  for (let i = 0; i < 3000 && a.state !== PINNED && b.state !== PINNED; i++) fight.step(DT);
  const [stuck, friend] = a.state === PINNED ? [a, b] : [b, a];
  assert.equal(stuck.state, PINNED);
  assert.equal(fight.swing(stuck.id, false, false, stuck.on), undefined);
  assert.equal(stuck.state, PINNED);
  if (friend.state === OK) {
    fight.move(friend.id, stuck.x + 2, stuck.z, 0, 0, false);
    fight.swing(friend.id, true, false, stuck.on);
    fight.step(DT);
    assert.equal(stuck.state, OK);
    assert.ok(said.some((m) => m.t === 'coop-saved' && m.id === stuck.id && m.by === friend.id));
  }
});

test('a bull is only hurt while a friend holds it, and a bear only from behind', () => {
  const { fight, said } = begin({ mission: 0, stage: 3 }, 2);
  const [a, b] = fight.riders;
  for (const r of [a, b]) fight.move(r.id, r.x, FIGHT_FROM + 20, 0, 0, false);
  for (let i = 0; i < 100 && !fight.mobs.some((m) => m.mode === 'roam'); i++) fight.step(DT);
  const bull = fight.mobs.find((m) => m.mode === 'roam')!;
  fight.move(a.id, bull.x, bull.z - 4, 0, 0, false);
  fight.move(b.id, bull.x, bull.z + 4, 0, 0, false);
  fight.swing(b.id, false, false, bull.id);
  fight.step(DT);
  assert.equal(bull.health, bull.most);
  assert.ok(said.some((m) => m.t === 'coop-hit' && m.how === 'block'));
  fight.grab(a.id);
  assert.equal(a.state, HOLD);
  fight.step(1);
  fight.swing(b.id, false, false, bull.id);
  fight.step(DT);
  assert.ok(bull.health < bull.most);
});

/** Two riders, and one of a kind stood in front of the first, facing them. */
function facingOne(kind: 'shieldman' | 'archer', weapons: WeaponId[]) {
  const { fight, said } = begin({ mission: 1, stage: 1 }, 2, 1, weapons);
  const [a, b] = fight.riders;
  const m = fight.spawn(kind, 0, FIGHT_FROM + 110)!;
  m.heading = Math.PI;
  fight.move(a.id, 0, FIGHT_FROM + 106, 0, 0, false);
  fight.move(b.id, 0, FIGHT_FROM + 114, Math.PI, 0, false);
  assert.ok(facing(m, a) > 0.9 && facing(m, b) < -0.9);
  return { fight, said, a, b, m };
}

test('a shield stops blows from in front, not from behind, and heavy weapons break it', () => {
  const sword = facingOne('shieldman', ['sword', 'sword']);
  sword.fight.swing(1, false, false, sword.m.id);
  sword.fight.step(0.01);
  assert.equal(sword.m.health, sword.m.most);
  sword.fight.swing(2, false, false, sword.m.id);
  sword.fight.step(0.01);
  assert.ok(sword.m.health < sword.m.most);
  for (const weapon of ['lance', 'hammer'] as WeaponId[]) {
    const { fight, m } = facingOne('shieldman', [weapon, 'sword']);
    fight.swing(1, true, false, m.id);
    fight.step(0.01);
    assert.ok(m.health < m.most, weapon);
  }
});

test('a roped enemy is held, and a friend hits it twice as hard', () => {
  const { fight, a, m } = facingOne('shieldman', ['lasso', 'sword']);
  fight.swing(a.id, true, false, m.id);
  fight.step(0.01);
  assert.equal(m.mode, 'held');
  fight.time += 2; // too late to be a team hit
  const before = m.health;
  fight.swing(2, false, false, m.id);
  fight.step(0.01);
  assert.equal(before - m.health, 2);
  assert.equal(m.mode, 'held');
  for (let i = 0; i < 30; i++) fight.step(DT);
  assert.notEqual(m.mode, 'held');
});

test('a blow on the ground can be jumped, a rock can’t', () => {
  const { fight, a, b } = facingOne('archer', ['sword', 'sword']);
  fight.move(a.id, 0, FIGHT_FROM + 106, 0, 0, true);
  fight.move(b.id, 0, FIGHT_FROM + 107, 0, 0, false);
  fight.drop('slam', a, 0, FIGHT_FROM + 106, 5, 20, 0.1);
  fight.step(0.11);
  assert.deepEqual([a.health, b.health], [100, 88]);
  fight.drop('rock', a, 0, FIGHT_FROM + 106, 5, 20, 0.1);
  fight.step(0.11);
  assert.deepEqual([a.health, b.health], [88, 76]);
});

test('friends can come and go mid-fight, and it stays as hard as there are riders', () => {
  for (const { at, goal } of STAGES) {
    const { fight } = begin(at, 2, 3);
    play(fight, goal, { until: 45 });
    const big = fight.mobs.filter((m) => m.mode !== 'gone');
    const before = big.map((m) => ({ m, most: m.most, share: m.health / m.most }));
    for (const id of [7, 8]) fight.join(newRider(id, 'Late', 'sword', 0, 0, newScore()));
    for (const { m, most, share } of before) {
      assert.ok(m.most >= most);
      assert.ok(Math.abs(m.health / m.most - share) < 1e-9);
    }
    play(fight, goal, { until: 60 });
    fight.leave(1);
    fight.leave(7);
    play(fight, goal, { until: 75 });
    fight.leave(2);
    play(fight, goal);
    assert.equal(fight.over, 'clear', `${goal}: ${fight.note}`);
  }
});

test('each time a stage is lost it hits less hard', () => {
  const left = [0, 1, 2, 9].map((losses) => {
    const rider = newRider(1, 'A', 'sword', 0, 0, newScore());
    const fight = new Fight(MISSIONS[0].stages[0], [rider, newRider(2, 'B', 'sword', 0, 0, newScore())], () => {}, dice(1), losses);
    fight.hurt(rider, 50, { x: 0, z: 0 });
    return rider.health;
  });
  assert.ok(left[0] < left[1] && left[1] < left[2] && left[2] < left[3] && left[3] < 100);
});

test('prizes go to the best, and only if they did something', () => {
  const none = newScore();
  assert.deepEqual(awards([{ name: 'A', score: none }]), []);
  assert.deepEqual(awards([{ name: 'A', score: none }, { name: 'B', score: { ...none, saves: 1 } }]), [{ name: 'B', what: 'Lifesaver: 1 rescue' }]);
});
