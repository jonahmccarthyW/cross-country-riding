import { useEffect, useState, type PointerEvent, type ReactNode, type Ref, type RefObject } from 'react';
import { GAITS, type RaceInput, type RaceState } from '../sim/race';
import { Icon } from './Icon';
import { useKeyboard } from './useKeyboard';

type HoldKey = 'left' | 'right';

const PACE_NAMES = ['HALT', 'WALK', 'TROT', 'CANTER', 'GALLOP'];
const FOOT_NAMES = ['STAND', 'WALK', 'RUN'];

function HoldButton({ input, k, label, keyName, className }: { input: RaceInput; k: HoldKey; label: ReactNode; keyName: string; className: string }) {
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
      <kbd>{keyName}</kbd>
    </button>
  );
}

/** One action per press (the sim clears the flag). `keyName`: the key that does the same, shown where there's a keyboard (styles.css). */
export function TapButton<K extends string>({ input, k, keyName, children, className, ref }: { input: Record<K, boolean>; k: K; keyName: string; children: ReactNode; className: string; ref?: Ref<HTMLButtonElement> }) {
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    input[k] = true;
  };
  return (
    <button className={`ctl ${className}`} onPointerDown={down} ref={ref}>
      {children}
      <kbd>{keyName}</kbd>
    </button>
  );
}

interface ControlState {
  pace: number;
  foot: boolean;
  /** What GET OFF / GET ON does now ('' = button hidden). */
  mount: RaceState['mountAction'];
  mountName: string;
}

const sameControls = (a: ControlState, b: ControlState) => a.pace === b.pace && a.foot === b.foot && a.mount === b.mount && a.mountName === b.mountName;

/** Pace, on foot or not, and the get off / on action, read from the race each frame (re-renders only when they change). */
function useControlState(raceRef: RefObject<RaceState>): ControlState {
  const read = (): ControlState => {
    const r = raceRef.current;
    return { pace: r.pace, foot: r.mode === 'foot', mount: r.mountAction, mountName: r.mountName };
  };
  const [state, setState] = useState(read);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      const next = read();
      setState((prev) => (sameControls(prev, next) ? prev : next));
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [raceRef]);
  return state;
}

const MOUNT_LABELS: Record<Exclude<RaceState['mountAction'], ''>, string> = { off: 'GET OFF', on: 'GET ON', with: 'RIDE WITH' };

/**
 * Left thumb: pace. Each arrow names the pace it takes you to; at gallop there's no up arrow, at halt
 * no down arrow. Right thumb: steering and jump (and kick, online or with animals about), so you can keep a
 * pace and jump at once.
 */
export function Controls({ input, raceRef, online }: { input: RaceInput; raceRef: RefObject<RaceState>; online: boolean }) {
  useKeyboard(input);
  const { pace, foot, mount, mountName } = useControlState(raceRef);
  const names = foot ? FOOT_NAMES : PACE_NAMES;
  const top = (foot ? FOOT_NAMES.length : GAITS.length) - 1;
  const kick = online || raceRef.current.course.kind === 'xc';
  return (
    <div className="controls" onContextMenu={(e) => e.preventDefault()}>
      <div className="controls-pace">
        {pace < top ? (
          <TapButton input={input} k="faster" keyName="↑" className="ctl-pace">
            <Icon name="up" />
            {names[pace + 1]}
          </TapButton>
        ) : (
          <div className="ctl-pace-gap" />
        )}
        <span className="ctl-pace-now">{names[pace]}</span>
        {pace > 0 ? (
          <TapButton input={input} k="slower" keyName="↓" className="ctl-pace">
            <Icon name="down" />
            {names[pace - 1]}
          </TapButton>
        ) : (
          <div className="ctl-pace-gap" />
        )}
      </div>
      <div className="controls-right">
        <div className="controls-actions">
          {mount && (
            <TapButton input={input} k="mount" keyName="F" className="ctl-mount">
              {MOUNT_LABELS[mount]}
              {mount === 'with' && mountName && (
                <>
                  <br />
                  {mountName.slice(0, 10)}
                </>
              )}
            </TapButton>
          )}
          {kick && !foot && (
            <TapButton input={input} k="kick" keyName="K" className="ctl-kick">
              KICK
            </TapButton>
          )}
          <TapButton input={input} k="jump" keyName="Space" className="ctl-jump">
            JUMP
          </TapButton>
        </div>
        <div className="controls-steer">
          <HoldButton input={input} k="left" label={<Icon name="left" />} keyName="←" className="ctl-steer" />
          <HoldButton input={input} k="right" label={<Icon name="right" />} keyName="→" className="ctl-steer" />
        </div>
      </div>
    </div>
  );
}
