import { useEffect, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { GAITS, type RaceInput, type RaceState } from '../sim/race';
import { useKeyboard } from './useKeyboard';

type HoldKey = 'left' | 'right';
type TapKey = 'faster' | 'slower' | 'jump' | 'kick';

const PACE_NAMES = ['HALT', 'WALK', 'TROT', 'CANTER', 'GALLOP'];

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
function TapButton({ input, k, children, className }: { input: RaceInput; k: TapKey; children: ReactNode; className: string }) {
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    input[k] = true;
  };
  return (
    <button className={`ctl ${className}`} onPointerDown={down}>
      {children}
    </button>
  );
}

/** The pace the rider has asked for, read from the race each frame (re-renders only when it changes). */
function usePace(raceRef: RefObject<RaceState>): number {
  const [pace, setPace] = useState(raceRef.current.pace);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      setPace(raceRef.current.pace);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [raceRef]);
  return pace;
}

/**
 * Left thumb: pace. Each arrow names the pace it takes you to; at gallop there's no up arrow, at halt
 * no down arrow. Right thumb: steering and jump (and kick, online or with animals about), so you can keep a
 * pace and jump at once.
 */
export function Controls({ input, raceRef, online }: { input: RaceInput; raceRef: RefObject<RaceState>; online: boolean }) {
  useKeyboard(input);
  const pace = usePace(raceRef);
  const top = GAITS.length - 1;
  const kick = online || raceRef.current.animals.length > 0;
  return (
    <div className="controls" onContextMenu={(e) => e.preventDefault()}>
      <div className="controls-pace">
        {pace < top ? (
          <TapButton input={input} k="faster" className="ctl-pace">
            <span className="ctl-arrow">▲</span>
            {PACE_NAMES[pace + 1]}
          </TapButton>
        ) : (
          <div className="ctl-pace-gap" />
        )}
        <span className="ctl-pace-now">{PACE_NAMES[pace]}</span>
        {pace > 0 ? (
          <TapButton input={input} k="slower" className="ctl-pace">
            <span className="ctl-arrow">▼</span>
            {PACE_NAMES[pace - 1]}
          </TapButton>
        ) : (
          <div className="ctl-pace-gap" />
        )}
      </div>
      <div className="controls-right">
        <div className="controls-actions">
          {kick && (
            <TapButton input={input} k="kick" className="ctl-kick">
              KICK
            </TapButton>
          )}
          <TapButton input={input} k="jump" className="ctl-jump">
            JUMP
          </TapButton>
        </div>
        <div className="controls-steer">
          <HoldButton input={input} k="left" label="◀" className="ctl-steer" />
          <HoldButton input={input} k="right" label="▶" className="ctl-steer" />
        </div>
      </div>
    </div>
  );
}
