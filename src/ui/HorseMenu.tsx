// The stable: your horse, big and moving, beside pictures of all the others, their coats, and the riders.
import { useCallback, useReducer, useState } from 'react';
import { BREEDS, breedOf, COATS, coatOf, type HorseChoice } from '../../shared/horses';
import { ARMOURS, type ArmourId } from '../../shared/kit';
import { RIDERS } from '../../shared/riders';
import { HorsePreview, type CharacterProps } from './CharacterPicker';
import { Choice } from './Choice';
import { ArmourPicture } from './Gear';
import { pictureOf, Portraits } from './Portraits';
import { Silk } from './Silk';
import { Tile } from './Tile';

const TABS = { horse: 'Horse', coat: 'Coat', rider: 'Rider', armour: 'Armour' };
type Tab = keyof typeof TABS;

export function HorseMenu({ horse, onHorse, rider, onRider, kit, onKit, gear = 'weapon', kind, onClose }: CharacterProps & { onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('horse');
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const open = useCallback((d: HTMLDialogElement | null) => {
    if (d && !d.open) d.showModal();
  }, []);
  // Every breed in the coat it's known for, or this breed in every coat.
  const horses: { name: string; horse: HorseChoice }[] =
    tab === 'horse' ? BREEDS.map((b) => ({ name: b.name, horse: { breed: b.id, coat: b.coat } })) : tab === 'coat' ? COATS.map((c) => ({ name: c.name, horse: { ...horse, coat: c.id } })) : [];
  return (
    <dialog className="stable" ref={open} onClose={onClose} aria-label="Choose your horse and rider">
      <div className="stable-view">
        <HorsePreview horse={horse} rider={rider} kit={kit} gear={gear} kind={kind}>
          <Portraits wanted={horses.length ? horses.map((h) => h.horse) : [horse]} onTaken={redraw} />
        </HorsePreview>
        <div className="stable-name">
          <h2>{breedOf(horse.breed).name}</h2>
          <p>{coatOf(horse.coat).name}</p>
        </div>
      </div>
      <div className="stable-side">
        <Choice ids={gear === 'armour' ? ['horse', 'coat', 'rider', 'armour'] : ['horse', 'coat', 'rider']} names={TABS} value={tab} onPick={setTab} />
        <div className="tiles" key={tab}>
          {horses.map((h) => {
            const picture = pictureOf(h.horse);
            return (
              <Tile key={h.name} name={h.name} active={h.horse.breed === horse.breed && (tab === 'horse' || h.horse.coat === horse.coat)} onPick={() => onHorse(h.horse)}>
                {picture && <img src={picture} alt="" draggable={false} />}
              </Tile>
            );
          })}
          {tab === 'rider' &&
            RIDERS.map((r) => (
              <Tile key={r.id} name={r.name} active={r.id === rider} onPick={() => onRider(r.id)}>
                <Silk {...r.rider} />
              </Tile>
            ))}
          {tab === 'armour' &&
            (Object.keys(ARMOURS) as ArmourId[]).map((id) => (
              <Tile key={id} name={ARMOURS[id]} active={id === kit.armour} onPick={() => onKit({ ...kit, armour: id })}>
                <ArmourPicture armour={id} />
              </Tile>
            ))}
        </div>
        <button className="big" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
          Done
        </button>
      </div>
    </dialog>
  );
}
