// Water: moving ripples that catch the sun and mirror the sky, clear enough to see the bottom when you
// look down into it, with foam lapping at its edges.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { NOISE } from './noise';
import { SURFACE } from './Track';

/** Seconds, for all the water there is. */
const time = { value: 0 };

function waterMaterial(w: number, d: number, simple: boolean): THREE.MeshPhongMaterial {
  const m = new THREE.MeshPhongMaterial({ color: '#2a7f98', specular: '#ffffff', shininess: 260, transparent: true, ...SURFACE });
  if (simple) m.defines = { SIMPLE: '' };
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.uniforms.size = { value: new THREE.Vector2(w, d) };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;\nvarying vec2 vIn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;\nvIn = uv;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        ${NOISE}
        uniform float time;
        uniform vec2 size;
        varying vec3 vAt;
        varying vec2 vIn;
        float ripples(vec2 p) {
          float big = cloudy(vec3(p * 1.5 + vec2(time * 0.35, 0.0), time * 0.5));
          #ifdef SIMPLE
            return 0.2 + 0.6 * big;
          #endif
          return 0.6 * big + 0.3 * cloudy(vec3(p * 4.1 - vec2(0.0, time * 0.5), time * 0.9)) + 0.1 * cloudy(vec3(p * 11.0 + time * 0.4, time * 1.6));
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `float still = ripples(vAt.xz);
        vec2 tilt = vec2(ripples(vAt.xz + vec2(0.04, 0.0)), ripples(vAt.xz + vec2(0.0, 0.04))) - still;
        // Calmer further off, or it would sparkle like static.
        vec3 wave = normalize(vec3(-tilt.x * 3.2, 0.5 + 0.02 * vViewPosition.z, -tilt.y * 3.2));
        normal = normalize((viewMatrix * vec4(wave, 0.0)).xyz);`,
      )
      .replace(
        '#include <opaque_fragment>',
        `vec3 look = normalize(cameraPosition - vAt);
        float mirror = 0.03 + 0.6 * pow(1.0 - max(dot(look, wave), 0.0), 5.0);
        vec3 sky = vec3(0.7);
        #ifdef USE_FOG
          sky = sRGBTransferEOTF(vec4(fogColor, 1.0)).rgb; // it comes ready for the screen
        #endif
        #if NUM_HEMI_LIGHTS > 0
          sky = mix(sky, hemisphereLights[0].skyColor * vec3(0.12, 0.17, 0.24), clamp(reflect(-look, wave).y, 0.0, 1.0));
        #endif
        outgoingLight = mix(outgoingLight, sky, mirror);
        vec2 shore = min(vIn, 1.0 - vIn) * size;
        float foam = 1.0 - smoothstep(0.02, 0.32, min(shore.x, shore.y) + 0.35 * (still - 0.4) + 0.05 * sin(time * 1.3 + vAt.x));
        foam = 0.75 * foam * smoothstep(0.35, 0.6, cloudy(vec3(vAt.xz * 7.0, time * 0.6)));
        outgoingLight = mix(outgoingLight, reflectedLight.directDiffuse * 9.0 + sky * 0.4, foam);
        diffuseColor.a = max(mix(0.82, 1.0, mirror), foam);
        #include <opaque_fragment>`,
      );
  };
  return m;
}

/** A sheet of it, `w` × `d` metres, lying at height `y`. `simple`: only the big ripples, for slower phones. */
export function Water({ w, d, y, z = 0, simple }: { w: number; d: number; y: number; z?: number; simple: boolean }) {
  const material = useMemo(() => waterMaterial(w, d, simple), [w, d, simple]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => void (time.value = clock.elapsedTime));
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, z]} receiveShadow material={material}>
      <planeGeometry args={[w, d]} />
    </mesh>
  );
}
