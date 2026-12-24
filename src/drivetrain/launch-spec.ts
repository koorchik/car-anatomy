// What the standing start's driver (src/vehicle/launch-driver.ts) needs of a car, from its drive: one builder for the
// drive page (car-designer/drive.ts) and for the K2 runs of the drivetrains section (drive-layout/k2-runs.ts, stage
// V2c1), so the two drive alike. The figures are those of runs.ts and awd-runs.ts: the launch speed, the shift at the
// rev limit with RUN's pause, the masses the engine spins up besides the car. Main thread: it derives.

import { CrankRadPerS, type CrankRpm, Kilograms, KilogramSquareMetres, Newtons, RPM_PER_RAD_S, Seconds } from '../shared/units.ts';
import { G } from '../vehicle/constants.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import type { LaunchSpec } from '../vehicle/launch-driver.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import { CENTRE_BIAS_FRONT, CENTRE_BIAS_REAR, CENTRE_FRONT, CENTRE_REAR, freeCentreShare, FRONT, HUB_LOCKS, overallRatio, RANGE_HIGH, REAR, type AwdDrive } from './awd.ts';
import { primaryAxle } from './awd-car.ts';
import { CRANK, gearHeld, isDualClutch, rigidMass, WHEEL_LEFT, type CarDrive } from './car-model.ts';
import { buildCore, type CoreDraft } from './core.ts';
import type { VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { SIDE_LEFT } from './final-drive.ts';
import { launchOmega, RUN, shiftOmega } from './launch-protocol.ts';
import { runMasses, slipFor } from './runs.ts';

/**
 * runMasses of a car with both axles driven: the mass at the tyres of everything that turns with the car in each gear,
 * the engine included (`locked`) and without it (`down`), over the body and nothing else (every wheel is driven). The
 * two axles' shafts turn alike, as they do on a straight road but for a small difference of the tyres, which a locked
 * centre would call no motion at all; so whatever sits between the axles turns with them. Freewheeling hubs with their
 * dogs out leave their axle's shafts standing. An axle a coupling can cut off (AwdAxle.decoupler) is in: the car pulls away
 * and pulls on the throttle, which the coupling's control answers with both axles.
 */
export function awdRunMasses(ad: AwdDrive): { locked: Kilograms[]; down: Kilograms[]; body: Kilograms } {
  const body = drivingMassKg(ad.car);
  // The axle that is always driven first: the mass is counted on its tyres.
  const slots = primaryAxle(ad.centre) === 'front' ? [FL, FR, RL, RR] : [RL, RR, FL, FR];
  const first = slots[0]!;
  const wheel = (slot: number): string => (slot === first ? WHEEL_LEFT : `wheel-${slot}`);
  const r0 = ad.radius[first]!;
  const turns = (slot: number): number => (slot === RL || slot === RR ? ad.rear.ratio : ad.front.ratio);
  const { partTime } = ad.centre;
  const draft: CoreDraft = {
    ...ad.draft,
    members: [...ad.draft.members, ...slots.map((i) => ({ id: wheel(i), inertia: KilogramSquareMetres(ad.wheelInertia[i]! + (i === first ? body * r0 * r0 : 0)) }))],
    links: [...ad.draft.links, ...slots.slice(1).map((i): CoreDraft['links'][number] => [[WHEEL_LEFT, turns(first)], [wheel(i), -turns(i)]])],
    springs: ad.draft.springs.map((s) => (s.anchor === undefined || s.anchor >= WHEELS ? s : { id: s.id, a: s.a, b: wheel(s.anchor), stiffness: s.stiffness, damping: s.damping })),
  };
  const core = buildCore(draft);
  const has = (id: string): boolean => core.elements.ids.includes(id);
  // The plates of a centre with a lock of its own each way (biasDraft) float behind one-way clutches; here they turn with their outputs.
  const own = [RANGE_HIGH, CENTRE_BIAS_FRONT, CENTRE_BIAS_REAR, ...(!partTime || partTime.engaged ? HUB_LOCKS : [])].filter(has);
  const standing = partTime && !partTime.engaged && HUB_LOCKS.some(has) ? (first === FL ? [CENTRE_REAR, REAR + SIDE_LEFT] : [CENTRE_FRONT, FRONT + SIDE_LEFT]) : [];
  const wheels = { radius: ad.radius, driven: slots };
  return {
    locked: ad.gears.map((_, k) => rigidMass(wheels, core, [...gearHeld(ad, k), ...own], standing)),
    down: ad.gears.map((_, k) => rigidMass(wheels, core, [...gearHeld(ad, k, false), ...own], [CRANK, ...standing])),
    body,
  };
}

/** When each gear is left and how long the clutch stays open for it; the gearbox designer's ShiftFigures are such. */
export interface LaunchShift {
  rpmBefore: CrankRpm;
  pauseS: Seconds;
}

/**
 * The wheels the engine turns, the axle that is always driven first: all four, or that axle's alone while a part-time
 * drive starts with its dog open.
 */
export function drivenWheels({ centre }: AwdDrive): readonly number[] {
  const [front, rear] = [[FL, FR], [RL, RR]];
  const [first, second] = primaryAxle(centre) === 'front' ? [front!, rear!] : [rear!, front!];
  return centre.partTime && !centre.partTime.engaged ? first : [...first, ...second];
}

/** The driver's data for a drive on its load (vehicleLoadSpec); `shifts` by gear, the protocol's own by default. */
export function launchSpecOf(d: CarDrive | AwdDrive, { control, driveline }: Pick<VehicleLoadSpec, 'control' | 'driveline'>, shifts: ReadonlyArray<LaunchShift | undefined> = []): LaunchSpec {
  const awd = 'awd' in d ? d : null;
  const one = 'awd' in d ? null : d;
  const masses = awd ? awdRunMasses(awd) : runMasses(one!);
  const m = drivingMassKg(d.car);
  const { frontShare } = d.car.body;
  // The outside ratio and loss: the axle's own, or the driven axle's behind the centre and the transfer case.
  const axleRatio = awd ? overallRatio(awd, awd.gears[0]!.name) / awd.gears[0]!.ratio : one!.axle.ratio;
  const front = awd ? (primaryAxle(awd.centre) === null ? awd.centre.frontShare : 0.5) : 0;
  const axleEfficiency = awd ? front * awd.front.efficiency + (1 - front) * awd.rear.efficiency : one!.axle.efficiency;
  const split = awd && freeCentreShare(awd.centre);
  const share = awd ? 0.5 : d.car.drive === 'fwd' ? frontShare : 1 - frontShare;
  const atLimit = shiftOmega(d);
  return {
    driven: [...(awd ? drivenWheels(awd) : one!.driven)],
    ...(split ? { freeCentre: { front: split, lock: driveline?.lock ?? -1, clutch: driveline?.clutch ?? -1 } } : {}),
    axleRatio,
    gears: d.gears.map((g, k) => ({
      index: control.gears.findIndex((x) => x.name === g.name),
      efficiency: g.efficiency * axleEfficiency,
      shiftOmega: shifts[k] ? CrankRadPerS(shifts[k].rpmBefore / RPM_PER_RAD_S) : atLimit,
      pauseS: Seconds(shifts[k]?.pauseS ?? RUN.shiftS),
      rotatingKg: Kilograms(masses.locked[k]! - masses.body),
      downKg: Kilograms(masses.down[k]! - masses.body),
    })),
    launchOmega: launchOmega(d),
    spinLoss: { a: d.spinLoss.a, b: d.spinLoss.b },
    peakSlip: slipFor(d, Newtons(Number.POSITIVE_INFINITY), Newtons((m * G * share) / 2)),
    ...(isDualClutch(d.box) ? { powerShift: true } : {}),
  };
}
