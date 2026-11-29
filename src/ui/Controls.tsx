import type { PointerEvent } from 'react';
import type { RaceInput } from '../sim/race';
import { useKeyboard } from './useKeyboard';

type HoldKey = 'left' | 'right' | 'gallop' | 'ease';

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

export function Controls({ input }: { input: RaceInput }) {
  useKeyboard(input);
  const jump = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    input.jump = true;
  };
  return (
    <div className="controls" onContextMenu={(e) => e.preventDefault()}>
      <div className="controls-left">
        <HoldButton input={input} k="left" label="◀" className="ctl-steer" />
        <HoldButton input={input} k="right" label="▶" className="ctl-steer" />
      </div>
      <div className="controls-right">
        <div className="controls-pace">
          <HoldButton input={input} k="gallop" label="GALLOP" className="ctl-gallop" />
          <HoldButton input={input} k="ease" label="EASE" className="ctl-ease" />
        </div>
        <button className="ctl ctl-jump" onPointerDown={jump}>
          JUMP
        </button>
      </div>
    </div>
  );
}
