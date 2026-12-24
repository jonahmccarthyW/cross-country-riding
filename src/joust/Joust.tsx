// Jousting: a tournament against four knights, each better than the last, or a friend online. This runs the bout (sim.ts) and
// shows it: both knights, the arena, the camera and the sounds.
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import type { HorseChoice } from '../../shared/horses';
import type { ArmourId } from '../../shared/kit';
import { START_GAP, TOP_SPEED } from '../../shared/joust';
import { lookOf, RIDER_COLOURS, type RiderChoice, type RiderId } from '../../shared/riders';
import { Backdrop, Sun, VIEW } from '../game/Atmosphere';
import { courseLook } from '../game/content/skies';
import { animateHorse, createHorseRig, Horse, seatOf, type HorsePose, type HorseRig } from '../game/Horse';
import { KeepUp, useSharpness } from '../game/KeepUp';
import { QUALITY, type Quality, type QualitySettings } from '../game/quality';
import { between, pick } from '../game/random';
import { createRiderPose, poseRider } from '../game/Rider';
import { Reflections } from '../game/shine';
import { loop, play } from '../game/sound/player';
import { eachHoof, HOOVES } from '../game/sound/raceSounds';
import { ease } from '../sim/math';
import { useWarmUp, WarmUp } from '../game/WarmUp';
import type { CharacterProps } from '../ui/CharacterPicker';
import { Arena } from './Arena';
import { buildKnight, poseKnight, type KnightModel, type KnightPose } from './armour';
import { bard } from './barding';
import { Bits, type BitsHandle } from './Bits';
import { createJoustHud, JoustControls, JoustHud, JoustOver, JoustPaused, JoustSetup, updateJoustHud, type JoustHudRefs } from './JoustUi';
import { OPPONENTS, type Opponent } from './knights';
import { createLesson, teach, type Lesson } from './lesson';
import { stored } from '../stored';
import { report, type Duel } from './duel';
import { CONTACT_GAP, createBout, createJoustInput, gapOf, step, STEP, type Bout, type JoustInput, type Side } from './sim';

/** Each knight rides this far from the barrier (m). */
const LANE = 0.95;
const LOOK = courseLook({ biome: 'meadow', sky: 'day' });

// ---------- One knight on a horse ----------

interface Fighter {
  /** +1 rides up the lists (you), −1 down them. */
  way: 1 | -1;
  rig: HorseRig;
  knight: KnightModel;
  colours: string[];
  pose: KnightPose;
  horse: HorsePose;
  /** Where the lance points, from the knight. */
  aim: THREE.Vector3;
  /** Seconds since being knocked out of the saddle, and where from. */
  fall: { since: number; from: THREE.Vector3; lance: THREE.Quaternion } | null;
  cycle: number;
}

function useFighter(way: 1 | -1, horse: HorseChoice, rider: RiderChoice, metal: ArmourId, q: QualitySettings) {
  const rig = useMemo(createHorseRig, []);
  const knight = useMemo(() => buildKnight(rider, metal, q.shadows), [rider, metal, q]);
  useEffect(() => knight.dispose, [knight]);
  const dress = useMemo(() => bard(rider, metal, q.shadows), [rider, metal, q]);
  const fighter = useMemo<Fighter>(
    () => ({
      way,
      rig,
      knight,
      colours: [RIDER_COLOURS[rider.silks], RIDER_COLOURS[rider.accent]],
      pose: { lower: 0, speed: 0, cycle: 0, visor: 0, recoil: 0, brace: 0, cheer: 0, target: new THREE.Vector3() },
      horse: { x: -way * LANE, y: 0, z: 0, heading: way > 0 ? 0 : Math.PI, speed: 0, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity },
      aim: new THREE.Vector3(way * 0.25, 1.9, way * 8),
      fall: null,
      cycle: 0,
    }),
    [way, rig, knight, rider],
  );
  const view = (
    <>
      <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[rider.silks]} fine={q.detail} dress={dress} />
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
  const seat = seatOf(f.rig);
  k.rig.root.visible = k.lance.root.visible = !!seat;
  if (!seat) return; // still loading

  if (f.fall) {
    // Thrown back out of the saddle, slowing as the horse gallops on.
    const s = (f.fall.since += dt);
    const { from } = f.fall;
    Object.assign(_fallen, { mode: 'fallen', since: s * 0.8, heading: h.heading, fromX: from.x, fromY: from.y, fromZ: from.z, x: from.x - f.way * 1.15, y: 0.09, z: from.z + f.way * 2.6 });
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

type Screen = 'setup' | 'bout' | 'won' | 'lost' | 'taught';

interface LoopProps {
  me: Fighter;
  foe: Fighter;
  boutRef: RefObject<Bout>;
  input: JoustInput;
  hud: JoustHudRefs;
  /** Against another player. */
  duel?: Duel;
  /** A practice run. */
  lesson?: Lesson | null;
  screen: Screen;
  paused: boolean;
  onOver: (won: boolean) => void;
}

const _cam = new THREE.Vector3();
const _look = new THREE.Vector3();

function Loop({ me, foe, boutRef, input, hud, duel, lesson = null, screen, paused, onOver }: LoopProps) {
  const acc = useRef(0);
  const look = useRef(new THREE.Vector3(0, 1.6, 0));
  const spin = useRef(0);
  const was = useRef<{ bout: Bout | null; phase: string; pass: number }>({ bout: null, phase: '', pass: 0 });
  const over = useRef(false);
  /** This pass's blows have been shown. */
  const landed = useRef(false);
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
    const slow = b.phase === 'charge' && gap < 17 ? 0.42 : b.phase !== 'past' ? 1 : !b.me.blow ? 0.05 : b.t < 0.4 ? 0.22 : 1; // no blow yet: hold until the server has judged it
    time.current = paused ? 0 : lesson && screen === 'bout' ? Math.min(slow, teach(lesson, b, input, real)) : slow;
    const dt = real * time.current;
    let snap = false;

    if (b !== was.current.bout || b.pass !== was.current.pass) {
      if (b !== was.current.bout) over.current = false;
      was.current = { bout: b, phase: '', pass: b.pass };
      acc.current = 0;
      landed.current = false;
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
        // Lined up again, or my lance has just landed: show or send that first.
        if (b.pass !== was.current.pass || (duel && b.phase === 'past' && !b.me.blow)) break;
      }
    }

    if (duel && screen === 'bout') report(duel, clock.elapsedTime);

    if (b.phase !== was.current.phase) {
      if (b.phase === 'past' || was.current.phase !== 'past') met.current = me.horse.z + (CONTACT_GAP / 2) * me.way;
      was.current.phase = b.phase;
    }
    // The blow.
    if (b.phase === 'past' && b.me.blow && !landed.current) {
      landed.current = true;
      for (const [f, own, by, from] of [[foe, b.foe, b.me, me], [me, b.me, b.foe, foe]] as const) {
        struck(f, by, own);
        if (!by.blow || by.blow.zone === 'miss') continue;
        chestOf(f, _v);
        _v.x -= from.way * by.x;
        _v.y += by.y;
        play('clang', { gain: by.blow.zone === 'body' ? 0.55 : 0.8, rate: by.blow.zone === 'helm' ? 1.25 : between(0.95, 1.05) });
        if (by.blow.broken) {
          from.knight.lance.front.visible = false;
          bits.current?.splinter(_v, from.way, from.colours);
          play('crack', { gain: 1, rate: between(0.92, 1.08) });
        }
        shake.current = Math.max(shake.current, by.blow.broken ? 1 : 0.4);
        if (by.blow.unhorsed) play('land', { gain: 1, rate: 0.7 });
      }
      if (b.me.points + b.foe.points > 0 || me.fall || foe.fall) play('cheer', { gain: 0.8 });
    }
    if (lesson && b.phase === 'past' && b.t > 2.8 && !over.current && screen === 'bout') {
      over.current = true;
      onOver(true);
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
          play(pick(HOOVES), { gain: near * (0.25 + 0.6 * (speed / TOP_SPEED)), rate: between(0.8, 0.92) * (slow < 1 ? 0.75 : 1), pan: f === foe ? 0 : -0.1 });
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
      // Back a little on a tall screen, and looking low, so the knight stands above the menu.
      const tall = cam.aspect < 1;
      const away = tall ? 7.4 : 6;
      _cam.set(x + Math.sin(a) * away, 2.1, z + Math.cos(a) * away);
      _look.set(x, tall ? 0.95 : 1.15, z);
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

    updateJoustHud(hud, b, lesson);
  });
  return <Bits ref={bits} speed={time} />;
}

// ---------- Everything ----------

interface StageProps extends Omit<LoopProps, 'me' | 'foe'> {
  horse: HorseChoice;
  rider: RiderChoice;
  armour: ArmourId;
  them: Opponent;
  quality: QualitySettings;
}

function Stage({ horse, rider, armour, them, quality: q, ...loopProps }: StageProps) {
  const me = useFighter(1, horse, rider, armour, q);
  const foe = useFighter(-1, them.horse, them.rider, them.metal, q);
  /** The sun's shadows stay round you. */
  const at = useRef({ x: 0, z: 0, ground: 0 });
  useFrame(() => void (at.current.z = me.fighter.horse.z));
  return (
    <>
      <color attach="background" args={[LOOK.haze]} />
      <fog attach="fog" args={[LOOK.haze, 90, 330]} />
      <Backdrop look={LOOK} />
      {q.detail && <Reflections look={LOOK} />}
      <Sun raceRef={at} quality={q} look={LOOK} />
      <Arena look={LOOK} quality={q} />
      {me.view}
      {foe.view}
      <Loop me={me.fighter} foe={foe.fighter} {...loopProps} />
    </>
  );
}

/** The picture: the arena and both knights. */
function Lists(props: StageProps) {
  const { quality: q } = props;
  const { frameloop, onReady } = useWarmUp();
  const sharpness = useSharpness(q.dpr);
  return (
    <Canvas className="scene" shadows={q.shadows ? 'percentage' : false} dpr={sharpness.dpr} frameloop={frameloop} camera={{ fov: 50, near: 0.2, far: VIEW, position: [3, 2.2, -START_GAP / 2 + 5] }}>
      <Stage {...props} />
      <KeepUp {...sharpness} />
      <WarmUp onReady={onReady} />
    </Canvas>
  );
}

/** Whether you've been through the practice run. */
const learned = stored<'no' | 'yes'>('steeplechase.jousted', ['no', 'yes']);

/** The tournament. `onFriend`: joust a friend instead. */
export function Joust({ quality, onFriend, connecting, onQuit, ...character }: CharacterProps & { quality: Quality; onFriend: () => void; connecting: boolean; onQuit: () => void }) {
  const [screen, setScreen] = useState<Screen>('setup');
  const [round, setRound] = useState(0);
  const [paused, setPaused] = useState(false);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const input = useMemo(createJoustInput, []);
  const hud = useMemo(createJoustHud, []);
  const newBout = (r: number) => createBout(OPPONENTS[r].skill, Math.floor(Math.random() * 2 ** 31));
  const boutRef = useRef<Bout>(null!);
  boutRef.current ??= newBout(0);
  const them = OPPONENTS[round];

  const show = (r: number, next: Screen, teaching: Lesson | null = null) => {
    boutRef.current = newBout(r);
    setLesson(teaching);
    Object.assign(input, createJoustInput());
    setRound(r);
    setPaused(false);
    setScreen(next);
  };
  const toSetup = () => show(0, 'setup');
  const practise = () => show(0, 'bout', createLesson());
  /** The first time, the practice run comes first. */
  const start = () => (learned.load() === 'yes' ? show(0, 'bout') : practise());
  const won = screen === 'won';
  const over = (won: boolean) => {
    if (lesson) learned.save('yes');
    setScreen(lesson ? 'taught' : won ? 'won' : 'lost');
  };
  const champion = won && round === OPPONENTS.length - 1;

  return (
    <div className="app">
      <Lists horse={character.horse} rider={lookOf(character.rider)} armour={character.kit.armour} them={them} quality={QUALITY[quality]} boutRef={boutRef} input={input} hud={hud} lesson={lesson} screen={screen} paused={paused} onOver={over} />
      {screen === 'setup' && <JoustSetup {...character} onStart={start} onPractice={practise} onFriend={onFriend} connecting={connecting} onBack={onQuit} />}
      {screen === 'bout' && <JoustHud refs={hud} foe={them.name} />}
      {screen === 'bout' && !paused && <JoustControls input={input} refs={hud} onPause={() => setPaused(true)} />}
      {paused && <JoustPaused onResume={() => setPaused(false)} onQuit={toSetup} />}
      {screen === 'taught' && (
        <div className="overlay joust-setup">
          <h1>That's a joust!</h1>
          <p>In a real one you ride three rounds. Most points wins, and knocking them off wins at once.</p>
          <button className="big" onClick={() => show(0, 'bout')}>
            Start the tournament
          </button>
          <button className="secondary" onClick={practise}>
            Practise again
          </button>
          <button className="secondary" onClick={toSetup}>
            Back
          </button>
        </div>
      )}
      {(won || screen === 'lost') && (
        <JoustOver title={champion ? 'Champion!' : undefined} won={won} them={them.name} bout={boutRef.current}>
          {won && !champion && <p>Next: {OPPONENTS[round + 1].name}</p>}
          {!champion && (
            <button className="big" onClick={() => show(won ? round + 1 : round, 'bout')}>
              {won ? 'Next knight' : 'Try again'}
            </button>
          )}
          <button className={champion ? 'big' : 'secondary'} onClick={toSetup}>
            {champion ? 'Finish' : 'Leave the tournament'}
          </button>
        </JoustOver>
      )}
    </div>
  );
}

/** One bout against another player. `onLobby`: back to the room; `onLeave`: the same, giving up the bout. */
export function JoustDuel({ duel, horse, rider, armour, quality, onLobby, onLeave }: { duel: Duel; horse: HorseChoice; rider: RiderId; armour: ArmourId; quality: Quality; onLobby: () => void; onLeave: () => void }) {
  const [screen, setScreen] = useState<Screen>('bout');
  const [menu, setMenu] = useState(false);
  const input = useMemo(createJoustInput, []);
  const hud = useMemo(createJoustHud, []);
  const boutRef = useRef(duel.bout);
  const them = useMemo<Opponent>(() => ({ ...duel.foe, rider: lookOf(duel.foe.rider), skill: 0, metal: duel.foe.kit.armour }), [duel]);
  const over = screen !== 'bout';

  return (
    <div className="app">
      <Lists horse={horse} rider={lookOf(rider)} armour={armour} them={them} quality={QUALITY[quality]} boutRef={boutRef} input={input} hud={hud} duel={duel} screen={screen} paused={false} onOver={(won) => setScreen(won ? 'won' : 'lost')} />
      {!over && <JoustHud refs={hud} foe={them.name} />}
      {!over && !menu && <JoustControls input={input} refs={hud} onPause={() => setMenu(true)} />}
      {!over && menu && <JoustPaused online onResume={() => setMenu(false)} onQuit={onLeave} />}
      {over && (
        <JoustOver won={screen === 'won'} left={duel.left} them={them.name} bout={duel.bout}>
          <button className="big" onClick={onLobby}>
            Back to the lobby
          </button>
        </JoustOver>
      )}
    </div>
  );
}
