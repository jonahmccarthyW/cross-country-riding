import { useEffect } from 'react';
import type { RaceInput } from '../sim/race';

type HoldKey = 'left' | 'right' | 'gallop' | 'ease';

const HOLD_KEYS: Record<string, HoldKey> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'gallop',
  KeyW: 'gallop',
  ShiftLeft: 'gallop',
  ShiftRight: 'gallop',
  ArrowDown: 'ease',
  KeyS: 'ease',
};

/** Keyboard controls: arrows/WASD to steer and set pace, Shift to gallop, Space to jump. */
export function useKeyboard(input: RaceInput): void {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const k = HOLD_KEYS[e.code];
      if (k) {
        e.preventDefault();
        input[k] = true;
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) input.jump = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = HOLD_KEYS[e.code];
      if (k) input[k] = false;
    };
    const release = () => {
      input.left = input.right = input.gallop = input.ease = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
      release();
    };
  }, [input]);
}
