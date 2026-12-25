// Ride Together on the page: the job and the team while riding, and the screens between stages and at the end.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { COOP_WEAPONS, DOWN, HOLD, MISSIONS, PINNED, PULL, stageAt, type Award, type StageAt } from '../../shared/coop';
import { type Kit, WEAPONS, type WeaponId } from '../../shared/kit';
import type { OnlineSession } from '../net/session';
import type { RaceState } from '../sim/race';
import { WeaponPicture } from '../ui/Gear';
import { formatTime } from '../ui/Hud';
import { PicturePick } from '../ui/PicturePick';
import { coopStatus, goalTitle, type CoopView } from './view';

const STATES: Record<number, string> = { [PINNED]: 'pinned', [PULL]: 'pulling', [HOLD]: 'holding', [DOWN]: 'down' };

interface Shown {
  text: string;
  part: number;
  status: string;
  pop: string;
  popKind: string;
  popAt: number;
  team: { id: number; name: string; health: number; state: number }[];
}

/** Read from the view a few times a second: only what changes is drawn again. */
export function CoopHud({ view, session, raceRef }: { view: CoopView; session: OnlineSession; raceRef: RefObject<RaceState> }) {
  const name = (id: number) => session.racers.find((r) => r.id === id)?.name ?? '';
  const read = (): Shown => ({
    ...goalTitle(view),
    status: coopStatus(view, raceRef.current, session.myId, name),
    pop: view.pop,
    popKind: view.popKind,
    popAt: view.popAt,
    team: [...view.riders].filter(([id]) => id !== session.myId).map(([id, r]) => ({ id, name: name(id), health: r.health, state: r.state })),
  });
  const [shown, setShown] = useState(read);
  const latest = useRef(read);
  latest.current = read;
  useEffect(() => {
    let was = '';
    const timer = setInterval(() => {
      const next = latest.current();
      const now = JSON.stringify(next);
      if (now === was) return;
      was = now;
      setShown(next);
    }, 80);
    return () => clearInterval(timer);
  }, []);
  return (
    <>
      <div className="coop-goal">
        <b>{shown.text}</b>
        <div className="meter">
          <div className="meter-fill" style={{ width: `${Math.round(shown.part * 100)}%` }} />
        </div>
        <span className="coop-status">{shown.status}</span>
      </div>
      <ul className="coop-team">
        {shown.team.map((r) => (
          <li key={r.id} className={STATES[r.state] ?? ''}>
            <span>
              {r.name}
              {STATES[r.state] && <b>{STATES[r.state]}</b>}
            </span>
            <div className="meter">
              <div className="meter-fill" style={{ width: `${r.health}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {shown.pop && (
        <div className="jump-timing coop-pop" key={shown.popAt}>
          <span className={shown.popKind}>{shown.pop}</span>
        </div>
      )}
    </>
  );
}

export interface Break extends StageAt {
  why: 'intro' | 'clear' | 'retry';
  secs: number;
  note: string;
}

const IDS = Object.keys(WEAPONS) as WeaponId[];
const NAMES = Object.fromEntries(IDS.map((id) => [id, WEAPONS[id].name])) as Record<WeaponId, string>;
const TITLES: Record<Break['why'], string | null> = { intro: null, clear: 'Stage clear!', retry: 'Try again' };

/** The weapon, and what it does here. */
export function WeaponPick({ kit, onKit }: { kit: Kit; onKit: (k: Kit) => void }) {
  return (
    <PicturePick across={3} ids={IDS} names={NAMES} value={kit.weapon} onPick={(weapon) => onKit({ ...kit, weapon })} picture={(id) => <WeaponPicture weapon={id} />}>
      <p>{COOP_WEAPONS[kit.weapon].how}</p>
    </PicturePick>
  );
}

export function StageBreak({ at, kit, onKit, onLeave }: { at: Break; kit: Kit; onKit: (k: Kit) => void; onLeave: () => void }) {
  const [left, setLeft] = useState(at.secs);
  useEffect(() => {
    setLeft(at.secs);
    const timer = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [at]);
  const mission = MISSIONS[at.mission];
  const stage = stageAt(at);
  return (
    <div className="overlay coop-break">
      <h1>{TITLES[at.why] ?? mission.name}</h1>
      {at.note && <p className="notice">{at.note}</p>}
      <div className="panel">
        <h2>
          {at.stage + 1} of {mission.stages.length}: {stage.name}
        </h2>
        <ol className="steps">
          {stage.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <WeaponPick kit={kit} onKit={onKit} />
      </div>
      <p className="coop-in">{left > 0 ? `Starts in ${left}` : 'Get ready…'}</p>
      <button className="secondary" onClick={onLeave}>
        Leave
      </button>
    </div>
  );
}

export interface Ending {
  mission: number;
  secs: number;
  tries: number;
  awards: Award[];
}

export function MissionEnd({ end, onLobby }: { end: Ending; onLobby: () => void }) {
  return (
    <div className="overlay">
      <h1>You all made it!</h1>
      <div className="panel">
        <h2>{MISSIONS[end.mission].name}</h2>
        <p>
          Team time {formatTime(end.secs).replace(/\.\d+$/, '')} · {end.tries === 0 ? 'no retries' : `${end.tries} ${end.tries === 1 ? 'retry' : 'retries'}`}
        </p>
        {end.awards.map((a) => (
          <p key={a.what}>
            <b>{a.name}</b> {a.what}
          </p>
        ))}
      </div>
      <button className="big" onClick={onLobby}>
        Back to lobby
      </button>
    </div>
  );
}
