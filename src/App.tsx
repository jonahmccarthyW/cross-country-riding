import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { dailyCourse, dayOf, total, type DailyBoard, type DailyRace } from '../shared/daily';
import type { HostVote, PlayerInfo, ResultRow, RoomGame, ServerMsg, ServerPhase } from '../shared/protocol';
import { clampHorse, type HorseChoice } from '../shared/horses';
import { clampKit, type Kit, weaponIn } from '../shared/kit';
import { clampRider, lookOf, RIDER_COLOURS, type RiderId } from '../shared/riders';
import { DEFAULT_SETTINGS, type CourseSettings } from '../shared/settings';
import type { Racer } from './game/content/animals';
import { Scene } from './game/Scene';
import { createHorseRig } from './game/Horse';
import type { RiderHolder } from './game/Rider';
import { qualitySetting, type Quality } from './game/quality';
import { setSound, soundSetting, type SoundSetting } from './game/sound/player';
import { connect, type Connection } from './net/connection';
import { isRoomCode } from '../shared/roomCode';
import { codeFromUrl } from './net/roomCode';
import { dailyBest, dailyBoard, keepBest } from './net/daily';
import { addRider, addSnapshot, aimAt, clock, createSession, lineUp, stand, type OnlineSession } from './net/session';
import { BARRIER, stageAt, type StageAt } from '../shared/coop';
import { CoopHud, MissionEnd, StageBreak, type Break, type Ending } from './coop/CoopUi';
import { stageCourse } from './coop/course';
import { createCoopView, hearCoop, tellOf } from './coop/view';
import { DEFAULT_SEED, generateCourse, type Course } from './sim/course';
import { createInput, createRace, GAITS, joinDouble, kicked, leaveDouble, loseHorse, sendBlow, takeHorse } from './sim/race';
import { aimAtAnimal, use } from './game/Weapon';
import { storedJson } from './stored';
import { createDuel, hear, type Duel } from './joust/duel';
import { Joust, JoustDuel } from './joust/Joust';
import { Controls } from './ui/Controls';
import { createHudRefs, Hud } from './ui/Hud';
import { Countdown, DailySetup, Lobby, Menu, RaceMenu, RaceMenuButton, Results, SoloResult, SoloSetup } from './ui/Screens';

type Phase = 'menu' | 'joust' | 'duel' | 'soloSetup' | 'daily' | 'lobby' | 'countdown' | 'racing' | 'finished' | 'coopBreak' | 'coopEnd';

const savedHorse = storedJson<HorseChoice>('steeplechase.horse', clampHorse);
const savedRider = storedJson<RiderId>('steeplechase.rider', clampRider);
const savedName = storedJson<string>('steeplechase.name', (raw) => (typeof raw === 'string' ? raw.slice(0, 16) : ''));
const savedKit = storedJson<Kit>('steeplechase.kit', clampKit);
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

/** A solo ride: which course, and (for a daily course) the race it belongs to. */
interface SoloRide {
  seed: number;
  settings: CourseSettings;
  daily: { day: string; race: DailyRace } | null;
}

interface LobbyState {
  game: RoomGame;
  code: string;
  players: PlayerInfo[];
  hostId: number | null;
  phase: ServerPhase;
  settings: CourseSettings;
  /** Ride Together: where it starts. */
  from: StageAt;
  vote: HostVote | null;
}

export function App() {
  const [course, setCourse] = useState<Course>(() => generateCourse(DEFAULT_SEED));
  const raceRef = useRef(createRace(course));
  const inputRef = useRef(createInput());
  const rig = useMemo(createHorseRig, []);
  const hud = useMemo(createHudRefs, []);
  const [horse, setHorse] = useState<HorseChoice>(savedHorse.load);
  // Read by beginRace, which runs inside the WebSocket handler.
  const horseRef = useRef(horse);
  horseRef.current = horse;
  const [rider, setRider] = useState<RiderId>(savedRider.load);
  const riderRef = useRef(rider);
  riderRef.current = rider;
  const [kit, setKit] = useState<Kit>(savedKit.load);
  const kitRef = useRef(kit);
  kitRef.current = kit;
  /** The horse you're on in this race, if you've taken another player's or they've taken yours. */
  const [swapped, setSwapped] = useState<HorseChoice | null>(null);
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
  const [name, setNameState] = useState(savedName.load);
  const setName = (n: string) => {
    setNameState(n);
    savedName.save(n);
  };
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
  const [lobby, setLobby] = useState<LobbyState>({ game: 'race', code: '', players: [], hostId: null, phase: 'lobby', settings: DEFAULT_SETTINGS, from: { mission: 0, stage: 0 }, vote: null });
  /** A joust against another player. */
  const duelRef = useRef<Duel | null>(null);
  const [duel, setDuel] = useState<Duel | null>(null);
  // Ride Together: between stages, and at the end
  const [coopBreak, setCoopBreak] = useState<Break | null>(null);
  const [ending, setEnding] = useState<Ending | null>(null);
  /** On a mission (true between stages too, when there's no session's race on). */
  const coopRef = useRef(false);
  const [results, setResults] = useState<ResultRow[]>([]);

  // Solo
  const [solo, setSolo] = useState<{ time: number; penalty: number } | null>(null);
  const [soloSettings, setSoloSettings] = useState<CourseSettings>(DEFAULT_SETTINGS);
  /** Course number typed in the solo setup; blank = a new random course each Start. */
  const [soloSeedText, setSoloSeedText] = useState('');
  const [ride, setRide] = useState<SoloRide | null>(null);

  // Daily course
  const [day, setDay] = useState(() => dayOf(Date.now()));
  const [dailyRace, setDailyRace] = useState<DailyRace>('short');
  /** Its leaderboard: undefined while loading, null if it can't be reached. */
  const [board, setBoard] = useState<DailyBoard | null | undefined>(undefined);
  const boardRequest = useRef(0);
  const loadBoard = async (of: string, race: DailyRace) => {
    const request = ++boardRequest.current;
    setBoard(undefined);
    const answer = await dailyBoard(of, race);
    if (request === boardRequest.current) setBoard(answer); // not overtaken by a newer one
  };
  const openDaily = (race = dailyRace) => {
    const today = dayOf(Date.now());
    setDay(today);
    setDailyRace(race);
    void loadBoard(today, race);
    setPhase('daily');
  };

  const beginRace = (c: Course, start?: { x: number; z: number }) => {
    setCourse(c);
    raceRef.current = createRace(c, start); // every breed rides the same: the choice is looks only
    Object.assign(inputRef.current, createInput());
    setSwapped(null);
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

  // During the 3-2-1, the pace buttons (and keys) pick the pace you set off at. Nothing else does anything yet.
  useEffect(() => {
    if (phase !== 'countdown') return;
    let frame = 0;
    const pick = () => {
      const input = inputRef.current;
      const race = raceRef.current;
      if (input.faster) race.pace = Math.min(GAITS.length - 1, race.pace + 1);
      if (input.slower) race.pace = Math.max(0, race.pace - 1);
      input.faster = input.slower = input.jump = input.attack = input.mount = false;
      frame = requestAnimationFrame(pick);
    };
    frame = requestAnimationFrame(pick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'racing' || count !== 0) return;
    const t = setTimeout(() => setCount(-1), 800);
    return () => clearTimeout(t);
  }, [phase, count]);

  /** As the server knows it, in a race with others. */
  const weapon = weaponIn(course.kind, session?.racers.find((r) => r.id === session.myId)?.kit ?? kit);
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  const clearSession = () => {
    coopRef.current = false;
    sessionRef.current = null;
    setSession(null);
    setSwapped(null);
    duelRef.current = null;
    setDuel(null);
  };

  const onMessage = (msg: ServerMsg) => {
    switch (msg.t) {
      case 'welcome':
        myIdRef.current = msg.id;
        setLobby((l) => ({ ...l, code: msg.code, players: [], hostId: null }));
        break;
      case 'lobby':
        // The address bar shows this room's join link, so it can be copied from there too.
        history.replaceState(null, '', `/j/${msg.code}`);
        setLobby({ game: msg.game, code: msg.code, players: msg.players, hostId: msg.hostId, phase: msg.phase, settings: msg.settings, from: msg.from, vote: msg.vote });
        break;
      case 'countdown': {
        const conn = connRef.current;
        if (!conn || myIdRef.current === null) break;
        const at = msg.coop;
        const s = createSession(myIdRef.current, msg.settings.kind, msg.racers, conn.send, at ? createCoopView(at) : null);
        sessionRef.current = s;
        setSession(s);
        setResults(msg.racers.map((r) => ({ id: r.id, name: r.name, time: null, penalty: 0, left: false })));
        const c = at ? stageCourse(msg.seed, stageAt(at)) : generateCourse(msg.seed, msg.settings);
        beginRace(c, lineUp(s, c));
        if (at) raceRef.current.coop = { down: false, held: false, pulling: false, barrier: BARRIER, fell: false };
        break;
      }
      case 'joined': {
        const s = sessionRef.current;
        if (!s?.coop) break;
        const { course } = raceRef.current;
        addRider(s, course.kind, msg.racer);
        stand(s, course, msg.racer.id);
        tellOf(s.coop, msg.racer.name, 'JOINED');
        redraw();
        break;
      }
      case 'joust': {
        const conn = connRef.current;
        if (msg.pass === 1 && conn && myIdRef.current !== null) {
          duelRef.current = createDuel(myIdRef.current, msg.knights, conn.send);
          setDuel(duelRef.current);
          setNotice('');
          setPhase('duel');
          break;
        }
        if (duelRef.current) hear(duelRef.current, msg);
        break;
      }
      case 'ride':
      case 'blows':
      case 'joust-over':
        if (duelRef.current) hear(duelRef.current, msg);
        break;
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
      case 'attack': {
        const s = sessionRef.current;
        const by = s?.opponents.get(msg.by);
        if (!s || !by?.weapon) break;
        const at = by.snaps[by.snaps.length - 1];
        const race = raceRef.current;
        const animal = race.animals.find((a) => a.id === msg.animal) ?? null;
        use(by, by.weapon, msg.x, at?.y ?? 0, msg.z, at?.h ?? 0, msg.target !== null ? aimAt(s, msg.target) : animal ? aimAtAnimal(race.course, animal) : null);
        if (animal && !s.coop) sendBlow(race, by.weapon, msg.x, msg.z, animal);
        if (msg.target === s.myId) {
          sendBlow(race, by.weapon, msg.x, msg.z, null);
          s.kickedBy = by.name;
        } else {
          const target = msg.target === null ? undefined : s.opponents.get(msg.target);
          if (target) target.hitAt = clock() + by.strike!.lands;
        }
        break;
      }
      case 'steal': {
        const s = sessionRef.current;
        if (!s) break;
        const race = raceRef.current;
        const [taker, loser] = [msg.id, msg.from].map((id) => s.racers.find((r) => r.id === id));
        if (!taker || !loser) break;
        [taker.horse, loser.horse] = [loser.horse, taker.horse];
        for (const r of [taker, loser]) {
          const o = s.opponents.get(r.id);
          if (o) o.horse = r.horse;
          else setSwapped(r.horse);
        }
        if (msg.id === s.myId) takeHorse(race, msg.taken);
        else if (msg.from === s.myId) {
          loseHorse(race, msg.left);
          race.alert = `${taker.name.toUpperCase()} TOOK YOUR HORSE! GO AND GET THEIRS`;
          race.alertTime = race.time;
        }
        redraw();
        break;
      }
      case 'results':
        if (!sessionRef.current) break;
        // Anyone who left (or was removed) is gone from the course too.
        for (const r of msg.results) if (r.left && sessionRef.current.opponents.delete(r.id) && sessionRef.current.coop) tellOf(sessionRef.current.coop, r.name, 'LEFT');
        setResults(msg.results);
        break;
      case 'coop-break':
        coopRef.current = true;
        setCoopBreak(msg);
        setMenuOpen(false);
        setNotice('');
        setPhase('coopBreak');
        break;
      case 'coop-end':
        setEnding(msg);
        setMenuOpen(false);
        setPhase('coopEnd');
        break;
      case 'coop':
      case 'coop-hit':
      case 'coop-drop':
      case 'coop-hurt':
      case 'coop-saved': {
        const s = sessionRef.current;
        if (!s?.coop) break;
        if (msg.t === 'coop-hit' && msg.how === 'kick') {
          const by = s.opponents.get(msg.by);
          if (by) by.kickAt = clock();
          else raceRef.current.lastKickTime = raceRef.current.time;
        }
        hearCoop(s.coop, msg, s.myId, raceRef.current, (id) => s.racers.find((r) => r.id === id)?.name ?? '');
        break;
      }
      case 'cancelled':
        if (!sessionRef.current && !coopRef.current) break; // wasn't in that race
        clearSession();
        setMenuOpen(false);
        setNotice('The host cancelled the race.');
        setPhase('lobby');
        break;
      case 'notice':
        setNotice(msg.message);
        break;
      case 'error':
        // Turned away (lobby full, server busy, removed by the host): back to the menu with the reason.
        connRef.current?.close();
        connRef.current = null;
        myIdRef.current = null;
        clearSession();
        setMenuOpen(false);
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

  /** Online: make a new room (code === null) for this game and host it, or join the room with this code. */
  const playOnline = async (code: string | null, game: RoomGame = 'race') => {
    setError('');
    if (code !== null && !isRoomCode(code)) {
      setError('A room code is 4 digits.');
      return;
    }
    setConnecting(true);
    try {
      const conn = await connect(onMessage, onDisconnect);
      connRef.current = conn;
      if (code === null) conn.send({ t: 'create', game, name, horse: horseRef.current, rider: riderRef.current, kit: kitRef.current });
      else conn.send({ t: 'join', code, name, horse: horseRef.current, rider: riderRef.current, kit: kitRef.current });
      setPhase('lobby');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect.');
      setPhase('menu');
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

  const playSolo = (next: SoloRide) => {
    clearSession();
    setSolo(null);
    setRide(next);
    beginRace(generateCourse(next.seed, next.settings));
  };
  const startSolo = () => playSolo({ seed: parseSeed(soloSeedText) ?? randomSeed(), settings: soloSettings, daily: null });
  const startDaily = () => playSolo({ ...dailyCourse(day, dailyRace), daily: { day, race: dailyRace } });
  const replaySolo = () => ride && playSolo(ride);
  const newSoloCourse = () => {
    setSoloSeedText('');
    playSolo({ seed: randomSeed(), settings: soloSettings, daily: null });
  };

  const onFinish = (time: number, penalty: number) => {
    const conn = connRef.current;
    if (sessionRef.current && conn) {
      conn.send({ t: 'finish', time, penalty });
      const myId = myIdRef.current;
      setResults((rows) => rows.map((r) => (r.id === myId ? { ...r, time, penalty } : r)));
    } else {
      setSolo({ time, penalty });
      if (ride?.daily) {
        keepBest({ ...ride.daily, name, time, penalty });
        void loadBoard(ride.daily.day, ride.daily.race);
      }
    }
    setPhase('finished');
  };

  const changeHorse = (h: HorseChoice) => {
    setHorse(h);
    savedHorse.save(h);
    sendHorse(h);
  };
  const sendHorse = useMemo(() => throttled<HorseChoice>(HORSE_SEND_MS, (horse) => connRef.current?.send({ t: 'horse', horse })), []);

  const changeRider = (r: RiderId) => {
    setRider(r);
    savedRider.save(r);
    sendRider(r);
  };
  const sendRider = useMemo(() => throttled<RiderId>(HORSE_SEND_MS, (rider) => connRef.current?.send({ t: 'rider', rider })), []);

  const changeKit = (k: Kit) => {
    setKit(k);
    savedKit.save(k);
    sendKit(k);
  };
  const sendKit = useMemo(() => throttled<Kit>(HORSE_SEND_MS, (kit) => connRef.current?.send({ t: 'kit', kit })), []);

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

  const removePlayer = (id: number) => connRef.current?.send({ t: 'remove', id });
  const isHost = myIdRef.current !== null && myIdRef.current === lobby.hostId;
  const best = phase === 'daily' ? dailyBest(day, dailyRace) : null;
  const inRace = phase === 'countdown' || phase === 'racing';
  const exitRace = session ? withdraw : () => setPhase('menu');
  useEffect(() => {
    if (!inRace) return;
    const key = (e: KeyboardEvent) => e.code === 'Escape' && !e.repeat && (menuOpen ? setMenuOpen(false) : openRaceMenu());
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [inRace, menuOpen]);
  // Worked out as a race starts, not while a name is being typed.
  const riding = inRace || phase === 'finished';
  // Making the course takes a phone a while, so the menu comes up first.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 50);
    return () => clearTimeout(timer);
  }, []);

  const lastRacers = useRef<Racer[]>([]);
  const racers = useMemo(() => {
    if (riding) lastRacers.current = (session?.racers ?? [{ name, rider }]).map((r) => ({ name: r.name, colour: RIDER_COLOURS[lookOf(r.rider).silks] }));
    return lastRacers.current; // kept afterwards, so the crowd isn't made again as you leave
  }, [riding, session]);

  if (phase === 'joust') return <Joust horse={horse} onHorse={changeHorse} rider={rider} onRider={changeRider} kit={kit} onKit={changeKit} quality={quality} onFriend={() => playOnline(null, 'joust')} connecting={connecting} onQuit={() => setPhase('menu')} />;
  if (phase === 'duel' && duel) return <JoustDuel key={duel.startedAt} duel={duel} horse={horse} rider={rider} armour={kit.armour} quality={quality} onLobby={backToLobby} onLeave={withdraw} />;

  return (
    <div className="app">
      {shown && <Scene
        course={course}
        raceRef={raceRef}
        inputRef={inputRef}
        session={session}
        rig={rig}
        horse={swapped ?? horse}
        rider={lookOf(rider)}
        kit={kit}
        weapon={weapon}
        racers={racers}
        riderHolder={riderHolder}
        hud={hud}
        running={phase === 'racing' && !(menuOpen && !session)}
        still={phase === 'soloSetup' || phase === 'daily' || phase === 'lobby'}
        quality={quality}
        onFinish={onFinish}
      />}
      {inRace && <Hud refs={hud} coop={!!session?.coop} />}
      {inRace && !menuOpen && <Controls input={inputRef.current} raceRef={raceRef} weapon={weapon} coop={!!session?.coop} />}
      {inRace && session?.coop && <CoopHud key={course.seed} view={session.coop} session={session} raceRef={raceRef} />}
      {phase === 'coopBreak' && coopBreak && <StageBreak at={coopBreak} kit={kit} onKit={changeKit} onLeave={withdraw} />}
      {phase === 'coopEnd' && ending && <MissionEnd end={ending} onLobby={backToLobby} />}
      {(phase === 'countdown' || (phase === 'racing' && count === 0)) && <Countdown count={count} />}
      {inRace && !menuOpen && <RaceMenuButton onOpen={openRaceMenu} />}
      {inRace && menuOpen && (
        <RaceMenu
          online={!!session}
          // The server refuses a cancel during the 3-2-1, so the button appears at GO.
          isHost={isHost && phase === 'racing'}
          onResume={() => setMenuOpen(false)}
          onRestart={replaySolo}
          onQuit={exitRace}
          onCancelAll={() => connRef.current?.send({ t: 'cancel' })}
          players={lobby.players}
          hostId={lobby.hostId}
          myId={myIdRef.current}
          onRemove={removePlayer}
          vote={lobby.vote}
          onVoteHost={() => connRef.current?.send({ t: 'vote-host' })}
        />
      )}

      {phase === 'menu' && (
        <Menu
          name={name}
          onName={setName}
          onHost={() => playOnline(null)}
          onCoop={() => playOnline(null, 'coop')}
          joinCode={joinCode}
          onJoinCode={setJoinCode}
          onJoin={() => playOnline(joinCode)}
          onSolo={() => setPhase('soloSetup')}
          onDaily={() => openDaily()}
          onJoust={() => setPhase('joust')}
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
          kit={kit}
          onKit={changeKit}
          seedText={soloSeedText}
          onSeedText={setSoloSeedText}
          onStart={startSolo}
          onBack={() => setPhase('menu')}
        />
      )}
      {phase === 'daily' && (
        <DailySetup horse={horse} onHorse={changeHorse} rider={rider} onRider={changeRider} kit={kit} onKit={changeKit} race={dailyRace} onRace={openDaily} settings={dailyCourse(day, dailyRace).settings} board={board} best={best && total(best)} name={name} onName={setName} onStart={startDaily} onBack={() => setPhase('menu')} />
      )}
      {phase === 'lobby' && (
        <Lobby
          game={lobby.game}
          code={lobby.code}
          onCode={(code) => {
            setNotice('');
            connRef.current?.send({ t: 'code', code });
          }}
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
          kit={kit}
          onKit={changeKit}
          notice={notice}
          onPlay={() => connRef.current?.send({ t: 'start' })}
          from={lobby.from}
          onFrom={(from) => connRef.current?.send({ t: 'mission', ...from })}
          onJumpIn={() => connRef.current?.send({ t: 'jump-in' })}
          vote={lobby.vote}
          onVoteHost={() => connRef.current?.send({ t: 'vote-host' })}
          onRemove={removePlayer}
          onLeave={leaveLobby}
        />
      )}
      {phase === 'finished' && session && <Results rows={results} myId={myIdRef.current} seed={course.seed} onLobby={backToLobby} />}
      {phase === 'finished' && !session && solo && (
        <SoloResult
          time={solo.time}
          penalty={solo.penalty}
          seed={course.seed}
          daily={ride?.daily ? { board } : null}
          onAgain={replaySolo}
          onNewCourse={newSoloCourse}
          onMenu={() => setPhase('menu')}
        />
      )}
    </div>
  );
}
