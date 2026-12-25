import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { DAILY_LABELS, DAILY_RACES, total, type DailyBoard, type DailyRace } from '../../shared/daily';
import { COOP_WEAPONS, MISSIONS, type StageAt } from '../../shared/coop';
import { breedOf, coatOf } from '../../shared/horses';
import { lookOf, RIDER_COLOURS } from '../../shared/riders';
import type { HostVote, PlayerInfo, ResultRow, RoomGame, ServerPhase } from '../../shared/protocol';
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
import { Choice } from './Choice';
import { formatTime } from './Hud';
import { Icon } from './Icon';
import { isRoomCode } from '../../shared/roomCode';
import { JoinQr } from './JoinQr';
import { HowToPlay } from './HowToPlay';
import { JoinRow, RoomCode } from './JoinRow';
import { PicturePick } from './PicturePick';
import { ScenePicture } from './ScenePicture';
import { Silk } from './Silk';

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
      <h2>Race</h2>
      <Choice ids={KIND_IDS} names={KIND_LABELS} value={settings.kind} onPick={(kind) => onChange({ ...settings, kind })} />
      {xc && (
        <>
          <h2>Place</h2>
          <PicturePick across={3} ids={BIOME_IDS} names={BIOME_LABELS} value={settings.biome} onPick={(biome) => onChange({ ...settings, biome })} picture={(biome) => <ScenePicture biome={biome} sky="day" />} />
        </>
      )}
      <h2>Weather</h2>
      <PicturePick across={5} ids={SKY_IDS} names={SKY_LABELS} value={settings.sky} onPick={(sky) => onChange({ ...settings, sky })} picture={(sky) => <ScenePicture biome={xc ? settings.biome : 'meadow'} sky={sky} />} />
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

/** The box for your name, and `named`: wraps what a button does so that it asks for a name first if there isn't one. */
function useNameInput({ name, onName }: { name: string; onName: (name: string) => void }) {
  const box = useRef<HTMLInputElement>(null);
  const [asked, setAsked] = useState(false);
  const missing = asked && !name.trim();
  const named = (go: () => void) => () => {
    if (name.trim()) return go();
    setAsked(true);
    box.current?.focus();
    box.current?.scrollIntoView({ block: 'center' });
  };
  const input = (
    <label className={missing ? 'name missing' : 'name'}>
      <span aria-live="polite">{missing ? 'Enter your name first' : 'Your name'}</span>
      <input className="name-input" ref={box} placeholder="Type your name" autoComplete="nickname" maxLength={16} aria-invalid={missing} value={name} onChange={(e) => onName(e.target.value)} />
    </label>
  );
  return { input, named };
}

/** One way to play, on the main menu. */
function ModeCard({ name, about, onPick, disabled, ...silk }: { name: string; about: string; onPick: () => void; disabled: boolean } & ComponentProps<typeof Silk>) {
  return (
    <button className="mode" onClick={onPick} disabled={disabled}>
      <Silk {...silk} />
      <strong>{name}</strong>
      <span>{about}</span>
    </button>
  );
}

export function Menu(props: {
  name: string;
  onName: (name: string) => void;
  /** Make a room and host it. */
  onHost: () => void;
  /** Make a room for a mission. */
  onCoop: () => void;
  joinCode: string;
  onJoinCode: (code: string) => void;
  onJoin: () => void;
  onSolo: () => void;
  onDaily: () => void;
  onJoust: () => void;
  quality: Quality;
  onQuality: (q: Quality) => void;
  sound: SoundSetting;
  onSound: (s: SoundSetting) => void;
  connecting: boolean;
  error: string;
}) {
  // Came from a join link: joining is the main thing.
  const invited = isRoomCode(props.joinCode);
  const [help, setHelp] = useState(false);
  const { input, named } = useNameInput(props);
  if (help) return <HowToPlay onBack={() => setHelp(false)} />;
  const join = (
    <div className="panel">
      <h2>Join a friend</h2>
      <JoinRow {...props} onJoin={named(props.onJoin)} big={invited} />
    </div>
  );
  return (
    <div className="overlay menu">
      <h1>Cross Country Riding</h1>
      {input}
      {props.error && <p className="error">{props.error}</p>}
      {invited && join}
      <div className="modes">
        <ModeCard pattern="hoops" silks="blue" accent="white" name="Ride solo" about="Any course, any weather" onPick={named(props.onSolo)} disabled={props.connecting} />
        <ModeCard pattern="quartered" silks="red" accent="yellow" name="Daily races" about="Two a day, same for everyone" onPick={named(props.onDaily)} disabled={props.connecting} />
        <ModeCard pattern="diamond" silks="navy" accent="orange" name="Joust" about="Beat four knights, or a friend" onPick={named(props.onJoust)} disabled={props.connecting} />
<ModeCard pattern="sash" silks="green" accent="yellow" name="Ride Together" about="A mission for 2 to 8 friends" onPick={named(props.onCoop)} disabled={props.connecting} />
        <ModeCard pattern="sash" silks="green" accent="white" name="Host a race" about="Up to 16 friends" onPick={named(props.onHost)} disabled={props.connecting} />
      </div>
      {!invited && join}
      <div className="menu-row">
        <button className="quiet" onClick={() => setHelp(true)}>
          How to play
        </button>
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
        <CharacterPicker {...props} kind={props.settings.kind} />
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

/** Today's two courses, the same for everyone, and their leaderboards. */
export function DailySetup(props: CharacterProps & {
  race: DailyRace;
  onRace: (race: DailyRace) => void;
  settings: CourseSettings;
  board: Board;
  /** This device's best total today (s), or null. */
  best: number | null;
  name: string;
  onName: (name: string) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  const { input, named } = useNameInput(props);
  return (
    <div className="overlay">
      <h1>Daily course</h1>
      <p>Same courses for everyone. New ones every day.</p>
      <Choice ids={DAILY_RACES} names={DAILY_LABELS} value={props.race} onPick={props.onRace} />
      <div className="lobby-body">
        <CharacterPicker {...props} kind={props.settings.kind} />
        <CourseFacts settings={props.settings} />
        <Leaderboard board={props.board} />
      </div>
      {props.best !== null && (
        <p>
          Your best today: <strong>{formatTime(props.best)}</strong>
        </p>
      )}
      {input}
      <div className="menu-row go">
        <button className="secondary" onClick={props.onBack}>
          Back
        </button>
        <button className="big" onClick={named(props.onStart)}>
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

/** Everyone in the room. `onRemove` (host only): a button to put each of the others out, tapped twice to be sure. */
function PlayerList({ players, hostId, myId, onRemove }: { players: PlayerInfo[]; hostId: number | null; myId: number | null; onRemove?: (id: number) => void }) {
  const [sure, setSure] = useState<number | null>(null);
  return (
    <ul className="player-list">
      {players.map((p) => (
        <li key={p.id}>
          {p.name}
          {p.id === hostId && <span className="tag">host</span>}
          {p.id === myId && <span className="tag">you</span>}
          <span className="player-horse">
            <span className="coat-dot" style={{ background: RIDER_COLOURS[lookOf(p.rider).silks], borderColor: RIDER_COLOURS[lookOf(p.rider).accent] }} title="Silks" />
            <span className="coat-dot" style={{ background: coatOf(p.horse.coat).body }} />
            {breedOf(p.horse.breed).name} · {coatOf(p.horse.coat).name}
          </span>
          {onRemove && p.id !== myId && (
            <button className="remove" onClick={() => (sure === p.id ? onRemove(p.id) : setSure(p.id))}>
              {sure === p.id ? `Tap again to remove ${p.name}` : 'Remove'}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

export function Lobby(props: CharacterProps & {
  game: RoomGame;
  /** Room code ('' until the server has answered). */
  code: string;
  /** Host only. */
  onCode: (code: string) => void;
  players: PlayerInfo[];
  hostId: number | null;
  myId: number | null;
  phase: ServerPhase;
  settings: CourseSettings;
  onSettings: (s: CourseSettings) => void;
  notice: string;
  onPlay: () => void;
  /** Ride Together: the mission and the stage to start at, picking them (host only), and joining one that's on. */
  from: StageAt;
  onFrom: (from: StageAt) => void;
  onJumpIn: () => void;
  /** The vote for a new host; null until the server has answered. */
  vote: HostVote | null;
  onVoteHost: () => void;
  /** Host only. */
  onRemove: (id: number) => void;
  onLeave: () => void;
}) {
  const isHost = props.myId !== null && props.myId === props.hostId;
  const joust = props.game === 'joust';
  const coop = props.game === 'coop';
  return (
    <div className="overlay">
      <h1>{joust ? 'Joust a friend' : coop ? 'Ride Together' : 'Lobby'}</h1>
      {props.code && <RoomCode code={props.code} onChange={isHost && props.phase === 'lobby' ? props.onCode : undefined} />}
      {props.notice && <p className="notice">{props.notice}</p>}
      <div className="lobby-body">
        <PlayerList players={props.players} hostId={props.hostId} myId={props.myId} onRemove={isHost ? props.onRemove : undefined} />
        <CharacterPicker {...props} gear={joust ? 'armour' : 'weapon'} kind={coop ? 'xc' : props.settings.kind} how={coop ? COOP_WEAPONS[props.kit.weapon].how : undefined} />
        {coop ? <MissionPicker from={props.from} onPick={isHost && props.phase === 'lobby' ? props.onFrom : undefined} /> : joust ? null : isHost && props.phase === 'lobby' ? <CoursePicker settings={props.settings} onChange={props.onSettings} /> : <CourseFacts settings={props.settings} />}
        {props.code && <JoinQr code={props.code} />}
      </div>
      {coop && props.phase === 'racing' ? (
        <button className="big" onClick={props.onJumpIn}>
          Jump in
        </button>
      ) : props.phase === 'racing' ? (
        <p>{joust ? 'Finishing the last joust…' : "Race in progress. You'll be in the next one."}</p>
      ) : (joust || coop) && props.players.length < 2 ? (
        <p>Send your friend the room code. You can start once they're here.</p>
      ) : isHost ? (
        <button className="big" onClick={props.onPlay}>
          Play
        </button>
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

const MISSION_IDS = MISSIONS.map((_, i) => String(i));
const MISSION_NAMES = Object.fromEntries(MISSIONS.map(({ name }, i) => [i, name]));

/** Which mission, and its stages: tap one to start there. `onPick`: only for the host. */
function MissionPicker({ from: { mission, stage }, onPick }: { from: StageAt; onPick?: (from: StageAt) => void }) {
  return (
    <div className="panel">
      <h2>{onPick ? 'Pick a mission' : MISSIONS[mission].name}</h2>
      {onPick && <Choice ids={MISSION_IDS} names={MISSION_NAMES} value={String(mission)} onPick={(id) => onPick({ mission: Number(id), stage: 0 })} />}
      <ol className="mission">
        {MISSIONS[mission].stages.map((s, i) => (
          <li key={s.name}>
            <button className={i === stage ? 'active' : undefined} aria-pressed={i === stage} disabled={!onPick} onClick={() => onPick?.({ mission, stage: i })}>
              {s.name}
              {i === stage && <span className="tag">start here</span>}
            </button>
          </li>
        ))}
      </ol>
      <p>You all make it, or nobody does.</p>
    </div>
  );
}

/** Vote for a new host, or take the vote back. Hidden when you can't vote. */
function VoteHostButton({ vote, onVote }: { vote: HostVote | null; onVote: () => void }) {
  if (!vote?.canVote) return null;
  return (
    <button className="secondary" onClick={onVote}>
      {vote.voted ? 'Take back vote for a new host' : 'Vote for a new host'} ({vote.count}/{vote.needed})
    </button>
  );
}

/** Small cross in the corner during a race; opens RaceMenu. */
export function RaceMenuButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button className="race-menu-btn" onClick={onOpen} aria-label="Race menu">
      <Icon name="close" />
    </button>
  );
}

/** A menu over a stopped (or, online, still running) game; the ways out are its children. */
export function PauseMenu({ title = 'Paused', resume, onResume, children }: { title?: string; resume: string; onResume: () => void; children: ReactNode }) {
  return (
    <div className="overlay">
      <h1>{title}</h1>
      <button className="big" onClick={onResume}>
        {resume}
      </button>
      {children}
    </div>
  );
}

/** Solo: paused, with restart / quit. Online: the race keeps going; leave it, or (host) cancel it for everyone or remove someone. */
export function RaceMenu(props: {
  online: boolean;
  isHost: boolean;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
  onCancelAll: () => void;
  players: PlayerInfo[];
  hostId: number | null;
  myId: number | null;
  onRemove: (id: number) => void;
  vote: HostVote | null;
  onVoteHost: () => void;
}) {
  return (
    <PauseMenu title={props.online ? 'Race menu' : 'Paused'} resume="Keep racing" onResume={props.onResume}>
      {props.online && <p>The race keeps going while this is open.</p>}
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
      {props.online && props.isHost && props.players.length > 1 && <PlayerList players={props.players} hostId={props.hostId} myId={props.myId} onRemove={props.onRemove} />}
      {props.online && <VoteHostButton vote={props.vote} onVote={props.onVoteHost} />}
    </PauseMenu>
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
