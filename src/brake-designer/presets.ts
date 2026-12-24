// Where a visitor may start: the brakes of the records, each with the options its car came with, and three that nobody
// built, each made to show one thing. A preset is a design that resolves to itself. The page has the words, by the id.
// No t().

import { idealFrontShare } from '../brakes/balance.ts';
import { forceShare } from '../brakes/force-share.ts';
import { M } from '../brakes/units.ts';
import { brakeCarOf } from '../data/brake-cars.ts';
import { BRAKE_RECORDS, brakesOf } from '../data/brake-records.ts';
import { carBodyById } from '../data/car-bodies.ts';
import { tyreRadiiM } from '../vehicle/car.ts';
import { resolveBrakes } from './constraints.ts';
import { factoryBrakes } from './defaults.ts';
import { axleOf, DISC_KEYS, suffixed, type AxleEnd, type AxleParams, type BrakeDesign } from './design.ts';
import { editBrakes, onDonor } from './edit.ts';
import { brakesToSpec, designFromSpec } from './to-spec.ts';
import type { BodyCarId } from '../data/ids.ts';

const GT4 = 'porsche-718-cayman-gt4';
const LUAZ = 'luaz-969m';
const GT3 = 'porsche-911-gt3-991-2';
/** The deceleration the GT3's split is taken to be ideal at, g: what tyres of its kind hold (docs/research/brakes.md, 2). */
const GT3_IDEAL_G = 1.25;

export interface BrakePreset {
  readonly id: string;
  /** 'factory' for the brakes of a record; 'idea' for one nobody built. */
  readonly kind: 'factory' | 'idea';
  readonly car: BodyCarId;
  /** The record's option (BrakeOption.id), null for the brakes its car wears here. */
  readonly option: string | null;
  readonly design: BrakeDesign;
}

/** The brakes of a record's option as a design. */
export const optionBrakes = (car: BodyCarId, option: string): BrakeDesign => {
  const spec = brakesOf(car)?.options.find((o) => o.id === option)?.spec;
  if (!spec) throw new Error(`${car} has no brakes ${option}`);
  return resolveBrakes(designFromSpec(spec, factoryBrakes(car)));
};

/** β of a design on its donor, with a light foot. */
export function shareOf(d: BrakeDesign): number {
  const { front, rear } = tyreRadiiM(carBodyById(d.car)!);
  return forceShare(brakesToSpec(d), { front: M(front), rear: M(rear) });
}

/** The design with rear pistons, or a drum's cylinder, that give the front axle a share of the force: the torque goes with the square of the bore. */
export function withFrontShare(d: BrakeDesign, share: number): BrakeDesign {
  const now = shareOf(d);
  const key = d.brakeR === 'drum' ? 'cylinderMmR' : 'boreMmR';
  const bore = d[key] * Math.sqrt((((1 - share) / share) * now) / (1 - now));
  return editBrakes(d, { [key]: Math.round(bore * 100) / 100 });
}

/** GT4 on drums all round, as large as a wide shoe makes sense in: what a modern car would do on the brakes of the fifties. */
const drums = (): BrakeDesign => editBrakes(factoryBrakes(GT4), { brakeF: 'drum', brakeR: 'drum', widthMmF: 60, widthMmR: 45 });

/** The LuAZ with the GT4's ceramic discs and callipers, scaled down to what its rims of 13 inches take. */
function ceramicLuaz(): BrakeDesign {
  const own = factoryBrakes(LUAZ);
  const moved = onDonor(factoryBrakes(GT4), LUAZ);
  const taken = (end: AxleEnd): Partial<BrakeDesign> => {
    const from = axleOf(moved, end);
    return suffixed({ brake: 'disc', ...(Object.fromEntries(DISC_KEYS.map((key) => [key, from[key]])) as Partial<AxleParams>) }, end);
  };
  return resolveBrakes({ ...own, ...taken('F'), ...taken('R'), parking: 'drum-in-disc' });
}

/** The GT4 with the split of the car its brakes come from: what auto motor und sport calls a rear brake too large. */
const splitOfGt3 = (): BrakeDesign => withFrontShare(factoryBrakes(GT4), idealFrontShare(brakeCarOf(carBodyById(GT3)!), GT3_IDEAL_G));

let made: readonly BrakePreset[] | null = null;

/** Every start, the records' first. */
export const brakePresets = (): readonly BrakePreset[] => (made ??= [
  ...BRAKE_RECORDS.flatMap(({ car, options }): BrakePreset[] => [
    { id: car, kind: 'factory', car, option: null, design: factoryBrakes(car) },
    ...options.map(({ id }): BrakePreset => ({ id: `${car}/${id}`, kind: 'factory', car, option: id, design: optionBrakes(car, id) })),
  ]),
  { id: 'gt4-drums', kind: 'idea', car: GT4, option: null, design: drums() },
  { id: 'luaz-ceramic', kind: 'idea', car: LUAZ, option: null, design: ceramicLuaz() },
  { id: 'gt4-gt3-split', kind: 'idea', car: GT4, option: null, design: splitOfGt3() },
]);
