// Mancala against someone on another phone. The server keeps the board; this shows it and sends moves.
import { useEffect, useRef, useState } from 'react';
import { MANCALA_WS_PATH, type MancalaClientMsg, type MancalaServerMsg } from '../../shared/mancala';
import { connect, type Connection } from '../net/connection';
import { storedJson } from '../stored';
import { JoinQr } from '../ui/JoinQr';
import { Board } from './Board';
import { Title } from './Title';

const RETRY_MS = 4000;

interface Seat {
  code: string;
  token: string;
}

/** This tab's seat, so a reload or a lost connection gets back into the same game. */
const savedSeat = storedJson<Seat | null>(
  'mancala.seat',
  (raw) => {
    const s = raw as Seat | null;
    return s && typeof s.code === 'string' && typeof s.token === 'string' ? s : null;
  },
  () => sessionStorage,
);

type GameMsg = Extract<MancalaServerMsg, { t: 'game' }>;
type SeatMsg = Extract<MancalaServerMsg, { t: 'seat' }>;

/** `code`: the game to join, or null to make a new one. `onExit`: back to the menu, saying why. */
export function OnlineGame({ code, onExit }: { code: string | null; onExit: (why?: string) => void }) {
  const [seat, setSeat] = useState<SeatMsg | null>(null);
  const [state, setState] = useState<GameMsg | null>(null);
  const [lost, setLost] = useState(false);
  const [sent, setSent] = useState(false);
  const conn = useRef<Connection<MancalaClientMsg> | null>(null);
  const exit = useRef(onExit);
  exit.current = onExit;

  useEffect(() => {
    let over = false;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const before = savedSeat.load();
    let mine = code !== null && before?.code === code ? before : null;

    const onMessage = (msg: MancalaServerMsg) => {
      if (over) return;
      if (msg.t === 'seat') {
        mine = { code: msg.code, token: msg.token };
        savedSeat.save(mine);
        history.replaceState(null, '', `/mancala/${msg.code}`);
        setSeat(msg);
        setLost(false);
      } else if (msg.t === 'game') {
        setSent(false);
        // The same position again (only the other player's coming or going changed) isn't a new game.
        setState((old) => (old && old.game.moves === msg.game.moves && old.game.over === msg.game.over && old.game.turn === msg.game.turn ? { ...msg, game: old.game } : msg));
      } else {
        savedSeat.save(null);
        exit.current(msg.message);
      }
    };
    const again = () => {
      if (over) return;
      setLost(true);
      retry = setTimeout(open, RETRY_MS);
    };
    const open = async () => {
      try {
        const c = await connect<MancalaServerMsg, MancalaClientMsg>(onMessage, again, MANCALA_WS_PATH);
        if (over) return c.close();
        conn.current = c;
        c.send(mine ? { t: 'join', ...mine } : code !== null ? { t: 'join', code } : { t: 'create' });
      } catch (e) {
        if (over) return;
        if (mine) again();
        else exit.current(e instanceof Error ? e.message : 'Could not connect.');
      }
    };
    void open();
    return () => {
      over = true;
      clearTimeout(retry);
      conn.current?.close();
    };
  }, [code]);

  const leave = () => {
    conn.current?.send({ t: 'leave' });
    savedSeat.save(null);
    onExit();
  };

  if (!seat || !state || state.opponent === 'none') {
    return (
      <div className="mancala menu">
        <Title />
        {seat ? (
          <>
            <p className="room-code">
              Game code <strong>{seat.code}</strong>
            </p>
            <p>{lost ? 'Connection lost. Trying again…' : 'Waiting for the other player to join…'}</p>
            {typeof navigator.share === 'function' && (
              <button className="big" onClick={() => void navigator.share({ title: 'Mancala', url: location.href }).catch(() => {})}>
                Send link
              </button>
            )}
            <JoinQr code={seat.code} path="/mancala" />
          </>
        ) : (
          <p>Connecting…</p>
        )}
        <button className="secondary" onClick={leave}>
          Back
        </button>
      </div>
    );
  }

  const me = seat.you;
  const waiting = state.rematch[me];
  const alert = lost ? 'Connection lost. Trying again…' : state.opponent === 'away' ? 'They dropped out. Waiting for them to come back…' : state.opponent === 'left' ? 'They left the game.' : undefined;
  return (
    <Board
      game={state.game}
      names={me === 0 ? ['You', 'Them'] : ['Them', 'You']}
      me={me}
      onPlay={(_, pit) => {
        setSent(true);
        conn.current?.send({ t: 'move', pit });
      }}
      busy={sent}
      onLeave={leave}
      alert={alert}
      again={
        state.opponent === 'here' && (
          <button className="big" disabled={waiting} onClick={() => conn.current?.send({ t: 'rematch' })}>
            {waiting ? 'Waiting for them…' : state.rematch[me === 0 ? 1 : 0] ? 'They want a rematch: play' : 'Rematch'}
          </button>
        )
      }
    />
  );
}
