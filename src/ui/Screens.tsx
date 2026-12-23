import type { ReactNode } from 'react';
import { total, type DailyBoard } from '../../shared/daily';
import { breedOf, coatOf } from '../../shared/horses';
import { RIDER_COLOURS } from '../../shared/riders';
import type { HostVote, PlayerInfo, ResultRow, ServerPhase } from '../../shared/protocol';
import {
  BIOME_IDS,
  BIOME_LABELS,
  CURVE_LABELS,
  HILL_LABELS,
  KIND_IDS,
  KIND_LABELS,
  OBSTACLE_LABELS,
  SETTING_LIMITS,
  SKY_IDS,
  SKY_LABELS,
  type CourseSettings,
} from '../../shared/settings';
import type { Quality } from '../game/quality';
import type { SoundSetting } from '../game/sound/player';
import { CharacterPicker, type CharacterProps } from './CharacterPicker';
import { formatTime } from './Hud';
import { JoinQr } from './JoinQr';
import { JoinRow } from './JoinRow';

const SETTING_ROWS: {
  key: keyof typeof SETTING_LIMITS;
  label: string;
  show: (v: number) => string;
  xcOnly?: boolean;
}[] = [
  { key: 'length', label: 'Length', show: (v) => `${v} m` },
  { key: 'obstacles', label: 'Obstacles', show: (v) => OBSTACLE_LABELS[v - 1] },
  { key: 'curves', label: 'Curves', show: (v) => CURVE_LABELS[v] },
  { key: 'hills', label: 'Hills', show: (v) => HILL_LABELS[v], xcOnly: true },
];

/** One name and its value. */
function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="setting">
      <span className="setting-name">{label}</span>
      <span className="setting-value">{value}</span>
    </div>
  );
}

/** Buttons for a choice between a few things. */
function Choice<T extends string>({ ids, names, value, onPick }: { ids: readonly T[]; names: Record<T, string>; value: T; onPick: (id: T) => void }) {
  return (
    <div className="segmented">
      {ids.map((id) => (
        <button key={id} className={id === value ? 'active' : undefined} onClick={() => onPick(id)}>
          {names[id]}
        </button>
      ))}
    </div>
  );
}

/** What a course is like, to read. */
function CourseFacts({ settings }: { settings: CourseSettings }) {
  const xc = settings.kind === 'xc';
  return (
    <div className="panel">
      <Fact label="Course" value={KIND_LABELS[settings.kind]} />
      {xc && <Fact label="Where" value={BIOME_LABELS[settings.biome]} />}
      <Fact label="Sky" value={SKY_LABELS[settings.sky]} />
      {SETTING_ROWS.filter((r) => !r.xcOnly || xc).map(({ key, label, show }) => (
        <Fact key={key} label={label} value={show(settings[key])} />
      ))}
    </div>
  );
}

/** Choose the course: the main things at the top, the rest (and `children`) under More options. */
function CoursePicker({ settings, onChange, children }: { settings: CourseSettings; onChange: (s: CourseSettings) => void; children?: ReactNode }) {
  const xc = settings.kind === 'xc';
  return (
    <div className="panel">
      <Choice ids={KIND_IDS} names={KIND_LABELS} value={settings.kind} onPick={(kind) => onChange({ ...settings, kind })} />
      {xc && <Choice ids={BIOME_IDS} names={BIOME_LABELS} value={settings.biome} onPick={(biome) => onChange({ ...settings, biome })} />}
      <Choice ids={SKY_IDS} names={SKY_LABELS} value={settings.sky} onPick={(sky) => onChange({ ...settings, sky })} />
      <details className="more">
        <summary>More options</summary>
        {SETTING_ROWS.filter((r) => !r.xcOnly || xc).map(({ key, label, show }) => (
          <label key={key} className="setting">
            <span className="setting-name">{label}</span>
            <span className="setting-value">{show(settings[key])}</span>
            <input type="range" {...SETTING_LIMITS[key]} value={settings[key]} onChange={(e) => onChange({ ...settings, [key]: Number(e.target.value) })} />
          </label>
        ))}
        {children}
      </details>
    </div>
  );
}

function NameInput({ name, onName }: { name: string; onName: (name: string) => void }) {
  return <input className="name-input" placeholder="Your name" maxLength={16} value={name} onChange={(e) => onName(e.target.value)} />;
}

export function Menu(props: {
  name: string;
  onName: (name: string) => void;
  /** Make a room and host it. */
  onHost: () => void;
  joinCode: string;
  onJoinCode: (code: string) => void;
  onJoin: () => void;
  onSolo: () => void;
  onDaily: () => void;
  quality: Quality;
  onQuality: (q: Quality) => void;
  sound: SoundSetting;
  onSound: (s: SoundSetting) => void;
  connecting: boolean;
  error: string;
}) {
  // Came from a join link: joining is the main thing.
  const invited = props.joinCode.length === 5;
  return (
    <div className="overlay">
      <h1>Cross Country Riding</h1>
      <NameInput name={props.name} onName={props.onName} />
      {props.error && <p className="error">{props.error}</p>}
      <div className="menu-row">
        <button className={invited ? 'secondary' : 'big'} onClick={props.onSolo} disabled={props.connecting}>
          Ride solo
        </button>
        <button className={invited ? 'secondary' : 'big'} onClick={props.onDaily} disabled={props.connecting}>
          Daily course
        </button>
      </div>
      <div className="panel">
        <h2>With friends</h2>
        <JoinRow {...props} big={invited} />
        <button className="secondary" onClick={props.onHost} disabled={props.connecting}>
          Host a race
        </button>
      </div>
      <div className="menu-row">
        <button className="quiet" onClick={() => props.onQuality(props.quality === 'high' ? 'low' : 'high')}>
          Graphics: {props.quality === 'high' ? 'High' : 'Low'}
        </button>
        <button className="quiet" onClick={() => props.onSound(props.sound === 'on' ? 'off' : 'on')}>
          Sound: {props.sound === 'on' ? 'On' : 'Off'}
        </button>
      </div>
    </div>
  );
}

/** Solo: pick a horse and the course settings, then start. */
export function SoloSetup(
  props: CharacterProps & {
    settings: CourseSettings;
    onSettings: (s: CourseSettings) => void;
    /** Course number: blank for a random course. */
    seedText: string;
    onSeedText: (text: string) => void;
    onStart: () => void;
    onBack: () => void;
  },
) {
  return (
    <div className="overlay">
      <h1>Ride solo</h1>
      <div className="lobby-body">
        <CharacterPicker {...props} />
        <CoursePicker settings={props.settings} onChange={props.onSettings}>
          <label className="setting">
            <span className="setting-name">Course number</span>
            <input
              className="seed-input"
              inputMode="numeric"
              placeholder="Random"
              maxLength={10}
              value={props.seedText}
              onChange={(e) => props.onSeedText(e.target.value.replace(/\D/g, ''))}
            />
          </label>
        </CoursePicker>
      </div>
      <div className="menu-row go">
        <button className="secondary" onClick={props.onBack}>
          Back
        </button>
        <button className="big" onClick={props.onStart}>
          Start
        </button>
      </div>
    </div>
  );
}

/** The day's leaderboard: undefined while it loads, null if the server can't be reached. */
type Board = DailyBoard | null | undefined;

/** Today's course, the same for everyone, and its leaderboard. */
export function DailySetup(props: {
  settings: CourseSettings;
  board: Board;
  /** This device's best total today (s), or null. */
  best: number | null;
  name: string;
  onName: (name: string) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  return (
    <div className="overlay">
      <h1>Daily course</h1>
      <p>Same course for everyone. New one every day.</p>
      <div className="lobby-body">
        <CourseFacts settings={props.settings} />
        <Leaderboard board={props.board} />
      </div>
      {props.best !== null && (
        <p>
          Your best today: <strong>{formatTime(props.best)}</strong>
        </p>
      )}
      <NameInput name={props.name} onName={props.onName} />
      <div className="menu-row go">
        <button className="secondary" onClick={props.onBack}>
          Back
        </button>
        <button className="big" onClick={props.onStart}>
          Ride
        </button>
      </div>
    </div>
  );
}

function Leaderboard({ board }: { board: Board }) {
  return (
    <div className="panel">
      <h2>Leaderboard</h2>
      {board === undefined ? (
        <p>Loading…</p>
      ) : board === null ? (
        <p>Can't reach the leaderboard right now. Your best is saved and will be sent next time.</p>
      ) : board.rows.length === 0 ? (
        <p>Nobody has finished yet. Be the first!</p>
      ) : (
        <ResultTable rows={board.rows.map((r) => ({ ...r, key: r.place, left: false }))} />
      )}
    </div>
  );
}

export function Lobby(props: CharacterProps & {
  /** Room code ('' until the server has answered). */
  code: string;
  players: PlayerInfo[];
  hostId: number | null;
  myId: number | null;
  phase: ServerPhase;
  settings: CourseSettings;
  onSettings: (s: CourseSettings) => void;
  notice: string;
  onPlay: () => void;
  /** Online (Render) only: the vote for a new host; null when there is none. */
  vote: HostVote | null;
  onVoteHost: () => void;
  onLeave: () => void;
}) {
  const isHost = props.myId !== null && props.myId === props.hostId;
  return (
    <div className="overlay">
      <h1>Lobby</h1>
      {props.code && (
        <p className="room-code">
          Room code <strong>{props.code}</strong>
        </p>
      )}
      {props.notice && <p className="notice">{props.notice}</p>}
      <div className="lobby-body">
        <ul className="player-list">
          {props.players.map((p) => (
            <li key={p.id}>
              {p.name}
              {p.id === props.hostId && <span className="tag">host</span>}
              {p.id === props.myId && <span className="tag">you</span>}
              <span className="player-horse">
                <span className="coat-dot" style={{ background: RIDER_COLOURS[p.rider.silks], borderColor: RIDER_COLOURS[p.rider.accent] }} title="Silks" />
                <span className="coat-dot" style={{ background: coatOf(p.horse.coat).body }} />
                {breedOf(p.horse.breed).name} · {coatOf(p.horse.coat).name}
              </span>
            </li>
          ))}
        </ul>
        <CharacterPicker {...props} />
        {isHost && props.phase === 'lobby' ? <CoursePicker settings={props.settings} onChange={props.onSettings} /> : <CourseFacts settings={props.settings} />}
        {props.code && <JoinQr code={props.code} />}
      </div>
      {props.phase === 'racing' ? (
        <p>Race in progress. You'll be in the next one.</p>
      ) : isHost ? (
        <button className="big" onClick={props.onPlay}>
          Play
        </button>
      ) : props.hostId === null ? (
        <p>Waiting for a host: the host left. Make a new race from the computer running the game, or its Wi-Fi.</p>
      ) : (
        <p>Waiting for the host to start…</p>
      )}
      <VoteHostButton vote={props.vote} onVote={props.onVoteHost} />
      <button className="secondary" onClick={props.onLeave}>
        Leave
      </button>
    </div>
  );
}

/** Online (Render) only: vote for a new host, or take the vote back. Hidden when you can't vote. */
function VoteHostButton({ vote, onVote }: { vote: HostVote | null; onVote: () => void }) {
  if (!vote?.canVote) return null;
  return (
    <button className="secondary" onClick={onVote}>
      {vote.voted ? 'Take back vote for a new host' : 'Vote for a new host'} ({vote.count}/{vote.needed})
    </button>
  );
}

/** Small ✕ in the corner during a race; opens RaceMenu. */
export function RaceMenuButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button className="race-menu-btn" onClick={onOpen} aria-label="Race menu">
      ✕
    </button>
  );
}

/** Solo: paused, with restart / quit. Online: the race keeps going; leave it, or (host) cancel it for everyone. */
export function RaceMenu(props: {
  online: boolean;
  isHost: boolean;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onCancelAll: () => void;
  vote: HostVote | null;
  onVoteHost: () => void;
}) {
  return (
    <div className="overlay">
      <h1>{props.online ? 'Race menu' : 'Paused'}</h1>
      {props.online && <p>The race keeps going while this is open.</p>}
      <button className="big" onClick={props.onResume}>
        Keep racing
      </button>
      {!props.online && (
        <button className="secondary" onClick={props.onRestart}>
          Restart
        </button>
      )}
      <button className="secondary" onClick={props.onQuit}>
        {props.online ? 'Leave race (back to lobby)' : 'Quit to menu'}
      </button>
      {props.online && props.isHost && (
        <button className="secondary danger" onClick={props.onCancelAll}>
          Cancel race for everyone
        </button>
      )}
      {props.online && <VoteHostButton vote={props.vote} onVote={props.onVoteHost} />}
    </div>
  );
}

export function Countdown({ count }: { count: number }) {
  return (
    <div className="countdown" key={count}>
      {count > 0 ? count : 'GO!'}
    </div>
  );
}

/** Finished riders by final time (race time + penalty). Still racing next, then those who left. */
export function rankResults(rows: ResultRow[]): ResultRow[] {
  const rank = (r: ResultRow) => (r.time !== null ? 0 : r.left ? 2 : 1);
  return [...rows].sort((a, b) => {
    const d = rank(a) - rank(b);
    if (d !== 0) return d;
    if (a.time === null || b.time === null) return 0;
    return total({ time: a.time, penalty: a.penalty }) - total({ time: b.time, penalty: b.penalty });
  });
}

interface TableRow {
  key: number;
  /** Null until they finish. */
  place: number | null;
  name: string;
  time: number | null;
  penalty: number;
  left: boolean;
  you: boolean;
}

/** Riders and their times: a race's results, or the daily leaderboard. */
function ResultTable({ rows }: { rows: TableRow[] }) {
  return (
    <table className="results">
      <thead>
        <tr>
          <th>#</th>
          <th>Rider</th>
          <th>Time</th>
          <th>Pen.</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.key} className={r.you ? 'me' : undefined}>
            <td>{r.place}</td>
            <td>{r.name}</td>
            <td>{r.time !== null ? formatTime(r.time) : r.left ? 'Left' : 'Racing…'}</td>
            <td>{r.time !== null ? (r.penalty === 0 ? '—' : `+${r.penalty} s`) : ''}</td>
            <td className="total">{r.time !== null ? formatTime(r.time + r.penalty) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Results(props: { rows: ResultRow[]; myId: number | null; seed: number; onLobby: () => void }) {
  return (
    <div className="overlay">
      <h1>Results</h1>
      <p className="course-number">Course #{props.seed}</p>
      <div className="panel">
        <ResultTable rows={rankResults(props.rows).map((r, i) => ({ ...r, key: r.id, place: r.time !== null ? i + 1 : null, you: r.id === props.myId }))} />
      </div>
      <button className="big" onClick={props.onLobby}>
        Back to lobby
      </button>
    </div>
  );
}

export function SoloResult(props: {
  time: number;
  penalty: number;
  seed: number;
  /** After the daily course: its leaderboard. */
  daily: { board: Board } | null;
  onAgain: () => void;
  onNewCourse: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="overlay">
      <h1>Finished</h1>
      <p className="result-time">{formatTime(total(props))}</p>
      <p>{props.penalty === 0 ? 'Clear round!' : `${formatTime(props.time)} + ${props.penalty} s penalty`}</p>
      {props.daily ? <Leaderboard board={props.daily.board} /> : <p className="course-number">Course #{props.seed}</p>}
      <button className="big" onClick={props.onAgain}>
        {props.daily ? 'Ride it again' : 'Same course again'}
      </button>
      <div className="menu-row">
        {!props.daily && (
          <button className="secondary" onClick={props.onNewCourse}>
            New course
          </button>
        )}
        <button className="secondary" onClick={props.onMenu}>
          Menu
        </button>
      </div>
    </div>
  );
}
