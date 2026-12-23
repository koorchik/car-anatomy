// What the builder makes of "Put in the car" when it opens the kept build (store.ts): which build to open, and what of
// the part's design the car did not take.
//
// A gearbox fits a car by its kind, and the designer's box may be of another kind than the kept build takes. As a drive
// made on another car does (withUnit), it then starts a build of the car it was made for; where that car takes no such
// box either (a dog box has none here), the build stays as it was and the note says why.

import { encodeDesign } from '../designer/codec.ts';
import { DESIGN_ENGINE } from '../gearbox-designer/engine-source.ts';
import type { GearboxDesign } from '../gearbox-designer/design.ts';
import { axleOf, type AxleEnd, type ChassisDesign } from '../suspension-designer/design.ts';
import { DEFAULT_DONOR, donorById, factoryBuild, type CarBuild } from './build.ts';
import type { CarPerformance } from './evaluate.ts';
import { donorGearboxType, resolveBuild } from './resolve.ts';
import { withUnit, type CarUnitKind } from './store.ts';

/** 'gearbox-car': the box started a build of its own car; 'gearbox-refused': no car took it. */
export type PutOutcome = CarUnitKind | 'gearbox-car' | 'gearbox-refused';

export interface PutPlan {
  raw: unknown;
  outcome: PutOutcome;
}

/** The build to open after a part came: the kept one with it (`raw`), or what a box that does not fit it makes of it. */
export function planPut(kind: CarUnitKind, raw: unknown, before: unknown): PutPlan {
  if (kind !== 'gearbox') return { raw, outcome: kind };
  const build = raw as Partial<CarBuild>;
  const box = build.gearbox && 'design' in build.gearbox ? build.gearbox.design : null;
  const donor = donorById(build.donor ?? DEFAULT_DONOR) ?? donorById(DEFAULT_DONOR)!;
  if (!box || donorGearboxType(donor) === box.type) return { raw, outcome: kind };
  const home = donorById(box.car);
  // Where there was no build, none was turned away: the box simply starts one of its car.
  if (home && donorGearboxType(home) === box.type) return { raw: withUnit(factoryBuild(home.id), { gearbox: box }), outcome: before ? 'gearbox-car' : kind };
  return { raw: before ?? factoryBuild(donor.id), outcome: 'gearbox-refused' };
}

/** What a part's design was worked out with and the car does not take: the car's own value, and the design's. */
export type LeftOut =
  | { id: 'drive'; car: ChassisDesign['drive']; part: ChassisDesign['drive'] }
  | { id: 'mass' | 'wheelbase'; car: number; part: number }
  // Named without figures: the card has room for the few that say most.
  | { id: 'split' | 'cg' | 'tyres' }
  | { id: 'engine'; part: string };

const engineIdOf = (p: CarPerformance): GearboxDesign['engine'] => p.engine.catalogueId ?? `${DESIGN_ENGINE}${encodeDesign(p.engine.design)}`;

const AXLES: readonly AxleEnd[] = ['F', 'R'];
const TYRE_FIELDS = ['tyreWidthMm', 'tyreAspect', 'rimIn'] as const;

export function leftOut(kind: PutOutcome, p: Pick<CarPerformance, 'build' | 'chassisDesign' | 'engine'>): LeftOut[] {
  const out: LeftOut[] = [];
  const { gearbox, suspension } = p.build;
  if (kind === 'suspension' && suspension && 'design' in suspension && p.chassisDesign) {
    const part = suspension.design;
    const car = p.chassisDesign;
    if (part.drive !== car.drive) out.push({ id: 'drive', car: car.drive, part: part.drive });
    if (Math.abs(part.massKg - car.massKg) >= 1) out.push({ id: 'mass', car: car.massKg, part: part.massKg });
    if (Math.abs(part.wheelbaseMm - car.wheelbaseMm) >= 1) out.push({ id: 'wheelbase', car: car.wheelbaseMm, part: part.wheelbaseMm });
    if (Math.abs(part.frontShare - car.frontShare) >= 0.005) out.push({ id: 'split' });
    if (Math.abs(part.cgHeightMm - car.cgHeightMm) >= 1) out.push({ id: 'cg' });
    if (part.tyre !== car.tyre || AXLES.some((end) => TYRE_FIELDS.some((key) => axleOf(part, end)[key] !== axleOf(car, end)[key]))) out.push({ id: 'tyres' });
  }
  if ((kind === 'gearbox' || kind === 'gearbox-car') && gearbox && 'design' in gearbox && gearbox.design.engine !== engineIdOf(p as CarPerformance)) out.push({ id: 'engine', part: gearbox.design.engine });
  return out;
}

/** The build the one opened is compared with: the one before the part came, or its donor as made where there was none. */
export const comparedWith = (before: unknown, donor: string): CarBuild => (before ? resolveBuild(before) : factoryBuild(donor));
