// Shiny things (a rider's hat and boots, a knight's armour) that reflect the sky they're under.
import { useEffect } from 'react';
import * as THREE from 'three';
import type { CourseLook } from './content/skies';

/** Everything that reflects the sky: only these do (on cloth and horses it would just be glare). */
const shiny = new Set<THREE.MeshStandardMaterial>();
let sky: THREE.Texture | null = null;

/** With no sky to reflect (on Low), bare metal would be black: more like paint then. */
function light(m: THREE.MeshStandardMaterial): void {
  m.envMap = sky;
  m.metalness = sky ? m.userData.metalness : Math.min(m.userData.metalness, 0.35);
}

/** Makes a material reflect the sky; `release` it when done, unless it's kept for good. */
export function shine<T extends THREE.MeshStandardMaterial>(m: T): T {
  m.userData.metalness ??= m.metalness; // a copy keeps the first one's
  light(m);
  shiny.add(m);
  return m;
}

export function release(m: THREE.Material): void {
  shiny.delete(m as THREE.MeshStandardMaterial);
  m.dispose();
}

function reflect(to: THREE.Texture | null): void {
  sky = to;
  for (const m of shiny) {
    light(m);
    m.needsUpdate = true;
  }
}

/** Size of the picture of the sky. It's all soft, so it needn't be big. */
const [WIDE, HIGH] = [512, 256];

/** All round: this sky, the sun in it, and the ground. Not tied to one canvas, so previews can share it. */
function skyPicture(look: CourseLook): THREE.DataTexture {
  const sun = new THREE.Vector3(...look.sunDir).normalize();
  const [ground, haze, zenith] = ['#4d5a34', look.haze, look.zenith].map((c) => new THREE.Color(c));
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  const data = new Uint16Array(WIDE * HIGH * 4);
  const one = THREE.DataUtils.toHalfFloat(1);
  for (let row = 0; row < HIGH; row++) {
    const up = ((row + 0.5) / HIGH - 0.5) * Math.PI;
    for (let col = 0; col < WIDE; col++) {
      const round = ((col + 0.5) / WIDE - 0.5) * Math.PI * 2;
      v.set(Math.cos(round) * Math.cos(up), Math.sin(up), Math.sin(round) * Math.cos(up));
      if (v.y < -0.02) c.copy(ground).multiplyScalar(0.75 + v.y * 0.4);
      else if (v.y < 0.07) c.copy(ground).multiplyScalar(0.35); // the crowd and trees: a dark line that makes metal look like metal
      else c.copy(haze).lerp(zenith, Math.min(1, v.y * 1.4)).multiplyScalar(1.25);
      c.addScalar(2.2 * Math.max(0, v.dot(sun)) ** 60);
      const at = (row * WIDE + col) * 4;
      data[at] = THREE.DataUtils.toHalfFloat(c.r);
      data[at + 1] = THREE.DataUtils.toHalfFloat(c.g);
      data[at + 2] = THREE.DataUtils.toHalfFloat(c.b);
      data[at + 3] = one;
    }
  }
  const t = new THREE.DataTexture(data, WIDE, HIGH, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping, THREE.RepeatWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter);
  t.needsUpdate = true;
  return t;
}

/** What shiny things reflect in this scene. */
export function Reflections({ look }: { look: CourseLook }) {
  useEffect(() => {
    const made = skyPicture(look);
    reflect(made);
    return () => {
      reflect(null);
      made.dispose();
    };
  }, [look]);
  return null;
}
