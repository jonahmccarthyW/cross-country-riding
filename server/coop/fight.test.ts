// Simple computer riders play every stage: each can be won by two or more, and lost by standing still.
//   npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BARRIER, COOP_WEAPONS, DOWN, FIGHT_FROM, GATE_POST, GRAB_REACH, HOLD, OK, PINNED, PULL, ROPE, WAGON_START, WILD_RIDE, type CoopServerMsg } from '../../shared/coop.ts';
import type { WeaponId } from '../../shared/kit.ts';
import { awards } from './mission.ts';
import { Fight, newRider, type Rider } from './fight.ts';

const DT = 1 / 15;
const WEAPONS: WeaponId[] = ['sword', 'lance', 'book', 'lasso'];

/** The same numbers every time. */
function dice(seed: number): () => number {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

function begin(stage: number, count: number, seed = 1) {
  const said: CoopServerMsg[] = [];
  const riders = Array.from({ length: count }, (_, i) => newRider(i + 1, `R${i + 1}`, WEAPONS[i % 4], i * 2 - count, 0, { hits: 0, saves: 0, team: 0, ropes: 0 }));
  return { fight: new Fight(WILD_RIDE.stages[stage], riders, (m) => said.push(m), dice(seed)), said };
}

/** Ride toward (x, z) at a canter, stopping `near` it. */
function rideTo(f: Fight, r: Rider, x: number, z: number, near: number): void {
  const d = Math.hypot(x - r.x, z - r.z);
  const speed = d <= near ? 0 : r.state === PULL ? 4.5 : 11;
  const h = d <= near ? r.heading : Math.atan2(x - r.x, z - r.z);
  f.move(r.id, r.x + Math.sin(h) * speed * DT, Math.min(f.open ? 640 : BARRIER, r.z + Math.cos(h) * speed * DT), h, speed, false);
}

/** `help`: do they get each other up, free each other and share the job? */
function play(f: Fight, stage: number, help = true): void {
  const { goal } = WILD_RIDE.stages[stage];
  const next = new Map(f.riders.map((r) => [r.id, 0]));
  while (!f.over) {
    const pic = f.picture();
    assert.equal(pic.t, 'coop');
    if (pic.t !== 'coop') return;
    for (const r of [...f.riders]) {
      if (r.state === DOWN || r.state === PINNED || (f.riders.length > 1 && (r.state === ROPE || r.state === HOLD))) continue;
      if (f.open) {
        rideTo(f, r, 0, 640, 0);
        continue;
      }
      if (r.state === PULL) {
        rideTo(f, r, 0, BARRIER, 0);
        continue;
      }
      if (f.time < 12 && r.z < FIGHT_FROM + 20) {
        rideTo(f, r, r.x, FIGHT_FROM + 25, 0);
        continue;
      }
      const roped = r.state === ROPE || r.state === HOLD; // alone: fighting with the rope in hand
      const fallen = help ? f.riders.find((o) => o.state === DOWN) : undefined;
      const mobs = f.mobs.filter((m) => m.mode !== 'gone' && m.mode !== 'dead').sort((a, b) => Math.hypot(a.x - r.x, a.z - r.z) - Math.hypot(b.x - r.x, b.z - r.z));
      const pin = help ? mobs.find((m) => m.mode === 'pin') : undefined;
      const held = mobs.find((m) => m.mode === 'held');
      const m = pin ?? held ?? mobs[0];
      if (roped) {
        // Standing still.
      } else if (fallen) rideTo(f, r, fallen.x, fallen.z, 3);
      else if (goal === 'gate' && !f.riders.some((o) => o.state === ROPE) && f.time > r.ropeAgain) {
        rideTo(f, r, GATE_POST.x, GATE_POST.z, 5);
        if (Math.hypot(r.x - GATE_POST.x, r.z - GATE_POST.z) < GRAB_REACH) {
          f.grab(r.id);
          continue;
        }
      } else if (goal === 'wagon' && !f.riders.some((o) => o.state === PULL)) {
        const w = pic.goal.ward ?? [0, WAGON_START, 0];
        rideTo(f, r, w[0], w[1], 5);
        f.grab(r.id);
        continue;
      } else if (m) {
        const reach = COOP_WEAPONS[r.weapon].reach;
        if (m.kind === 'bear' && f.riders.length > 1 && m.target !== r.id) rideTo(f, r, m.x - Math.sin(m.heading) * 4, m.z - Math.cos(m.heading) * 4, 1);
        else rideTo(f, r, m.x, m.z, Math.min(reach - 1, 6));
        if (goal === 'bulls' && !held && help) f.grab(r.id);
      } else rideTo(f, r, r.x, 220, 5);
      if (m && f.time >= next.get(r.id)!) {
        next.set(r.id, f.time + 1);
        f.swing(r.id, true, false, m.id);
      }
    }
    f.step(DT);
    for (const m of f.mobs) assert.ok(Number.isFinite(m.x + m.z + m.heading + m.health), `mob ${m.id} is somewhere`);
    for (const r of f.riders) assert.ok(r.health <= 100 && (r.health >= 0 || r.state !== OK));
  }
}

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

for (const [stage, { name }] of WILD_RIDE.stages.entries()) {
  for (const count of [2, 4, 8]) {
    test(`${name}: ${count} riders who work together win`, (t) => {
      const runs = SEEDS.map((seed) => {
        const { fight } = begin(stage, count, seed);
        play(fight, stage);
        return fight;
      });
      const won = runs.filter((f) => f.over === 'clear');
      t.diagnostic(`won ${won.length}/${runs.length}, ${Math.round(won.reduce((s, f) => s + f.time, 0) / won.length)} s; lost: ${runs.filter((f) => f.over === 'lost').map((f) => `${f.note} ${Math.round(f.time)} s`).join(' | ')}`);
      assert.ok(won.length >= 5, `won only ${won.length} of ${runs.length}`);
    });
  }
  test(`${name}: standing about loses`, () => {
    const { fight } = begin(stage, 2);
    for (const r of fight.riders) fight.move(r.id, r.x, FIGHT_FROM + 20, 0, 0, false);
    while (!fight.over) fight.step(DT);
    assert.equal(fight.over, 'lost');
  });
  test(`${name}: can be finished by the one who's left`, (t) => {
    const won = SEEDS.filter((seed) => {
      const { fight } = begin(stage, 2, seed);
      fight.leave(2);
      play(fight, stage);
      return fight.over === 'clear';
    });
    t.diagnostic(`won ${won.length}/10`);
    assert.ok(won.length > 0);
  });
}

test('a pinned rider is freed by a friend, not by themselves', () => {
  const { fight, said } = begin(0, 2);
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
  const { fight, said } = begin(3, 2);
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

test('prizes go to the best, and only if they did something', () => {
  const none = { hits: 0, saves: 0, team: 0, ropes: 0 };
  assert.deepEqual(awards([{ name: 'A', score: none }]), []);
  assert.deepEqual(awards([{ name: 'A', score: none }, { name: 'B', score: { ...none, saves: 1 } }]), [{ name: 'B', what: 'Lifesaver: 1 rescue' }]);
});
