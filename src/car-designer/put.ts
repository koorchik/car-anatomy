// What the builder makes of "Put in the car" when it opens the kept build (store.ts): which build to open, and what of
// the part's design the car did not take.
//
// A gearbox fits a car by its kind, and the designer's box may be of another kind than the kept build takes. As a drive
// made on another car does (withUnit), it then starts a build of the car it was made for; where that car takes no such
// box either (a dog box has none here), the build stays as it was and the note says why.

import { Inches, Millimetres } from '../shared/units.ts';
import { axleOf, type AxleEnd, type ChassisDesign } from '../suspension-designer/design.ts';
import { cgHeightM, drivingMassKg } from '../vehicle/car.ts';
import { AIR_DENSITY } from '../vehicle/constants.ts';
import { parseTyreSize, type TyreSize } from '../vehicle/tyre-size.ts';
import { DEFAULT_DONOR, donorById, factoryBuild, type CarBuild } from './build.ts';
import type { CarPerformance } from './evaluate.ts';
import { donorGearboxType, drivenTyreSize, resolveBuild, withDesignTyres, withTyresKept } from './resolve.ts';
import { gearboxEngine } from './routes.ts';
import { withUnit, type CarUnit, type CarUnitKind } from './store.ts';

/** 'gearbox-car': the box started a build of its own car; 'gearbox-refused': no car took it. */
export type PutOutcome = CarUnitKind | 'gearbox-car' | 'gearbox-refused';

export interface PutPlan {
  raw: unknown;
  outcome: PutOutcome;
}

/** The build to open after a part came: the kept one with it (`raw`), or what a box that does not fit it makes of it.
 *  `changed`: it was not the part the build had already, so `before` is the build it went into. */
export function planPut(kind: CarUnitKind, raw: unknown, before: unknown, changed = true): PutPlan {
  // Another drive, or a suspension worked out on one, leaves each tyre on its own axle.
  if (kind === 'driveline') return { raw: before && changed ? withTyresKept(resolveBuild(before), raw as CarBuild) : raw, outcome: kind };
  if (kind === 'suspension') return { raw: withDesignTyres(raw as CarBuild), outcome: kind };
  // Brakes made for a car the builder has not got go on the default donor where there was no build.
  if (kind === 'brakes' && !before && !donorById((raw as CarBuild).donor)) return { raw: { ...(raw as CarBuild), donor: DEFAULT_DONOR }, outcome: kind };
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
  | { id: 'split' | 'cg' | 'tyres' | 'drag' }
  | { id: 'engine'; part: string };

/** The figures of a build that a part's design is held against. */
export type PutPerformance = Pick<CarPerformance, 'build' | 'notes' | 'car' | 'donor' | 'engine' | 'massKg' | 'vehicle'>;

/** A box or an engine changed since moves the mass and the balance by less than this; a slider, by more. @source vehicle/same-unit */
const MASS_SHARE = 0.01;
/** @source vehicle/same-unit */
const SHARE = 0.01;
/** @source vehicle/same-unit */
const HEIGHT_MM = 15;

type Wheel = Pick<TyreSize, 'widthMm' | 'aspect' | 'rimIn'>;
/** @source vehicle/same-unit */
const sameSize = (a: Wheel, b: Wheel): boolean => Math.abs(a.widthMm - b.widthMm) < 0.01 && Math.abs(a.aspect - b.aspect) < 0.01 && a.rimIn === b.rimIn;
const onSize = (d: ChassisDesign, end: AxleEnd, size: string): boolean => {
  const { tyreWidthMm: widthMm, tyreAspect: aspect, rimIn } = axleOf(d, end);
  return sameSize({ widthMm: Millimetres(widthMm), aspect, rimIn: Inches(rimIn) }, parseTyreSize(size));
};

/** Read from the design that came and not from the build: what the catalogue has is in the build under its name there. */
export function leftOut(p: PutPerformance, unit: CarUnit): LeftOut[] {
  if ('engine' in unit || 'driveline' in unit) return [];
  const { car } = p;
  if ('brakes' in unit) {
    // Brakes know nothing of their car but its mass and tyres, and those made for another one are fitted anew.
    const massKg = unit.brakes.car === p.donor.id ? drivingMassKg(p.donor) : p.massKg;
    return Math.abs(massKg / p.massKg - 1) > MASS_SHARE ? [{ id: 'mass', car: p.massKg, part: massKg }] : [];
  }
  const out: LeftOut[] = [];
  const part = 'gearbox' in unit ? unit.gearbox : unit.suspension;
  if ('suspension' in unit && unit.suspension.drive !== car.drive) out.push({ id: 'drive', car: car.drive, part: unit.suspension.drive });
  if (Math.abs(part.massKg / p.massKg - 1) > MASS_SHARE) out.push({ id: 'mass', car: p.massKg, part: part.massKg });
  if ('suspension' in unit && Math.abs(unit.suspension.wheelbaseMm - car.body.wheelbaseM * 1000) >= 1) out.push({ id: 'wheelbase', car: car.body.wheelbaseM * 1000, part: unit.suspension.wheelbaseMm });
  if (Math.abs(part.frontShare - car.body.frontShare) > SHARE) out.push({ id: 'split' });
  if ('suspension' in unit) {
    const s = unit.suspension;
    if (Math.abs(s.cgHeightMm - cgHeightM(car) * 1000) > HEIGHT_MM) out.push({ id: 'cg' });
    if (s.tyre !== car.tyre.id || !onSize(s, 'F', car.tyre.size) || !onSize(s, 'R', car.tyre.sizeRear ?? car.tyre.size)) out.push({ id: 'tyres' });
  } else {
    const g = unit.gearbox;
    if (g.tyre !== car.tyre.id || !sameSize(parseTyreSize(g.tyreSize), parseTyreSize(drivenTyreSize(car)))) out.push({ id: 'tyres' });
    if (Math.abs((g.cdA * AIR_DENSITY) / 2 / p.vehicle.roadLoad.c - 1) > SHARE) out.push({ id: 'drag' });
    if (g.engine !== gearboxEngine(p)) out.push({ id: 'engine', part: g.engine });
  }
  return out;
}

/** The build the one opened is compared with: the one before the part came, or its donor as made where there was none. */
export const comparedWith = (before: unknown, donor: string): CarBuild => (before ? resolveBuild(before) : factoryBuild(donor));
