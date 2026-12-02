// Cross Country Riding server: serves the built game from dist/ and relays race messages over a
// WebSocket at /ws.
//
//   npm start                                                        (Wi-Fi: phones on the same network)
//   npm start -- --public-url=https://some-words.trycloudflare.com   (online through a Cloudflare tunnel, see README)
//
// With a public URL the join QR code uses it, so players anywhere can join. Players who come in
// through the tunnel can race but never host: the host is the first player on this computer or its Wi-Fi.
//
// On Render (see README "Host it on Render") the server is on the internet itself: the first player
// in the lobby is the host, the others can vote to pass that on, and the join QR code uses the
// site's own address.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMsg, HostVote, PlayerInfo, ResultRow, ServerMsg, ServerPhase } from '../shared/protocol.ts';
import { clampHorse, type HorseChoice } from '../shared/horses.ts';
import { clampSettings, DEFAULT_SETTINGS, type CourseSettings } from '../shared/settings.ts';

const PORT = Number(process.env.PORT ?? 8080);
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const NAME_MAX = 16; // characters as people see them (an emoji counts as one)
const NAME_MAX_CODE_POINTS = 48; // and never longer than this underneath
const RACE_TIMEOUT_MS = 6 * 60 * 1000;
const COUNTDOWN_MS = 3000; // the clients' 3-2-1 before GO

// Limits, so nobody on the internet can flood or fill the server.
const MAX_PLAYERS = 16; // in the lobby
const MAX_CONNECTIONS = 64; // open WebSockets, joined or not
const MAX_CONNECTIONS_PER_IP = 20; // a whole house or school can share one address...
const MAX_UNJOINED_PER_IP = 3; // ...but only a few of its connections may be waiting to join
const MAX_PLAYERS_PER_NET = 8; // on Render: one network can't fill the lobby
const CONNECT_RATE_PER_MIN = 20; // new connections a network may open a minute on average...
const CONNECT_BURST = 20; // ...with bursts up to this many
const MAX_MESSAGE_BYTES = 4096; // real messages are a few hundred bytes
const JOIN_TIMEOUT_MS = 10_000; // a connection must join within this
const HEARTBEAT_MS = 30_000; // connections that don't answer a ping within this are dropped
const MSG_RATE = 60; // messages per second a connection may send on average...
const MSG_BURST = 120; // ...with bursts up to this many; more closes the connection
const LOBBY_RATE = 3; // vote, start and cancel: per second on average...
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
const KICK_MAX_DIST = 6; // m between last reported positions: kick reach is 3.2, plus lag

// Sanity bounds for what a client reports. Racing is client-authoritative, so these only stop
// impossible values, not a carefully faked time.
const MAX_RACE_SECONDS = RACE_TIMEOUT_MS / 1000;
const MAX_PENALTY = 10_000;
const MAX_COORD = 100_000;

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

// ---------- Online play (Cloudflare tunnel, Render) ----------

/** Running on Render, which sets RENDER_EXTERNAL_URL (e.g. https://cross-country-riding.onrender.com). */
const HOSTED = !!process.env.RENDER_EXTERNAL_URL;

/** The public address: the tunnel's from --public-url=... or PUBLIC_URL, or Render's. */
const PUBLIC_URL = (
  process.argv.find((a) => a.startsWith('--public-url='))?.slice('--public-url='.length) ??
  process.env.PUBLIC_URL ??
  process.env.RENDER_EXTERNAL_URL ??
  ''
)
  .trim()
  .replace(/\/+$/, '');
if (PUBLIC_URL && !/^https?:\/\/[^/\s]+$/.test(PUBLIC_URL)) {
  console.error(`The public URL should look like https://some-words.trycloudflare.com (got "${PUBLIC_URL}").`);
  process.exit(1);
}

// Headers a proxy adds. Cloudflare Tunnel always sends the Cf- ones.
const PROXY_HEADERS = ['cf-connecting-ip', 'cf-ray', 'x-forwarded-for', 'x-forwarded-host', 'forwarded'];

function isPrivateIp(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:/, '');
  if (/^(127\.|10\.|192\.168\.|169\.254\.)/.test(v4) || /^172\.(1[6-9]|2\d|3[01])\./.test(v4)) return true;
  const v6 = ip.toLowerCase();
  return v6 === '::1' || v6.startsWith('fe80:') || /^f[cd]/.test(v6);
}

/**
 * True for a request from the internet rather than this computer or the Wi-Fi: it came through a
 * proxy such as the tunnel (which runs on this computer, so it would otherwise look local), or
 * from a public address.
 */
function fromInternet(req: IncomingMessage): boolean {
  if (PROXY_HEADERS.some((h) => req.headers[h] !== undefined)) return true;
  return !isPrivateIp(req.socket.remoteAddress ?? '');
}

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
 * The player's network. Cf-Connecting-Ip is set by Cloudflare and can't be faked, but it is only
 * trusted where Cloudflare is really in front: on Render, or from this computer (the tunnel runs
 * here). Anywhere else a client could make it up, so the connection's own address is used.
 */
function clientKey(req: IncomingMessage): string {
  const remote = req.socket.remoteAddress ?? '';
  const cf = req.headers['cf-connecting-ip'];
  const viaCloudflare = HOSTED || remote === '::1' || remote.replace(/^::ffff:/, '').startsWith('127.');
  if (viaCloudflare && typeof cf === 'string' && cf.trim()) return networkKey(cf);
  if (HOSTED) {
    // On Render every connection comes from Render's proxy, so its address says nothing about the
    // player. Rather than lump everyone together (one vote, 8 riders), each connection counts as
    // its own network; the total limits still apply.
    if (!warnedNoCfHeader) {
      warnedNoCfHeader = true;
      console.warn('No Cf-Connecting-Ip header: players can\'t be told apart by network, so only the total limits apply.');
    }
    return `connection-${nextConnection++}`;
  }
  return networkKey(remote);
}

/**
 * Only pages from this game may open the game connection. Without this a web page from anywhere,
 * open in a browser on the Wi-Fi, could join as a local player. Clients that aren't browsers
 * send no Origin and the other limits deal with them.
 */
function originAllowed(req: IncomingMessage): boolean {
  const reqHost = (req.headers.host ?? '').toLowerCase();
  // Off Render the game is only ever reached by this computer's own names, so a page whose
  // domain was pointed at this computer (DNS rebinding) is refused too.
  if (!HOSTED && !knownHost(reqHost)) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }
  return host === reqHost || knownHost(host);
}

/** localhost, this computer's Wi-Fi addresses, or the public address (a host, with or without a port). */
function knownHost(host: string): boolean {
  if (PUBLIC_URL && host === new URL(PUBLIC_URL).host.toLowerCase()) return true;
  const hostname = host.replace(/:\d+$/, '').replace(/^\[|\]$/g, '');
  return ['localhost', '127.0.0.1', '::1', ...lanAddresses()].includes(hostname);
}

// ---------- LAN addresses (for the join QR code) ----------

/** This machine's IPv4 addresses, most likely home-Wi-Fi address first. */
function lanAddresses(): string[] {
  const rank = (ip: string) => (ip.startsWith('192.168.') ? 0 : ip.startsWith('10.') ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  const ips: string[] = [];
  for (const addrs of Object.values(networkInterfaces())) {
    for (const a of addrs ?? []) {
      if (a.family === 'IPv4' && !a.internal) ips.push(a.address);
    }
  }
  return ips.sort((a, b) => rank(a) - rank(b));
}

// ---------- Static files ----------

const http = createServer((req, res) => {
  let urlPath: string;
  try {
    urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  } catch {
    res.writeHead(400).end(); // malformed %-escape
    return;
  }
  if (urlPath === '/api/lan') {
    // The Wi-Fi addresses are only for this computer and its network, never the internet.
    const body = { ips: fromInternet(req) ? [] : lanAddresses(), publicUrl: PUBLIC_URL || null };
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(body));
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
  res.writeHead(200, {
    'Content-Type': MIME[extname(file)] ?? 'application/octet-stream',
    // No other site may show the game in a frame (and trick players into pressing its buttons).
    'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "frame-ancestors 'none'",
  });
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
});

// A second copy on the same port, for example: say so and stop, instead of failing silently.
http.on('error', (err) => {
  console.error(`The server could not start: ${err.message}`);
  process.exit(1);
});

// ---------- Lobby + race ----------

interface Player {
  id: number;
  name: string;
  horse: HorseChoice;
  ws: WebSocket;
  /** Came in through the tunnel: may race, never host. */
  online: boolean;
  /** Network key (see clientKey): players on one network have one vote between them. */
  net: string;
}

interface Racer {
  id: number;
  name: string;
  horse: HorseChoice;
  time: number | null;
  penalty: number;
  left: boolean;
  /** Last reported position (NaN until the first), for checking kicks. */
  x: number;
  z: number;
  lastKickAt: number;
}

const players: Player[] = []; // join order
let nextId = 1;

/**
 * The host: the first player on this computer or its Wi-Fi (never one from the internet).
 * On Render everyone comes from the internet, so the first player in the lobby hosts, and the
 * others can vote to pass the role on (see checkHostVote).
 */
function host(): Player | null {
  return players.find((p) => HOSTED || !p.online) ?? null;
}

// ---------- Host vote (Render only) ----------

/** Ids of players voting to replace the host, and which host they're voting against. */
let hostVoters = new Set<number>();
let votedAgainst: number | null = null;

/** Votes reset whenever the host changes. */
function syncHostVote(): void {
  const id = host()?.id ?? null;
  if (id !== votedAgainst) {
    hostVoters = new Set();
    votedAgainst = id;
  }
}

/**
 * Who may vote, counted by network so one person with many tabs has one vote: every network in
 * the lobby except the host's own (people sitting with the host can just ask them).
 */
function voteTally(): { eligible: Set<string>; votes: Set<string> } {
  syncHostVote();
  const h = host();
  const eligible = new Set(players.filter((p) => h && p !== h && p.net !== h.net).map((p) => p.net));
  const votes = new Set(players.filter((p) => hostVoters.has(p.id) && eligible.has(p.net)).map((p) => p.net));
  return { eligible, votes };
}

/** A majority of the networks that may vote. */
function votesNeeded(eligible: number): number {
  return Math.floor(eligible / 2) + 1;
}

/** With enough votes the host goes to the back of the line and the next player hosts. */
function checkHostVote(): void {
  if (!HOSTED) return;
  const h = host();
  const { eligible, votes } = voteTally();
  if (!h || eligible.size === 0 || votes.size < votesNeeded(eligible.size)) return;
  // The host and everyone on the host's network go behind the first player from another
  // network, so the role can't just pass to the same person's other tab.
  const same = players.filter((p) => p.net === h.net);
  const rest = players.filter((p) => p.net !== h.net);
  players.splice(0, players.length, rest[0], ...same, ...rest.slice(1));
  syncHostVote();
  console.log(`${h.name} was voted out as host; ${host()?.name} hosts now`);
}

/** The vote as one player sees it, or null when there is no vote (not on Render). */
function hostVoteFor(p: Player, tally: ReturnType<typeof voteTally>): HostVote | null {
  if (!HOSTED) return null;
  return {
    count: tally.votes.size,
    needed: votesNeeded(tally.eligible.size),
    canVote: tally.eligible.has(p.net),
    voted: hostVoters.has(p.id),
  };
}

// ---------- Sending ----------

let phase: ServerPhase = 'lobby';
let racers: Racer[] = [];
let settings: CourseSettings = { ...DEFAULT_SETTINGS };
let raceTimer: ReturnType<typeof setTimeout> | null = null;
let raceStartedAt = 0;
/** When a race last started or was cancelled, for START_COOLDOWN_MS. */
let lastStartOrCancelAt = -Infinity;

/** Sends, unless the client has stopped reading: then it is cut off instead of queueing forever. */
function sendRaw(ws: WebSocket, data: string): void {
  if (ws.readyState !== WebSocket.OPEN) return;
  if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
    ws.terminate();
    return;
  }
  ws.send(data);
}

function send(ws: WebSocket, msg: ServerMsg): void {
  sendRaw(ws, JSON.stringify(msg));
}

function broadcast(msg: ServerMsg, except?: number): void {
  const data = JSON.stringify(msg);
  for (const p of players) {
    if (p.id !== except) sendRaw(p.ws, data);
  }
}

let lobbyTimer: ReturnType<typeof setTimeout> | null = null;
let lastLobbyAt = -Infinity;

/**
 * Sends everyone the lobby soon: at once if none went out in the last LOBBY_SEND_GAP_MS,
 * otherwise once that gap is over. Many changes in between become one message.
 */
function broadcastLobby(): void {
  if (lobbyTimer) return;
  const wait = Math.max(0, lastLobbyAt + LOBBY_SEND_GAP_MS - performance.now());
  lobbyTimer = setTimeout(sendLobbyNow, wait);
}

function sendLobbyNow(): void {
  lobbyTimer = null;
  lastLobbyAt = performance.now();
  const list: PlayerInfo[] = players.map((p) => ({ id: p.id, name: p.name, horse: p.horse }));
  const hostId = host()?.id ?? null;
  const tally = voteTally();
  for (const p of players) {
    send(p.ws, { t: 'lobby', players: list, hostId, phase, settings, vote: hostVoteFor(p, tally) });
  }
}

function results(): ResultRow[] {
  return racers.map((r) => ({ id: r.id, name: r.name, time: r.time, penalty: r.penalty, left: r.left }));
}

// ---------- Race ----------

function startRace(): void {
  phase = 'racing';
  raceStartedAt = lastStartOrCancelAt = performance.now();
  racers = players.map((p) => ({
    id: p.id,
    name: p.name,
    horse: p.horse,
    time: null,
    penalty: 0,
    left: false,
    x: NaN,
    z: NaN,
    lastKickAt: -Infinity,
  }));
  const seed = Math.floor(Math.random() * 2 ** 31);
  broadcast({ t: 'countdown', seed, settings, racers: racers.map((r) => ({ id: r.id, name: r.name, horse: r.horse })) });
  broadcastLobby();
  raceTimer = setTimeout(endRace, RACE_TIMEOUT_MS);
  console.log(`Race started (seed ${seed}, ${JSON.stringify(settings)}) with ${racers.map((r) => r.name).join(', ')}`);
}

function endRace(): void {
  if (phase !== 'racing') return;
  if (raceTimer) clearTimeout(raceTimer);
  raceTimer = null;
  phase = 'lobby';
  broadcast({ t: 'results', results: results() });
  broadcastLobby();
  console.log('Race over');
}

/** Host stopped the race: no results, everyone back to the lobby. */
function cancelRace(): void {
  if (phase !== 'racing') return;
  if (raceTimer) clearTimeout(raceTimer);
  raceTimer = null;
  phase = 'lobby';
  lastStartOrCancelAt = performance.now();
  racers = [];
  broadcast({ t: 'cancelled' });
  broadcastLobby();
  console.log('Race cancelled by host');
}

function checkRaceOver(): void {
  if (phase === 'racing' && racers.every((r) => r.time !== null || r.left)) endRace();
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

/** A tidy name that doesn't look like anyone else's in the lobby (a number is added if it does). */
function cleanName(raw: unknown): string {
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
  const taken = new Set(players.map((p) => lookalikeKey(p.name)));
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

/** A token bucket: true while within `rate` a second on average and `burst` at once. */
function rateLimit(rate: number, burst: number): () => boolean {
  let tokens = burst;
  let last = performance.now();
  return () => {
    const now = performance.now();
    tokens = Math.min(burst, tokens + ((now - last) * rate) / 1000);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

// ---------- Connections ----------

const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });
wss.on('error', (err) => console.error('WebSocket server error:', err.message));

/** Open connections per network, and how many of them haven't joined yet. */
const perNet = new Map<string, { open: number; unjoined: number }>();

/** New connections per network: a token bucket each, forgotten once it has filled up again. */
const connectTokens = new Map<string, { tokens: number; at: number }>();

function connectTokensNow(b: { tokens: number; at: number }, now: number): number {
  return Math.min(CONNECT_BURST, b.tokens + ((now - b.at) * CONNECT_RATE_PER_MIN) / 60_000);
}

function withinConnectRate(net: string): boolean {
  const now = performance.now();
  const b = connectTokens.get(net) ?? { tokens: CONNECT_BURST, at: now };
  b.tokens = connectTokensNow(b, now);
  b.at = now;
  connectTokens.set(net, b);
  if (b.tokens < 1) return false;
  b.tokens -= 1;
  return true;
}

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
  if (path !== '/ws') return refuse('404 Not Found');
  if (!originAllowed(req)) return refuse('403 Forbidden');
  const net = clientKey(req);
  const count = perNet.get(net);
  const full =
    wss.clients.size >= MAX_CONNECTIONS ||
    (count?.open ?? 0) >= MAX_CONNECTIONS_PER_IP ||
    (count?.unjoined ?? 0) >= MAX_UNJOINED_PER_IP;
  if (full || !withinConnectRate(net)) return refuse('503 Service Unavailable');
  // Counted only once the handshake succeeds (ws calls back straight away, or never if the
  // request was bad), so a broken handshake can't use up a network's places.
  wss.handleUpgrade(req, socket, head, (ws) => {
    const c = perNet.get(net) ?? { open: 0, unjoined: 0 };
    c.open += 1;
    c.unjoined += 1;
    perNet.set(net, c);
    wss.emit('connection', ws, req, net);
  });
});

// Drop connections that stopped answering (a phone locked or lost signal), so they don't keep a
// place in the lobby, the host role, or a vote. Browsers answer pings by themselves.
const alive = new WeakSet<WebSocket>();
setInterval(() => {
  const now = performance.now();
  for (const [net, b] of connectTokens) {
    if (connectTokensNow(b, now) >= CONNECT_BURST) connectTokens.delete(net);
  }
  for (const ws of wss.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
}, HEARTBEAT_MS).unref();

wss.on('connection', (ws: WebSocket, req: IncomingMessage, net: string) => {
  // Without this, one malformed frame would throw and stop the whole server.
  ws.on('error', () => ws.terminate());
  alive.add(ws);
  ws.on('pong', () => alive.add(ws));

  const online = fromInternet(req);
  let me: Player | null = null;
  let joined = false;

  const joinTimer = setTimeout(() => {
    if (!me) ws.terminate();
  }, JOIN_TIMEOUT_MS);

  const withinMsgRate = rateLimit(MSG_RATE, MSG_BURST);
  const withinLobbyRate = rateLimit(LOBBY_RATE, LOBBY_BURST);
  const withinHorseRate = rateLimit(HORSE_RATE, HORSE_BURST);
  const withinSettingsRate = rateLimit(SETTINGS_RATE, SETTINGS_BURST);
  let lastStateAt = -Infinity;

  ws.on('message', (data) => {
    if (ws.readyState !== WebSocket.OPEN) return; // cut off or refused: ignore what was already sent
    if (!withinMsgRate()) {
      console.log(`${me?.name ?? 'A connection'} sent too many messages and was cut off`);
      ws.terminate();
      return;
    }
    const now = performance.now();

    let msg: ClientMsg;
    try {
      msg = JSON.parse(data.toString()) as ClientMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return; // e.g. the text "null"

    if (msg.t === 'join') {
      if (me) return;
      if (players.length >= MAX_PLAYERS) {
        send(ws, { t: 'error', message: `The lobby is full (${MAX_PLAYERS} riders). Try again later.` });
        ws.close(1013);
        return;
      }
      if (HOSTED && players.filter((p) => p.net === net).length >= MAX_PLAYERS_PER_NET) {
        send(ws, { t: 'error', message: `At most ${MAX_PLAYERS_PER_NET} riders can join from one network.` });
        ws.close(1013);
        return;
      }
      clearTimeout(joinTimer);
      joined = true;
      const count = perNet.get(net);
      if (count) count.unjoined -= 1;
      me = { id: nextId++, name: cleanName(msg.name), horse: clampHorse(msg.horse), ws, online, net };
      players.push(me);
      send(ws, { t: 'welcome', id: me.id });
      broadcastLobby();
      console.log(`${me.name} joined${online ? ' online' : ''} (${players.length} in lobby)`);
      return;
    }
    if (!me) return;

    const racer = racers.find((r) => r.id === me!.id);
    switch (msg.t) {
      case 'start':
        if (phase !== 'lobby' || host() !== me || !withinLobbyRate()) break;
        if (now - lastStartOrCancelAt < START_COOLDOWN_MS) {
          const secs = Math.ceil((START_COOLDOWN_MS - (now - lastStartOrCancelAt)) / 1000);
          send(ws, { t: 'notice', message: `Wait ${secs} s before starting another race.` });
          break;
        }
        startRace();
        break;
      case 'horse': {
        if (!withinHorseRate()) break;
        const horse = clampHorse(msg.horse);
        if (JSON.stringify(horse) === JSON.stringify(me.horse)) break;
        me.horse = horse;
        broadcastLobby();
        break;
      }
      case 'settings': {
        if (phase !== 'lobby' || host() !== me || !withinSettingsRate()) break;
        const next = clampSettings(msg.settings);
        if (JSON.stringify(next) === JSON.stringify(settings)) break;
        settings = next;
        broadcastLobby();
        break;
      }
      case 'vote-host':
        if (!HOSTED || host() === me || !withinLobbyRate()) break;
        syncHostVote();
        if (hostVoters.has(me.id)) hostVoters.delete(me.id);
        else hostVoters.add(me.id);
        checkHostVote();
        broadcastLobby();
        break;
      case 'withdraw':
        if (phase !== 'racing' || !racer || racer.time !== null || racer.left) break;
        racer.left = true;
        console.log(`${me.name} left the race`);
        broadcast({ t: 'results', results: results() });
        checkRaceOver();
        break;
      case 'cancel':
        // Not during the countdown, so a host can't throw everyone in and out of races.
        if (host() !== me || !withinLobbyRate() || now - raceStartedAt < COUNTDOWN_MS) break;
        cancelRace();
        break;
      case 'state':
        if (phase !== 'racing' || !racer || racer.time !== null || racer.left) break;
        if (now - lastStateAt < STATE_MIN_GAP_MS) break;
        if (
          !inRange(msg.rt, 0, MAX_RACE_SECONDS) ||
          ![msg.x, msg.y, msg.z, msg.h, msg.s].every((v) => inRange(v, -MAX_COORD, MAX_COORD)) ||
          !inRange(msg.p, 0, MAX_PENALTY)
        )
          break;
        lastStateAt = now;
        racer.x = msg.x;
        racer.z = msg.z;
        broadcast({ t: 'state', id: me.id, rt: msg.rt, x: msg.x, y: msg.y, z: msg.z, h: msg.h, s: msg.s, p: msg.p }, me.id);
        break;
      case 'kick': {
        if (phase !== 'racing' || !racer || racer.time !== null || racer.left) break;
        if (now - racer.lastKickAt < KICK_COOLDOWN_MS) break;
        const target = racers.find((r) => r.id === msg.target);
        if (!target || target === racer || target.time !== null || target.left) break;
        // NaN (no position yet) fails this too.
        if (!(Math.hypot(target.x - racer.x, target.z - racer.z) <= KICK_MAX_DIST)) break;
        racer.lastKickAt = now;
        broadcast({ t: 'kick', by: racer.id, target: target.id, x: racer.x, z: racer.z }, me.id);
        break;
      }
      case 'finish':
        if (phase !== 'racing' || !racer || racer.time !== null || racer.left) break;
        if (!inRange(msg.time, 0, MAX_RACE_SECONDS) || !inRange(msg.penalty, 0, MAX_PENALTY)) break;
        racer.time = msg.time;
        racer.penalty = msg.penalty;
        broadcast({ t: 'results', results: results() });
        checkRaceOver();
        break;
    }
  });

  ws.on('close', () => {
    clearTimeout(joinTimer);
    const count = perNet.get(net);
    if (count) {
      count.open -= 1;
      if (!joined) count.unjoined -= 1;
      if (count.open <= 0) perNet.delete(net);
    }
    if (!me) return;
    const i = players.indexOf(me);
    if (i >= 0) players.splice(i, 1);
    hostVoters.delete(me.id);
    checkHostVote();
    const racer = racers.find((r) => r.id === me!.id);
    if (phase === 'racing' && racer && racer.time === null && !racer.left) {
      racer.left = true;
      broadcast({ t: 'results', results: results() });
    }
    console.log(`${me.name} left (${players.length} in lobby)`);
    broadcastLobby();
    checkRaceOver();
  });
});

http.listen(PORT, () => {
  if (HOSTED) {
    console.log(`Cross Country Riding is running online at ${PUBLIC_URL}`);
    return;
  }
  console.log(`\n  Cross Country Riding is running on port ${PORT}.\n`);
  console.log(`  On this computer:  http://localhost:${PORT}`);
  for (const ip of lanAddresses()) console.log(`  Phones on Wi-Fi:   http://${ip}:${PORT}`);
  if (PUBLIC_URL) {
    console.log(`  Online, anyone:    ${PUBLIC_URL}  (the join QR code uses this)`);
    console.log('\n  Keep the cloudflared window open while you play. Host from this computer or its Wi-Fi.');
  } else {
    console.log('\n  Everyone must be on the same Wi-Fi (or see README: Play online).');
  }
  console.log('  Press Ctrl+C to stop.\n');
});
