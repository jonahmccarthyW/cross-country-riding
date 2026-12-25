// Cross Country Riding server: serves the built game from dist/ and runs race rooms over a
// WebSocket at /ws.
//
//   npm start
//
// Each race is a room with a 4-digit code. Whoever makes a room hosts it and plays in it; the
// others join with the code, its /j/CODE link or the QR code in the lobby, and can vote to pass the
// host role on. It runs online (see README), or on this computer for trying things out.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants as zlib } from 'node:zlib';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMsg, HostVote, PlayerInfo, ResultRow, RoomGame, ServerMsg, ServerPhase, Spot } from '../shared/protocol.ts';
import { COOP_LENGTH, isStage, stageAt, type StageAt } from '../shared/coop.ts';
import { DAILY_RACES, dayOf, type DailyRace, type DailyRide } from '../shared/daily.ts';
import { MANCALA_WS_PATH, type MancalaServerMsg } from '../shared/mancala.ts';
import { clampHorse, type HorseChoice } from '../shared/horses.ts';
import { clampKit, type Kit, WEAPONS, weaponIn } from '../shared/kit.ts';
import { clampRider, type RiderId } from '../shared/riders.ts';
import { CODE_LENGTH, isRoomCode } from '../shared/roomCode.ts';
import { clampSettings, DEFAULT_SETTINGS, type CourseSettings } from '../shared/settings.ts';
import { STAGE_MAX } from './coop/fight.ts';
import { startCoop, type Coop } from './coop/mission.ts';
import { DailyBoards } from './daily.ts';
import { readRiding, startJoust, type Joust } from './joust.ts';
import { createMancala, type Link } from './mancala.ts';

const PORT = Number(process.env.PORT ?? 8080);
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const DAILY_FILE = join(process.env.DATA_DIR ?? fileURLToPath(new URL('./data', import.meta.url)), 'daily.json');
const NAME_MAX = 16; // characters as people see them (an emoji counts as one)
const NAME_MAX_CODE_POINTS = 48; // and never longer than this underneath
const RACE_TIMEOUT_MS = 6 * 60 * 1000;
const COUNTDOWN_MS = 3000; // the clients' 3-2-1 before GO

// Limits, so nobody on the internet can flood or fill the server.
const MAX_PLAYERS: Record<RoomGame, number> = { race: 16, joust: 2, coop: 8 }; // in one room
const GAMES: readonly unknown[] = Object.keys(MAX_PLAYERS);
/** What each is called in messages. */
const CALLED: Record<RoomGame, string> = { race: 'race', joust: 'joust', coop: 'ride' };
const MAX_ROOMS = 100; // open at once, of each game
const MAX_ROOMS_PER_NET = 3; // rooms made from one network that are still open
const MAX_CONNECTIONS = 200; // open WebSockets, joined or not
const MAX_CONNECTIONS_PER_IP = 20; // a whole house or school can share one address...
const MAX_UNJOINED_PER_IP = 3; // ...but only a few of its connections may be waiting to join
const MAX_PLAYERS_PER_NET = 8; // one network can't fill a room
const CONNECT_RATE_PER_MIN = 20; // new connections a network may open a minute on average...
const CONNECT_BURST = 20; // ...with bursts up to this many
// Wrong room codes: each network may try a few a minute; all together, a few a second. Past that,
// joins are refused for a moment, so codes can't be found by trying them all.
const BAD_CODE_RATE_PER_MIN = 10;
const BAD_CODE_BURST = 10;
const JOIN_RATE = 10; // join attempts a second, everyone together...
const JOIN_BURST = 40; // ...with bursts up to this many
const DAILY_RATE_PER_MIN = 20; // daily leaderboard requests from one network, on average...
const DAILY_BURST = 30; // ...with bursts up to this many
const DAILY_RATE = 20; // and a second, everyone together...
const DAILY_ALL_BURST = 80; // ...with bursts up to this many
const MAX_MESSAGE_BYTES = 4096; // real messages are a few hundred bytes
const JOIN_TIMEOUT_MS = 10_000; // a connection must join within this
const HEARTBEAT_MS = 30_000; // connections that don't answer a ping within this are dropped
const MSG_RATE = 60; // messages per second a connection may send on average...
const MSG_BURST = 120; // ...with bursts up to this many; more closes the connection
const LOBBY_RATE = 3; // vote, start, cancel and remove: per second on average...
const LOBBY_BURST = 10; // ...with bursts up to this many; more are ignored
const HORSE_RATE = 4; // horse changes (the game sends at most 3 a second)
const HORSE_BURST = 10;
const SETTINGS_RATE = 20; // the host's course sliders (the game sends at most 10 a second)
const SETTINGS_BURST = 40;
const LOBBY_SEND_GAP_MS = 250; // lobby updates go out at most this often, however much changes
const START_COOLDOWN_MS = 5000; // between one race starting or being cancelled and the next start
const STATE_MIN_GAP_MS = 1000 / 30; // position updates relayed at most 30 times a second (the game sends 15)
const MAX_BUFFERED_BYTES = 1 << 20; // a client this far behind on reading is cut off
const KICK_COOLDOWN_MS = 1000; // between one racer's kicks (the game allows one every 1.2 s)
const KICK_LAG_MS = 200; // attacks may arrive this much closer together than they were made
const KICK_MAX_DIST = 8; // m between last reported positions: kick reach is 3.2, plus lag both ways
const ATTACK_LAG_DIST = 6; // m past a weapon's reach, for lag both ways
const MOUNT_MAX_DIST = 7; // m: getting on reaches 2.6, plus lag both ways
const MOUNT_COOLDOWN_MS = 400;
const MOUNT_GRACE_MS = 2000;
const SWAP_GRACE_MS = 1000;
/** Player modes in state messages (see Snapshot.m). */
const MODE_RIDE = 0;
const MODE_FOOT = 1;
const MODE_DOUBLE = 2;
const MODE_THROWN = 3;

// Sanity bounds for what a client reports. Racing is client-authoritative, so these only stop
// impossible values, not a carefully faked time.
const MAX_RACE_SECONDS = RACE_TIMEOUT_MS / 1000;
const MAX_PENALTY = 10_000;
const MAX_COORD = 100_000;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
};

// ---------- Who's connecting ----------

const ON_RENDER = !!process.env.RENDER_EXTERNAL_URL;
/** Online, behind Cloudflare, not on this computer. */
const HOSTED = ON_RENDER || process.env.NODE_ENV === 'production';

/**
 * One key per network, for the per-address limits and votes. IPv4 as is; IPv6 cut to its /56,
 * because one home is commonly given a whole /56 (256 /64s) and could otherwise use endless addresses.
 */
function networkKey(ip: string): string {
  const addr = ip.trim().toLowerCase().replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/, '');
  if (!addr.includes(':')) return addr;
  const [head, tail] = addr.split('%')[0].split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  const num = (g: string | undefined) => parseInt(g ?? '0', 16) || 0;
  const hex = (n: number) => n.toString(16);
  return `${hex(num(groups[0]))}:${hex(num(groups[1]))}:${hex(num(groups[2]))}:${hex(num(groups[3]) & 0xff00)}::/56`;
}

let warnedNoCfHeader = false;
let nextConnection = 1;

/**
 * The player's network. Online every connection comes from a proxy that only Cloudflare can reach, so
 * it's read from Cf-Connecting-Ip, which Cloudflare sets and players can't fake.
 */
function clientKey(req: IncomingMessage): string {
  if (!HOSTED) return networkKey(req.socket.remoteAddress ?? '');
  const cf = req.headers['cf-connecting-ip'];
  if (typeof cf === 'string' && cf.trim()) return networkKey(cf);
  // Rather than lump everyone together (one vote, 8 riders), each connection counts as its own
  // network; the total limits still apply.
  if (!warnedNoCfHeader) {
    warnedNoCfHeader = true;
    console.warn('No Cf-Connecting-Ip header: players can\'t be told apart by network, so only the total limits apply.');
  }
  return `connection-${nextConnection++}`;
}

/** Only pages from this game may open the game connection. Clients that aren't browsers send no Origin; the other limits deal with them. */
function originAllowed(req: IncomingMessage): boolean {
  const { origin, host } = req.headers;
  if (!origin) return true;
  // Another site's name can be pointed at this computer: only its own names will do.
  if (!HOSTED && !/^(([\w-]+\.)?localhost|127\.0\.0\.1)(:\d+)?$/i.test(host ?? '')) return false;
  try {
    return new URL(origin).host === host?.toLowerCase();
  } catch {
    return false;
  }
}

// ---------- Static files ----------

/** Compressed copies of the game's files, made once each (dist/ doesn't change while running). */
const COMPRESSIBLE = new Set(['.html', '.js', '.css', '.glb']);
interface CachedFile {
  mtime: number;
  raw: Buffer;
  br?: Buffer;
}
const fileCache = new Map<string, CachedFile>();

function loadFile(file: string): CachedFile {
  const mtime = statSync(file).mtimeMs;
  let f = fileCache.get(file);
  if (!f || f.mtime !== mtime) {
    f = { mtime, raw: readFileSync(file) };
    fileCache.set(file, f);
  }
  return f;
}

function compressed(f: CachedFile): Buffer {
  return (f.br ??= brotliCompressSync(f.raw, { params: { [zlib.BROTLI_PARAM_QUALITY]: 9, [zlib.BROTLI_PARAM_SIZE_HINT]: f.raw.length } }));
}

/** Compress every file once at start, so the first player doesn't wait for it. */
function warmCache(dir = DIST): void {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) warmCache(file);
    else if (COMPRESSIBLE.has(extname(file))) compressed(loadFile(file));
  }
}

/** Hashed build files never change under the same name; the page itself must always be fresh. */
function cacheControl(urlPath: string, file: string): string {
  if (urlPath.startsWith('/assets/')) return 'public, max-age=31536000, immutable';
  if (file.endsWith('.html')) return 'no-cache';
  return 'public, max-age=86400';
}

const SECURITY_HEADERS = {
  // No other site may show the game in a frame (and trick players into pressing its buttons).
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  // A room's join link (/j/CODE) stays on this site.
  'Referrer-Policy': 'same-origin',
};

// ---------- Daily leaderboard ----------

const daily = new DailyBoards(DAILY_FILE);

const isDailyRace = (v: unknown): v is DailyRace => (DAILY_RACES as readonly unknown[]).includes(v);

/** GET ?race=...&id=...: today's board for that race. POST a DailyRide: put it on its board and answer with that. */
function serveDaily(req: IncomingMessage, res: ServerResponse, headers: Record<string, string>): void {
  const answer = (status: number, body: unknown) => {
    if (res.headersSent) return;
    res.writeHead(status, { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
  };
  const net = clientKey(req);
  if (!originAllowed(req)) return answer(403, {});
  if (!dailyRequests.left(net) || !withinDailyRate()) return answer(429, {});
  dailyRequests.spend(net);
  if (req.method !== 'POST') {
    const query = new URLSearchParams((req.url ?? '').split('?')[1]);
    const race = query.get('race');
    if (!isDailyRace(race)) return answer(400, {});
    return answer(200, daily.board(dayOf(Date.now()), race, query.get('id') ?? ''));
  }
  let text = '';
  req.setEncoding('utf8');
  req.on('error', () => res.destroy());
  req.on('data', (part: string) => {
    text += part;
    if (text.length <= MAX_MESSAGE_BYTES) return;
    answer(413, {});
    req.destroy();
  });
  req.on('end', () => {
    let ride: Partial<Record<keyof DailyRide, unknown>> | null = null;
    try {
      ride = JSON.parse(text);
    } catch {
      // answered below
    }
    const { day, race, id, time, penalty } = ride ?? {};
    if (typeof day !== 'string' || !isDailyRace(race) || typeof id !== 'string' || !/^[\w-]{16,64}$/.test(id) || !inRange(time, 0, MAX_RACE_SECONDS) || !inRange(penalty, 0, MAX_PENALTY)) return answer(400, {});
    if (!daily.add({ day, race, id, name: cleanName(ride?.name, daily.names(day, race, id)), time, penalty }, net)) return answer(422, {});
    answer(200, daily.board(day, race, id));
  });
}

const http = createServer((req, res) => {
  const path = (req.url ?? '').split('?')[0];
  if (path === '/api/daily' && (req.method === 'GET' || req.method === 'POST')) return serveDaily(req, res, SECURITY_HEADERS);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  let urlPath: string;
  try {
    urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  } catch {
    res.writeHead(400).end(); // malformed %-escape
    return;
  }
  let file = normalize(join(DIST, urlPath));
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.writeHead(403).end();
    return;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(DIST, 'index.html');
  if (!existsSync(file)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Game not built. Run "npm run build" first.');
    return;
  }
  let f: CachedFile;
  try {
    f = loadFile(file);
  } catch {
    res.writeHead(500).end();
    return;
  }
  // Compressed if the browser takes it: the game script is about a quarter the size.
  const ext = extname(file);
  const br = COMPRESSIBLE.has(ext) && /\bbr\b/.test(String(req.headers['accept-encoding']));
  const body = br ? compressed(f) : f.raw;
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': cacheControl(urlPath, file),
    ...(COMPRESSIBLE.has(ext) ? { Vary: 'Accept-Encoding' } : {}),
    ...(br ? { 'Content-Encoding': 'br' } : {}),
  });
  res.end(req.method === 'HEAD' ? undefined : body);
});

// A second copy on the same port, for example: say so and stop, instead of failing silently.
http.on('error', (err) => {
  console.error(`The server could not start: ${err.message}`);
  process.exit(1);
});

// ---------- Rooms ----------

interface Player {
  id: number;
  name: string;
  horse: HorseChoice;
  rider: RiderId;
  kit: Kit;
  ws: WebSocket;
  /** Network key (see clientKey): players on one network have one vote between them. */
  net: string;
  room: Room;
}

interface Racer {
  id: number;
  name: string;
  horse: HorseChoice;
  rider: RiderId;
  kit: Kit;
  /** Last reported mode (MODE_RIDE...), and whose horse they're riding double on (null = none). */
  mode: number;
  carrier: number | null;
  lastMountAt: number;
  /** Where their horse is, ridden or waiting (null until they've said), and when it last changed hands. */
  horseAt: Spot | null;
  /** Nobody's on it, and it can be taken. */
  horseWaits: boolean;
  swappedAt: number;
  time: number | null;
  penalty: number;
  left: boolean;
  /** Last reported position (NaN until the first), for checking kicks. */
  x: number;
  z: number;
  lastKickAt: number;
  lastAttackAt: number;
}

/** One room: its players (join order), course settings and the race, if one is on. */
interface Room {
  code: string;
  game: RoomGame;
  /** The bout, if this is a joust and one is on. */
  joust: Joust | null;
  /** The mission, if one is on, and who's on it: the rest are in the lobby. */
  coop: Coop | null;
  onMission: Set<number>;
  /** The course they're riding, to send to a friend who jumps in. */
  stageStart: Extract<ServerMsg, { t: 'countdown' }> | null;
  /** Which mission the host picked, and the stage to start at. */
  from: StageAt;
  /** Network of whoever made it, for MAX_ROOMS_PER_NET. */
  net: string;
  players: Player[];
  phase: ServerPhase;
  racers: Racer[];
  settings: CourseSettings;
  raceTimer: ReturnType<typeof setTimeout> | null;
  raceStartedAt: number;
  /** When a race last started or was cancelled, for START_COOLDOWN_MS. */
  lastStartOrCancelAt: number;
  /** Ids of players voting to replace the host, and which host they're voting against. */
  hostVoters: Set<number>;
  votedAgainst: number | null;
  lobbyTimer: ReturnType<typeof setTimeout> | null;
  lastLobbyAt: number;
}

const rooms = new Map<string, Room>();
let nextId = 1;

/**
 * A new room code. There are only 10,000, so one can be guessed: what stops people trying them all is the
 * limit on wrong codes (see findRoom), and the host can put a stranger out.
 */
function newCode(taken: ReadonlyMap<string, unknown>): string {
  for (;;) {
    const code = String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
    if (!taken.has(code)) return code;
  }
}

function createRoom(net: string, game: RoomGame): Room {
  const room: Room = {
    code: newCode(rooms),
    game,
    joust: null,
    coop: null,
    onMission: new Set(),
    stageStart: null,
    from: { mission: 0, stage: 0 },
    net,
    players: [],
    phase: 'lobby',
    racers: [],
    settings: { ...DEFAULT_SETTINGS },
    raceTimer: null,
    raceStartedAt: 0,
    lastStartOrCancelAt: -Infinity,
    hostVoters: new Set(),
    votedAgainst: null,
    lobbyTimer: null,
    lastLobbyAt: -Infinity,
  };
  rooms.set(room.code, room);
  return room;
}

/** The last player left: the room goes, with its timers. */
function dropRoom(room: Room): void {
  if (room.raceTimer) clearTimeout(room.raceTimer);
  if (room.lobbyTimer) clearTimeout(room.lobbyTimer);
  room.joust?.stop();
  room.coop?.stop();
  rooms.delete(room.code);
  console.log(`Room ${room.code} closed (${rooms.size} open)`);
}

/** The host: the first player in the room. The others can vote to pass the role on (see checkHostVote). */
function host(room: Room): Player | null {
  return room.players[0] ?? null;
}

// ---------- Host vote ----------

/** Votes reset whenever the host changes. */
function syncHostVote(room: Room): void {
  const id = host(room)?.id ?? null;
  if (id !== room.votedAgainst) {
    room.hostVoters = new Set();
    room.votedAgainst = id;
  }
}

/**
 * Who may vote, counted by network so one person with many tabs has one vote: every network in
 * the room except the host's own (people sitting with the host can just ask them).
 */
function voteTally(room: Room): { eligible: Set<string>; votes: Set<string> } {
  syncHostVote(room);
  const h = host(room);
  const eligible = new Set(room.players.filter((p) => h && p !== h && p.net !== h.net).map((p) => p.net));
  const votes = new Set(room.players.filter((p) => room.hostVoters.has(p.id) && eligible.has(p.net)).map((p) => p.net));
  return { eligible, votes };
}

/** A majority of the networks that may vote. */
function votesNeeded(eligible: number): number {
  return Math.floor(eligible / 2) + 1;
}

/** With enough votes the host goes to the back of the line and the next player hosts. */
function checkHostVote(room: Room): void {
  const h = host(room);
  const { eligible, votes } = voteTally(room);
  if (!h || eligible.size === 0 || votes.size < votesNeeded(eligible.size)) return;
  // The host and everyone on the host's network go behind the first player from another
  // network, so the role can't just pass to the same person's other tab.
  const same = room.players.filter((p) => p.net === h.net);
  const rest = room.players.filter((p) => p.net !== h.net);
  room.players.splice(0, room.players.length, rest[0], ...same, ...rest.slice(1));
  syncHostVote(room);
  console.log(`Room ${room.code}: ${h.name} was voted out as host; ${host(room)?.name} hosts now`);
}

/** The vote as one player sees it. */
function hostVoteFor(room: Room, p: Player, tally: ReturnType<typeof voteTally>): HostVote {
  return {
    count: tally.votes.size,
    needed: votesNeeded(tally.eligible.size),
    canVote: tally.eligible.has(p.net),
    voted: room.hostVoters.has(p.id),
  };
}

// ---------- Sending ----------

/** Sends, unless the client has stopped reading: then it is cut off instead of queueing forever. */
function sendRaw(ws: WebSocket, data: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
    ws.terminate();
    return;
  }
  ws.send(data);
}

function send(ws: WebSocket, msg: ServerMsg | MancalaServerMsg): void {
  sendRaw(ws, JSON.stringify(msg));
}

function broadcast(room: Room, msg: ServerMsg, except?: number): void {
  const data = JSON.stringify(msg);
  for (const p of room.players) {
    if (p.id !== except) sendRaw(p.ws, data);
  }
}

/**
 * Sends everyone in the room the lobby soon: at once if none went out in the last
 * LOBBY_SEND_GAP_MS, otherwise once that gap is over. Many changes in between become one message.
 */
function broadcastLobby(room: Room): void {
  if (room.lobbyTimer) return;
  const wait = Math.max(0, room.lastLobbyAt + LOBBY_SEND_GAP_MS - performance.now());
  room.lobbyTimer = setTimeout(() => sendLobbyNow(room), wait);
}

const playerInfo = (room: Room): PlayerInfo[] => room.players.map((p) => ({ id: p.id, name: p.name, horse: p.horse, rider: p.rider, kit: p.kit }));

function sendLobbyNow(room: Room): void {
  room.lobbyTimer = null;
  room.lastLobbyAt = performance.now();
  const list = playerInfo(room);
  const hostId = host(room)?.id ?? null;
  const tally = voteTally(room);
  for (const p of room.players) {
    send(p.ws, { t: 'lobby', game: room.game, code: room.code, players: list, hostId, phase: room.phase, settings: room.settings, from: room.from, vote: hostVoteFor(room, p, tally) });
  }
}

function results(room: Room): ResultRow[] {
  return room.racers.map((r) => ({ id: r.id, name: r.name, time: r.time, penalty: r.penalty, left: r.left }));
}

// ---------- Race ----------

/** Everyone here lines up. */
function lineUp(players: Player[]): Racer[] {
  return players.map((p) => ({
    id: p.id,
    name: p.name,
    horse: p.horse,
    rider: p.rider,
    kit: p.kit,
    mode: MODE_RIDE,
    carrier: null,
    lastMountAt: -Infinity,
    horseAt: null,
    horseWaits: false,
    swappedAt: -Infinity,
    time: null,
    penalty: 0,
    left: false,
    x: NaN,
    z: NaN,
    lastKickAt: -Infinity,
    lastAttackAt: -Infinity,
  }));
}

const racerInfo = (room: Room): PlayerInfo[] => room.racers.map((r) => ({ id: r.id, name: r.name, horse: r.horse, rider: r.rider, kit: r.kit }));

function startRace(room: Room): void {
  room.phase = 'racing';
  room.raceStartedAt = room.lastStartOrCancelAt = performance.now();
  room.racers = lineUp(room.players);
  const seed = Math.floor(Math.random() * 2 ** 31);
  broadcast(room, { t: 'countdown', seed, settings: room.settings, racers: racerInfo(room) });
  broadcastLobby(room);
  room.raceTimer = setTimeout(() => endRace(room), RACE_TIMEOUT_MS);
  console.log(`Room ${room.code}: race started (seed ${seed}, ${JSON.stringify(room.settings)}) with ${room.racers.length} riders`);
}

/** Both players against each other; the room is 'racing' until it's settled. */
function beginJoust(room: Room): void {
  room.phase = 'racing';
  room.lastStartOrCancelAt = performance.now();
  room.joust = startJoust(
    playerInfo(room),
    (msg, except) => broadcast(room, msg, except),
    () => {
      room.joust = null;
      room.phase = 'lobby';
      broadcastLobby(room);
    },
  );
  broadcastLobby(room);
  console.log(`Room ${room.code}: joust started`);
}

/** Ride Together: a mission of several stages, each a course of its own. */
function beginCoop(room: Room): void {
  room.phase = 'racing';
  room.lastStartOrCancelAt = room.raceStartedAt = performance.now();
  room.racers = [];
  room.onMission = new Set(room.players.map((p) => p.id));
  const riding = () => room.players.filter((p) => room.onMission.has(p.id));
  room.coop = startCoop({
    say: (msg) => {
      const data = JSON.stringify(msg);
      for (const p of riding()) sendRaw(p.ws, data);
    },
    begin: (at: StageAt) => {
      const { biome, sky } = stageAt(at);
      room.raceStartedAt = performance.now();
      room.racers = lineUp(riding());
      const settings: CourseSettings = { kind: 'xc', length: COOP_LENGTH, obstacles: 1, curves: 0, hills: 1, biome, sky };
      room.stageStart = { t: 'countdown', seed: Math.floor(Math.random() * 2 ** 31), settings, racers: racerInfo(room), coop: at };
      const data = JSON.stringify(room.stageStart);
      for (const p of riding()) sendRaw(p.ws, data);
      return room.racers.map((r) => ({ id: r.id, name: r.name, weapon: r.kit.weapon }));
    },
    tell: (id, msg) => {
      const p = room.players.find((p) => p.id === id);
      if (p) send(p.ws, msg);
    },
    end: () => {
      room.racers = [];
      stopRace(room, null);
    },
  }, room.from);
  broadcastLobby(room);
  console.log(`Room ${room.code}: mission ${room.from.mission + 1} started from stage ${room.from.stage + 1} with ${room.players.length} riders`);
}

/** This player joins the mission from the lobby: into the stage that's being ridden, or the next one. */
function jumpIn(room: Room, p: Player): void {
  if (!room.coop || room.onMission.has(p.id)) return;
  room.onMission.add(p.id);
  if (!room.coop.join({ id: p.id, name: p.name, weapon: p.kit.weapon }) || !room.stageStart) return;
  room.racers = [...room.racers.filter((r) => r.id !== p.id && !r.left), ...lineUp([p])];
  const racers = racerInfo(room);
  send(p.ws, { ...room.stageStart, racers });
  broadcast(room, { t: 'joined', racer: racers[racers.length - 1] }, p.id);
}

/** This player is out of the mission; it ends when nobody's left on it. */
function leaveCoop(room: Room, id: number): void {
  if (!room.coop || !room.onMission.delete(id)) return;
  room.coop.leave(id);
  if (room.onMission.size) return;
  room.racers = [];
  stopRace(room, null);
}

/** Everyone back to the lobby, told why (null: they know). */
function stopRace(room: Room, why: ServerMsg | null): void {
  if (room.raceTimer) clearTimeout(room.raceTimer);
  room.raceTimer = null;
  room.coop?.stop();
  room.coop = null;
  room.phase = 'lobby';
  if (why) broadcast(room, why);
  broadcastLobby(room);
}

const endRace = (room: Room) => stopRace(room, { t: 'results', results: results(room) });

/** This player's racer, while they're still riding. */
function stillRiding(room: Room, id: number): Racer | null {
  return (room.phase === 'racing' && room.racers.find((r) => r.id === id && r.time === null && !r.left)) || null;
}

/** Racer r is off the horse they were riding double on (if any): tell everyone. */
function endDouble(room: Room, r: Racer): void {
  if (r.carrier === null) return;
  r.carrier = null;
  broadcast(room, { t: 'dismount', id: r.id });
}

/** Racer r's horse can't carry anyone now (finished, left, thrown, got off): its passenger is off. */
function dropPassengers(room: Room, r: Racer): void {
  for (const p of room.racers) if (p.carrier === r.id) endDouble(room, p);
}

/** Another racer still in the race, by id. */
const rival = (room: Room, racer: Racer, id: unknown) => room.racers.find((r) => r.id === id && r !== racer && r.time === null && !r.left);

/** Racer r is out of the race (finished or left). */
function outOfRace(room: Room, r: Racer): void {
  endDouble(room, r);
  dropPassengers(room, r);
}

/** Racer r leaves the race without finishing. */
function quitRace(room: Room, r: Racer): void {
  r.left = true;
  outOfRace(room, r);
  broadcast(room, { t: 'results', results: results(room) });
}

function checkRaceOver(room: Room): void {
  if (room.coop) return; // it ends itself
  if (room.phase === 'racing' && room.racers.every((r) => r.time !== null || r.left)) endRace(room);
}

/** A player is gone: out of the room, and out of the race if they were still riding. Does nothing the second time. */
function leaveRoom(p: Player): void {
  const room = p.room;
  const i = room.players.indexOf(p);
  if (i < 0) return;
  room.players.splice(i, 1);
  if (room.players.length === 0) {
    dropRoom(room);
    return;
  }
  room.hostVoters.delete(p.id);
  checkHostVote(room);
  room.joust?.leave(p.id);
  const racer = stillRiding(room, p.id);
  if (racer) quitRace(room, racer);
  leaveCoop(room, p.id);
  console.log(`Room ${room.code}: ${p.name} left (${room.players.length} in room)`);
  broadcastLobby(room);
  checkRaceOver(room);
}

// ---------- Checking what clients send ----------

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });

/** At most `max` characters as people see them (emoji stay whole), and `maxCodePoints` underneath. */
function clip(text: string, max: number, maxCodePoints: number): string {
  let out = '';
  let chars = 0;
  let codePoints = 0;
  for (const { segment } of graphemes.segment(text)) {
    const n = [...segment].length;
    if (chars + 1 > max || codePoints + n > maxCodePoints) break;
    out += segment;
    chars += 1;
    codePoints += n;
  }
  return out.trim();
}

// Letters from other alphabets that look like Latin ones, so "Аlice" (Cyrillic А) can't pose as "Alice".
const LOOKALIKES: Record<string, string> = {
  а: 'a', в: 'b', е: 'e', к: 'k', м: 'm', н: 'h', о: 'o', р: 'p', с: 'c', т: 't', у: 'y', х: 'x',
  і: 'i', ј: 'j', ѕ: 's', ԁ: 'd', ӏ: 'l', ԛ: 'q', ԝ: 'w',
  α: 'a', β: 'b', ε: 'e', ζ: 'z', η: 'n', ι: 'i', κ: 'k', μ: 'u', ν: 'v', ο: 'o', ρ: 'p', τ: 't',
  υ: 'u', χ: 'x', '0': 'o', '1': 'l', '|': 'l',
};

// Letters that show as blank space but aren't counted as spaces (Hangul fillers, braille blank).
const BLANKS = /[\u115f\u1160\u3164\uffa0\u2800]/gu;

/** What a name looks like, for spotting two that look the same. */
function lookalikeKey(name: string): string {
  const plain = name.normalize('NFKD').replace(/\p{M}|\p{Cf}/gu, '').replace(BLANKS, '').toLowerCase();
  return [...plain].map((c) => LOOKALIKES[c] ?? c).join('').replace(/\s+/g, '');
}

/** A tidy name that doesn't look like any of `others` (a number is added if it does). */
function cleanName(raw: unknown, others: string[]): string {
  // No control or invisible formatting characters (they could fake lines in the log). The
  // zero-width joiner (U+200D) stays only between emoji, where it glues e.g. a family emoji together.
  const text =
    typeof raw === 'string'
      ? raw
          .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, '')
          .replace(/(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}]\p{M}*)\u200d|\u200d(?!\p{Extended_Pictographic})/gu, '')
          .replace(/(?!\u200d)\p{Cf}/gu, '')
          .replace(BLANKS, ' ')
          .replace(/\s+/gu, ' ')
      : '';
  const base = clip(text, NAME_MAX, NAME_MAX_CODE_POINTS) || 'Rider';
  const taken = new Set(others.map(lookalikeKey));
  if (!taken.has(lookalikeKey(base))) return base;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const name = `${clip(base, NAME_MAX - suffix.length, NAME_MAX_CODE_POINTS - suffix.length)}${suffix}`;
    if (!taken.has(lookalikeKey(name))) return name;
  }
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function inRange(v: unknown, min: number, max: number): v is number {
  return isNum(v) && v >= min && v <= max;
}

/** Allows `rate` a second on average, and `burst` at once. */
class Limit {
  private readonly rate: number;
  private readonly burst: number;
  private tokens: number;
  private at = performance.now();

  constructor(rate: number, burst: number) {
    this.rate = rate;
    this.burst = this.tokens = burst;
  }

  private level(): number {
    return Math.min(this.burst, this.tokens + ((performance.now() - this.at) * this.rate) / 1000);
  }

  left(): boolean {
    return this.level() >= 1;
  }

  full(): boolean {
    return this.level() >= this.burst;
  }

  spend(): void {
    this.tokens = this.level() - 1;
    this.at = performance.now();
  }
}

/** A limit to ask each time: true (and one spent) while within it. */
function rateLimit(rate: number, burst: number): () => boolean {
  const limit = new Limit(rate, burst);
  return () => {
    const ok = limit.left();
    if (ok) limit.spend();
    return ok;
  };
}

/** A limit for each network, forgotten once it has filled up again. */
class NetworkLimit {
  private readonly limits = new Map<string, Limit>();
  private readonly perMin: number;
  private readonly burst: number;

  constructor(perMin: number, burst: number) {
    this.perMin = perMin;
    this.burst = burst;
  }

  /** Has this network any left? */
  left(net: string): boolean {
    return this.limits.get(net)?.left() ?? true;
  }

  spend(net: string): void {
    let limit = this.limits.get(net);
    if (!limit) this.limits.set(net, (limit = new Limit(this.perMin / 60, this.burst)));
    limit.spend();
  }

  sweep(): void {
    for (const [net, limit] of this.limits) if (limit.full()) this.limits.delete(net);
  }
}

const newConnections = new NetworkLimit(CONNECT_RATE_PER_MIN, CONNECT_BURST);
const wrongCodes = new NetworkLimit(BAD_CODE_RATE_PER_MIN, BAD_CODE_BURST);
const dailyRequests = new NetworkLimit(DAILY_RATE_PER_MIN, DAILY_BURST);
const withinDailyRate = rateLimit(DAILY_RATE, DAILY_ALL_BURST);

// ---------- Connections ----------

const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
wss.on('error', (err) => console.error('WebSocket server error:', err.message));

/** Open connections per network, and how many of them haven't joined yet. */
const perNet = new Map<string, { open: number; unjoined: number }>();

const withinJoinRate = rateLimit(JOIN_RATE, JOIN_BURST);

/** Why this network can't open another room now, or null if it can. */
function whyNoNewRoom(open: ReadonlyMap<string, { net: string }>, net: string): string | null {
  if (open.size >= MAX_ROOMS) return 'The server is full right now. Try again in a few minutes.';
  if ([...open.values()].filter((r) => r.net === net).length >= MAX_ROOMS_PER_NET) return 'Too many games open from here. Try again later.';
  return null;
}

/** The room with this code, or why not. */
function findRoom<T>(open: ReadonlyMap<string, T>, code: unknown, net: string, missing: string): T | string {
  // Checked before the code, so trying codes fast gets nothing, right or wrong.
  if (!withinJoinRate() || !wrongCodes.left(net)) return 'Too many tries. Wait a minute and try again.';
  const room = typeof code === 'string' ? open.get(code.trim()) : undefined;
  if (room) return room;
  wrongCodes.spend(net);
  return missing;
}

/** Mancala, on the same server: its own rooms, the same connection rules. */
const playMancala = createMancala({ newCode, whyNoNewRoom, findRoom, send });

// Limits are checked before the connection is accepted, so a refused one never holds a place.
http.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  const path = (req.url ?? '').split('?')[0];
  const refuse = (status: string) => {
    // Closed for good once the answer is out, or after a second if the client won't take it.
    socket.once('finish', () => socket.destroy());
    setTimeout(() => socket.destroy(), 1000).unref();
    socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  };
  if (path !== '/ws' && path !== MANCALA_WS_PATH) return refuse('404 Not Found');
  if (!originAllowed(req)) return refuse('403 Forbidden');
  const net = clientKey(req);
  const count = perNet.get(net);
  const full =
    wss.clients.size >= MAX_CONNECTIONS ||
    (count?.open ?? 0) >= MAX_CONNECTIONS_PER_IP ||
    (count?.unjoined ?? 0) >= MAX_UNJOINED_PER_IP;
  if (full || !newConnections.left(net)) return refuse('503 Service Unavailable');
  newConnections.spend(net);
  // Counted only once the handshake succeeds (ws calls back straight away, or never if the
  // request was bad), so a broken handshake can't use up a network's places.
  wss.handleUpgrade(req, socket, head, (ws) => {
    const c = perNet.get(net) ?? { open: 0, unjoined: 0 };
    c.open += 1;
    c.unjoined += 1;
    perNet.set(net, c);
    if (path === MANCALA_WS_PATH) playMancala(ws, guard(ws, net));
    else playRace(ws, guard(ws, net));
  });
});

// Drop connections that stopped answering (a phone locked or lost signal), so they don't keep a
// place in the lobby, the host role, or a vote. Browsers answer pings by themselves.
const alive = new WeakSet<WebSocket>();
setInterval(() => {
  for (const limit of [newConnections, wrongCodes, dailyRequests]) limit.sweep();
  for (const ws of wss.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
}, HEARTBEAT_MS).unref();

/** What every connection gets, whichever game it's for: heartbeat, time to join, message limit, counting. */
function guard(ws: WebSocket, net: string): Link {
  // Without this, one malformed frame would throw and stop the whole server.
  ws.on('error', () => ws.terminate());
  alive.add(ws);
  ws.on('pong', () => alive.add(ws));

  let joined = false;
  const joinTimer = setTimeout(() => ws.terminate(), JOIN_TIMEOUT_MS);
  const withinMsgRate = rateLimit(MSG_RATE, MSG_BURST);

  ws.on('close', () => {
    clearTimeout(joinTimer);
    const count = perNet.get(net);
    if (!count) return;
    count.open -= 1;
    if (!joined) count.unjoined -= 1;
    if (count.open <= 0) perNet.delete(net);
  });

  return {
    net,
    joined: () => {
      joined = true;
      clearTimeout(joinTimer);
      const count = perNet.get(net);
      if (count) count.unjoined -= 1;
    },
    refuse: (message) => {
      send(ws, { t: 'error', message });
      ws.close(1013);
    },
    read: (data) => {
      if (ws.readyState !== WebSocket.OPEN) return null; // cut off or refused: ignore what was already sent
      if (!withinMsgRate()) {
        console.log('A connection sent too many messages and was cut off');
        ws.terminate();
        return null;
      }
      try {
        const msg: unknown = JSON.parse(String(data));
        return msg && typeof msg === 'object' ? msg : null; // not e.g. the text "null"
      } catch {
        return null;
      }
    },
  };
}

/** The horse game, for one connection. */
function playRace(ws: WebSocket, link: Link): void {
  const { net, refuse } = link;
  let me: Player | null = null;

  const withinLobbyRate = rateLimit(LOBBY_RATE, LOBBY_BURST);
  const withinHorseRate = rateLimit(HORSE_RATE, HORSE_BURST);
  const withinRiderRate = rateLimit(HORSE_RATE, HORSE_BURST);
  const withinKitRate = rateLimit(HORSE_RATE, HORSE_BURST);
  const withinSettingsRate = rateLimit(SETTINGS_RATE, SETTINGS_BURST);
  let lastStateAt = -Infinity;

  /** Into `room` as a player (the first one in a new room is its host). */
  const enter = (room: Room, msg: { name?: unknown; horse?: unknown; rider?: unknown; kit?: unknown }) => {
    link.joined();
    me = { id: nextId++, name: cleanName(msg.name, room.players.map((p) => p.name)), horse: clampHorse(msg.horse), rider: clampRider(msg.rider), kit: clampKit(msg.kit), ws, net, room };
    room.players.push(me);
    send(ws, { t: 'welcome', id: me.id, code: room.code });
    broadcastLobby(room);
    console.log(`Room ${room.code}: ${me.name} joined (${room.players.length} in room, ${rooms.size} rooms)`);
  };

  ws.on('message', (data) => {
    const msg = link.read(data) as ClientMsg | null;
    if (!msg) return;
    const now = performance.now();

    if (msg.t === 'create') {
      if (me) return;
      const no = whyNoNewRoom(rooms, net);
      if (no) return refuse(no);
      enter(createRoom(net, GAMES.includes(msg.game) ? msg.game : 'race'), msg);
      return;
    }
    if (msg.t === 'join') {
      if (me) return;
      const room = findRoom(rooms, msg.code, net, 'No game with that code. Check the code on the host\'s screen.');
      if (typeof room === 'string') return refuse(room);
      const most = MAX_PLAYERS[room.game];
      if (room.players.length >= most) return refuse(`That ${CALLED[room.game]} is full (${most} riders).`);
      if (room.players.filter((p) => p.net === net).length >= MAX_PLAYERS_PER_NET) {
        return refuse(`At most ${MAX_PLAYERS_PER_NET} riders can join from one network.`);
      }
      enter(room, msg);
      return;
    }
    if (!me) return;

    const room = me.room;
    const isHost = host(room) === me;
    const racer = stillRiding(room, me.id);
    switch (msg.t) {
      case 'start':
        if (room.phase !== 'lobby' || !isHost || !withinLobbyRate()) break;
        if (now - room.lastStartOrCancelAt < START_COOLDOWN_MS) {
          const secs = Math.ceil((START_COOLDOWN_MS - (now - room.lastStartOrCancelAt)) / 1000);
          send(ws, { t: 'notice', message: `Wait ${secs} s before starting another ${CALLED[room.game]}.` });
          break;
        }
        if (room.game === 'race') startRace(room);
        else if (room.game === 'coop') {
          if (room.players.length >= 2) beginCoop(room);
        } else if (room.players.length === 2) beginJoust(room);
        break;
      case 'horse': {
        if (!withinHorseRate()) break;
        const horse = clampHorse(msg.horse);
        if (JSON.stringify(horse) === JSON.stringify(me.horse)) break;
        me.horse = horse;
        broadcastLobby(room);
        break;
      }
      case 'rider': {
        if (!withinRiderRate()) break;
        const rider = clampRider(msg.rider);
        if (rider === me.rider) break;
        me.rider = rider;
        broadcastLobby(room);
        break;
      }
      case 'kit': {
        if (!withinKitRate()) break;
        const kit = clampKit(msg.kit);
        if (JSON.stringify(kit) === JSON.stringify(me.kit)) break;
        me.kit = kit;
        broadcastLobby(room);
        break;
      }
      case 'settings': {
        if (room.phase !== 'lobby' || !isHost || !withinSettingsRate()) break;
        const next = clampSettings(msg.settings);
        if (JSON.stringify(next) === JSON.stringify(room.settings)) break;
        room.settings = next;
        broadcastLobby(room);
        break;
      }
      case 'mission':
        if (room.phase !== 'lobby' || !isHost || !withinSettingsRate() || !isStage(msg) || (msg.mission === room.from.mission && msg.stage === room.from.stage)) break;
        room.from = { mission: msg.mission, stage: msg.stage };
        broadcastLobby(room);
        break;
      case 'code': {
        if (room.phase !== 'lobby' || !isHost || !withinLobbyRate() || !isRoomCode(msg.code) || msg.code === room.code) break;
        // Asking which codes are taken is as good as guessing them.
        if (!wrongCodes.left(net)) break;
        if (rooms.has(msg.code)) {
          wrongCodes.spend(net);
          send(ws, { t: 'notice', message: 'That code is taken. Try another.' });
          break;
        }
        rooms.delete(room.code);
        room.code = msg.code;
        rooms.set(room.code, room);
        broadcastLobby(room);
        break;
      }
      case 'vote-host':
        if (isHost || !withinLobbyRate()) break;
        syncHostVote(room);
        if (room.hostVoters.has(me.id)) room.hostVoters.delete(me.id);
        else room.hostVoters.add(me.id);
        checkHostVote(room);
        broadcastLobby(room);
        break;
      case 'ride':
      case 'strike': {
        const riding = readRiding(msg, inRange);
        if (riding) room.joust?.ride(me.id, msg.pass, riding, msg.t === 'strike');
        break;
      }
      case 'jump-in':
        if (withinLobbyRate()) jumpIn(room, me);
        break;
      case 'withdraw':
        room.joust?.leave(me.id);
        leaveCoop(room, me.id);
        if (!racer) break;
        quitRace(room, racer);
        checkRaceOver(room);
        break;
      case 'cancel':
        // Not during the countdown, so a host can't throw everyone in and out of races.
        if (room.game === 'joust' || room.phase !== 'racing' || !isHost || !withinLobbyRate() || now - room.raceStartedAt < COUNTDOWN_MS) break;
        room.lastStartOrCancelAt = now;
        room.racers = [];
        stopRace(room, { t: 'cancelled' });
        break;
      case 'remove': {
        if (!isHost || !withinLobbyRate()) break;
        const out = room.players.find((p) => p.id === msg.id);
        if (!out || out === me) break;
        leaveRoom(out); // straight away, whether or not their phone answers the close
        send(out.ws, { t: 'error', message: `The host removed you from the ${CALLED[room.game]}.` });
        out.ws.close(1000);
        break;
      }
      case 'state':
        if (!racer) break;
        if (now - lastStateAt < STATE_MIN_GAP_MS) break;
        // Between stages, late news of the last one would have them standing where they were.
        if (room.coop && now - room.raceStartedAt < COUNTDOWN_MS - 500) break;
        if (
          !inRange(msg.rt, 0, room.coop ? STAGE_MAX : MAX_RACE_SECONDS) ||
          ![msg.x, msg.y, msg.z, msg.h, msg.s].every((v) => inRange(v, -MAX_COORD, MAX_COORD)) ||
          !inRange(msg.p, 0, MAX_PENALTY) ||
          !(msg.m === undefined || msg.m === 0 || msg.m === 1 || msg.m === 2 || msg.m === 3)
        )
          break;
        {
          // On foot, riding double or knocked off: where their horse waits.
          const parked = msg.m === MODE_FOOT || msg.m === MODE_DOUBLE || (msg.m === MODE_THROWN && msg.hx !== undefined);
          if (parked && ![msg.hx, msg.hy, msg.hz, msg.hh].every((v) => inRange(v, -MAX_COORD, MAX_COORD))) break;
          // Just after horses are swapped, both players' states still tell of the old ones for a moment.
          const swapped = now - racer.swappedAt < SWAP_GRACE_MS;
          if (swapped && parked && racer.mode === MODE_RIDE) break;
          if (!swapped && (parked || msg.m !== MODE_THROWN)) racer.horseAt = parked ? { x: msg.hx!, y: msg.hy!, z: msg.hz!, h: msg.hh! } : { x: msg.x, y: msg.y, z: msg.z, h: msg.h };
          lastStateAt = now;
          racer.x = msg.x;
          racer.z = msg.z;
          // Just after getting on, states sent before the player heard they're on still say "on foot".
          const stale = msg.m === MODE_FOOT && racer.carrier !== null && now - racer.lastMountAt < MOUNT_GRACE_MS;
          if (!stale) racer.mode = msg.m ?? MODE_RIDE;
          if (racer.mode !== MODE_DOUBLE) endDouble(room, racer);
          if (racer.mode !== MODE_RIDE) dropPassengers(room, racer);
          const out: ServerMsg = { t: 'state', id: me.id, rt: msg.rt, x: msg.x, y: msg.y, z: msg.z, h: msg.h, s: msg.s, p: msg.p, m: racer.mode };
          racer.horseWaits = parked;
          const at = racer.horseAt;
          if (parked && at) Object.assign(out, { hx: at.x, hy: at.y, hz: at.z, hh: at.h });
          if (racer.carrier !== null) out.c = racer.carrier;
          broadcast(room, out, me.id);
          room.coop?.fight()?.move(me.id, msg.x, msg.z, msg.h, msg.s, msg.j === 1);
        }
        break;
      case 'swing': {
        const mob = room.coop?.fight()?.swing(me.id, msg.big === true, msg.perfect === true, isNum(msg.mob) ? msg.mob : null);
        // Everyone sees it, hit or miss.
        if (racer && mob !== undefined) broadcast(room, { t: 'attack', by: me.id, target: null, animal: mob?.id ?? null, x: racer.x, z: racer.z }, me.id);
        break;
      }
      case 'grab':
        room.coop?.fight()?.grab(me.id);
        break;
      case 'jumped':
        room.coop?.fight()?.jumped(me.id);
        break;
      case 'fell':
        room.coop?.fight()?.fell(me.id);
        break;
      case 'mount': {
        if (!racer || room.coop) break;
        if (racer.mode !== MODE_FOOT || racer.carrier !== null || now - racer.lastMountAt < MOUNT_COOLDOWN_MS) break;
        racer.lastMountAt = now;
        const target = rival(room, racer, msg.target);
        if (!target || target.mode !== MODE_RIDE) break;
        if (room.racers.some((r) => r.carrier === target.id)) {
          send(ws, { t: 'notice', message: `${target.name} already has someone riding with them.` });
          break;
        }
        if (!(Math.hypot(target.x - racer.x, target.z - racer.z) <= MOUNT_MAX_DIST)) break;
        racer.carrier = target.id;
        racer.mode = MODE_DOUBLE;
        broadcast(room, { t: 'mount', id: racer.id, carrier: target.id });
        break;
      }
      case 'steal': {
        if (!racer || room.coop) break;
        if (racer.mode !== MODE_FOOT || racer.carrier !== null || now - racer.lastMountAt < MOUNT_COOLDOWN_MS) break;
        const from = rival(room, racer, msg.target);
        if (!from?.horseWaits) break;
        const taken = from.horseAt;
        const left = racer.horseAt;
        if (!taken || !left || !(Math.hypot(taken.x - racer.x, taken.z - racer.z) <= MOUNT_MAX_DIST)) break;
        [racer.horse, from.horse] = [from.horse, racer.horse];
        racer.horseAt = taken;
        from.horseAt = left;
        racer.mode = MODE_RIDE;
        racer.horseWaits = false;
        racer.lastMountAt = racer.swappedAt = from.swappedAt = now;
        broadcast(room, { t: 'steal', id: racer.id, from: from.id, taken, left });
        break;
      }
      case 'dismount':
        if (!racer) break;
        endDouble(room, racer);
        break;
      case 'kick': {
        if (!racer || room.coop) break;
        if (now - racer.lastKickAt < KICK_COOLDOWN_MS) break;
        const target = rival(room, racer, msg.target);
        if (!target) break;
        // NaN (no position yet) fails this too.
        if (!(Math.hypot(target.x - racer.x, target.z - racer.z) <= KICK_MAX_DIST)) break;
        racer.lastKickAt = now;
        broadcast(room, { t: 'kick', by: racer.id, target: target.id, x: racer.x, z: racer.z }, me.id);
        break;
      }
      case 'attack': {
        if (!racer || room.coop || racer.time !== null || racer.mode === MODE_FOOT) break;
        const weapon = weaponIn(room.settings.kind, racer.kit);
        if (!weapon) break;
        const { reach, cooldown } = WEAPONS[weapon];
        if (now - racer.lastAttackAt < cooldown * 1000 - KICK_LAG_MS) break;
        const target = rival(room, racer, msg.target);
        const hits = target && Math.hypot(target.x - racer.x, target.z - racer.z) <= reach + ATTACK_LAG_DIST;
        racer.lastAttackAt = now;
        broadcast(room, { t: 'attack', by: racer.id, target: hits ? target.id : null, animal: !target && Number.isSafeInteger(msg.animal) ? msg.animal : null, x: racer.x, z: racer.z }, me.id);
        break;
      }
      case 'finish':
        if (!racer || room.coop) break;
        if (!inRange(msg.time, 0, MAX_RACE_SECONDS) || !inRange(msg.penalty, 0, MAX_PENALTY)) break;
        racer.time = msg.time;
        racer.penalty = msg.penalty;
        outOfRace(room, racer);
        broadcast(room, { t: 'results', results: results(room) });
        checkRaceOver(room);
        break;
    }
  });

  ws.on('close', () => {
    if (me) leaveRoom(me);
  });
}

// Only this computer can connect; online, that's the web server in front. Render's is on another computer.
http.listen(PORT, ON_RENDER ? undefined : '127.0.0.1', () => {
  try {
    warmCache();
  } catch (e) {
    console.error('Could not prepare the game files:', e instanceof Error ? e.message : e);
  }
  console.log(`Cross Country Riding is running at http://localhost:${PORT}`);
});
