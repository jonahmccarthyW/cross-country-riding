// Getting things ready before they're shown: their shaders are compiled in the background, not all at once
// on the frame they first appear in, which froze phones for seconds.
import { useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type * as THREE from 'three';

/** Shown anyway after this long (ms). */
const LONGEST = 5000;

/** Calls `done` once everything in `what` (lit as in `scene`) is ready to draw. Returns how to call it off. */
function compile(gl: THREE.WebGLRenderer, what: THREE.Object3D, camera: THREE.Camera, scene: THREE.Scene, done: () => void): () => void {
  let waiting = true;
  const finish = () => {
    if (waiting) done();
    waiting = false;
  };
  const timer = setTimeout(finish, LONGEST);
  gl.compileAsync(what, camera, scene).then(finish, finish);
  return () => {
    waiting = false;
    clearTimeout(timer);
  };
}

/**
 * Holds a whole Canvas back until it's ready ("Loading" shows meanwhile: styles.css). `frameloop` goes on
 * the Canvas, and `onReady` on a WarmUp in it. `still`: only drawn again when something changes.
 */
export function useWarmUp(still = false) {
  const [ready, setReady] = useState(false);
  return { frameloop: !ready ? 'never' : still ? 'demand' : 'always', onReady: () => setReady(true) } as const;
}

export function WarmUp({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  const ready = useRef(onReady);
  useEffect(() => compile(gl, scene, camera, scene, () => ready.current()), [gl, scene, camera]);
  return null;
}

/** Hides what's in it until it's ready: for models that arrive once the game is already running. */
export function Ready({ children }: { children: ReactNode }) {
  const { gl, scene, camera, invalidate } = useThree();
  const group = useRef<THREE.Group>(null!);
  useEffect(() => {
    const g = group.current;
    g.visible = false;
    return compile(gl, g, camera, scene, () => {
      g.visible = true;
      invalidate();
    });
  }, [gl, scene, camera, invalidate]);
  return <group ref={group}>{children}</group>;
}
