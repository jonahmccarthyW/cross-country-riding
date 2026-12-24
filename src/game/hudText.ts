// Writes the race into the HUD every frame (straight to the page, no React state).
import { liveGap, type OnlineSession } from '../net/session';
import { acrossFence, alongFence, type Obstacle } from '../sim/course';
import { FOOT_SPEED, isWrongWay, pastFinish, PENALTY_MISSED, type JumpTiming, type RaceState, wounded } from '../sim/race';
import { fenceCards } from './content/obstacles';
import { formatTime, type HudRefs } from '../ui/Hud';

const FOOT_NAMES = ['STANDING', 'WALK', 'RUN'];

/** HUD text, written only when it changes (a write every frame makes the browser lay the page out again). */
export function setText(el: HTMLElement | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

const TIMING_TEXT: Record<JumpTiming, string> = { perfect: 'PERFECT!', good: 'GOOD', early: 'TOO EARLY', late: 'TOO LATE' };

/** Pop up how well the jump was timed: a new element each time, so its animation plays from the start. */
function showJump(el: HTMLElement, race: RaceState): void {
  const jump = race.jumpTiming ? `${race.lastJumpTime}` : '';
  if (el.dataset.jump === jump) return;
  el.dataset.jump = jump;
  const text = document.createElement('span');
  if (race.jumpTiming) {
    text.textContent = TIMING_TEXT[race.jumpTiming];
    text.className = race.jumpTiming;
  }
  el.replaceChildren(text);
}

const by = (what: string, session: OnlineSession | null) => (session?.kickedBy ? `${what} BY ${session.kickedBy.toUpperCase()}` : what);

/** The one line that matters most right now. */
function statusText(race: RaceState, session: OnlineSession | null): string {
  if (race.thrown > 0) return race.pulledOff ? `${by(race.thrownCause, session)}: KNOCKED OFF!` : `${race.thrownCause}: THROWN OFF! BACK TO THE CHECKPOINT`;
  if (race.mode === 'ride' && race.time - race.lastThrownTime < 4.5) return 'BACK ON: TAP ▲ TO GO';
  if (pastFinish(race)) return 'MISSED THE FINISH: GO BACK THROUGH IT';
  if (race.time - race.lastRearTime < 1.5) return `${race.rearCause}: THE HORSE REARS!`;
  if (race.time - race.lastBiteTime < 1.2) return 'BITTEN!';
  if (race.spook > 0) return 'SPOOKED!';
  if (race.time - race.alertTime < 2.5) return race.alert;
  if (race.time - race.lastKickedTime < 1.5) return `${by(race.kickedHow, session)}!`;
  if (race.time - race.lastMissTime < 1.5) return `MISSED FENCE! +${PENALTY_MISSED} s`;
  if (race.circle) return race.time - race.lastRefusalTime < 6 ? 'REFUSED: CIRCLING BACK' : 'TOO SLOW: CIRCLING BACK';
  if (race.inDitch) return 'IN THE DITCH!';
  if (race.stumble > 0) return race.time - race.lastJumpTime < 1.5 && race.lastHitTime < race.lastJumpTime ? 'ROUGH LANDING' : 'HIT!';
  if (race.blown) return 'OUT OF STAMINA: RECOVERING';
  if (race.stamina < 30 && race.gait === 'gallop') return 'STAMINA LOW: SLOW DOWN';
  if (race.mode === 'double') return `RIDING WITH ${(session?.opponents.get(race.carrier)?.name ?? '').toUpperCase()}`;
  if (race.mode === 'foot') {
    if (race.mountAction === 'on') return 'GET ON YOUR HORSE';
    if (race.mountAction) return `${race.mountAction === 'with' ? 'RIDE WITH' : 'TAKE THE HORSE OF'} ${race.mountName.toUpperCase()}?`;
    const away = Math.hypot(race.horseX - race.x, race.horseZ - race.z);
    return away > 6 ? `YOUR HORSE IS ${Math.round(away)} m ${race.horseZ > race.z ? 'AHEAD' : 'BACK'}` : '';
  }
  if (race.loaded) return 'CARRYING A PASSENGER';
  if (race.time < 4 && race.pace === 0) return 'TAP ▲ TO GO';
  if (race.nearCliff) return 'CLIFF EDGE!';
  if (race.patch) return race.patch.label;
  if (race.scraping) return race.course.kind === 'xc' ? 'FIELD EDGE' : 'RAIL';
  if (race.inWater) return 'SPLASH';
  return '';
}

/** The fence is named from this far off (m). */
const CAPTION_FROM = 50;

/** The number and name of the fence coming up: at a route choice, the way over it you're nearest to. */
function fenceCaption(race: RaceState): string {
  if (race.finished || race.circle || race.thrown > 0 || race.time - race.lastJumpTime < 1) return '';
  const cards = fenceCards(race.course);
  let best = -1;
  const across = (o: Obstacle) => Math.abs(acrossFence(o, race.x, race.z));
  race.course.obstacles.forEach((o, i) => {
    const ahead = o.z - alongFence(o, race.x, race.z);
    if (cards[i].number === 0 || ahead < 0 || ahead > CAPTION_FROM) return;
    const b = race.course.obstacles[best];
    const sameFence = b && cards[i].number === cards[best].number;
    if (!b || (sameFence ? across(o) < across(b) : o.z < b.z)) best = i;
  });
  return best < 0 ? '' : `FENCE ${cards[best].number} · ${cards[best].style.name}`;
}

function setMeter(fill: HTMLElement | null, percent: number, state: string): void {
  if (!fill) return;
  const width = `${Math.round(percent * 2) / 2}%`;
  if (fill.style.width !== width) fill.style.width = width;
  const name = `meter-fill ${state}`;
  if (fill.className !== name) fill.className = name;
}

export function updateHud(hud: HudRefs, race: RaceState, session: OnlineSession | null, running: boolean): void {
  setText(hud.time, formatTime(race.time));
  setText(hud.distance, `${Math.max(0, Math.ceil(race.course.length - race.z))} m`);
  setText(hud.speed, `${Math.round(race.speed * 3.6)} km/h`);
  setText(hud.gait, race.mode === 'foot' ? `ON FOOT: ${FOOT_NAMES[Math.min(race.pace, FOOT_SPEED.length - 1)]}` : race.mode === 'double' ? 'RIDING DOUBLE' : race.gait.toUpperCase());
  setText(hud.penalty, race.penalty === 0 ? 'Clear' : `+${race.penalty} s`);
  setMeter(hud.stamina, race.stamina, race.blown ? 'blown' : race.stamina < 30 ? 'low' : '');
  // One bite takes half, a second soon after throws you; a bear's charge or a cliff does at once.
  const down = race.thrown > 0;
  const hurt = down || wounded(race);
  setMeter(hud.health, down ? 0 : hurt ? 50 : 100, hurt ? 'blown' : 'unhurt');
  setText(hud.healthNote, down ? '' : '1 bite left');
  setText(hud.staminaPct, `${Math.round(race.stamina)}%`);
  setText(hud.status, statusText(race, session));
  setText(hud.fence, fenceCaption(race));
  if (hud.jump) showJump(hud.jump, race);
  if (hud.wrongWay) hud.wrongWay.classList.toggle('show', running && !race.finished && !race.circle && race.thrown <= 0 && race.spook <= 0 && isWrongWay(race));
  if (hud.gap) {
    const gap = session ? liveGap(session, race.time, race.penalty) : null;
    if (!gap) setText(hud.gap, '');
    else if (gap.seconds >= 0) setText(hud.gap, `+${gap.seconds.toFixed(1)}s behind ${gap.name}`);
    else setText(hud.gap, `${(-gap.seconds).toFixed(1)}s ahead of ${gap.name}`);
    hud.gap.classList.toggle('ahead', !!gap && gap.seconds < 0);
  }
}
