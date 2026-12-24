import { useState } from 'react';
import { CODE_LENGTH, isRoomCode } from '../../shared/roomCode';

interface Props {
  joinCode: string;
  onJoinCode: (code: string) => void;
  onJoin: () => void;
  connecting: boolean;
  big?: boolean;
  /** What the button says. */
  go?: string;
}

/** Room code box and Join button. */
export function JoinRow({ go = 'Join', ...props }: Props) {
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
        aria-label="Room code"
        inputMode="numeric"
        maxLength={CODE_LENGTH}
        autoComplete="off"
        value={props.joinCode}
        onChange={(e) => props.onJoinCode(e.target.value.replace(/\D/g, ''))}
      />
      <button className={props.big ? 'big' : 'secondary'} type="submit" disabled={props.connecting || !isRoomCode(props.joinCode)}>
        {props.connecting ? 'Connecting…' : go}
      </button>
    </form>
  );
}

/** The room's code, which its host can change (`onChange`). */
export function RoomCode({ code, onChange }: { code: string; onChange?: (code: string) => void }) {
  /** What's typed so far, or null when it isn't being changed. */
  const [next, setNext] = useState<string | null>(null);
  if (next !== null && onChange) {
    const done = () => {
      if (next !== code) onChange(next);
      setNext(null);
    };
    return (
      <div className="room-code">
        <JoinRow joinCode={next} onJoinCode={setNext} onJoin={done} connecting={false} go="Save" />
        <button className="quiet" onClick={() => setNext(null)}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <p className="room-code">
      Room code <strong>{code}</strong>
      {onChange && (
        <button className="quiet" onClick={() => setNext('')}>
          Change
        </button>
      )}
    </p>
  );
}
