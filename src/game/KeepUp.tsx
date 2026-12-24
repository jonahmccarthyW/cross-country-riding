// Draws the game less sharply when the device can't keep up, so it stays smooth.
import { useFrame } from '@react-three/fiber';
import { useRef, useState } from 'react';

/** Judged over this many frames. */
const FRAMES = 50;
/** Slower than this a frame (s) isn't keeping up. */
const SLOW = 1 / 45;
const LEAST = 0.6;
const LESS = 0.8;

interface Sharpness {
  /** Pixels drawn for each of the page's. */
  dpr: number;
  setDpr: (dpr: number) => void;
}

/** `most`: the sharpest it's drawn. `dpr` goes on the Canvas, and all of it on a KeepUp in it. */
export function useSharpness(most: number): Sharpness {
  const [dpr, setDpr] = useState(() => Math.min(most, Math.max(1, devicePixelRatio)));
  return { dpr, setDpr };
}

export function KeepUp({ dpr, setDpr }: Sharpness) {
  const seen = useRef({ frames: -FRAMES, time: 0, first: 0, sharpest: dpr, tries: 0, done: false });
  useFrame((_, dt) => {
    const s = seen.current;
    if (s.done || dt > 0.25) return; // it was hidden, or something was loading
    s.frames++;
    if (s.frames <= 0) return; // settling down
    s.time += dt;
    if (s.frames < FRAMES) return;
    const took = s.time / s.frames;
    s.frames = -FRAMES / 2;
    s.time = 0;
    if (s.tries === 0) s.first = took;
    // No quicker for it: something else holds it back (saving battery, say), so it may as well be sharp.
    if (s.tries === 2 && took > s.first * 0.92) {
      s.done = true;
      setDpr(s.sharpest);
    } else if (took > SLOW && dpr > LEAST) {
      s.tries++;
      setDpr(Math.max(LEAST, dpr * LESS));
    }
  });
  return null;
}
