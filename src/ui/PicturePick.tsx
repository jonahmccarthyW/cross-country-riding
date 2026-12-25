// Pictures to pick one of, `across` in a row, and a line under them.
import type { ComponentProps, CSSProperties, ReactNode } from 'react';
import type { Choice } from './Choice';
import { Tile } from './Tile';

type Props<T extends string> = ComponentProps<typeof Choice<T>> & { across: number; picture: (id: T) => ReactNode; disabled?: boolean; children?: ReactNode };

export function PicturePick<T extends string>({ ids, names, value, onPick, across, picture, disabled = false, children }: Props<T>) {
  return (
    <div className="picks" style={{ '--across': across } as CSSProperties}>
      {ids.map((id) => (
        <Tile key={id} name={names[id]} active={!disabled && id === value} disabled={disabled} onPick={() => onPick(id)}>
          {picture(id)}
        </Tile>
      ))}
      {children}
    </div>
  );
}
