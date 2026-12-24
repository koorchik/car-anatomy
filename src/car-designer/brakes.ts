// The brakes of a build (brakes plan, stage B8d): the donor's own, or a design of the brake designer put in the car. All
// their figures are that designer's (src/brake-designer/evaluate.ts), on the car as the build has it: its mass, balance
// and tyres, and its engine through its own gears, which pulls it back to speed between two stops. A car as made is that
// designer's own donor (tests/car-build.test.ts), so the two pages show one figure. The stopping distance is not one of them: it is
// limited by the tyres and stays the suspension's (evaluateChassis).
//
// The design is made for the rims of its car. Another car's brakes go in as the brake designer moves them (onDonor):
// scaled down where this car's rims have no room for them. No t().

import { brakeTyresOf } from '../brakes/grip.ts';
import type { HeatCar } from '../brakes/runs/quasi.ts';
import { overrunOf } from '../brakes/runs/overrun.ts';
import type { BrakeSpec } from '../brakes/spec.ts';
import { M } from '../brakes/units.ts';
import { discRoomMm, drumRoomMm, factoryBrakes, rimOfTyre } from '../brake-designer/defaults.ts';
import { axleOf, ENDS, type AxleEnd, type BrakeDesign } from '../brake-designer/design.ts';
import type { BrakeDonor } from '../brake-designer/donor.ts';
import { discKg, evaluateSteps, type BrakePerformance } from '../brake-designer/evaluate.ts';
import { brakesToSpec } from '../brake-designer/to-spec.ts';
import { brakeCarOf } from '../data/brake-cars.ts';
import { brakesOf } from '../data/brake-records.ts';
import { heatCarOf, stopsFrom } from '../data/brake-heat.ts';
import type { GearFigures } from '../gearbox-designer/evaluate.ts';
import type { DesignVehicle } from '../gearbox-designer/vehicle.ts';
import { G, Kilograms, type Millimetres } from '../shared/units.ts';
import { axleOf as cornerOf, isDriven, withAxle, type ChassisDesign } from '../suspension-designer/design.ts';
import { gripChassisFor, steadyLimits } from '../suspension/lap.ts';
import { tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { TYRES, type VehicleSpec } from '../vehicle/vehicle.ts';
import type { CarBuild } from './build.ts';

/** The brakes a build stops with, as the brake designer has them. */
export const brakesOfBuild = (b: Pick<CarBuild, 'donor' | 'brakes'>): BrakeDesign => b.brakes?.design ?? factoryBrakes(b.donor);

/** The brakes the live drive works through: the build's design, or its donor's record; null where the site has only typical ones. */
export const knownSpec = (b: Pick<CarBuild, 'donor' | 'brakes'>): BrakeSpec | null => (b.brakes ? brakesToSpec(b.brakes.design) : (brakesOf(b.donor)?.spec ?? null));

/** The disc or the drum of an axle across, mm. */
const acrossMm = (d: BrakeDesign, end: AxleEnd): Millimetres => (d[`brake${end}`] === 'disc' ? d[`outerMm${end}`] : 2 * d[`drumMm${end}`]) as Millimetres;

/** An axle whose brakes were made smaller for the rims of another car. */
export interface RefittedAxle {
  readonly end: AxleEnd;
  readonly kind: BrakeDesign['brakeF'];
  readonly wasMm: Millimetres;
  readonly nowMm: Millimetres;
}

/**
 * What a change of the donor did to the brakes that stayed in the build: the axles where the new rims took some of the
 * size. Null where no brakes moved.
 */
export function brakesMoved(was: Pick<CarBuild, 'donor' | 'brakes'>, now: Pick<CarBuild, 'donor' | 'brakes'>): readonly RefittedAxle[] | null {
  if (was.donor === now.donor || !was.brakes || !now.brakes) return null;
  const [a, b] = [was.brakes.design, now.brakes.design];
  return ENDS.map((end) => ({ end, kind: b[`brake${end}`], wasMm: acrossMm(a, end), nowMm: acrossMm(b, end) })).filter((x) => Math.round(x.wasMm) !== Math.round(x.nowMm));
}

/** What the discs or drums of each axle weigh more than the donor's, kg, both wheels together [the hats are estimates]. */
export function brakesChange(b: Pick<CarBuild, 'donor' | 'brakes'>): { readonly frontKg: number; readonly rearKg: number } {
  if (!b.brakes) return { frontKg: 0, rearKg: 0 };
  const now = brakesToSpec(b.brakes.design);
  const own = brakesToSpec(factoryBrakes(b.donor));
  return { frontKg: 2 * (discKg(now.front) - discKg(own.front)), rearKg: 2 * (discKg(now.rear) - discKg(own.rear)) };
}

/**
 * The build's chassis with its discs on it: they turn with the wheels, under the springs, so a lighter one leaves the body
 * as heavy as it was. Inboard brakes hang on the body and stay out. The builder's own chassis design (chassisDesign) is
 * without this: it goes to the suspension designer and comes back, and would bring the change twice.
 */
export function carryingBrakes(d: ChassisDesign, b: Pick<CarBuild, 'donor' | 'brakes'>): ChassisDesign {
  const { frontKg, rearKg } = brakesChange(b);
  let out = d;
  for (const [end, kg] of [['F', frontKg], ['R', rearKg]] as const) {
    const { brakeInboard, unsprungKg } = cornerOf(d, end);
    if (kg !== 0 && !(brakeInboard && isDriven(d.drive, end))) out = withAxle(out, end, { unsprungKg: Kilograms(unsprungKg + kg / 2) });
  }
  return out;
}

/** The parts of an evaluated build that its brakes stop. */
export interface StoppedCar {
  readonly build: CarBuild;
  readonly donor: CarRecord;
  readonly car: CarRecord;
  readonly vehicle: VehicleSpec;
  /** The car the gearbox model drives, and its gears. */
  readonly geared: DesignVehicle;
  readonly gears: readonly GearFigures[];
}

/** Which part of the engine's hold each axle has: the free centre gears', or all of it on the axle that is always driven. */
function shares({ build: { driveline }, donor }: StoppedCar): readonly [number, number] {
  if (!driveline) return heatCarOf(donor.id).overrun!.shares;
  const split = (front: number): readonly [number, number] => [front, 1 - front];
  if ('design' in driveline) {
    const { driven, cls, centreSplit, primary } = driveline.design;
    return split(driven !== 'both' ? Number(driven === 'front') : cls === 'permanent' ? centreSplit : Number(primary === 'front'));
  }
  return split(driveline.driven === 'both' ? driveline.frontShare : Number(driveline.driven === 'front'));
}

/** The build's car as the brake designer sees a donor: a dry road, and the build's own tyres. */
export function brakeDonor(p: StoppedCar): BrakeDonor {
  const { donor, car, vehicle, geared, gears } = p;
  const tyre = car.tyre.id;
  const { front, rear } = tyreRadiiM(car);
  const overrun = overrunOf({
    map: geared.map,
    spin: geared.spinLoss,
    gears: gears.map((g, k) => ({ name: String(k + 1), ratio: g.overall, efficiency: g.efficiency })),
    radius: M(geared.radius),
    shares: shares(p),
  });
  const grip = { ...gripChassisFor(car, TYRES[tyre], donor), roadLoad: vehicle.roadLoad, tyres: brakeTyresOf(car, tyre) };
  const heat: HeatCar = { grip, radius: [front, rear], overrun, pull: (v) => overrun.pull(v) };
  return { heat, body: brakeCarOf(car), radii: { front: front, rear: rear }, tyreG: steadyLimits(grip).braking / G, from: stopsFrom(donor.id, heat), roadMu: 1 };
}

/** The figures of brakes on a car, in portions of a few milliseconds. */
export const brakeSteps = (car: BrakeDonor, d: BrakeDesign): Generator<void, BrakePerformance> => evaluateSteps(d, car);

/** How much larger each axle's disc or drum is than the build's tyres leave room for in their rims, mm; 0 where it fits. */
export function brakesOverRimMm(b: Pick<CarBuild, 'donor' | 'brakes'>, car: CarRecord): readonly [number, number] {
  const d = brakesOfBuild(b);
  const over = (k: 0 | 1): number => {
    const { brake, outerMm, drumMm } = axleOf(d, ENDS[k]);
    const rim = rimOfTyre(car.tyre, ENDS[k]);
    return Math.max(0, brake === 'disc' ? outerMm - discRoomMm(rim) : 2 * (drumMm - drumRoomMm(rim)));
  };
  return [over(0), over(1)];
}
