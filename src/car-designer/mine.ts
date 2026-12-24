// The visitor's own units: the last design of each unit's designer (unit-store.ts), read for the builder's lists, where
// they stand first, under "Mine". Picking one there does what "Put in the car" does in its designer (withUnit).

import { decodeBrakes, encodeBrakes } from '../brake-designer/codec.ts';
import { onDonor } from '../brake-designer/edit.ts';
import type { BrakeDesign } from '../brake-designer/design.ts';
import { decodeDesign, encodeDesign } from '../designer/codec.ts';
import type { Design } from '../designer/design.ts';
import { decodeDriveline, encodeDriveline } from '../drive-layout/designer/codec.ts';
import type { DrivelineDesign } from '../drive-layout/designer/design.ts';
import { decodeGearboxDesign, encodeGearboxDesign } from '../gearbox-designer/codec.ts';
import type { GearboxDesign } from '../gearbox-designer/design.ts';
import { decodeChassis, encodeChassis } from '../suspension-designer/codec.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import type { CarBuild } from './build.ts';
import { ownDesign, type UnitKind } from './unit-store.ts';

export interface MyUnits {
  engine?: Design;
  gearbox?: GearboxDesign;
  driveline?: DrivelineDesign;
  suspension?: ChassisDesign;
  brakes?: BrakeDesign;
}

const DECODE: { [K in UnitKind]-?: (code: string) => MyUnits[K] | null } = {
  engine: decodeDesign,
  gearbox: decodeGearboxDesign,
  driveline: decodeDriveline,
  suspension: decodeChassis,
  brakes: decodeBrakes,
};

/** What each designer's code was read as last: the builder asks at every change. */
const read = new Map<UnitKind, { code: string; design: unknown }>();

function mine<K extends UnitKind>(kind: K): MyUnits[K] {
  const code = ownDesign(kind);
  if (!code) return undefined;
  let was = read.get(kind);
  if (was?.code !== code) read.set(kind, (was = { code, design: DECODE[kind](code) }));
  return (was!.design ?? undefined) as MyUnits[K];
}

export const myUnits = (): MyUnits => ({ engine: mine('engine'), gearbox: mine('gearbox'), driveline: mine('driveline'), suspension: mine('suspension'), brakes: mine('brakes') });

/** Whether the build has the visitor's own unit in it, to the last field a link would carry. */
export function hasMine(b: CarBuild, kind: UnitKind, my: MyUnits): boolean {
  switch (kind) {
    case 'engine':
      return !!my.engine && 'design' in b.engine && encodeDesign(b.engine.design) === encodeDesign(my.engine);
    case 'gearbox':
      return !!my.gearbox && !!b.gearbox && 'design' in b.gearbox && encodeGearboxDesign(b.gearbox.design) === encodeGearboxDesign(my.gearbox);
    case 'driveline':
      return !!my.driveline && !!b.driveline && 'design' in b.driveline && encodeDriveline(b.driveline.design) === encodeDriveline(my.driveline);
    case 'suspension':
      return !!my.suspension && !!b.suspension && 'design' in b.suspension && encodeChassis(b.suspension.design) === encodeChassis(my.suspension);
    case 'brakes':
      // Brakes made for another car stand here on this one's rims (resolveBuild).
      return !!my.brakes && !!b.brakes && encodeBrakes(b.brakes.design) === encodeBrakes(my.brakes.car === b.donor ? my.brakes : onDonor(my.brakes, b.donor));
  }
}
