/** Room code box and Join button. */
export function JoinRow(props: { joinCode: string; onJoinCode: (code: string) => void; onJoin: () => void; connecting: boolean; big?: boolean }) {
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
