// Runs the fixed-step sim inside useFrame and pushes the result to the
// horse rig, chase camera, HUD and (online) the server, through refs.
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { liveGap, pushProgress, SEND_INTERVAL, type OnlineSession } from '../net/session';
import { terrainY } from '../sim/course';
import {
  isWrongWay,
  PENALTY_MISSED,
  PENALTY_PER_HIT,
  PENALTY_REFUSAL,
  step,
  STEP,
  wrapAngle,
  type RaceInput,
  type RaceState,
} from '../sim/race';
import { formatTime, type HudRefs } from '../ui/Hud';
import { animateHorse, type HorseRig } from './Horse';

const CAM_BACK = 7;
const CAM_UP = 3.2;
const CAM_AHEAD = 8;

interface Props {
  raceRef: RefObject<RaceState>;
  inputRef: RefObject<RaceInput>;
  session: OnlineSession | null;
  rig: HorseRig;
  hud: HudRefs;
  running: boolean;
  onFinish: (time: number, penalty: number) => void;
}

function sendState(session: OnlineSession, race: RaceState): void {
  session.lastSent = race.time;
  session.send({ t: 'state', rt: race.time, x: race.x, y: race.y, z: race.z, h: race.heading, s: race.speed, p: race.penalty });
}

export function GameLoop({ raceRef, inputRef, session, rig, hud, running, onFinish }: Props) {
  const acc = useRef(0);
  const lastRace = useRef<RaceState | null>(null);
  const reported = useRef(false);
  const camHeading = useRef(0);
  const camPos = useRef(new THREE.Vector3());
  const lookAt = useRef(new THREE.Vector3());

  useFrame((state, delta) => {
    const race = raceRef.current;
    const cam = state.camera;
    const dt = Math.min(delta, 0.1);
    let snapCamera = false;

    if (race !== lastRace.current) {
      lastRace.current = race;
      acc.current = 0;
      reported.current = false;
      camHeading.current = race.heading;
      snapCamera = true;
    }

    if (running && !race.finished) {
      acc.current += dt;
      while (acc.current >= STEP && !race.finished) {
        step(race, inputRef.current, STEP);
        acc.current -= STEP;
        if (session) pushProgress(session.mine, race.time, race.z);
      }
      if (session && race.time - session.lastSent >= SEND_INTERVAL) sendState(session, race);
    }
    if (session) {
      // Ghost clock follows my race time, and keeps running once I've finished.
      if (race.finished) session.viewTime += dt;
      else if (running) session.viewTime = race.time;
    }

    if (race.finished && !reported.current) {
      reported.current = true;
      if (session) sendState(session, race); // final position at the line
      onFinish(race.finishTime ?? race.time, race.penalty);
    }

    // Horse
    animateHorse(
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
      },
      dt,
    );

    // Chase camera
    const k = snapCamera ? 1 : 1 - Math.exp(-5 * dt);
    camHeading.current += wrapAngle(race.heading - camHeading.current) * k; // short way round
    const fx = Math.sin(camHeading.current);
    const fz = Math.cos(camHeading.current);
    // Follow the ground, with only part of each jump, so the view stays steady.
    const air = race.y - race.ground;
    const target = camPos.current.set(race.x - fx * CAM_BACK, race.ground + CAM_UP + air * 0.5, race.z - fz * CAM_BACK);
    if (snapCamera) cam.position.copy(target);
    else cam.position.lerp(target, k);
    // Never sink into a hill behind the horse.
    const camFloor = terrainY(race.course, cam.position.x, cam.position.z) + 1.2;
    if (cam.position.y < camFloor) cam.position.y = camFloor;
    lookAt.current.set(race.x + fx * CAM_AHEAD, race.ground + 1.2 + air * 0.3, race.z + fz * CAM_AHEAD);
    cam.lookAt(lookAt.current);

    // HUD
    if (hud.time) hud.time.textContent = formatTime(race.time);
    if (hud.distance) hud.distance.textContent = `${Math.max(0, Math.ceil(race.course.length - race.z))} m`;
    if (hud.speed) hud.speed.textContent = `${Math.round(race.speed * 3.6)} km/h`;
    if (hud.gait) hud.gait.textContent = race.gait.toUpperCase();
    if (hud.penalty) hud.penalty.textContent = race.penalty === 0 ? 'Clear' : `+${race.penalty} s`;
    if (hud.stamina) {
      hud.stamina.style.width = `${race.stamina}%`;
      hud.stamina.classList.toggle('blown', race.blown);
      hud.stamina.classList.toggle('low', !race.blown && race.stamina < 30);
    }
    if (hud.staminaPct) hud.staminaPct.textContent = `${Math.round(race.stamina)}%`;
    if (hud.status) {
      let status = '';
      if (race.time - race.lastMissTime < 1.5) status = `MISSED FENCE! +${PENALTY_MISSED} s`;
      else if (race.circle) status = race.time - race.lastRefusalTime < 6 ? `REFUSED! +${PENALTY_REFUSAL} s: CIRCLING BACK` : 'TOO SLOW: CIRCLING BACK';
      else if (race.inDitch) status = `IN THE DITCH! +${PENALTY_PER_HIT} s`;
      else if (race.stumble > 0) status = `HIT! +${PENALTY_PER_HIT} s`;
      else if (race.blown) status = 'OUT OF STAMINA: RECOVERING';
      else if (race.stamina < 30 && race.gait === 'gallop') status = 'STAMINA LOW: SLOW DOWN';
      else if (race.time < 4 && race.pace === 0) status = 'PUSH THE STICK UP TO GO';
      else if (race.scraping) status = race.course.kind === 'xc' ? 'FIELD EDGE' : 'RAIL';
      else if (race.inWater) status = 'SPLASH';
      hud.status.textContent = status;
    }
    if (hud.wrongWay) hud.wrongWay.classList.toggle('show', running && !race.finished && !race.circle && isWrongWay(race));
    if (hud.gap) {
      const gap = session ? liveGap(session, race.time, race.penalty) : null;
      if (!gap) hud.gap.textContent = '';
      else if (gap.seconds >= 0) hud.gap.textContent = `+${gap.seconds.toFixed(1)}s behind ${gap.name}`;
      else hud.gap.textContent = `${(-gap.seconds).toFixed(1)}s ahead of ${gap.name}`;
      hud.gap.classList.toggle('ahead', !!gap && gap.seconds < 0);
    }
  });

  return null;
}
