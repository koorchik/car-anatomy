// The tyres of a build: one type for the car, a size for each axle and a cold pressure for each axle. A link says only
// what differs from the car's own, so an old one, which had a type and one size, still means what it meant.
//
// `size` is the axle whose tyre the engine turns (the rear one where both are). A car on four tyres of one size rides on
// it all round until the build names an `other`; a car with a size to each axle keeps its own on the axle not named.
//
// Bounds. Any size a radial is made in builds: what does not fit is a diagnosis. One thing cannot be: axles that gears
// tie together must turn alike, and a car whose engine turns both axles through its own gears was geared for the
// diameters it was made with. How far those may part is what the device between its axles takes (diameterBound). A drive
// the drivetrain designer made is geared for the tyres it stands on, so it has no such bound.

import { DECOUPLED_MISMATCH, GEARED_MISMATCH, PART_TIME_MISMATCH } from '../drivetrain/awd.ts';
import type { Driveline } from '../drivetrain/driveline-record.ts';
import { ownLine } from '../gearbox-designer/line-car.ts';
import { BarGauge, Inches, Millimetres } from '../shared/units.ts';
import { sameDims, usualPressure } from '../tyres/refit.ts';
import { DIAMETER_TOLERANCE, sizeAt, WIDTH_CHANGE, widthRange } from '../tyres/widths.ts';
import type { CarRecord } from '../vehicle/car.ts';
import type { AxleSizes } from '../vehicle/car-tyre.ts';
import type { TyreDims } from '../vehicle/tyre-rating.ts';
import { outerDiameterM, parseTyreSize } from '../vehicle/tyre-size.ts';
import { TYRE_IDS, type TyreId } from '../vehicle/vehicle.ts';
import type { BuildTyre, CarBuild } from './build.ts';
import type { ResolveNote } from './resolve.ts';
import { oneOf } from '../shared/parse.ts';

/** @source vehicle/build-tyre-pressure */
const PRESSURE_CHANGE = 0.6;
/** @source vehicle/build-tyre-pressure */
export const PRESSURE_STEP = 0.1;
/** How far the cold pressure may go from the usual one of the type. */
export const pressureRange = (type: TyreId): { min: BarGauge; max: BarGauge } => {
  const usual = usualPressure(type);
  return { min: tenth(usual - PRESSURE_CHANGE), max: tenth(usual + PRESSURE_CHANGE) };
};
const tenth = (bar: number): BarGauge => BarGauge(Number(bar.toFixed(1)));

/** Whether the tyre and chassis models take a size: a radial of the sizes they were made for. @source vehicle/build-tyre-sizes */
export const validSize = (s: string): boolean => {
  try {
    const t = parseTyreSize(s);
    return t.rimIn >= 10 && t.rimIn <= 24 && t.widthMm >= 125 && t.widthMm <= 355 && t.aspect >= 25 && t.aspect <= 80;
  } catch {
    return false;
  }
};

/** The same tyre, however its size is written (a design keeps numbers, and drops the speed letters). */
export const sameSize = (a: string, b: string): boolean => sameDims(parseTyreSize(a), parseTyreSize(b));

export const sizeText = ({ widthMm, aspect, rimIn }: TyreDims): string => `${widthMm}/${aspect} R${rimIn}`;

/** The donor's tyre size on its driven axle (the rear on four-wheel drive, as the lap takes it). */
export const drivenTyreSize = (car: Pick<CarRecord, 'drive' | 'tyre'>): string => (car.drive === 'fwd' ? car.tyre.size : (car.tyre.sizeRear ?? car.tyre.size));

/** The size of the axle that `size` is not about: the car's own where it has one, else the same all round. */
const otherOf = ({ drive, tyre }: Pick<CarRecord, 'drive' | 'tyre'>, size: string): string => (tyre.sizeRear ? (drive === 'fwd' ? tyre.sizeRear : tyre.size) : size);

/** Everything a build says of its tyres, said out: `car` is the donor on the axles the build drives (carOf). */
export function tyresOf(car: Pick<CarRecord, 'drive' | 'tyre'>, tyre: CarBuild['tyre']): Required<BuildTyre> {
  const { id, size } = tyre ?? { id: car.tyre.id, size: drivenTyreSize(car) };
  const usual = usualPressure(id);
  return { id, size, other: tyre?.other ?? otherOf(car, size), bar: tyre?.bar ?? [usual, usual] };
}

/** The tyres of a build as a car's record has them; the record's own where the sizes and the type are. */
export function tyreRecord(car: Pick<CarRecord, 'drive' | 'tyre'>, tyre: CarBuild['tyre']): CarRecord['tyre'] {
  const { id, size, other } = tyresOf(car, tyre);
  const [front, rear] = car.drive === 'fwd' ? [size, other] : [other, size];
  // A size to each axle where the car, or the build, tells them apart.
  return { ...car.tyre, id, size: front, ...(car.tyre.sizeRear || tyre?.other ? { sizeRear: rear } : {}) };
}

/** Sizes of a car's record, front and rear. */
export const axleDims = ({ size, sizeRear }: CarRecord['tyre']): readonly [TyreDims, TyreDims] => {
  const dims = (s: string): TyreDims => {
    const { widthMm, aspect, rimIn } = parseTyreSize(s);
    return { widthMm, aspect, rimIn };
  };
  return [dims(size), dims(sizeRear ?? size)];
};

/** The sizes a car stands on where they are not those it was made with; null where they are. */
export function changedSizes(now: CarRecord['tyre'], made: CarRecord['tyre']): AxleSizes | null {
  const [a, b] = [axleDims(now), axleDims(made)];
  const at = (k: 0 | 1): TyreDims | null => (sameDims(a[k], b[k]) ? null : a[k]);
  const sizes: AxleSizes = [at(0), at(1)];
  return sizes[0] || sizes[1] ? sizes : null;
}

/** What keeps the two axles' diameters together, and how far they may part, a share. */
export interface DiameterBound {
  readonly by: 'centre-gears' | 'dog' | 'decoupler' | 'clutch';
  readonly share: number;
}

function boundOf({ link }: Pick<Driveline, 'link'>): DiameterBound | null {
  if (!link) return null;
  if (link.kind === 'centre') return { by: 'centre-gears', share: GEARED_MISMATCH };
  if (link.kind === 'dog') return { by: 'dog', share: PART_TIME_MISMATCH };
  // A clutch slips the difference away, and heats up by it.
  return link.kind === 'coupling' && link.coupling.decouple ? { by: 'decoupler', share: DECOUPLED_MISMATCH } : { by: 'clutch', share: DIAMETER_TOLERANCE };
}

/** The bound of a build; null where nothing ties the axles, or where the drive is geared for whatever tyres it gets. */
export function diameterBound({ donor, driveline }: Pick<CarBuild, 'donor' | 'driveline'>): DiameterBound | null {
  const own = driveline ? null : ownLine(donor);
  return own && boundOf(own);
}

/**
 * The tyres of `was` in `next`, a build of the same car on other axles: `size` is about the driven axle, so where that
 * is another one now, the two sizes change places in the link and each tyre stays on its own axle. Not resolved.
 */
export function tyresOnAxles(was: Pick<CarRecord, 'drive' | 'tyre'>, now: Pick<CarRecord, 'drive'>, tyre: CarBuild['tyre']): CarBuild['tyre'] {
  if (!tyre || (was.drive === 'fwd') === (now.drive === 'fwd')) return tyre;
  const { id, size, other, bar } = tyresOf(was, tyre);
  return { id, size: other, other: size, bar };
}

const diameter = (s: string): number => outerDiameterM(parseTyreSize(s));

/** Whether the axles of a car still turn as its gears need them to on these two tyres. */
export function turnAlike(car: Pick<CarRecord, 'drive' | 'tyre'>, size: string, other: string, { share }: DiameterBound): boolean {
  const made = drivenTyreSize(car);
  const was = diameter(made) / diameter(otherOf(car, made));
  return Math.abs(diameter(size) / diameter(other) / was - 1) <= share;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const own = (o: Record<string, unknown>, key: string): unknown => (Object.hasOwn(o, key) ? o[key] : undefined);

/** The pressures a link asks for, within the type's range; null for the usual ones. */
function resolveBar(raw: unknown, type: TyreId): readonly [BarGauge, BarGauge] | null {
  if (!Array.isArray(raw)) return null;
  const { min, max } = pressureRange(type);
  const usual = usualPressure(type);
  const at = (k: 0 | 1): BarGauge => {
    const v: unknown = raw[k];
    return typeof v === 'number' && Number.isFinite(v) ? tenth(Math.min(max, Math.max(min, v))) : usual;
  };
  const bar = [at(0), at(1)] as const;
  return bar[0] === usual && bar[1] === usual ? null : bar;
}

/** The tyres of a build as they can be (resolve.ts): null for the donor's own; `car` is the donor on the build's axles. */
export function resolveTyre(raw: unknown, car: CarRecord, bound: DiameterBound | null, notes: ResolveNote[]): CarBuild['tyre'] {
  if (!isObject(raw)) return null;
  const id = own(raw, 'id');
  const size = own(raw, 'size');
  const known = oneOf(TYRE_IDS, id);
  const fits = typeof size === 'string' && validSize(size);
  // What cannot be read of a tyre is the donor's; what can, stays.
  if (!known || !fits) notes.push({ id: 'tyre' });
  const made = drivenTyreSize(car);
  const type = known ?? car.tyre.id;
  let main = fits && !sameSize(size, made) ? size.trim() : made;
  const asked = own(raw, 'other');
  const usual = otherOf(car, main);
  let other: string | null = null;
  if (asked !== undefined) {
    if (typeof asked !== 'string' || !validSize(asked)) {
      if (known && fits) notes.push({ id: 'tyre' });
    } else if (!sameSize(asked, usual)) {
      if (bound && !turnAlike(car, main, asked, bound)) notes.push({ id: 'tyre-diameter', by: bound.by, share: bound.share });
      else other = asked.trim();
    }
  }
  // A car with a size to each axle keeps the one the link does not name, which may not turn as the new one does.
  if (bound && !other && !turnAlike(car, main, otherOf(car, main), bound)) {
    if (!notes.some((note) => note.id === 'tyre-diameter')) notes.push({ id: 'tyre-diameter', by: bound.by, share: bound.share });
    main = made;
  }
  const bar = resolveBar(own(raw, 'bar'), type);
  if (type === car.tyre.id && main === made && !other && !bar) return null;
  return { id: type, size: main, ...(other ? { other } : {}), ...(bar ? { bar } : {}) };
}

/** The sizes within 40 mm of an axle's own, each of the profile nearest to its diameter, narrowest first. */
export function sizesAround(made: string): readonly { size: string; change: number }[] {
  const factory = parseTyreSize(made);
  const { min, max } = widthRange(factory);
  const out: { size: string; change: number }[] = [];
  for (let change: number = min; change <= max; change += WIDTH_CHANGE.step) {
    const size = change === 0 ? made : sizeText(sizeAt(factory, change as typeof min));
    if (validSize(size)) out.push({ size, change });
  }
  return out;
}

/** Sizes near an axle's own, on its rim or on one an inch to either side, that `fits` takes, narrowest first. @source vehicle/build-tyre-sizes */
export function sizesAlike(made: string, fits: (size: string) => boolean): readonly string[] {
  const { widthMm, rimIn } = parseTyreSize(made);
  const out: string[] = [];
  for (let width: number = widthMm + WIDTH_CHANGE.min; width <= widthMm + WIDTH_CHANGE.max; width += WIDTH_CHANGE.step) {
    for (const rim of [rimIn - 1, rimIn, rimIn + 1]) {
      for (let aspect = 25; aspect <= 80; aspect += 5) {
        const size = sizeText({ widthMm: Millimetres(width), aspect, rimIn: Inches(rim) });
        if (validSize(size) && fits(size)) out.push(size);
      }
    }
  }
  return out;
}
