// One edit from a panel, with what it means for the fields that depended on the old value: a disc of another size takes its
// ring and its pads along, a drum its shoes; another booster or pull brings the figures typical of it, and the car's own kind
// the figures it came with; rear drums take the cable, and rear discs back on their car its own parking brake; what needs the
// anti-lock brings it; another fluid is a fresh one. The patch itself wins, as far as it can be built.
//
// This is the only way from a panel into a design; everything ends in resolveBrakes. No t().

import { brakeCarOf } from '../data/brake-cars.ts';
import { carBodyById } from '../data/car-bodies.ts';
import { M, PA_PER_BAR } from '../brakes/units.ts';
import { tyreRadiiM } from '../vehicle/car.ts';
import { paramRange, resolveBrakes, type NumericKey } from './constraints.ts';
import { factoryBrakes, isDonor, typicalParkingShoes, TYPICAL_BOOSTER, TYPICAL_PULL } from './defaults.ts';
import { axleOf, ENDS, parkingShoes, sameDesign, suffixed, type AxleEnd, type AxleParams, type BoosterKind, type BrakeDesign, type ShoeParams } from './design.ts';
import { ColdStatics } from './statics.ts';
import { brakesToSpec, parkParams } from './to-spec.ts';
import type { BodyCarId } from '../data/ids.ts';

type Patch = Partial<BrakeDesign>;

/** Shoes made for another drum, in proportion. */
const shoesFor = (s: ShoeParams, drumMm: number): Pick<ShoeParams, 'pivotMm' | 'armMm'> => ({ pivotMm: (s.pivotMm * drumMm) / s.drumMm, armMm: (s.armMm * drumMm) / s.drumMm });

/** A disc of a share of the size: its ring and the pads in proportion, the thickness as it was. */
const scaled = (a: AxleParams, by: number): Partial<AxleParams> => ({ outerMm: a.outerMm * by, innerMm: a.innerMm * by, radiusMm: a.radiusMm * by, padCm2: a.padCm2 * by * by });

/** The most that a rim lets each brake of an axle be, taken from a donor with other rims. */
function refitted(d: BrakeDesign, end: AxleEnd): Patch {
  const a = axleOf(d, end);
  const disc = paramRange(d, `outerMm${end}`).max;
  const drum = paramRange(d, `drumMm${end}`).max;
  return suffixed({
    ...(a.outerMm > disc && scaled(a, disc / a.outerMm)),
    ...(a.drumMm > drum && { drumMm: drum, ...shoesFor(a, drum) }),
  }, end);
}

/** The same brakes on another donor, made to fit its rims. */
export function onDonor(d: BrakeDesign, car: BodyCarId): BrakeDesign {
  const moved: BrakeDesign = { ...d, car, regen: factoryBrakes(car).regen };
  return fitted({ ...moved, ...refitted(moved, 'F'), ...refitted(moved, 'R') });
}

/** Resolved; parking shoes that the hat has no room for shrink with their proportions. */
function fitted(d: BrakeDesign): BrakeDesign {
  const out = resolveBrakes(d);
  return out.parkDrumMm < d.parkDrumMm ? resolveBrakes({ ...out, ...parkParams(shoesFor(parkingShoes(d), out.parkDrumMm)) }) : out;
}

/** How far before the crossing of the axles a limiter bends, g: a rule and not a figure of a car, as the page's setup has it. */
const KNEE_BEFORE_G = 0.1;

/** The pressure at which a rear limiter should bend on this car: a little before the rear axle becomes the first to lock. */
function limiterBar(d: BrakeDesign): number | null {
  const car = carBodyById(d.car)!;
  const { front, rear } = tyreRadiiM(car);
  const statics = new ColdStatics(brakesToSpec({ ...d, limiter: false }), brakeCarOf(car), { front: M(front), rear: M(rear) });
  const critical = statics.criticalG();
  if (critical === null || critical <= KNEE_BEFORE_G) return null;
  const pressure = statics.rearPressureAt(critical - KNEE_BEFORE_G);
  return pressure === null ? null : Math.round(pressure / PA_PER_BAR);
}

/** What an edit of an axle brings along. */
function axleFollows(was: AxleParams, now: AxleParams): Partial<AxleParams> {
  const out: Partial<AxleParams> = {};
  if (now.outerMm !== was.outerMm) {
    // The pads keep their height, and stay at the edge of the disc.
    out.innerMm = was.innerMm + (now.outerMm - was.outerMm);
    out.radiusMm = was.radiusMm + (now.outerMm - was.outerMm) / 2;
  } else if (now.innerMm !== was.innerMm) out.radiusMm = was.radiusMm + (now.innerMm - was.innerMm) / 4;
  if (now.vanes > 0 && was.vanes === 0) out.cheekMm = CHEEK_OF_VENTED * now.thicknessMm;
  else if (now.vanes > 0 && now.thicknessMm !== was.thicknessMm) out.cheekMm = (was.cheekMm * now.thicknessMm) / was.thicknessMm;
  if (now.calliper === 'floating' && was.calliper === 'fixed' && now.pistons > 2) {
    // Two larger pistons in place of three or four, with the same area.
    out.pistons = 2;
    out.boreMm = was.boreMm * Math.sqrt(now.pistons / 2);
  }
  if (now.drumMm !== was.drumMm) Object.assign(out, shoesFor(was, now.drumMm));
  return out;
}

/** Each cheek of a vented disc over its thickness, as the records have them. */
const CHEEK_OF_VENTED = 0.28;

/** The sizes that others follow; each is read by the limits of the next. */
const LEADING = [...ENDS.flatMap((end) => [`outerMm${end}`, `innerMm${end}`, `thicknessMm${end}`, `drumMm${end}`] as const), 'parkDrumMm'] as const satisfies readonly NumericKey[];

/** The patch with those sizes inside their limits, so that what follows them follows the size that will be built. */
function buildable(d: BrakeDesign, patch: Patch): Patch {
  const now = { ...d, ...patch };
  const out: Partial<Record<NumericKey, number>> = {};
  for (const key of LEADING) {
    if (patch[key] === undefined || !Number.isFinite(patch[key])) continue;
    const { min, max } = paramRange(now, key);
    out[key] = now[key] = Math.min(max, Math.max(min, now[key]));
  }
  return { ...patch, ...out };
}

/** The figures of a booster of a kind on a car: its own if it came with one, else typical ones. */
function boosterFigures(car: BodyCarId, kind: BoosterKind): Patch {
  const own = factoryBrakes(car);
  const typical = TYPICAL_BOOSTER[kind];
  return own.booster === kind ? (Object.fromEntries(Object.keys(typical).map((key) => [key, own[key as keyof typeof own]])) as Patch) : typical;
}

/** The same of what pulls the parking brake. */
function pullFigures(car: BodyCarId, by: BrakeDesign['pullBy']): Patch {
  const { parking, pullBy, pullN, pullRatio } = factoryBrakes(car);
  return parking !== 'calliper' && pullBy === by ? { pullN, pullRatio } : TYPICAL_PULL[by];
}

/** The parking brake that goes with another kind of rear brake: the car's own on its own kind, else what a hand pulls. */
function parkingFor(car: BodyCarId, brakeR: BrakeDesign['brakeR']): Patch {
  const { parking, pullBy, pullN, pullRatio, brakeR: own } = factoryBrakes(car);
  return brakeR === own ? { parking, pullBy, pullN, pullRatio } : { pullBy: 'hand', ...TYPICAL_PULL.hand };
}

/** One edit: a patch of fields of the design, applied with its consequences. */
export function editBrakes(d: BrakeDesign, patch: Patch): BrakeDesign {
  const { car, ...asked } = patch;
  if (car !== undefined && car !== d.car) {
    if (!isDonor(car)) return editBrakes(d, asked);
    // Brakes nobody has touched stay behind: the new donor comes with its own.
    const moved = sameDesign(d, factoryBrakes(d.car)) ? factoryBrakes(car) : onDonor(d, car);
    return Object.keys(asked).length > 0 ? editBrakes(moved, asked) : moved;
  }
  const rest = buildable(d, asked);
  const now: BrakeDesign = { ...d, ...rest };
  const follows: { -readonly [K in keyof BrakeDesign]?: BrakeDesign[K] } = {};
  for (const end of ENDS) Object.assign(follows, suffixed(axleFollows(axleOf(d, end), axleOf(now, end)), end));

  if (now.booster !== d.booster) Object.assign(follows, boosterFigures(d.car, now.booster));
  if (now.pullBy !== d.pullBy) Object.assign(follows, pullFigures(d.car, now.pullBy));
  if (now.parking !== d.parking && now.parking === 'drum-in-disc') Object.assign(follows, parkParams(typicalParkingShoes(now.innerMmR)));
  if (now.brakeR !== d.brakeR) Object.assign(follows, parkingFor(d.car, now.brakeR));
  if (now.parkDrumMm !== d.parkDrumMm) Object.assign(follows, parkParams(shoesFor(parkingShoes(d), now.parkDrumMm)));
  if (now.fluid !== d.fluid) follows.waterPct = 0;
  if ((now.yawDelay && !d.yawDelay) || (now.selectLow && !d.selectLow) || (now.esp && !d.esp)) follows.abs = true;

  let out = fitted({ ...now, ...follows, ...rest });
  if (out.limiter && !d.limiter && rest.limiterBar === undefined) out = resolveBrakes({ ...out, limiterBar: limiterBar(out) ?? out.limiterBar });
  return out;
}
