// Dust (steeplechase) or turf (cross country) kicked up by the hooves, spray in water,
// and a few birds circling ahead of the player. Reads the race state each frame; no React state.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { Course } from '../sim/course';
import type { RaceState } from '../sim/race';
import { courseLook } from './content/skies';
import { Confetti } from './Finish';
import type { QualitySettings } from './quality';
import { between } from './random';
import { tex } from './textures';
import { ease } from '../sim/math';

type Kind = 'dust' | 'turf' | 'splash';

const LOOK: Record<Kind, { color: [number, number, number]; alpha: number; up: [number, number]; back: [number, number]; side: number; gravity: number; life: [number, number] }> = {
  dust: { color: [0.78, 0.64, 0.46], alpha: 0.5, up: [0.5, 1.5], back: [0.05, 0.15], side: 0.6, gravity: 1.5, life: [0.8, 1.4] },
  turf: { color: [0.36, 0.3, 0.2], alpha: 0.95, up: [1.5, 3], back: [0.1, 0.2], side: 0.6, gravity: 9.8, life: [0.4, 0.7] },
  splash: { color: [0.86, 0.94, 1], alpha: 0.85, up: [1.8, 3.8], back: [-0.05, 0.1], side: 1.3, gravity: 9.8, life: [0.5, 0.9] },
};


function HoofSpray({ raceRef, course, quality }: { raceRef: RefObject<RaceState>; course: Course; quality: QualitySettings }) {
  const { unlit, rain } = courseLook(course);
  const n = quality.particles;
  const sim = useMemo(
    () => ({
      vel: new Float32Array(n * 3),
      life: new Float32Array(n),
      maxLife: new Float32Array(n).fill(1),
      alpha: new Float32Array(n),
      gravity: new Float32Array(n),
      next: 0,
      carry: 0,
    }),
    [n],
  );
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    return g;
  }, [n]);
  const material = useMemo(
    () => new THREE.PointsMaterial({ size: 0.45, map: tex('dot'), vertexColors: true, transparent: true, depthWrite: false, color: new THREE.Color().setScalar(unlit) }),
    [unlit],
  );

  useFrame((_, delta) => {
    const r = raceRef.current;
    const dt = Math.min(delta, 0.05);
    const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = geometry.getAttribute('color') as THREE.BufferAttribute;
    const fx = Math.sin(r.heading);
    const fz = Math.cos(r.heading);
    const grounded = r.y - r.ground < 0.05;

    // Emit
    let kind: Kind | null = null;
    let rate = 0;
    if (r.inWater && r.speed > 1) {
      kind = 'splash';
      rate = 40 + r.speed * 8;
    } else if (grounded && r.speed > 5 && !r.finished) {
      kind = course.kind === 'xc' || rain ? 'turf' : 'dust'; // no dust in the wet
      rate = (r.speed - 5) * (kind === 'dust' ? 4 : 2.2);
    }
    sim.carry += rate * dt;
    while (kind && sim.carry >= 1) {
      sim.carry -= 1;
      const L = LOOK[kind];
      const i = sim.next;
      sim.next = (sim.next + 1) % n;
      const behind = kind === 'splash' ? between(-1, 1) : between(0.6, 1.2);
      const lat = between(-0.35, 0.35);
      pos.setXYZ(i, r.x - fx * behind + fz * lat, r.ground + 0.1, r.z - fz * behind - fx * lat);
      const back = r.speed * between(L.back[0], L.back[1]);
      const side = between(-L.side, L.side);
      sim.vel[i * 3] = -fx * back + fz * side;
      sim.vel[i * 3 + 1] = between(L.up[0], L.up[1]);
      sim.vel[i * 3 + 2] = -fz * back - fx * side;
      sim.maxLife[i] = sim.life[i] = between(L.life[0], L.life[1]);
      sim.alpha[i] = L.alpha;
      sim.gravity[i] = L.gravity;
      col.setXYZW(i, L.color[0], L.color[1], L.color[2], L.alpha);
    }
    if (!kind) sim.carry = 0;

    // Move and fade
    for (let i = 0; i < n; i++) {
      if (sim.life[i] <= 0) continue;
      sim.life[i] -= dt;
      if (sim.life[i] <= 0) {
        col.setW(i, 0);
        continue;
      }
      sim.vel[i * 3 + 1] -= sim.gravity[i] * dt;
      pos.setXYZ(i, pos.getX(i) + sim.vel[i * 3] * dt, pos.getY(i) + sim.vel[i * 3 + 1] * dt, pos.getZ(i) + sim.vel[i * 3 + 2] * dt);
      col.setW(i, sim.alpha[i] * (sim.life[i] / sim.maxLife[i]));
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

const BIRDS = 7;

function Birds({ raceRef }: { raceRef: RefObject<RaceState> }) {
  const left = useRef<THREE.InstancedMesh>(null);
  const right = useRef<THREE.InstancedMesh>(null);
  const wing = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.14, 0, 0, -0.1, 0.65, 0, -0.06], 3));
    g.computeVertexNormals();
    return g;
  }, []);
  const birds = useMemo(
    () => Array.from({ length: BIRDS }, (_, i) => ({ phase: i * 0.9, radius: 14 + (i % 3) * 5, height: (i % 4) * 1.5, flap: 7 + (i % 3) })),
    [],
  );
  const centre = useRef(new THREE.Vector3(0, 25, 60));
  const tmp = useMemo(
    () => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), qz: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), fwd: new THREE.Vector3(0, 0, 1) }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const r = raceRef.current;
    const t = clock.elapsedTime;
    // The flock hangs ahead of the player, high up.
    centre.current.lerp(tmp.p.set(r.x + 12, r.ground + 24, r.z + 70), ease(0.5, Math.min(delta, 0.1)));
    for (let i = 0; i < BIRDS; i++) {
      const b = birds[i];
      const a = t * 0.35 + b.phase;
      const x = centre.current.x + Math.cos(a) * b.radius;
      const z = centre.current.z + Math.sin(a) * b.radius;
      const y = centre.current.y + b.height + Math.sin(t * 1.3 + b.phase) * 1.2;
      const heading = Math.atan2(-Math.sin(a), Math.cos(a)); // along the circle
      const flap = Math.sin(t * b.flap + b.phase) * 0.6;
      tmp.q.setFromAxisAngle(tmp.up, heading);
      for (const [mesh, sx, f] of [[left.current, 1, flap], [right.current, -1, -flap]] as const) {
        if (!mesh) continue;
        tmp.qz.setFromAxisAngle(tmp.fwd, f);
        tmp.m.compose(tmp.p.set(x, y, z), tmp.q.clone().multiply(tmp.qz), tmp.s.set(sx, 1, 1));
        mesh.setMatrixAt(i, tmp.m);
      }
    }
    if (left.current) left.current.instanceMatrix.needsUpdate = true;
    if (right.current) right.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      {[left, right].map((ref, k) => (
        <instancedMesh key={k} ref={ref} args={[wing, undefined, BIRDS]} frustumCulled={false}>
          <meshLambertMaterial color="#2b2b2b" side={THREE.DoubleSide} />
        </instancedMesh>
      ))}
    </>
  );
}

export function Effects({ raceRef, course, quality }: { raceRef: RefObject<RaceState>; course: Course; quality: QualitySettings }) {
  return (
    <>
      <HoofSpray raceRef={raceRef} course={course} quality={quality} />
      <Confetti raceRef={raceRef} course={course} quality={quality} />
      {courseLook(course).birds && <Birds raceRef={raceRef} />}
    </>
  );
}
