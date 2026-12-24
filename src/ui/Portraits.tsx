// Pictures of the horses, for the menu they're picked from: taken of the real thing, one after another,
// with the renderer that's drawing the preview.
import { createPortal, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { HorseChoice } from '../../shared/horses';
import { animateHorse, createHorseRig, Horse, STANDING } from '../game/Horse';

const WIDTH = 320;
const HEIGHT = 240;

const pictures = new Map<string, string>();
const nameOf = (h: HorseChoice) => `${h.breed} ${h.coat}`;

/** The picture of this horse, once it's been taken. */
export const pictureOf = (h: HorseChoice): string | undefined => pictures.get(nameOf(h));

const _view = new THREE.Vector4();

/** Draws the scene in a corner of the renderer's canvas and copies it. The next frame is drawn over it. */
function takePicture(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera): string {
  const from = gl.domElement;
  const size = Math.min(1, from.width / WIDTH, from.height / HEIGHT);
  const [w, h] = [Math.floor(WIDTH * size), Math.floor(HEIGHT * size)];
  const ratio = gl.getPixelRatio();
  gl.getViewport(_view);
  gl.setViewport(0, 0, w / ratio, h / ratio);
  gl.setScissor(0, 0, w / ratio, h / ratio);
  gl.setScissorTest(true);
  gl.render(scene, camera);
  gl.setScissorTest(false);
  gl.setViewport(_view);
  const to = document.createElement('canvas');
  to.width = WIDTH;
  to.height = HEIGHT;
  to.getContext('2d')!.drawImage(from, 0, from.height - h, w, h, 0, 0, WIDTH, HEIGHT);
  return to.toDataURL();
}

/** Goes in a Canvas. Takes the pictures of `wanted` there aren't yet; `onTaken` after each. */
export function Portraits({ wanted, onTaken }: { wanted: HorseChoice[]; onTaken: () => void }) {
  const rig = useMemo(createHorseRig, []);
  const scene = useMemo(() => new THREE.Scene(), []);
  const camera = useMemo(() => {
    const c = new THREE.PerspectiveCamera(31, WIDTH / HEIGHT, 0.1, 30);
    c.position.set(-5.3, 1.7, 2.5);
    c.lookAt(0, 1.1, 0.2);
    return c;
  }, []);
  const next = wanted.find((h) => !pictureOf(h));
  const last = useRef(wanted[0]);
  if (next) last.current = next;
  /** The horse standing there now, if there's no picture of it yet. */
  const posing = useRef<HorseChoice | undefined>(undefined);
  useLayoutEffect(() => void (posing.current = next), [next]);
  useFrame(({ gl }) => {
    if (!posing.current || !rig.model) return;
    for (let o: THREE.Object3D | null = rig.model.scene; o; o = o.parent) if (!o.visible) return; // still being got ready
    animateHorse(rig, STANDING, 0);
    pictures.set(nameOf(posing.current), takePicture(gl, scene, camera));
    posing.current = undefined;
    onTaken();
  });
  return createPortal(
    <>
      <hemisphereLight args={['#ffffff', '#6f8f5a', 1.4]} />
      <directionalLight position={[-4, 6, 4]} intensity={1.7} />
      <Horse rig={rig} horse={last.current} />
    </>,
    scene,
  );
}
