import { useEffect, useMemo, useRef, useState } from 'react';
import type { HostVote, PlayerInfo, ResultRow, ServerMsg, ServerPhase } from '../shared/protocol';
import { clampHorse, type HorseChoice } from '../shared/horses';
import { clampRider, type RiderChoice } from '../shared/riders';
import { DEFAULT_SETTINGS, type CourseSettings } from '../shared/settings';
import { Scene } from './game/Scene';
import { createHorseRig } from './game/Horse';
import type { RiderHolder } from './game/Rider';
import { qualitySetting, type Quality } from './game/quality';
import { setSound, soundSetting, type SoundSetting } from './game/sound/player';
import { connect, type Connection } from './net/connection';
import { addSnapshot, clock, createSession, type OnlineSession } from './net/session';
import { DEFAULT_SEED, generateCourse, type Course } from './sim/course';
import { createInput, createRace, joinDouble, kicked, leaveDouble } from './sim/race';
import { Controls } from './ui/Controls';
import { createHudRefs, Hud } from './ui/Hud';
import { Countdown, Lobby, Menu, RaceMenu, RaceMenuButton, Results, SoloResult, SoloSetup } from './ui/Screens';

type Phase = 'menu' | 'soloSetup' | 'lobby' | 'countdown' | 'racing' | 'finished';

const HORSE_KEY = 'steeplechase.horse';
const RIDER_KEY = 'steeplechase.rider';
/** Solo course numbers are kept short so they're easy to share and type. */
const MAX_SOLO_SEED = 999_999;

function randomSeed(): number {
  return 1 + Math.floor(Math.random() * MAX_SOLO_SEED);
}

/** A typed course number, or null if blank or not a whole number. */
function parseSeed(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,10}$/.test(t)) return null;
  const n = Number(t);
  return n <= 2 ** 31 ? n : null;
}
// The server ignores changes sent faster than it allows, so quick taps and slider drags are sent at
// most this often, always ending on the final value.
const SETTINGS_SEND_MS = 100;
const HORSE_SEND_MS = 350;

/** Calls `send` with the latest value at most once every `gapMs`, never dropping the last one. */
function throttled<T>(gapMs: number, send: (value: T) => void): (value: T) => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = -Infinity;
  let pending: { value: T } | null = null;
  const flush = () => {
    timer = null;
    if (!pending) return;
    send(pending.value);
    pending = null;
    last = performance.now();
  };
  return (value) => {
    pending = { value };
    if (timer) return;
    const wait = last + gapMs - performance.now();
    if (wait <= 0) flush();
    else timer = setTimeout(flush, wait);
  };
}

/** A room code from a join link (/j/ABCDE), or ''. */
function codeFromUrl(): string {
  const m = /^\/j\/([A-Za-z]{5})\/?$/.exec(location.pathname);
  return m ? m[1].toUpperCase() : '';
}

function loadHorse(): HorseChoice {
  try {
    return clampHorse(JSON.parse(localStorage.getItem(HORSE_KEY) ?? 'null'));
  } catch {
    return clampHorse(null);
  }
}

function loadRider(): RiderChoice {
  try {
    return clampRider(JSON.parse(localStorage.getItem(RIDER_KEY) ?? 'null'));
  } catch {
    return clampRider(null);
  }
}

interface LobbyState {
  code: string;
  players: PlayerInfo[];
  hostId: number | null;
  phase: ServerPhase;
  settings: CourseSettings;
  vote: HostVote | null;
}

export function App() {
  const [course, setCourse] = useState<Course>(() => generateCourse(DEFAULT_SEED));
  const raceRef = useRef(createRace(course));
  const inputRef = useRef(createInput());
  const rig = useMemo(createHorseRig, []);
  const hud = useMemo(createHudRefs, []);
  const [horse, setHorse] = useState<HorseChoice>(loadHorse);
  // Read by beginRace, which runs inside the WebSocket handler.
  const horseRef = useRef(horse);
  horseRef.current = horse;
  const [rider, setRider] = useState<RiderChoice>(loadRider);
  const riderRef = useRef(rider);
  riderRef.current = rider;
  const riderHolder = useMemo<RiderHolder>(() => ({ rig: null }), []);

  const [quality, setQuality] = useState<Quality>(qualitySetting.load);
  const changeQuality = (q: Quality) => {
    setQuality(q);
    qualitySetting.save(q);
  };
  const [sound, setSoundState] = useState<SoundSetting>(soundSetting.load);
  const changeSound = (s: SoundSetting) => {
    setSoundState(s);
    soundSetting.save(s);
    setSound(s);
  };

  const [phase, setPhase] = useState<Phase>('menu');
  const [count, setCount] = useState(3);
  const [name, setName] = useState('');
  /** Room code typed on the menu (filled in from a join link). */
  const [joinCode, setJoinCode] = useState(codeFromUrl);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');
  /** Race menu (✕): pauses solo races; online races keep going. */
  const [menuOpen, setMenuOpen] = useState(false);
  /** One-line message shown in the lobby, e.g. after the host cancels. */
  const [notice, setNotice] = useState('');

  // Online
  const connRef = useRef<Connection | null>(null);
  const myIdRef = useRef<number | null>(null);
  const sessionRef = useRef<OnlineSession | null>(null);
  const [session, setSession] = useState<OnlineSession | null>(null);
  const [lobby, setLobby] = useState<LobbyState>({ code: '', players: [], hostId: null, phase: 'lobby', settings: DEFAULT_SETTINGS, vote: null });
  const [results, setResults] = useState<ResultRow[]>([]);

  // Solo
  const [solo, setSolo] = useState<{ time: number; penalty: number } | null>(null);
  const [soloSettings, setSoloSettings] = useState<CourseSettings>(DEFAULT_SETTINGS);
  /** Course number typed in the solo setup; blank = a new random course each Start. */
  const [soloSeedText, setSoloSeedText] = useState('');

  const beginRace = (c: Course) => {
    setCourse(c);
    raceRef.current = createRace(c); // every breed rides the same: the choice is looks only
    Object.assign(inputRef.current, createInput());
    setCount(3);
    setMenuOpen(false);
    setNotice('');
    setPhase('countdown');
  };

  // 3-2-1 countdown, then GO! shown briefly while racing.
  useEffect(() => {
    if (phase !== 'countdown') return;
    const timers = [1, 2, 3].map((i) =>
      setTimeout(() => {
        setCount(3 - i);
        if (i === 3) setPhase('racing');
      }, i * 1000),
    );
    return () => timers.forEach(clearTimeout);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'racing' || count !== 0) return;
    const t = setTimeout(() => setCount(-1), 800);
    return () => clearTimeout(t);
  }, [phase, count]);

  const clearSession = () => {
    sessionRef.current = null;
    setSession(null);
  };

  const onMessage = (msg: ServerMsg) => {
    switch (msg.t) {
      case 'welcome':
        myIdRef.current = msg.id;
        setLobby((l) => ({ ...l, code: msg.code, players: [], hostId: null }));
        // The address bar shows this room's join link, so it can be copied from there too.
        history.replaceState(null, '', `/j/${msg.code}`);
        break;
      case 'lobby':
        setLobby({ code: msg.code, players: msg.players, hostId: msg.hostId, phase: msg.phase, settings: msg.settings, vote: msg.vote ?? null });
        break;
      case 'countdown': {
        const conn = connRef.current;
        if (!conn || myIdRef.current === null) break;
        const s = createSession(myIdRef.current, msg.racers, conn.send);
        sessionRef.current = s;
        setSession(s);
        setResults(msg.racers.map((r) => ({ id: r.id, name: r.name, time: null, penalty: 0, left: false })));
        beginRace(generateCourse(msg.seed, msg.settings));
        break;
      }
      case 'state': {
        const o = sessionRef.current?.opponents.get(msg.id);
        if (o) addSnapshot(o, { rt: msg.rt, x: msg.x, y: msg.y, z: msg.z, h: msg.h, s: msg.s, p: msg.p, m: msg.m, hx: msg.hx, hy: msg.hy, hz: msg.hz, hh: msg.hh, c: msg.c });
        break;
      }
      case 'mount': {
        const s = sessionRef.current;
        if (!s) break;
        s.doubles.set(msg.id, msg.carrier);
        if (msg.id === s.myId) joinDouble(raceRef.current, msg.carrier);
        break;
      }
      case 'dismount': {
        const s = sessionRef.current;
        if (!s) break;
        s.doubles.delete(msg.id);
        if (msg.id === s.myId) leaveDouble(raceRef.current);
        break;
      }
      case 'kick': {
        const s = sessionRef.current;
        if (!s) break;
        const by = s.opponents.get(msg.by);
        if (by) by.kickAt = clock();
        if (msg.target === s.myId) {
          kicked(raceRef.current, msg.x, msg.z);
          s.kickedBy = by?.name ?? '';
        } else {
          const target = s.opponents.get(msg.target);
          if (target) target.hitAt = clock();
        }
        break;
      }
      case 'results':
        if (sessionRef.current) setResults(msg.results);
        break;
      case 'cancelled':
        if (!sessionRef.current) break; // wasn't in that race
        clearSession();
        setMenuOpen(false);
        setNotice('The host cancelled the race.');
        setPhase('lobby');
        break;
      case 'notice':
        setNotice(msg.message);
        break;
      case 'error':
        // Turned away (lobby full, server busy): back to the menu with the reason.
        connRef.current?.close();
        connRef.current = null;
        myIdRef.current = null;
        clearSession();
        setNotice('');
        setError(msg.message);
        history.replaceState(null, '', '/');
        setPhase('menu');
        break;
    }
  };

  const onDisconnect = () => {
    connRef.current = null;
    myIdRef.current = null;
    clearSession();
    setError('Disconnected from the server.');
    setPhase('menu');
  };

  /** Online: make a new room (code === null) and host it, or join the room with this code. */
  const playOnline = async (code: string | null) => {
    setError('');
    if (code !== null && !/^[A-Za-z]{5}$/.test(code.trim())) {
      setError('A room code is 5 letters.');
      return;
    }
    setConnecting(true);
    try {
      const conn = await connect(onMessage, onDisconnect);
      connRef.current = conn;
      if (code === null) conn.send({ t: 'create', name, horse: horseRef.current, rider: riderRef.current });
      else conn.send({ t: 'join', code: code.trim().toUpperCase(), name, horse: horseRef.current, rider: riderRef.current });
      setPhase('lobby');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect.');
    } finally {
      setConnecting(false);
    }
  };

  const leaveLobby = () => {
    setNotice('');
    history.replaceState(null, '', '/');
    connRef.current?.close();
    connRef.current = null;
    myIdRef.current = null;
    clearSession();
    setPhase('menu');
  };

  /** Solo race on course `seed`. */
  const playSolo = (seed: number) => {
    clearSession();
    setSolo(null);
    beginRace(generateCourse(seed, soloSettings));
  };
  const startSolo = () => playSolo(parseSeed(soloSeedText) ?? randomSeed());
  const replaySolo = () => playSolo(course.seed);
  const newSoloCourse = () => {
    setSoloSeedText('');
    playSolo(randomSeed());
  };

  const onFinish = (time: number, penalty: number) => {
    const conn = connRef.current;
    if (sessionRef.current && conn) {
      conn.send({ t: 'finish', time, penalty });
      const myId = myIdRef.current;
      setResults((rows) => rows.map((r) => (r.id === myId ? { ...r, time, penalty } : r)));
    } else {
      setSolo({ time, penalty });
    }
    setPhase('finished');
  };

  const changeHorse = (h: HorseChoice) => {
    setHorse(h);
    try {
      localStorage.setItem(HORSE_KEY, JSON.stringify(h));
    } catch {
      // storage unavailable: choice lasts this visit only
    }
    sendHorse(h);
  };
  const sendHorse = useMemo(() => throttled<HorseChoice>(HORSE_SEND_MS, (horse) => connRef.current?.send({ t: 'horse', horse })), []);

  const changeRider = (r: RiderChoice) => {
    setRider(r);
    try {
      localStorage.setItem(RIDER_KEY, JSON.stringify(r));
    } catch {
      // storage unavailable: choice lasts this visit only
    }
    sendRider(r);
  };
  const sendRider = useMemo(() => throttled<RiderChoice>(HORSE_SEND_MS, (rider) => connRef.current?.send({ t: 'rider', rider })), []);

  // Host changed a slider: show it at once, and send it to everyone.
  const sendSettings = useMemo(
    () => throttled<CourseSettings>(SETTINGS_SEND_MS, (settings) => connRef.current?.send({ t: 'settings', settings })),
    [],
  );
  const changeSettings = (settings: CourseSettings) => {
    setLobby((l) => ({ ...l, settings }));
    sendSettings(settings);
  };

  const backToLobby = () => {
    clearSession();
    setPhase('lobby');
  };

  const openRaceMenu = () => {
    // Buttons held when the menu covers them would never see their release.
    Object.assign(inputRef.current, createInput());
    setMenuOpen(true);
  };

  /** Online: leave this race (shows as "Left" for the others) and go back to the lobby. */
  const withdraw = () => {
    connRef.current?.send({ t: 'withdraw' });
    clearSession();
    setMenuOpen(false);
    setPhase('lobby');
  };

  const isHost = myIdRef.current !== null && myIdRef.current === lobby.hostId;
  const inRace = phase === 'countdown' || phase === 'racing';

  return (
    <div className="app">
      <Scene
        course={course}
        raceRef={raceRef}
        inputRef={inputRef}
        session={session}
        rig={rig}
        horse={horse}
        rider={rider}
        riderHolder={riderHolder}
        hud={hud}
        running={phase === 'racing' && !(menuOpen && !session)}
        quality={quality}
        onFinish={onFinish}
      />
      {inRace && <Hud refs={hud} />}
      {phase === 'racing' && !menuOpen && <Controls input={inputRef.current} raceRef={raceRef} online={!!session} />}
      {(phase === 'countdown' || (phase === 'racing' && count === 0)) && <Countdown count={count} />}
      {inRace && !menuOpen && <RaceMenuButton onOpen={openRaceMenu} />}
      {inRace && menuOpen && (
        <RaceMenu
          online={!!session}
          // The server refuses a cancel during the 3-2-1, so the button appears at GO.
          isHost={isHost && phase === 'racing'}
          onResume={() => setMenuOpen(false)}
          onRestart={replaySolo}
          onQuit={session ? withdraw : () => setPhase('menu')}
          onCancelAll={() => connRef.current?.send({ t: 'cancel' })}
          vote={lobby.vote}
          onVoteHost={() => connRef.current?.send({ t: 'vote-host' })}
        />
      )}

      {phase === 'menu' && (
        <Menu
          name={name}
          onName={setName}
          onHost={() => playOnline(null)}
          joinCode={joinCode}
          onJoinCode={setJoinCode}
          onJoin={() => playOnline(joinCode)}
          onSolo={() => setPhase('soloSetup')}
          quality={quality}
          onQuality={changeQuality}
          sound={sound}
          onSound={changeSound}
          connecting={connecting}
          error={error}
        />
      )}
      {phase === 'soloSetup' && (
        <SoloSetup
          settings={soloSettings}
          onSettings={setSoloSettings}
          horse={horse}
          onHorse={changeHorse}
          rider={rider}
          onRider={changeRider}
          seedText={soloSeedText}
          onSeedText={setSoloSeedText}
          onStart={startSolo}
          onBack={() => setPhase('menu')}
        />
      )}
      {phase === 'lobby' && (
        <Lobby
          code={lobby.code}
          players={lobby.players}
          hostId={lobby.hostId}
          myId={myIdRef.current}
          phase={lobby.phase}
          settings={lobby.settings}
          onSettings={changeSettings}
          horse={horse}
          onHorse={changeHorse}
          rider={rider}
          onRider={changeRider}
          notice={notice}
          onPlay={() => connRef.current?.send({ t: 'start' })}
          vote={lobby.vote}
          onVoteHost={() => connRef.current?.send({ t: 'vote-host' })}
          onLeave={leaveLobby}
        />
      )}
      {phase === 'finished' && session && <Results rows={results} myId={myIdRef.current} seed={course.seed} onLobby={backToLobby} />}
      {phase === 'finished' && !session && solo && (
        <SoloResult
          time={solo.time}
          penalty={solo.penalty}
          seed={course.seed}
          onAgain={replaySolo}
          onNewCourse={newSoloCourse}
          onMenu={() => setPhase('menu')}
        />
      )}
    </div>
  );
}
