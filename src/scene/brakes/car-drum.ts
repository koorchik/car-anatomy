// A car's own drum brake in the corner of a suspension model (stage BQ3), beside car-corner.ts for the discs. The parts
// are the drum page's own (drum-layout.ts, drum-geometry.ts), fused into two meshes as a disc and its calliper are: the
// drum turns, and the back plate with the cylinder, the support and the shoes stands. Behind the wheel one sees the drum
// and the plate; taken apart, the shoes too, held against where the drum was. The corner has the hub and the nuts.

import type { BrakeSpec } from '../../brakes/spec.ts';
import { MM } from '../geometry.ts';
import { DRAWING } from '../suspension/drawing.ts';
import type { OwnBrake } from '../suspension/corner-model.ts';
import { rimRoom } from '../suspension/geometry.ts';
import { painted } from './car-corner.ts';
import { axialOf, cylinderGeometry, housingGeometry, liningGeometry, M_TO_SCENE, plateGeometry, shoeGeometry, supportGeometry, type DrumAxial } from './drum-geometry.ts';
import { DrumLayout, drumSetup } from './drum-layout.ts';
import { RIM_WELL } from './layout.ts';

const LOOK = { drum: '#6f7478', plate: '#4d5257', shoe: '#7d8286', lining: '#4a423b', cylinder: '#9a9da0' } as const;

/**
 * How much nearer the linings the drum's face stands than on the drum's own page, for a drum of 115 mm. The suspension's
 * hardpoints are typical, and with them a strut's fork and a ball joint end just inboard of the plate at full lock; there
 * is room, for no shoe pushes past its rest here (tests/car-drums.test.ts).
 */
const FLATTER_MM = 5;

/** Where a drum brake stands in the hub's frame of a corner: the outer side of its face on the wheel's mounting plane. */
export interface CarDrumLayout {
  layout: DrumLayout;
  x: DrumAxial;
  /** What moves the drum page's frame, which has the linings' middle at 0, into the hub's. */
  shift: number;
  outerR: number;
}

export function carDrumLayout(spec: BrakeSpec, axle: 'front' | 'rear'): CarDrumLayout | null {
  if (spec[axle].kind !== 'drum') return null;
  const layout = new DrumLayout(drumSetup(spec, axle)!);
  const own = axialOf(layout);
  const flatter = FLATTER_MM * layout.k * MM;
  const x = { ...own, face: own.face - flatter, outside: own.outside - flatter };
  return { layout, x, shift: DRAWING.wheelOffsetM * M_TO_SCENE - x.outside, outerR: housingGeometry(layout, x, null).outerR };
}

/** Whether the drum goes into a wheel of this rim radius, m. */
export const drumFitsRim = (l: CarDrumLayout, rimRadiusM: number): boolean => l.outerR < rimRoom(rimRadiusM * M_TO_SCENE, RIM_WELL);

/** The brake of one axle for the corners of its suspension model, with the words of its two parts. */
export function carDrum({ layout, x, shift, outerR }: CarDrumLayout, parts: OwnBrake['parts']): OwnBrake {
  const { rim, face } = housingGeometry(layout, x, null);
  const support = supportGeometry(layout, x);
  const shoes = [0, 1] as const;
  const standing = painted([
    [LOOK.plate, plateGeometry(layout, x, false)],
    [LOOK.cylinder, cylinderGeometry(layout, x)],
    ...(support ? [[LOOK.cylinder, support] as const] : []),
    ...shoes.map((s) => [LOOK.shoe, shoeGeometry(layout, s)] as const),
    ...shoes.map((s) => [LOOK.lining, liningGeometry(layout, s)] as const),
  ]);
  return {
    disc: painted([[LOOK.drum, rim], [LOOK.drum, face]]).translate(shift, 0, 0),
    calliper: standing.translate(shift, 0, 0),
    discR: outerR,
    // The knuckle's lugs reach the plate from behind, about half way out.
    lug: { x: shift + x.plate - 0.2, r: 0.5 * layout.shoes.radiusM * M_TO_SCENE, by: 0.62 },
    rimWell: RIM_WELL,
    coaxial: true,
    parts,
  };
}

