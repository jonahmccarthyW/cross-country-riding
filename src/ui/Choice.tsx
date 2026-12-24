/** Buttons for a choice between a few things. */
export function Choice<T extends string>({ ids, names, value, onPick }: { ids: readonly T[]; names: Record<T, string>; value: T; onPick: (id: T) => void }) {
  return (
    <div className="segmented">
      {ids.map((id) => (
        <button key={id} className={id === value ? 'active' : undefined} aria-pressed={id === value} onClick={() => onPick(id)}>
          {names[id]}
        </button>
      ))}
    </div>
  );
}
