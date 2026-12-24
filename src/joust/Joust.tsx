// Jousting: a tournament against four knights, each better than the last. This runs the bout (sim.ts) and
// shows it: both knights, the arena, the camera and the sounds.
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import type { HorseChoice } from '../../shared/horses';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import { Backdrop, Sun } from '../game/Atmosphere';
import { courseLook } from '../game/content/skies';
import { animateHorse, createHorseRig, Horse, seatOf, type HorsePose, type HorseRig } from '../game/Horse';
import { QUALITY, type Quality, type QualitySettings } from '../game/quality';
import { createRiderPose, poseRider } from '../game/Rider';
import { loop, play } from '../game/sound/player';
import { eachHoof, HOOVES } from '../game/sound/raceSounds';
import type { CharacterProps } from '../ui/CharacterPicker';
import { Arena, Reflections } from './Arena';
import { buildKnight, poseKnight, type KnightModel, type KnightPose } from './armour';
import { bard, createWind, type SkirtWind } from './barding';
import { Bits, type BitsHandle } from './Bits';
import { createJoustHud, JoustControls, JoustHud, JoustOver, JoustPaused, JoustSetup, updateJoustHud, type JoustHudRefs } from './JoustUi';
import { OPPONENTS, type Metal } from './knights';
import { CONTACT_GAP, createBout, createJoustInput, gapOf, START_GAP, step, STEP, TOP_SPEED, type Bout, type JoustInput, type Side } from './sim';

/** Each knight rides this far from the barrier (m). */
const LANE = 0.95;
const LOOK = courseLook({ biome: 'meadow', sky: 'day' });

const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
const pickOne = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

// ---------- One knight on a horse ----------

interface Fighter {
  /** +1 rides up the lists (you), −1 down them. */
  way: 1 | -1;
  rig: HorseRig;
  knight: KnightModel;
  wind: SkirtWind;
  colours: string[];
  pose: KnightPose;
  horse: HorsePose;
  /** Where the lance points, from the knight. */
  aim: THREE.Vector3;
  /** Seconds since being knocked out of the saddle, and where from. */
  fall: { since: number; from: THREE.Vector3; lance: THREE.Quaternion } | null;
  cycle: number;
}

function useFighter(way: 1 | -1, horse: HorseChoice, rider: RiderChoice, metal: Metal, q: QualitySettings) {
  const rig = useMemo(createHorseRig, []);
  const wind = useMemo(createWind, []);
  const knight = useMemo(() => buildKnight(rider, metal, q.shadows), [rider, metal, q]);
  useEffect(() => knight.dispose, [knight]);
  const dress = useMemo(() => bard(rider, metal, wind, q.shadows), [rider, metal, wind, q]);
  const fighter = useMemo<Fighter>(
    () => ({
      way,
      rig,
      knight,
      wind,
      colours: [RIDER_COLOURS[rider.silks], RIDER_COLOURS[rider.accent]],
      pose: { lower: 0, speed: 0, cycle: 0, visor: 0, recoil: 0, brace: 0, cheer: 0, target: new THREE.Vector3() },
      horse: { x: -way * LANE, y: 0, z: 0, heading: way > 0 ? 0 : Math.PI, speed: 0, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity },
      aim: new THREE.Vector3(way * 0.25, 1.9, way * 8),
      fall: null,
      cycle: 0,
    }),
    [way, rig, knight, wind, rider],
  );
  const view = (
    <>
      <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[rider.silks]} dress={dress} />
      <primitive object={knight.rig.root} />
      <primitive object={knight.lance.root} />
    </>
  );
  return { fighter, view };
}

const _v = new THREE.Vector3();
const _chest = new THREE.Vector3();
const _fallen = createRiderPose();

/** The middle of a knight's chest, where aim is measured from. */
const chestOf = (f: Fighter, out: THREE.Vector3) => f.knight.rig.torso.localToWorld(out.set(0, 0.24, 0));

/** Move and pose one knight for this frame. `other`: who the lance is pointed at. */
function show(f: Fighter, side: Side, other: Fighter, bout: Bout, dt: number, cheer: boolean): void {
  const { pose: p, horse: h, knight: k } = f;
  h.z = f.way * (side.d - START_GAP / 2);
  h.speed = side.speed;
  animateHorse(f.rig, h, dt);
  f.wind.cycle.value = f.rig.cycle;
  f.wind.pace.value = side.speed;
  const seat = seatOf(f.rig);
  k.rig.root.visible = k.lance.root.visible = !!seat;
  if (!seat) return; // still loading

  if (f.fall) {
    // Thrown back out of the saddle, slowing as the horse gallops on.
    const s = (f.fall.since += dt);
    const { from } = f.fall;
    Object.assign(_fallen, { mode: 'fallen', since: s * 0.62, heading: h.heading, fromX: from.x, fromY: from.y, fromZ: from.z, x: from.x - f.way * 1.15, y: 0.09, z: from.z + f.way * 2.6 });
    poseRider(k.rig, _fallen, dt);
    k.lance.root.position.y = Math.max(0.06, k.lance.root.position.y - s * 9 * dt);
    k.lance.root.quaternion.slerp(f.fall.lance, ease(5, dt));
    return;
  }
  p.speed = side.speed;
  p.cycle = f.rig.cycle;
  p.lower = side.lower;
  p.visor += ((bout.phase === 'charge' || bout.phase === 'past' || (bout.phase === 'salute' && bout.t > 1.6) ? 1 : 0) - p.visor) * ease(9, dt);
  p.recoil *= Math.exp(-3.4 * dt);
  p.brace += ((side.brace > 0 ? 1 : 0) - p.brace) * ease(12, dt);
  const high = cheer || (bout.phase === 'salute' && bout.pass === 1 && bout.t > 0 && bout.t < 1.7);
  p.cheer += ((high ? 1 : 0) - p.cheer) * ease(5, dt);
  // Level: straight at the spot aimed for. Past them: ahead again.
  if (bout.phase === 'charge') {
    chestOf(other, _chest);
    _v.set(_chest.x - f.way * side.x, _chest.y + side.y, _chest.z).sub(_chest.set(h.x, 0, h.z));
    f.aim.copy(_v);
  } else f.aim.lerp(_v.set(f.way * 0.4, 2.3, f.way * 6), ease(3, dt));
  p.target.set(h.x, 0, h.z).add(f.aim);
  poseKnight(k, seat, p);
}

/** Everything back as it should be for a new pass. */
function ready(f: Fighter): void {
  f.fall = null;
  f.knight.lance.front.visible = true;
  f.pose.recoil = f.pose.lower = 0;
}

/** This knight has just been struck. */
function struck(f: Fighter, by: Side, own: Side): void {
  const blow = by.blow;
  if (!blow || blow.zone === 'miss') return;
  f.pose.recoil = blow.broken ? (own.brace > 0 ? 0.35 : 0.75) : 0.2;
  if (!blow.unhorsed) return;
  const from = f.knight.rig.root.getWorldPosition(new THREE.Vector3());
  f.knight.rig.torso.rotation.set(0, 0, 0);
  f.fall = { since: 0, from, lance: new THREE.Quaternion().setFromUnitVectors(_v.set(0, 0, 1), _chest.set(f.way * 0.5, 0, f.way).normalize()) };
}

// ---------- The loop ----------

type Screen = 'setup' | 'bout' | 'won' | 'lost';

interface LoopProps {
  me: Fighter;
  foe: Fighter;
  boutRef: RefObject<Bout>;
  input: JoustInput;
  hud: JoustHudRefs;
  screen: Screen;
  paused: boolean;
  onOver: (won: boolean) => void;
}

const _cam = new THREE.Vector3();
const _look = new THREE.Vector3();

function Loop({ me, foe, boutRef, input, hud, screen, paused, onOver }: LoopProps) {
  const acc = useRef(0);
  const look = useRef(new THREE.Vector3(0, 1.6, 0));
  const spin = useRef(0);
  const was = useRef<{ bout: Bout | null; phase: string; pass: number }>({ bout: null, phase: '', pass: 0 });
  const over = useRef(false);
  const time = useRef(1);
  const bits = useRef<BitsHandle>(null);
  /** Where the lances met. */
  const met = useRef(0);
  const shake = useRef(0);

  useEffect(() => () => loop('crowd', 0), []);

  useFrame(({ camera, clock }, delta) => {
    const cam = camera as THREE.PerspectiveCamera;
    const b = boutRef.current;
    const real = Math.min(delta, 0.05);
    const gap = gapOf(b);
    // Slow motion as the lances come together, and for a moment after.
    const slow = b.phase === 'charge' && gap < 17 ? 0.42 : b.phase === 'past' && b.t < 0.4 ? 0.22 : 1;
    time.current = paused ? 0 : slow;
    const dt = real * time.current;
    let snap = false;

    if (b !== was.current.bout || b.pass !== was.current.pass) {
      if (b !== was.current.bout) over.current = false;
      was.current = { bout: b, phase: '', pass: b.pass };
      acc.current = 0;
      ready(me);
      ready(foe);
      bits.current?.clear();
      snap = true;
      if (screen === 'bout') play('fanfare', { gain: b.pass === 1 ? 0.7 : 0.4 });
    }

    if (screen === 'bout') {
      acc.current += dt;
      while (acc.current >= STEP) {
        step(b, input, STEP);
        acc.current -= STEP;
        if (b.pass !== was.current.pass) break; // lined up again: show that first
      }
    }

    // The blow.
    if (b.phase !== was.current.phase) {
      if (b.phase === 'past' && was.current.phase === 'charge') {
        met.current = me.horse.z + (CONTACT_GAP / 2) * me.way;
        for (const [f, own, by, from] of [[foe, b.foe, b.me, me], [me, b.me, b.foe, foe]] as const) {
          struck(f, by, own);
          if (!by.blow || by.blow.zone === 'miss') continue;
          chestOf(f, _v);
          _v.x -= from.way * by.x;
          _v.y += by.y;
          play('clang', { gain: by.blow.zone === 'body' ? 0.55 : 0.8, rate: by.blow.zone === 'helm' ? 1.25 : 0.95 + Math.random() * 0.1 });
          if (by.blow.broken) {
            from.knight.lance.front.visible = false;
            bits.current?.splinter(_v, from.way, from.colours);
            play('crack', { gain: 1, rate: 0.92 + Math.random() * 0.16 });
          }
          shake.current = Math.max(shake.current, by.blow.broken ? 1 : 0.4);
          if (by.blow.unhorsed) play('land', { gain: 1, rate: 0.7 });
        }
        if (b.me.points + b.foe.points > 0 || me.fall || foe.fall) play('cheer', { gain: 0.8 });
      }
      was.current.phase = b.phase;
    }
    if (b.phase === 'over' && !over.current && screen === 'bout') {
      over.current = true;
      onOver(!!b.won);
    }

    show(me, b.me, foe, b, dt, b.phase === 'over' && !!b.won);
    show(foe, b.foe, me, b, dt, b.phase === 'over' && !b.won);

    // Hooves and dust, quieter from further off.
    for (const f of [me, foe]) {
      const { speed, z } = f.horse;
      if (dt > 0 && speed > 0.4) {
        const near = 1 / (1 + (Math.abs(z - me.horse.z) / 16) ** 2);
        eachHoof(f.cycle, f.rig.cycle, speed, () => {
          play(pickOne(HOOVES), { gain: near * (0.25 + 0.6 * (speed / TOP_SPEED)), rate: (0.8 + Math.random() * 0.12) * (slow < 1 ? 0.75 : 1), pan: f === foe ? 0 : -0.1 });
          if (speed > 4) bits.current?.dust(f.horse.x, z, 2);
        });
      }
      f.cycle = f.rig.cycle;
    }
    loop('crowd', paused ? 0 : screen === 'setup' ? 0.08 : b.phase === 'charge' ? 0.2 + 0.3 * (1 - gap / START_GAP) : 0.3);

    // Camera: round your knight; over the right shoulder as you ride; then beside the barrier for the blow.
    const { x, z } = me.horse;
    let fov = 52;
    let quick = 7;
    if (screen === 'setup') {
      spin.current += real * 0.22;
      const a = 0.7 + spin.current;
      _cam.set(x + Math.sin(a) * 5.2, 2.1, z + Math.cos(a) * 5.2);
      _look.set(x, 1.65, z);
      fov = 40;
    } else if (b.phase === 'salute') {
      const t = THREE.MathUtils.smoothstep(b.t, 0.9, 2.8);
      _cam.set(x - 2.6 + 1.6 * t, 1.9 + 0.95 * t, z + 3.4 - 8.2 * t);
      _look.set(x, 1.8, z + 11 * t);
      if (b.t < 1.1 && b.pass > 1) snap = true;
    } else if (b.phase === 'charge') {
      const near = 1 - Math.min(1, gap / 55);
      _cam.set(x - 1.15 + 0.35 * near, 2.95 - 0.3 * near, z - 4.9 + 1.2 * near);
      _look.set(x + 0.75, 1.9, z + 12);
      fov = 54 + 8 * (b.me.speed / TOP_SPEED) - 20 * near;
      quick = 14;
    } else {
      const fell = foe.fall ? foe : me.fall ? me : null;
      const s = me.fall && !foe.fall ? -1 : 1;
      _cam.set(s * 6.1, 2.15, met.current - 3.6 + b.t * 0.5);
      if (fell) fell.knight.rig.root.getWorldPosition(_look);
      else _look.set(0, 1.7, met.current + Math.min(b.t, 1.2) * 2.5);
      if (b.phase === 'over') _cam.y += 0.5;
      fov = 46;
      quick = 6;
      if (b.phase === 'past' && b.t < 0.06) snap = true;
    }
    cam.position.lerp(_cam, snap ? 1 : ease(quick, real));
    look.current.lerp(_look, snap ? 1 : ease(quick, real));
    shake.current *= Math.exp(-5 * real);
    const j = shake.current * 0.07 + (b.phase === 'charge' ? 0.012 * (b.me.speed / TOP_SPEED) : 0);
    _look.copy(look.current).add(_cam.set(Math.sin(clock.elapsedTime * 41) * j, Math.sin(clock.elapsedTime * 53) * j, 0));
    cam.lookAt(_look);
    cam.fov += (fov - cam.fov) * (snap ? 1 : ease(6, real));
    cam.updateProjectionMatrix();

    updateJoustHud(hud, b);
  });
  return <Bits ref={bits} speed={time} />;
}

// ---------- Everything ----------

interface StageProps extends Omit<LoopProps, 'me' | 'foe'> {
  horse: HorseChoice;
  rider: RiderChoice;
  round: number;
  quality: QualitySettings;
}

function Stage({ horse, rider, round, quality: q, ...loopProps }: StageProps) {
  const them = OPPONENTS[round];
  const me = useFighter(1, horse, rider, 'steel', q);
  const foe = useFighter(-1, them.horse, them.rider, them.metal, q);
  /** The sun's shadows stay round you. */
  const at = useRef({ x: 0, z: 0, ground: 0 });
  useFrame(() => void (at.current.z = me.fighter.horse.z));
  return (
    <>
      <color attach="background" args={[LOOK.haze]} />
      <fog attach="fog" args={[LOOK.haze, 90, 330]} />
      <Backdrop look={LOOK} />
      <Reflections look={LOOK} />
      <Sun raceRef={at} quality={q} look={LOOK} />
      <Arena look={LOOK} quality={q} />
      {me.view}
      {foe.view}
      <Loop me={me.fighter} foe={foe.fighter} {...loopProps} />
    </>
  );
}

export function Joust({ quality, onQuit, ...character }: CharacterProps & { quality: Quality; onQuit: () => void }) {
  const q = QUALITY[quality];
  const [screen, setScreen] = useState<Screen>('setup');
  const [round, setRound] = useState(0);
  const [paused, setPaused] = useState(false);
  const input = useMemo(createJoustInput, []);
  const hud = useMemo(createJoustHud, []);
  const newBout = (r: number) => createBout(OPPONENTS[r].skill, Math.floor(Math.random() * 2 ** 31));
  const boutRef = useRef<Bout>(null!);
  boutRef.current ??= newBout(0);

  const begin = (r: number) => {
    boutRef.current = newBout(r);
    Object.assign(input, createJoustInput());
    setRound(r);
    setPaused(false);
    setScreen('bout');
  };
  const toSetup = () => {
    boutRef.current = newBout(0);
    setRound(0);
    setPaused(false);
    setScreen('setup');
  };

  return (
    <div className="app">
      <Canvas className="scene" shadows={q.shadows ? 'percentage' : false} dpr={[1, q.dpr]} camera={{ fov: 50, near: 0.2, far: 420, position: [3, 2.2, -START_GAP / 2 + 5] }}>
        <Stage horse={character.horse} rider={character.rider} round={round} quality={q} boutRef={boutRef} input={input} hud={hud} screen={screen} paused={paused} onOver={(won) => setScreen(won ? 'won' : 'lost')} />
      </Canvas>
      {screen === 'setup' && <JoustSetup {...character} onStart={() => begin(0)} onBack={onQuit} />}
      {screen === 'bout' && <JoustHud refs={hud} foe={OPPONENTS[round]} />}
      {screen === 'bout' && !paused && <JoustControls input={input} refs={hud} onPause={() => setPaused(true)} />}
      {paused && <JoustPaused onResume={() => setPaused(false)} onQuit={toSetup} />}
      {(screen === 'won' || screen === 'lost') && (
        <JoustOver won={screen === 'won'} round={round} me={boutRef.current.me} foe={boutRef.current.foe} onNext={() => begin(screen === 'won' ? round + 1 : round)} onQuit={toSetup} />
      )}
    </div>
  );
}
