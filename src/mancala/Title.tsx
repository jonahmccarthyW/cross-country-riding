/** The name of the game, with a few marbles. */
export function Title() {
  return (
    <h1>
      <span className="marbles" aria-hidden>
        <i className="red" />
        <i className="gold" />
        <i className="teal" />
        <i className="violet" />
      </span>
      Mancala
    </h1>
  );
}
