// Falling rain round the camera: streaks that stay put in the world as you ride through them.
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';

/** The box of rain that travels with the camera (m), how fast it falls (m/s) and how long a streak is (m). */
const BOX = new THREE.Vector3(26, 14, 26);
const FALL = 15;
const STREAK = 0.5;

const VERTEX = `
attribute float aEnd;
uniform float uTime;
uniform vec3 uBox;
varying float vFade;
void main() {
  vec3 slant = vec3(0.12, 1.0, 0.0);
  vec3 p = position * uBox - slant * uTime * ${FALL.toFixed(1)};
  vec3 at = mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5;
  vFade = 1.0 - smoothstep(0.6, 1.0, length(at.xz) / (uBox.x * 0.5));
  vFade *= smoothstep(0.8, 2.5, length(at));
  at += slant * aEnd * ${STREAK.toFixed(2)};
  gl_Position = projectionMatrix * viewMatrix * vec4(at + cameraPosition, 1.0);
}`;
const FRAGMENT = `
varying float vFade;
void main() {
  gl_FragColor = vec4(0.82, 0.88, 0.94, 0.38 * vFade);
}`;

export function Rain({ drops }: { drops: number }) {
  const { geometry, material } = useMemo(() => {
    const pos = new Float32Array(drops * 6);
    const end = new Float32Array(drops * 2);
    for (let i = 0; i < drops; i++) {
      const at = [Math.random(), Math.random(), Math.random()];
      pos.set([...at, ...at], i * 6);
      end[i * 2 + 1] = 1;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const material = new THREE.ShaderMaterial({ uniforms: { uTime: { value: 0 }, uBox: { value: BOX } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false });
    return { geometry, material };
  }, [drops]);
  useFrame((_, dt) => {
    material.uniforms.uTime.value += Math.min(dt, 0.1);
  });
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} />;
}
