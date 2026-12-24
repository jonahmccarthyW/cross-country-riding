// HUD elements are written directly by the game loop through these refs,
// so per-frame values never go through React state.
export interface HudRefs {
  time: HTMLElement | null;
  distance: HTMLElement | null;
  speed: HTMLElement | null;
  gait: HTMLElement | null;
  stamina: HTMLElement | null;
  staminaPct: HTMLElement | null;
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

export function Hud({ refs }: { refs: HudRefs }) {
  return (
    <>
    <div className="wrong-way" ref={(e) => { refs.wrongWay = e; }}>
      <span className="wrong-way-icon">↻</span>
      <span>WRONG WAY — TURN AROUND</span>
    </div>
    <div className="jump-timing" ref={(e) => { refs.jump = e; }} />
    <div className="hud">
      <div className="hud-row">
        <span className="hud-time" ref={(e) => { refs.time = e; }}>0:00.00</span>
        <span className="hud-distance" ref={(e) => { refs.distance = e; }} />
      </div>
      <div className="hud-row">
        <span className="hud-speed" ref={(e) => { refs.speed = e; }} />
        <span className="hud-gait" ref={(e) => { refs.gait = e; }} />
        <span className="hud-penalty" ref={(e) => { refs.penalty = e; }} />
      </div>
      <div className="stamina-row">
        <span className="stamina-label">⚡ STAMINA</span>
        <div className="stamina">
          <div className="stamina-fill" ref={(e) => { refs.stamina = e; }} />
        </div>
        <span className="stamina-pct" ref={(e) => { refs.staminaPct = e; }}>100%</span>
      </div>
      <div className="hud-gap" ref={(e) => { refs.gap = e; }} />
      <div className="hud-status" ref={(e) => { refs.status = e; }} />
      <div className="hud-fence" ref={(e) => { refs.fence = e; }} />
    </div>
    </>
  );
}
