// A picture to pick, with its name under it.
import type { ReactNode } from 'react';

export function Tile({ name, active, disabled, onPick, children }: { name: string; active: boolean; disabled?: boolean; onPick: () => void; children: ReactNode }) {
  return (
    <button className={active ? 'tile active' : 'tile'} aria-pressed={active} disabled={disabled} onClick={onPick}>
      <span className="tile-picture">{children}</span>
      {name}
    </button>
  );
}
