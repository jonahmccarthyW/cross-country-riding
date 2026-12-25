// Runs the fixed-step sim inside useFrame and pushes the result to the
// horse rig, chase camera, HUD and (online) the server, through refs.
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import type * as THREE from 'three';
import { aimAt, clock, createGhostPose, ghostPose, pushProgress, SEND_INTERVAL, type OnlineSession } from '../net/session';
import { groundY } from '../sim/course';
import {
  attackTarget,
  bumpHorses,
  canAttack,
  canDismount,
  autoKick,
  dismount,
  leaveDouble,
  modeCode,
  MODE_RIDE,
  MOUNT_MAX_SPEED,
  MOUNT_REACH,
  mountOwn,
  nearOwnHorse,
  sendBlow,
  inReach,
  step,
  STEP,
  type OtherHorse,
  type RaceInput,
  type RaceState,
} from '../sim/race';
import { WEAPONS, type WeaponId } from '../../shared/kit';
import type { ClientMsg } from '../../shared/protocol';
import type { HudRefs } from '../ui/Hud';
import { ChaseCamera } from './chaseCamera';
import { animateHorse, type HorsePose, type HorseRig } from './Horse';
import { updateHud } from './hudText';
import { RaceSounds } from './sound/raceSounds';
import { createPlacement, createRiderPose, placeRider, type RiderHolder } from './Rider';
import { fell, nearestBystander } from './scenery/Scatter';
import { chargeWeapon, findTarget, moveMobs, ropeAction, ruleRider } from '../coop/view';
import { aimAtAnimal, sinceStrike, use, type Striker } from './Weapon';

interface Props {
  raceRef: RefObject<RaceState>;
  inputRef: RefObject<RaceInput>;
  session: OnlineSession | null;
  rig: HorseRig;
  rider: RiderHolder;
  weapon: WeaponId | null;
  /** You, for drawing what your weapon does. */
  me: Striker;
  hud: HudRefs;
  running: boolean;
  onFinish: (time: number, penalty: number) => void;
}

const _pose = createGhostPose();
const NO_OTHERS: OtherHorse[] = [];

/** Other riders' horses where they're drawn now (still racing ones only). Reuses `out`. */
function otherHorses(session: OnlineSession, out: OtherHorse[]): OtherHorse[] {
  out.length = 0;
  const now = clock();
  for (const o of session.opponents.values()) {
    if (!ghostPose(o, now, _pose)) continue;
    out.push({ id: o.id, x: _pose.x, y: _pose.y, z: _pose.z, heading: _pose.heading, speed: _pose.speed, mode: _pose.m, horseX: _pose.waits ? _pose.hx : _pose.x, horseZ: _pose.waits ? _pose.hz : _pose.z, waits: _pose.waits });
  }
  return out;
}

function sendState(session: OnlineSession, race: RaceState): void {
  session.lastSent = race.time;
  const m = modeCode(race);
  const msg: ClientMsg = { t: 'state', rt: race.time, x: race.x, y: race.y, z: race.z, h: race.heading, s: race.speed, p: race.penalty, m };
  // Your horse waits: where you got off, or here if you've just been knocked off it.
  if (race.pulledOff || (race.mode !== 'ride' && race.thrown <= 0)) {
    const [hx, hy, hz, hh] = race.mode === 'ride' ? [race.x, race.ground, race.z, race.heading] : [race.horseX, race.horseY, race.horseZ, race.horseHeading];
    Object.assign(msg, { hx, hy, hz, hh });
  }
  if (race.coop && race.y - race.ground > 0.3) Object.assign(msg, { j: 1 });
  session.send(msg);
}

/** Ride Together: use your weapon, the rope, and tell the server if you've gone over the edge. */
function fight(race: RaceState, session: OnlineSession, input: RaceInput, weapon: WeaponId, me: Striker): void {
  const view = session.coop!;
  findTarget(view, race, weapon);
  const blow = chargeWeapon(view, weapon, input.charge, session.myId);
  if (blow) {
    const mob = race.animals.find((a) => a.id === view.target && a.remote);
    session.send({ t: 'swing', ...blow, mob: mob?.id ?? null });
    use(me, weapon, race.x, race.y, race.z, race.heading, mob ? aimAtAnimal(race.course, mob) : null);
    // A charge with the lance: a burst of speed too.
    if (blow.big && weapon === 'lance') race.boost = Math.max(race.boost, 1);
  }
  // A fence jumped well, for the prizes.
  if (race.lastJumpTime > view.jumpedAt) {
    view.jumpedAt = race.lastJumpTime;
    if (race.jumpTiming === 'perfect' || race.jumpTiming === 'good') session.send({ t: 'jumped' });
  }
  if (input.mount && race.mountAction) session.send({ t: 'grab' });
  input.mount = input.attack = false;
  race.mountAction = ropeAction(view, race, session.myId);
  if (race.coop?.fell) {
    race.coop.fell = false;
    session.send({ t: 'fell' });
  }
}

/** A ridden horse close enough, and slow enough, to climb on behind its rider (online, on foot). */
function rideTarget(race: RaceState, session: OnlineSession): OtherHorse | null {
  const taken = new Set(session.doubles.values());
  return nearestHorse(race, (o) => o.mode === MODE_RIDE && o.speed <= MOUNT_MAX_SPEED && !taken.has(o.id));
}

const ownHorseAway = (race: RaceState) => Math.hypot(race.horseX - race.x, race.horseZ - race.z);

/** A horse whose rider is off it, there to be taken (nearer than your own). */
const horseToTake = (race: RaceState): OtherHorse | null => (race.mode === 'foot' && race.grounded ? nearestHorse(race, (o) => o.waits, ownHorseAway(race)) : null);

/** The nearest horse to get onto of those that will do. */
function nearestHorse(race: RaceState, will: (o: OtherHorse) => boolean, within = Infinity): OtherHorse | null {
  let best: OtherHorse | null = null;
  let bestD = Math.min(MOUNT_REACH, within);
  for (const o of race.others) {
    if (!will(o)) continue;
    const d = Math.hypot(o.horseX - race.x, o.horseZ - race.z);
    if (d <= bestD) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/** Riding double: sit where the other player's horse is drawn now. False if that horse is gone or riderless. */
function followCarrier(race: RaceState, session: OnlineSession): boolean {
  const o = session.opponents.get(race.carrier);
  if (!o || !ghostPose(o, clock(), _pose) || _pose.m !== MODE_RIDE) return false;
  race.x = _pose.x;
  race.y = _pose.y;
  race.z = _pose.z;
  race.heading = _pose.heading;
  race.speed = _pose.speed;
  race.vy = _pose.vy;
  race.ground = groundY(race.course, race.x, race.z);
  if (race.y < race.ground) race.y = race.ground;
  race.grounded = race.y - race.ground < 0.05;
  return true;
}

/** Get off, get on, or climb up behind another rider, as fits. */
function mountPressed(race: RaceState, session: OnlineSession | null): void {
  if (race.thrown > 0 || race.finished) return;
  if (race.mode === 'ride') dismount(race);
  else if (race.mode === 'double') {
    leaveDouble(race);
    session?.send({ t: 'dismount' });
  } else if (session && horseToTake(race)) session.send({ t: 'steal', target: horseToTake(race)!.id });
  else if (nearOwnHorse(race)) mountOwn(race);
  else if (session) {
    const target = rideTarget(race, session);
    if (target) session.send({ t: 'mount', target: target.id });
  }
}

/** What the GET OFF / GET ON button would do now. */
function mountAction(race: RaceState, session: OnlineSession | null): void {
  race.mountAction = '';
  race.mountName = '';
  if (race.thrown > 0 || race.finished) return;
  if (race.mode === 'ride') race.mountAction = canDismount(race) ? 'off' : '';
  else if (race.mode === 'double') race.mountAction = 'off';
  else {
    const take = session && horseToTake(race);
    if (!take && nearOwnHorse(race)) {
      race.mountAction = 'on';
      return;
    }
    const target = take || (session && rideTarget(race, session));
    if (session && target) {
      race.mountAction = take ? 'take' : 'with';
      race.mountName = session.opponents.get(target.id)?.name ?? '';
    }
  }
}

const _horse: HorsePose = { x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity };

export function GameLoop({ raceRef, inputRef, session, rig, rider, weapon, me, hud, running, onFinish }: Props) {
  const acc = useRef(0);
  const lastRace = useRef<RaceState | null>(null);
  const reported = useRef(false);
  const others = useRef<OtherHorse[]>([]);
  const riderPose = useRef(createRiderPose());
  const placement = useRef(createPlacement());
  const chase = useRef(new ChaseCamera());
  const sounds = useRef(new RaceSounds());

  useFrame((state, delta) => {
    const race = raceRef.current;
    const cam = state.camera;
    const dt = Math.min(delta, 0.1);
    let snapCamera = false;

    if (race !== lastRace.current) {
      lastRace.current = race;
      acc.current = 0;
      reported.current = race.finished; // coming back to a race that's over: already reported
      snapCamera = true;
    }

    if (session) session.rigs.set(session.myId, rig);
    if (running && !race.finished) {
      // Other riders' horses (online), for collisions, kicks and the animals.
      race.others = session ? otherHorses(session, others.current) : NO_OTHERS;
      if (race.mode === 'double' && race.thrown <= 0 && (!session || !followCarrier(race, session))) {
        leaveDouble(race); // their horse is gone, or they came off it
        session?.send({ t: 'dismount' });
      }
      race.loaded = !!session && [...session.doubles.values()].includes(session.myId);
      const coop = session?.coop;
      if (coop) {
        ruleRider(coop, race, session.myId);
        moveMobs(coop, race, dt);
      }
      if (!coop && inputRef.current.mount) {
        inputRef.current.mount = false;
        mountPressed(race, session);
      }
      // A blow that lands stops everything for an instant, so it's felt.
      if (!coop || clock() >= coop.stopTo) acc.current += dt;
      while (acc.current >= STEP && !race.finished) {
        step(race, inputRef.current, STEP);
        acc.current -= STEP;
        if (session) pushProgress(session.mine, race.time, race.z);
      }
      if (session && race.thrown <= 0) bumpHorses(race, race.others);
      const kickedHorse = coop ? null : autoKick(race);
      if (kickedHorse) session?.send({ t: 'kick', target: kickedHorse.id });
      const input = inputRef.current;
      if (coop && weapon) fight(race, session, input, weapon, me);
      else if (input.attack) {
        input.attack = false;
        if (weapon && canAttack(race, weapon)) {
          race.lastAttackTime = race.time;
          const { horse, animal } = attackTarget(race, weapon);
          if (animal) sendBlow(race, weapon, race.x, race.z, animal);
          session?.send({ t: 'attack', target: horse?.id ?? null, animal: animal?.id ?? null });
          const { reach, ahead } = WEAPONS[weapon];
          const watcher = horse || animal ? null : nearestBystander((x, z) => inReach(race, x, z, reach, ahead));
          const aim = horse && session ? aimAt(session, horse.id) : animal ? aimAtAnimal(race.course, animal) : watcher ? (out: THREE.Vector3) => void out.set(watcher.x, watcher.y + 1.1, watcher.z) : null;
          use(me, weapon, race.x, race.y, race.z, race.heading, aim);
          if (watcher) fell(watcher, race.x, race.z, me.strike!.at + me.strike!.lands);
        }
      }
      if (session && race.time - session.lastSent >= SEND_INTERVAL) sendState(session, race);
      if (!coop) mountAction(race, session);
    } else {
      inputRef.current.attack = false;
      inputRef.current.mount = false;
      race.mountAction = '';
    }

    if (race.finished && !reported.current) {
      reported.current = true;
      if (session) sendState(session, race); // final position at the line
      onFinish(race.finishTime ?? race.time, race.penalty);
    }

    // Horse: ridden (or throwing you), or waiting where you got off.
    if (race.mode !== 'ride') {
      _horse.x = race.horseX;
      _horse.y = race.horseY;
      _horse.z = race.horseZ;
      _horse.heading = race.horseHeading;
      animateHorse(rig, _horse, dt);
    } else animateHorse(
      rig,
      {
        x: race.x,
        y: race.y,
        z: race.z,
        heading: race.heading,
        speed: race.speed,
        vy: race.vy,
        air: race.y - race.ground,
        slope: race.slope,
        sinceHit: race.time - Math.max(race.lastHitTime, race.lastRefusalTime),
        stumble: Math.max(race.stumble, race.refusal),
        sinceKick: race.time - race.lastKickTime,
        sinceKicked: race.time - Math.max(race.lastKickedTime, race.lastBiteTime, race.lastSpookTime),
        sinceThrown: race.time - race.lastThrownTime,
        sinceRear: race.time - race.lastRearTime,
      },
      dt,
    );

    // Rider
    if (rider.rig) {
      const at = placement.current;
      at.mode = modeCode(race);
      at.x = race.x;
      at.y = race.mode === 'foot' ? race.ground : race.y;
      at.z = race.z;
      at.heading = race.heading;
      at.speed = race.speed;
      at.hop = race.y - race.ground;
      at.sinceThrown = race.time - race.lastThrownTime;
      at.thrownOnFoot = race.mode === 'foot';
      at.landY = race.ground;
      at.won = race.finished;
      at.weapon = weapon;
      at.sinceAttack = sinceStrike(me);
      const carrier = race.mode === 'double' && session ? (session.rigs.get(race.carrier) ?? null) : null;
      placeRider(rider.rig, riderPose.current, at, rig, carrier, dt);
    }

    chase.current.update(cam as THREE.PerspectiveCamera, race, dt, snapCamera, session?.coop ? clock() - session.coop.hitAt : Infinity);
    updateHud(hud, race, session, running);
    sounds.current.update(race, rig, running && !race.finished, dt);
  });

  return null;
}
