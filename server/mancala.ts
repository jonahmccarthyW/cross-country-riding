// Online mancala: two players, one board, kept here. Every move is checked against the rules in
// shared/mancala.ts. The connection itself (limits, heartbeat, room codes) is server.ts's work,
// shared with the horse game and passed in.
import { randomUUID } from 'node:crypto';
import type { WebSocket } from 'ws';
import { newGame, other, REJOIN_MS, traceMove, type Game, type MancalaClientMsg, type MancalaServerMsg, type Player } from '../shared/mancala.ts';

const IDLE_MS = 30 * 60 * 1000; // a game with no moves for this long is closed
const IDLE_CHECK_MS = 60 * 1000;

interface Seat {
  token: string;
  /** null while the player is away. */
  ws: WebSocket | null;
  /** Gives the seat up when they stay away. */
  timer: ReturnType<typeof setTimeout> | null;
  rematch: boolean;
}

interface Room {
  code: string;
  net: string;
  seats: [Seat | null, Seat | null];
  game: Game;
  /** Who started this game; the other one starts the next. */
  first: Player;
  /** Someone has joined the player who made it. */
  met: boolean;
  activeAt: number;
}

/** What server.ts does for every game. */
export interface Lobby {
  newCode(taken: ReadonlyMap<string, unknown>): string;
  /** Why this network can't open another room now, or null if it can. */
  whyNoNewRoom(rooms: ReadonlyMap<string, { net: string }>, net: string, online: boolean): string | null;
  /** The room with this code, or why not. */
  findRoom<T>(rooms: ReadonlyMap<string, T>, code: unknown, net: string, missing: string): T | string;
  send(ws: WebSocket, msg: MancalaServerMsg): void;
}

/** One connection, already guarded by server.ts. */
export interface Link {
  net: string;
  online: boolean;
  /** Has a place in a room now: no longer counts as waiting to join. */
  joined(): void;
  /** Say why, then close. */
  refuse(message: string): void;
  /** The message, or null to ignore it. */
  read(data: unknown): object | null;
}

export function createMancala(lobby: Lobby): (ws: WebSocket, link: Link) => void {
  const rooms = new Map<string, Room>();

  function tell(room: Room): void {
    const rematch: [boolean, boolean] = [!!room.seats[0]?.rematch, !!room.seats[1]?.rematch];
    for (const p of [0, 1] as const) {
      const ws = room.seats[p]?.ws;
      const them = room.seats[other(p)];
      const opponent = them ? (them.ws ? 'here' : 'away') : room.met ? 'left' : 'none';
      if (ws) lobby.send(ws, { t: 'game', game: room.game, opponent, rematch });
    }
  }

  function dropRoom(room: Room): void {
    for (const seat of room.seats) if (seat?.timer) clearTimeout(seat.timer);
    rooms.delete(room.code);
    console.log(`Mancala ${room.code} closed (${rooms.size} open)`);
  }

  function giveUpSeat(room: Room, p: Player): void {
    room.seats[p] = null;
    if (!room.seats[other(p)]) dropRoom(room);
    else tell(room);
  }

  setInterval(() => {
    for (const room of rooms.values()) {
      if (performance.now() - room.activeAt < IDLE_MS) continue;
      const open = room.seats.map((s) => s?.ws);
      dropRoom(room);
      for (const seat of room.seats) if (seat) seat.ws = null;
      for (const ws of open) {
        if (!ws) continue;
        lobby.send(ws, { t: 'error', message: 'The game was closed because nobody had moved for a while.' });
        ws.close(1000);
      }
    }
  }, IDLE_CHECK_MS).unref();

  return (ws, link) => {
    let me: { room: Room; p: Player; seat: Seat } | null = null;

    const sit = (room: Room, p: Player, seat: Seat) => {
      if (seat.timer) clearTimeout(seat.timer);
      seat.timer = null;
      seat.ws = ws;
      room.seats[p] = seat;
      room.activeAt = performance.now();
      me = { room, p, seat };
      link.joined();
      lobby.send(ws, { t: 'seat', code: room.code, you: p, token: seat.token });
      tell(room);
    };
    /** A new game in the same room, started by the other player this time. */
    const nextGame = (room: Room) => {
      for (const s of room.seats) if (s) s.rematch = false;
      room.first = other(room.first);
      room.game = newGame(room.first);
    };
    const newSeat = (): Seat => ({ token: randomUUID(), ws: null, timer: null, rematch: false });

    /** Out of the seat. Unless they chose to leave, it's kept a while in case they come back. */
    const stand = (onPurpose: boolean) => {
      if (!me || me.seat.ws !== ws) return; // never sat down, or took the seat over on a new connection
      const { room, p, seat } = me;
      seat.ws = null;
      seat.rematch = false;
      if (onPurpose) {
        giveUpSeat(room, p);
        return;
      }
      seat.timer = setTimeout(() => giveUpSeat(room, p), REJOIN_MS);
      tell(room);
    };

    ws.on('message', (data) => {
      const msg = link.read(data) as MancalaClientMsg | null;
      if (!msg) return;

      if (!me) {
        if (msg.t === 'create') {
          const no = lobby.whyNoNewRoom(rooms, link.net, link.online);
          if (no) return link.refuse(no);
          const room: Room = { code: lobby.newCode(rooms), net: link.net, seats: [null, null], game: newGame(0), first: 0, met: false, activeAt: 0 };
          rooms.set(room.code, room);
          sit(room, 0, newSeat());
          console.log(`Mancala ${room.code} opened (${rooms.size} open)`);
        } else if (msg.t === 'join') {
          const room = lobby.findRoom(rooms, msg.code, link.net, 'No game with that code. Check it with the other player.');
          if (typeof room === 'string') return link.refuse(room);
          const mine = ([0, 1] as const).find((p) => typeof msg.token === 'string' && room.seats[p]?.token === msg.token);
          if (mine !== undefined) {
            const seat = room.seats[mine]!;
            const old = seat.ws;
            sit(room, mine, seat);
            // Usually a connection that died without saying so; otherwise a second tab.
            if (old) {
              lobby.send(old, { t: 'error', message: 'This game was opened somewhere else.' });
              old.close(1000);
            }
            return;
          }
          const free = ([0, 1] as const).find((p) => !room.seats[p]);
          if (free === undefined) return link.refuse('That game already has two players.');
          // Carries on a game left half way: it's most likely the same player, back too late for their seat.
          if (room.game.over) nextGame(room);
          room.met = true;
          sit(room, free, newSeat());
        }
        return;
      }

      const { room, p, seat } = me;
      if (seat.ws !== ws) return; // no longer in the seat
      if (msg.t === 'move') {
        const move = room.game.turn === p && room.seats[other(p)]?.ws ? traceMove(room.game, msg.pit) : null;
        if (move) {
          room.game = move.after;
          room.activeAt = performance.now();
        }
        tell(room); // after a refused move too, so the player's page shows the real board
      } else if (msg.t === 'rematch') {
        if (!room.game.over || seat.rematch) return;
        seat.rematch = true;
        room.activeAt = performance.now();
        if (room.seats.every((s) => s?.ws && s.rematch)) nextGame(room);
        tell(room);
      } else if (msg.t === 'leave') {
        stand(true);
        ws.close(1000);
      }
    });

    ws.on('close', () => stand(false));
  };
}
