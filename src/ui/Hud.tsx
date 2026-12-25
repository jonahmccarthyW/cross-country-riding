import type { ReactNode } from 'react';

// HUD elements are written directly by the game loop through these refs,
// so per-frame values never go through React state.
export interface HudRefs {
  time: HTMLElement | null;
  distance: HTMLElement | null;
  speed: HTMLElement | null;
  gait: HTMLElement | null;
  stamina: HTMLElement | null;
  staminaPct: HTMLElement | null;
  health: HTMLElement | null;
  healthPct: HTMLElement | null;
  status: HTMLElement | null;
  penalty: HTMLElement | null;
  gap: HTMLElement | null;
  wrongWay: HTMLElement | null;
  /** How well the last jump was timed. */
  jump: HTMLElement | null;
  /** Number and name of the fence coming up. */
  fence: HTMLElement | null;
}

export function createHudRefs(): HudRefs {
  return {
    time: null,
    distance: null,
    speed: null,
    gait: null,
    stamina: null,
    staminaPct: null,
    health: null,
    healthPct: null,
    status: null,
    penalty: null,
    gap: null,
    wrongWay: null,
    jump: null,
    fence: null,
  };
}

export function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

export function Hud({ refs, coop = false }: { refs: HudRefs; coop?: boolean }) {
  return (
    <>
    <div className="wrong-way" ref={(e) => { refs.wrongWay = e; }}>
      ↻ Wrong way
    </div>
    <div className="jump-timing" ref={(e) => { refs.jump = e; }} />
    <div className={coop ? 'hud coop' : 'hud'}>
      <div className="hud-row">
        <span className="hud-time" ref={(e) => { refs.time = e; }}>0:00.00</span>
        <span className="hud-distance" ref={(e) => { refs.distance = e; }} />
      </div>
      <div className="hud-row">
        <span className="hud-speed" ref={(e) => { refs.speed = e; }} />
        <span className="hud-gait" ref={(e) => { refs.gait = e; }} />
        <span className="hud-penalty" ref={(e) => { refs.penalty = e; }} />
      </div>
      <Meter label="⚡ STAMINA" fill={(e) => { refs.stamina = e; }}>
        <span className="meter-note" ref={(e) => { refs.staminaPct = e; }} />
      </Meter>
      <Meter label="❤ HEALTH" fill={(e) => { refs.health = e; }}>
        <span className="meter-note" ref={(e) => { refs.healthPct = e; }} />
      </Meter>
      <div className="hud-gap" ref={(e) => { refs.gap = e; }} />
      <div className="hud-status" ref={(e) => { refs.status = e; }} />
      <div className="hud-fence" ref={(e) => { refs.fence = e; }} />
    </div>
    </>
  );
}

/** A bar with its name, and more on the right. */
export function Meter({ label, fill, children }: { label: ReactNode; fill: (e: HTMLElement | null) => void; children: ReactNode }) {
  return (
    <div className="meter-row">
      <span className="meter-label">{label}</span>
      <div className="meter">
        <div className="meter-fill" ref={fill} />
      </div>
      {children}
    </div>
  );
}
