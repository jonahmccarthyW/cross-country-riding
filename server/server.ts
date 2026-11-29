// Cross Country Racing server: serves the built game from dist/ and relays race messages over a
// WebSocket at /ws.
//
//   npm start                                                        (Wi-Fi: phones on the same network)
//   npm start -- --public-url=https://some-words.trycloudflare.com   (online through a Cloudflare tunnel, see README)
//
// With a public URL the join QR code uses it, so players anywhere can join. Players who come in
// through the tunnel can race but never host: the host is the first player on this computer or its Wi-Fi.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientMsg, PlayerInfo, ResultRow, ServerMsg, ServerPhase } from '../shared/protocol.ts';
import { clampHorse, type HorseChoice } from '../shared/horses.ts';
import { clampSettings, DEFAULT_SETTINGS, type CourseSettings } from '../shared/settings.ts';

const PORT = Number(process.env.PORT ?? 8080);
const DIST = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const NAME_MAX = 16;
const RACE_TIMEOUT_MS = 6 * 60 * 1000;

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

// ---------- Online play (Cloudflare tunnel) ----------

/** The tunnel's public address, from --public-url=... or the PUBLIC_URL environment variable. */
const PUBLIC_URL = (process.argv.find((a) => a.startsWith('--public-url='))?.slice('--public-url='.length) ?? process.env.PUBLIC_URL ?? '')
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
  res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
});

// ---------- Lobby + race ----------

interface Player {
  id: number;
  name: string;
  horse: HorseChoice;
  ws: WebSocket;
  /** Came in through the tunnel: may race, never host. */
  online: boolean;
}

interface Racer {
  id: number;
  name: string;
  horse: HorseChoice;
  time: number | null;
  penalty: number;
  left: boolean;
}

const players: Player[] = []; // join order
let nextId = 1;

/** The host: the first player on this computer or its Wi-Fi (never one from the internet). */
function host(): Player | null {
  return players.find((p) => !p.online) ?? null;
}
let phase: ServerPhase = 'lobby';
let racers: Racer[] = [];
let settings: CourseSettings = { ...DEFAULT_SETTINGS };
let raceTimer: ReturnType<typeof setTimeout> | null = null;

function send(ws: WebSocket, msg: ServerMsg): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

function broadcast(msg: ServerMsg, except?: number): void {
  const data = JSON.stringify(msg);
  for (const p of players) {
    if (p.id !== except && p.ws.readyState === WebSocket.OPEN) p.ws.send(data);
  }
}

function broadcastLobby(): void {
  const list: PlayerInfo[] = players.map((p) => ({ id: p.id, name: p.name, horse: p.horse }));
  broadcast({ t: 'lobby', players: list, hostId: host()?.id ?? null, phase, settings });
}

function results(): ResultRow[] {
  return racers.map((r) => ({ id: r.id, name: r.name, time: r.time, penalty: r.penalty, left: r.left }));
}

function startRace(): void {
  phase = 'racing';
  racers = players.map((p) => ({ id: p.id, name: p.name, horse: p.horse, time: null, penalty: 0, left: false }));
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
  racers = [];
  broadcast({ t: 'cancelled' });
  broadcastLobby();
  console.log('Race cancelled by host');
}

function checkRaceOver(): void {
  if (phase === 'racing' && racers.every((r) => r.time !== null || r.left)) endRace();
}

function cleanName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim().slice(0, NAME_MAX) : '';
  return name || 'Rider';
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

const wss = new WebSocketServer({ server: http, path: '/ws' });

wss.on('connection', (ws, req) => {
  const online = fromInternet(req);
  let me: Player | null = null;

  ws.on('message', (data) => {
    let msg: ClientMsg;
    try {
      msg = JSON.parse(data.toString()) as ClientMsg;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return; // e.g. the text "null"

    if (msg.t === 'join') {
      if (me) return;
      me = { id: nextId++, name: cleanName(msg.name), horse: clampHorse(msg.horse), ws, online };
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
        if (phase === 'lobby' && host() === me) startRace();
        break;
      case 'horse':
        me.horse = clampHorse(msg.horse);
        broadcastLobby();
        break;
      case 'settings':
        if (phase !== 'lobby' || host() !== me) break;
        settings = clampSettings(msg.settings);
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
        if (host() === me) cancelRace();
        break;
      case 'state':
        if (phase !== 'racing' || !racer || racer.time !== null || racer.left) break;
        if (![msg.rt, msg.x, msg.y, msg.z, msg.h, msg.s, msg.p].every(isNum)) break;
        broadcast({ t: 'state', id: me.id, rt: msg.rt, x: msg.x, y: msg.y, z: msg.z, h: msg.h, s: msg.s, p: msg.p }, me.id);
        break;
      case 'finish':
        if (phase !== 'racing' || !racer || racer.time !== null || racer.left || !isNum(msg.time) || !isNum(msg.penalty)) break;
        racer.time = msg.time;
        racer.penalty = msg.penalty;
        broadcast({ t: 'results', results: results() });
        checkRaceOver();
        break;
    }
  });

  ws.on('close', () => {
    if (!me) return;
    const i = players.indexOf(me);
    if (i >= 0) players.splice(i, 1);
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
  console.log(`\n  Cross Country Racing is running on port ${PORT}.\n`);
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
