// Sky dome, clouds and a ring of distant hills that travel with the camera, plus the sun:
// a directional light whose shadow box follows the player.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RaceState } from '../sim/race';
import type { CourseLook } from './content/skies';
import type { QualitySettings } from './quality';

/** The glow round the sun: how far it reaches (higher = tighter) and how strong it is, wide and close in. */
const GLOW = [
  { tight: 6, strength: 0.35 },
  { tight: 180, strength: 0.6 },
];

/** Sky from the haze at the horizon (the fog and background use it too, so far things fade into the sky) to the zenith. */
function skyDome(look: CourseLook): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(360, 64, 40);
  const pos = geo.getAttribute('position');
  const colors: number[] = [];
  const haze = new THREE.Color(look.haze);
  const zenith = new THREE.Color(look.zenith);
  const sun = new THREE.Color(look.sun);
  const c = new THREE.Color();
  const dir = new THREE.Vector3();
  const sunDir = new THREE.Vector3(...look.sunDir).normalize();
  for (let i = 0; i < pos.count; i++) {
    const h = Math.max(0, pos.getY(i) / 360);
    c.copy(haze).lerp(zenith, Math.pow(h, 0.55));
    const toward = Math.max(0, dir.fromBufferAttribute(pos, i).normalize().dot(sunDir));
    for (const g of GLOW) c.lerp(sun, toward ** g.tight * g.strength * look.glow);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/** Stars all over the sky, fewer near the horizon. */
function starField(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < 700; i++) {
    const h = 0.12 + 0.88 * Math.random();
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(1 - h * h);
    positions.push(Math.cos(a) * r * 350, h * 350, Math.sin(a) * r * 350);
    const b = 0.25 + 0.75 * Math.random() ** 3;
    colors.push(b * 0.95, b * 0.97, b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geo;
}

/** Soft, puffy clouds scattered round the sky. */
function clouds(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rnd() * 0.3;
    const r = 230 + rnd() * 90;
    const y = 70 + rnd() * 70;
    const puffs = 4 + Math.floor(rnd() * 4);
    for (let k = 0; k < puffs; k++) {
      const size = 9 + rnd() * 10;
      const g = new THREE.IcosahedronGeometry(1, 3);
      m.compose(
        new THREE.Vector3(Math.cos(a) * r + (k - puffs / 2) * 9 + rnd() * 4, y + rnd() * 5, Math.sin(a) * r + rnd() * 10),
        new THREE.Quaternion(),
        new THREE.Vector3(size * 1.3, size * 0.55, size),
      );
      g.applyMatrix4(m);
      g.deleteAttribute('uv');
      parts.push(g);
    }
  }
  return mergeGeometries(parts)!; // each puff keeps its own smooth roundness
}

/** A band of hills on a circle round the camera. */
function hillRing(radius: number, minH: number, maxH: number, seed: number): THREE.BufferGeometry {
  const N = 120;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const t = Math.sin(a * 3 + seed) * 0.5 + Math.sin(a * 7 + seed * 2) * 0.3 + Math.sin(a * 17 + seed * 3) * 0.2;
    const h = minH + (maxH - minH) * (0.5 + 0.5 * t);
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    positions.push(x, h, z, x, -40, z);
    if (i > 0) {
      const p = (i - 1) * 2;
      indices.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

/** Sky, clouds and far hills, centred on the camera every frame. */
export function Backdrop({ look }: { look: CourseLook }) {
  const group = useRef<THREE.Group>(null);
  const cloudRef = useRef<THREE.Mesh>(null);
  const geos = useMemo(
    () => ({ sky: skyDome(look), stars: look.stars ? starField() : null, clouds: clouds(), near: hillRing(300, 6, 26, 1.3), far: hillRing(340, 18, 55, 4.1) }),
    [look],
  );
  useFrame(({ camera }, delta) => {
    if (group.current) group.current.position.set(camera.position.x, 0, camera.position.z);
    if (cloudRef.current) cloudRef.current.rotation.y += delta * 0.004; // slow drift
  });
  return (
    <group ref={group}>
      <mesh geometry={geos.sky} renderOrder={-2}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>
      {geos.stars && (
        <points geometry={geos.stars} renderOrder={-1.5}>
          <pointsMaterial vertexColors size={2.2} sizeAttenuation={false} fog={false} transparent depthWrite={false} />
        </points>
      )}
      <mesh ref={cloudRef} geometry={geos.clouds} renderOrder={-1}>
        <meshLambertMaterial color={look.cloudColour} emissive={look.clouds} fog={false} />
      </mesh>
      <mesh geometry={geos.far}>
        <meshBasicMaterial color={look.farHills} fog={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={geos.near}>
        <meshBasicMaterial color={look.nearHills} fog={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Sun + sky light. The sun's shadow box is centred on the player so shadows stay sharp near them. */
export function Sun({ raceRef, quality, look }: { raceRef: RefObject<Pick<RaceState, 'x' | 'z' | 'ground'>>; quality: QualitySettings; look: CourseLook }) {
  const light = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const sunDir = useMemo(() => new THREE.Vector3(...look.sunDir).normalize(), [look]);
  // The shadow map's own right and up. It moves in whole pixels along them, so shadow edges don't crawl as you ride.
  const across = useMemo(() => {
    const right = new THREE.Vector3(0, 1, 0).cross(sunDir).normalize();
    return [right, sunDir.clone().cross(right)];
  }, [sunDir]);
  const S = 30;
  const pixel = (S * 2) / quality.shadowMapSize;
  useFrame(() => {
    const r = raceRef.current;
    if (!light.current) return;
    target.position.set(r.x, r.ground, r.z + 8);
    for (const axis of across) {
      const along = target.position.dot(axis);
      target.position.addScaledVector(axis, Math.round(along / pixel) * pixel - along);
    }
    light.current.position.copy(target.position).addScaledVector(sunDir, 80);
    target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight args={[look.skyLight, look.groundLight, look.skyLightLevel]} />
      <directionalLight
        ref={light}
        target={target}
        color={look.sun}
        intensity={look.sunLight}
        castShadow={quality.shadows}
        shadow-mapSize={[quality.shadowMapSize, quality.shadowMapSize]}
        shadow-camera-left={-S}
        shadow-camera-right={S}
        shadow-camera-top={S}
        shadow-camera-bottom={-S}
        shadow-camera-near={1}
        shadow-camera-far={200}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      <primitive object={target} />
    </>
  );
}
