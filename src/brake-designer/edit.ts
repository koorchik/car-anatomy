// One edit from a panel, with what it means for the fields that depended on the old value: a disc of another size takes its
// ring and its pads along, a drum its shoes; another kind of brake, booster or pull brings the figures typical of it; rear
// drums take the cable; what needs the anti-lock brings it; another fluid is a fresh one. The patch itself always wins.
//
// This is the only way from a panel into a design; everything ends in resolveBrakes. No t().

import { brakeCarOf } from '../data/brake-cars.ts';
import { carBodyById } from '../data/car-bodies.ts';
import { M, PA_PER_BAR } from '../brakes/units.ts';
import { tyreRadiiM } from '../vehicle/car.ts';
import { paramRange, resolveBrakes } from './constraints.ts';
import { factoryBrakes, isDonor, typicalParkingShoes, TYPICAL_BOOSTER, TYPICAL_PULL } from './defaults.ts';
import { axleOf, ENDS, parkingShoes, sameDesign, suffixed, type AxleEnd, type AxleParams, type BrakeDesign, type ShoeParams } from './design.ts';
import { ColdStatics } from './statics.ts';
import { brakesToSpec, parkParams } from './to-spec.ts';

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
export function onDonor(d: BrakeDesign, car: string): BrakeDesign {
  const moved: BrakeDesign = { ...d, car, regen: factoryBrakes(car).regen };
  return resolveBrakes({ ...moved, ...refitted(moved, 'F'), ...refitted(moved, 'R') });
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
  const pressure = statics.pressureAt(critical - KNEE_BEFORE_G);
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

/** One edit: a patch of fields of the design, applied with its consequences. */
export function editBrakes(d: BrakeDesign, patch: Patch): BrakeDesign {
  const { car, ...rest } = patch;
  if (car !== undefined && car !== d.car) {
    if (!isDonor(car)) return editBrakes(d, rest);
    // Brakes nobody has touched stay behind: the new donor comes with its own.
    const moved = sameDesign(d, factoryBrakes(d.car)) ? factoryBrakes(car) : onDonor(d, car);
    return Object.keys(rest).length > 0 ? editBrakes(moved, rest) : moved;
  }
  const now: BrakeDesign = { ...d, ...rest };
  const follows: { -readonly [K in keyof BrakeDesign]?: BrakeDesign[K] } = {};
  for (const end of ENDS) Object.assign(follows, suffixed(axleFollows(axleOf(d, end), axleOf(now, end)), end));

  if (now.booster !== d.booster) Object.assign(follows, TYPICAL_BOOSTER[now.booster]);
  if (now.pullBy !== d.pullBy) Object.assign(follows, TYPICAL_PULL[now.pullBy]);
  if (now.parking !== d.parking && now.parking === 'drum-in-disc') Object.assign(follows, parkParams(typicalParkingShoes(now.innerMmR)));
  if (now.brakeR !== d.brakeR) Object.assign(follows, { pullBy: 'hand' }, TYPICAL_PULL.hand);
  if (now.parkDrumMm !== d.parkDrumMm) Object.assign(follows, parkParams(shoesFor(parkingShoes(d), now.parkDrumMm)));
  if (now.fluid !== d.fluid) follows.waterPct = 0;
  if ((now.yawDelay && !d.yawDelay) || (now.selectLow && !d.selectLow) || (now.esp && !d.esp)) follows.abs = true;

  let out = resolveBrakes({ ...now, ...follows, ...rest });
  // The hat has shrunk under the parking shoes: they keep their proportions.
  if (out.parkDrumMm < now.parkDrumMm) out = resolveBrakes({ ...out, ...parkParams(shoesFor(parkingShoes(now), out.parkDrumMm)) });
  if (out.limiter && !d.limiter && rest.limiterBar === undefined) out = resolveBrakes({ ...out, limiterBar: limiterBar(out) ?? out.limiterBar });
  return out;
}
