// What a rider can wear in place of their riding clothes. Looks only. Each is hung from the rider's joints, so it
// moves with them. To add one: a file here, its name in OUTFITS (shared/kit.ts), and its hat (src/ui/Gear.tsx).
import { useLayoutEffect, useMemo } from 'react';
import type * as THREE from 'three';
import type { ArmourId, Kit, OutfitId } from '../../../shared/kit';
import type { RiderChoice } from '../../../shared/riders';
import { buildRider, type RiderHolder, type RiderRig } from '../Rider';
import { cowboy } from './cowboy';
import { knight } from './knight';
import type { Outfit } from './sewing';
import { wizard } from './wizard';

/** `breeches`: their colour under it, if not their own. */
const SEWN: Record<Exclude<OutfitId, 'rider'>, { wear: Outfit; breeches?: (choice: RiderChoice) => RiderChoice['breeches'] }> = {
  knight: { wear: knight, breeches: () => 'black' },
  wizard: { wear: wizard, breeches: (c) => c.silks },
  cowboy: { wear: cowboy, breeches: () => 'navy' },
};

/** A rider in what they've picked. */
function buildDressed(choice: RiderChoice, outfit: OutfitId, armour: ArmourId, shadows: boolean): { rig: RiderRig; dispose: () => void } {
  if (outfit === 'rider') {
    const rig = buildRider(choice, shadows);
    return { rig, dispose: rig.dispose };
  }
  const { wear, breeches } = SEWN[outfit];
  let own: THREE.Material[] = [];
  const rig = buildRider({ ...choice, breeches: breeches?.(choice) ?? choice.breeches }, shadows, (on) => void (own = wear(on, choice, armour)));
  return {
    rig,
    dispose: () => {
      rig.dispose();
      for (const m of own) m.dispose();
    },
  };
}

/** A rider, there for the game loop to pose through `holder`. */
export function DressedRider({ holder, rider, kit, shadows = true }: { holder: RiderHolder; rider: RiderChoice; kit: Kit; shadows?: boolean }) {
  const { outfit, armour } = kit;
  const made = useMemo(() => buildDressed(rider, outfit, armour, shadows), [rider, outfit, armour, shadows]);
  useLayoutEffect(() => {
    holder.rig = made.rig;
    return () => {
      if (holder.rig === made.rig) holder.rig = null;
      made.dispose();
    };
  }, [holder, made]);
  return <primitive object={made.rig.root} />;
}
