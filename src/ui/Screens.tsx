import { breedOf, coatOf, type HorseChoice } from '../../shared/horses';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import type { HostVote, PlayerInfo, ResultRow, ServerPhase } from '../../shared/protocol';
import {
  BIOME_IDS,
  BIOME_LABELS,
  CURVE_LABELS,
  HILL_LABELS,
  KIND_LABELS,
  OBSTACLE_LABELS,
  SETTING_LIMITS,
  type CourseKind,
  type CourseSettings,
} from '../../shared/settings';
import type { Quality } from '../game/quality';
import type { SoundSetting } from '../game/sound/player';
import { HorsePicker } from './HorsePicker';
import { RiderPicker } from './RiderPicker';
import { formatTime } from './Hud';
import { JoinQr } from './JoinQr';

const KINDS: CourseKind[] = ['steeplechase', 'xc'];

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

/** Course type + sliders for the host; read-only values for everyone else. */
function SettingsPanel(props: { settings: CourseSettings; editable: boolean; onChange: (s: CourseSettings) => void }) {
  const kind = props.settings.kind;
  return (
    <div className="settings">
      {props.editable ? (
        <div className="segmented">
          {KINDS.map((k) => (
            <button
              key={k}
              className={k === kind ? 'active' : undefined}
              onClick={() => props.onChange({ ...props.settings, kind: k })}
            >
              {KIND_LABELS[k]}
            </button>
          ))}
        </div>
      ) : (
        <div className="setting">
          <span className="setting-name">Course</span>
          <span className="setting-value">{KIND_LABELS[kind]}</span>
        </div>
      )}
      {kind === 'xc' &&
        (props.editable ? (
          <div className="segmented biomes">
            {BIOME_IDS.map((b) => (
              <button key={b} className={b === props.settings.biome ? 'active' : undefined} onClick={() => props.onChange({ ...props.settings, biome: b })}>
                {BIOME_LABELS[b]}
              </button>
            ))}
          </div>
        ) : (
          <div className="setting">
            <span className="setting-name">Where</span>
            <span className="setting-value">{BIOME_LABELS[props.settings.biome]}</span>
          </div>
        ))}
      {SETTING_ROWS.filter((r) => !r.xcOnly || kind === 'xc').map(({ key, label, show }) => {
        const { min, max, step } = SETTING_LIMITS[key];
        const value = props.settings[key];
        return (
          <label key={key} className="setting">
            <span className="setting-name">{label}</span>
            <span className="setting-value">{show(value)}</span>
            {props.editable && (
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => props.onChange({ ...props.settings, [key]: Number(e.target.value) })}
              />
            )}
          </label>
        );
      })}
    </div>
  );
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
  quality: Quality;
  onQuality: (q: Quality) => void;
  sound: SoundSetting;
  onSound: (s: SoundSetting) => void;
  connecting: boolean;
  error: string;
}) {
  return (
    <div className="overlay">
      <h1>Cross Country Riding</h1>
      <input
        className="name-input"
        placeholder="Your name"
        maxLength={16}
        value={props.name}
        onChange={(e) => props.onName(e.target.value)}
      />
      {props.joinCode ? (
        // Came from a join link: joining is the main thing.
        <>
          <JoinRow {...props} big />
          <button className="secondary" onClick={props.onHost} disabled={props.connecting}>
            Host your own race
          </button>
        </>
      ) : (
        <>
          <button className="big" onClick={props.onHost} disabled={props.connecting}>
            {props.connecting ? 'Connecting…' : 'Host a race'}
          </button>
          <JoinRow {...props} />
        </>
      )}
      <button className="secondary" onClick={props.onSolo} disabled={props.connecting}>
        Solo
      </button>
      <button className="secondary" onClick={() => props.onQuality(props.quality === 'high' ? 'low' : 'high')}>
        Graphics: {props.quality === 'high' ? 'High' : 'Low'}
      </button>
      <button className="secondary" onClick={() => props.onSound(props.sound === 'on' ? 'off' : 'on')}>
        Sound: {props.sound === 'on' ? 'On' : 'Off'}
      </button>
      {props.error && <p className="error">{props.error}</p>}
    </div>
  );
}

/** Room code box and Join button. */
function JoinRow(props: { joinCode: string; onJoinCode: (code: string) => void; onJoin: () => void; connecting: boolean; big?: boolean }) {
  return (
    <form
      className="join-row"
      onSubmit={(e) => {
        e.preventDefault();
        props.onJoin();
      }}
    >
      <input
        className="code-input"
        placeholder="Room code"
        maxLength={5}
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={props.joinCode}
        onChange={(e) => props.onJoinCode(e.target.value.replace(/[^A-Za-z]/g, '').toUpperCase())}
      />
      <button className={props.big ? 'big' : 'secondary'} type="submit" disabled={props.connecting || props.joinCode.length !== 5}>
        {props.connecting ? 'Connecting…' : 'Join'}
      </button>
    </form>
  );
}

/** Solo: pick a horse and the course settings, then start. */
export function SoloSetup(props: {
  settings: CourseSettings;
  onSettings: (s: CourseSettings) => void;
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderChoice;
  onRider: (r: RiderChoice) => void;
  /** Course number: blank for a random course. */
  seedText: string;
  onSeedText: (text: string) => void;
  onStart: () => void;
  onBack: () => void;
}) {
  return (
    <div className="overlay">
      <h1>Solo</h1>
      <div className="lobby-body">
        <div className="picker-column">
          <HorsePicker horse={props.horse} onChange={props.onHorse} rider={props.rider} />
          <RiderPicker rider={props.rider} onChange={props.onRider} />
        </div>
        <div className="settings-column">
          <SettingsPanel settings={props.settings} editable onChange={props.onSettings} />
          <label className="setting seed-setting">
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
        </div>
      </div>
      <button className="big" onClick={props.onStart}>
        Start
      </button>
      <button className="secondary" onClick={props.onBack}>
        Back
      </button>
    </div>
  );
}

export function Lobby(props: {
  /** Room code ('' until the server has answered). */
  code: string;
  players: PlayerInfo[];
  hostId: number | null;
  myId: number | null;
  phase: ServerPhase;
  settings: CourseSettings;
  onSettings: (s: CourseSettings) => void;
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderChoice;
  onRider: (r: RiderChoice) => void;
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
        <div className="picker-column">
          <HorsePicker horse={props.horse} onChange={props.onHorse} rider={props.rider} />
          <RiderPicker rider={props.rider} onChange={props.onRider} />
        </div>
        <SettingsPanel settings={props.settings} editable={isHost && props.phase === 'lobby'} onChange={props.onSettings} />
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
    return a.time + a.penalty - (b.time + b.penalty);
  });
}

export function Results(props: { rows: ResultRow[]; myId: number | null; seed: number; onLobby: () => void }) {
  const rows = rankResults(props.rows);
  return (
    <div className="overlay">
      <h1>Results</h1>
      <p className="course-number">Course #{props.seed}</p>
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
          {rows.map((r, i) => (
            <tr key={r.id} className={r.id === props.myId ? 'me' : undefined}>
              <td>{r.time !== null ? i + 1 : ''}</td>
              <td>{r.name}</td>
              <td>{r.time !== null ? formatTime(r.time) : r.left ? 'Left' : 'Racing…'}</td>
              <td>{r.time !== null ? (r.penalty === 0 ? '—' : `+${r.penalty} s`) : ''}</td>
              <td className="total">{r.time !== null ? formatTime(r.time + r.penalty) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
  onAgain: () => void;
  onNewCourse: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="overlay">
      <h1>Finished</h1>
      <p className="result-time">{formatTime(props.time + props.penalty)}</p>
      <p>{props.penalty === 0 ? 'Clear round!' : `${formatTime(props.time)} + ${props.penalty} s penalty`}</p>
      <p className="course-number">Course #{props.seed}</p>
      <button className="big" onClick={props.onAgain}>
        Same course again
      </button>
      <button className="secondary" onClick={props.onNewCourse}>
        New course
      </button>
      <button className="secondary" onClick={props.onMenu}>
        Menu
      </button>
    </div>
  );
}
