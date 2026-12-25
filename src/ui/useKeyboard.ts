import { useEffect } from 'react';
import type { RaceInput } from '../sim/race';

type HoldKey = 'left' | 'right';
type TapKey = 'faster' | 'slower' | 'jump' | 'attack' | 'mount';

const HOLD_KEYS: Record<string, HoldKey> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

const TAP_KEYS: Record<string, TapKey> = {
  ArrowUp: 'faster',
  KeyW: 'faster',
  ShiftLeft: 'faster',
  ShiftRight: 'faster',
  ArrowDown: 'slower',
  KeyS: 'slower',
  Space: 'jump',
  KeyR: 'attack',
  KeyQ: 'attack',
  KeyF: 'mount',
  KeyM: 'mount',
};

/** Listen for keys; `release` lets go of everything (the page lost focus, or the controls went away). Returns how to stop. */
export function listenKeys(down: (e: KeyboardEvent) => void, up: (e: KeyboardEvent) => void, release: () => void): () => void {
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', release);
  return () => {
    window.removeEventListener('keydown', down);
    window.removeEventListener('keyup', up);
    window.removeEventListener('blur', release);
    release();
  };
}

/** Keyboard controls: left/right (or A/D) steer, up/down (or W/S) change pace one step per press, Space jumps, R or Q uses your weapon, F or M gets off / on. */
export function useKeyboard(input: RaceInput): void {
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const hold = HOLD_KEYS[e.code];
      const tap = TAP_KEYS[e.code];
      if (hold) {
        e.preventDefault();
        input[hold] = true;
      } else if (tap) {
        e.preventDefault();
        if (e.repeat) return;
        input[tap] = true;
        if (tap === 'attack') input.charge = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      const k = HOLD_KEYS[e.code];
      if (k) input[k] = false;
      if (TAP_KEYS[e.code] === 'attack') input.charge = false;
    };
    return listenKeys(down, up, () => void (input.left = input.right = input.charge = false));
  }, [input]);
}
