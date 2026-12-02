import type { PointerEvent } from 'react';
import type { RaceInput } from '../sim/race';
import { useKeyboard } from './useKeyboard';

type HoldKey = 'left' | 'right';
type TapKey = 'faster' | 'slower' | 'jump';

function HoldButton({ input, k, label, className }: { input: RaceInput; k: HoldKey; label: string; className: string }) {
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    input[k] = true;
  };
  const up = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    input[k] = false;
  };
  return (
    <button className={`ctl ${className}`} onPointerDown={down} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      {label}
    </button>
  );
}

/** One action per press (the sim clears the flag). */
function TapButton({ input, k, label, className }: { input: RaceInput; k: TapKey; label: string; className: string }) {
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    input[k] = true;
  };
  return (
    <button className={`ctl ${className}`} onPointerDown={down}>
      {label}
    </button>
  );
}

/** Left thumb: pace (faster / slower). Right thumb: steering and jump, so you can keep a pace and jump at once. */
export function Controls({ input }: { input: RaceInput }) {
  useKeyboard(input);
  return (
    <div className="controls" onContextMenu={(e) => e.preventDefault()}>
      <div className="controls-pace">
        <TapButton input={input} k="faster" label="▲ FASTER" className="ctl-pace" />
        <TapButton input={input} k="slower" label="▼ SLOWER" className="ctl-pace" />
      </div>
      <div className="controls-right">
        <TapButton input={input} k="jump" label="JUMP" className="ctl-jump" />
        <div className="controls-steer">
          <HoldButton input={input} k="left" label="◀" className="ctl-steer" />
          <HoldButton input={input} k="right" label="▶" className="ctl-steer" />
        </div>
      </div>
    </div>
  );
}
