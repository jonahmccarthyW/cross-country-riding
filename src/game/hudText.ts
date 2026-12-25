// Writes the race into the HUD every frame (straight to the page, no React state).
import { liveGap, type OnlineSession } from '../net/session';
import { acrossFence, alongFence, type Obstacle } from '../sim/course';
import { FOOT_SPEED, isWrongWay, pastFinish, PENALTY_MISSED, type JumpTiming, type RaceState } from '../sim/race';
import { ANIMALS } from '../sim/content/animals';
import { PATCHES } from '../sim/content/patches';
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

/** Mud, ice and charging animals are called out from this far off (m): about 4 s at a gallop. */
const WARN_FROM = 65;
/** Either side of the way you're going (m): a patch is only in the way if you'd ride onto it, but a bear comes for you. */
const PATCH_ROOM = 2;
const ANIMAL_ROOM = 22;

/** What to steer clear of up ahead. */
function comingUp(race: RaceState): string {
  const sin = Math.sin(race.heading);
  const cos = Math.cos(race.heading);
  const inWay = (at: { x: number; z: number }, room: number) => {
    const dx = at.x - race.x;
    const dz = at.z - race.z;
    const ahead = dx * sin + dz * cos;
    return ahead > 0 && ahead < WARN_FROM && Math.abs(dx * cos - dz * sin) < room;
  };
  const animal = race.animals.find((a) => ANIMALS[a.type].ahead && a.mode !== 'dead' && inWay(a, ANIMAL_ROOM));
  if (animal) return ANIMALS[animal.type].ahead!;
  const patch = race.course.patches.find((p) => inWay(p, p.r + PATCH_ROOM));
  return patch ? (PATCHES[patch.type]?.ahead ?? '') : '';
}

/** The one line that matters most right now. */
function statusText(race: RaceState, session: OnlineSession | null): string {
  if (race.coop && race.thrown > 0) return ''; // the team's line says it
  if (race.thrown > 0) return race.pulledOff ? `${by(race.thrownCause, session)}: KNOCKED OFF!` : `${race.thrownCause}: THROWN OFF! BACK TO THE CHECKPOINT`;
  if (race.mode === 'ride' && (race.coop ? race.lastThrownTime > 0 && race.pace === 0 && !race.coop.held : race.time - race.lastThrownTime < 4.5)) return 'BACK ON: TAP ▲ TO GO';
  if (!race.coop && pastFinish(race)) return 'MISSED THE FINISH: GO BACK THROUGH IT';
  if (race.time - race.lastRearTime < 1.5) return `${race.rearCause}: THE HORSE REARS!`;
  if (race.time - race.lastBiteTime < 1.2) return race.coop ? 'HIT!' : 'BITTEN!';
  if (race.spook > 0) return 'SPOOKED!';
  if (race.time - race.alertTime < 2.5) return race.alert;
  if (race.time - race.lastKickedTime < 1.5) return `${by(race.kickedHow, session)}!`;
  if (!race.coop && race.time - race.lastMissTime < 1.5) return `MISSED FENCE! +${PENALTY_MISSED} s`;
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
  if (race.nearCliff) return 'CLIFF EDGE!';
  if (race.patch) return race.patch.label;
  if (race.scraping) return race.course.kind === 'xc' ? 'FIELD EDGE' : 'RAIL';
  if (race.inWater) return 'SPLASH';
  return race.coop ? '' : comingUp(race);
}

/** The fence is named from this far off (m). */
const CAPTION_FROM = 50;

/** The number and name of the fence coming up: at a route choice, the way over it you're nearest to. */
function fenceCaption(race: RaceState): string {
  if (race.coop) return ''; // the job's title is there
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
  setText(hud.penalty, race.coop ? '' : race.penalty === 0 ? 'Clear' : `+${race.penalty} s`);
  setMeter(hud.stamina, race.stamina, race.blown ? 'blown' : race.stamina < 30 ? 'low' : '');
  setMeter(hud.health, race.health, race.health <= 25 ? 'blown' : race.health <= 50 ? 'low' : '');
  setText(hud.healthPct, `${Math.round(race.health)}%`);
  setText(hud.staminaPct, `${Math.round(race.stamina)}%`);
  setText(hud.status, statusText(race, session));
  setText(hud.fence, fenceCaption(race));
  if (hud.jump) showJump(hud.jump, race);
  if (hud.wrongWay) hud.wrongWay.classList.toggle('show', running && !race.finished && !race.circle && race.thrown <= 0 && race.spook <= 0 && isWrongWay(race));
  if (hud.gap) {
    const gap = session && !race.coop ? liveGap(session, race.time, race.penalty) : null;
    if (!gap) setText(hud.gap, '');
    else if (gap.seconds >= 0) setText(hud.gap, `+${gap.seconds.toFixed(1)}s behind ${gap.name}`);
    else setText(hud.gap, `${(-gap.seconds).toFixed(1)}s ahead of ${gap.name}`);
    hud.gap.classList.toggle('ahead', !!gap && gap.seconds < 0);
  }
}
