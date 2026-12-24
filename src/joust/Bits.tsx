// Splinters of a broken lance, and the dust under the hooves. The game loop throws them up through a ref.
import { useFrame } from '@react-three/fiber';
import { useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';
import { tex } from '../game/textures';

export interface BitsHandle {
  /** A lance shatters here, going that way along the lists (±1). */
  splinter(at: THREE.Vector3, way: number, colours: string[]): void;
  dust(x: number, z: number, amount: number): void;
  clear(): void;
}

const SPLINTERS = 90;
const DUST = 160;
const between = (a: number, b: number) => a + (b - a) * Math.random();

interface Bit {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  turn: THREE.Vector3;
  rot: THREE.Euler;
  size: THREE.Vector3;
  live: boolean;
}

/** `speed`: how fast time is going (slow motion), read each frame. */
export function Bits({ ref, speed }: { ref: Ref<BitsHandle>; speed: { current: number } }) {
  const wood = useRef<THREE.InstancedMesh>(null);
  const next = useRef(0);
  const bits = useMemo<Bit[]>(
    () => Array.from({ length: SPLINTERS }, () => ({ pos: new THREE.Vector3(0, -9, 0), vel: new THREE.Vector3(), turn: new THREE.Vector3(), rot: new THREE.Euler(), size: new THREE.Vector3(), live: false })),
    [],
  );
  const puffs = useMemo(() => ({ at: 0, vel: new Float32Array(DUST * 3), life: new Float32Array(DUST) }), []);
  const cloud = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DUST * 3).fill(-9), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(DUST * 4), 4));
    return g;
  }, []);
  const o = useMemo(() => new THREE.Object3D(), []);

  useImperativeHandle(
    ref,
    () => ({
      splinter(at, way, colours) {
        const c = new THREE.Color();
        for (let i = 0; i < SPLINTERS / 2; i++) {
          const k = next.current++ % SPLINTERS;
          const b = bits[k];
          b.live = true;
          b.pos.copy(at).add(o.position.set(between(-0.1, 0.1), between(-0.1, 0.1), between(-0.4, 0.4)));
          b.vel.set(between(-3.2, 3.2), between(0.5, 6), way * between(-2, 7));
          b.turn.set(between(-14, 14), between(-14, 14), between(-14, 14));
          const long = Math.random() < 0.15 ? between(0.3, 0.65) : between(0.05, 0.22);
          b.size.set(between(0.012, 0.035), between(0.012, 0.03), long);
          c.set(i % 3 === 0 ? '#d9b27c' : colours[i % colours.length]);
          wood.current?.setColorAt(k, c);
        }
        if (wood.current?.instanceColor) wood.current.instanceColor.needsUpdate = true;
      },
      dust(x, z, amount) {
        const pos = cloud.getAttribute('position');
        for (let i = 0; i < amount; i++) {
          const k = puffs.at++ % DUST;
          pos.setXYZ(k, x + between(-0.35, 0.35), 0.1, z + between(-0.7, 0.7));
          puffs.vel.set([between(-0.7, 0.7), between(0.3, 1.3), between(-0.6, 0.6)], k * 3);
          puffs.life[k] = 1;
        }
      },
      clear() {
        for (const b of bits) {
          b.live = false;
          b.pos.y = -9;
        }
      },
    }),
    [bits, cloud, puffs, o],
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05) * speed.current;
    const mesh = wood.current;
    if (mesh) {
      bits.forEach((b, i) => {
        if (b.live) {
          b.vel.y -= 9.8 * dt;
          b.pos.addScaledVector(b.vel, dt);
          b.rot.set(b.rot.x + b.turn.x * dt, b.rot.y + b.turn.y * dt, b.rot.z + b.turn.z * dt);
          if (b.pos.y < 0.04 && b.vel.y < 0) {
            b.pos.y = 0.04;
            b.vel.set(b.vel.x * 0.4, -b.vel.y * 0.25, b.vel.z * 0.4);
            b.turn.multiplyScalar(0.35);
            if (b.vel.lengthSq() < 0.15) {
              b.live = false; // lies where it fell
              b.rot.x = b.rot.z = 0;
            }
          }
        }
        o.position.copy(b.pos);
        o.rotation.copy(b.rot);
        o.scale.copy(b.size);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    const pos = cloud.getAttribute('position');
    const col = cloud.getAttribute('color');
    for (let i = 0; i < DUST; i++) {
      if (puffs.life[i] <= 0) continue;
      puffs.life[i] = Math.max(0, puffs.life[i] - dt * 0.9);
      pos.setXYZ(i, pos.getX(i) + puffs.vel[i * 3] * dt, pos.getY(i) + puffs.vel[i * 3 + 1] * dt, pos.getZ(i) + puffs.vel[i * 3 + 2] * dt);
      col.setXYZW(i, 0.74, 0.62, 0.46, 0.42 * puffs.life[i]);
    }
    pos.needsUpdate = col.needsUpdate = true;
  });

  return (
    <>
      <instancedMesh ref={wood} args={[undefined, undefined, SPLINTERS]} frustumCulled={false} castShadow>
        <boxGeometry />
        <meshLambertMaterial />
      </instancedMesh>
      <points geometry={cloud} frustumCulled={false}>
        <pointsMaterial size={0.7} map={tex('dot')} vertexColors transparent depthWrite={false} />
      </points>
    </>
  );
}
