// What the standing start's driver (src/vehicle/launch-driver.ts) needs of a car, from its drive: one builder for the
// drive page (car-designer/drive.ts) and for the K2 runs of the drivetrains section (drive-layout/k2-runs.ts, stage
// V2c1), so there is one protocol. The figures are those of runs.ts and awd-runs.ts: the launch speed, the shift at the
// rev limit with RUN's pause, the masses the engine spins up besides the car. Main thread: it derives.

import { G } from '../vehicle/constants.ts';
import { drivingMassKg } from '../vehicle/car.ts';
import type { LaunchSpec } from '../vehicle/launch-driver.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';
import { CENTRE_LOCK, overallRatio, RANGE_HIGH, type AwdDrive } from './awd.ts';
import { primaryAxle } from './awd-car.ts';
import { CRANK, gearHeld, isDualClutch, rigidMass, WHEEL_LEFT, type CarDrive } from './car-model.ts';
import { buildCore, type CoreDraft } from './core.ts';
import type { ManualSpec } from './control/manual.ts';
import { launchOmega, RUN, runMasses, slipFor } from './runs.ts';

const WHEEL = (slot: number): string => (slot === 0 ? WHEEL_LEFT : `wheel-${slot}`);

/**
 * runMasses of a car with both axles driven: the mass at the tyres of everything that turns with the car in each gear,
 * the engine included (`locked`) and without it (`down`), over the body and nothing else (every wheel is driven). The
 * road ties the four wheels, so whatever sits between the axles turns with them; `lock` in, a centre with a lock is held.
 */
export function awdRunMasses(ad: AwdDrive): { locked: number[]; down: number[]; body: number } {
  const body = drivingMassKg(ad.car);
  const slots = [FL, FR, RL, RR];
  const r0 = ad.radius[0]!;
  const draft: CoreDraft = {
    ...ad.draft,
    members: [...ad.draft.members, ...slots.map((i) => ({ id: WHEEL(i), inertia: ad.wheelInertia[i]! + (i === 0 ? body * r0 * r0 : 0) }))],
    links: [...ad.draft.links, ...slots.slice(1).map((i): CoreDraft['links'][number] => [[WHEEL(0), r0], [WHEEL(i), -ad.radius[i]!]])],
    springs: ad.draft.springs.map((s) => (s.anchor === undefined || s.anchor >= WHEELS ? s : { id: s.id, a: s.a, b: WHEEL(s.anchor), stiffness: s.stiffness, damping: s.damping })),
  };
  const core = buildCore(draft);
  const own = [RANGE_HIGH, ...(ad.centre.partTime ? [CENTRE_LOCK] : [])].filter((id) => core.elements.ids.includes(id));
  const wheels = { radius: ad.radius, driven: slots };
  return {
    locked: ad.gears.map((_, k) => rigidMass(wheels, core, [...gearHeld(ad, k), ...own])),
    down: ad.gears.map((_, k) => rigidMass(wheels, core, [...gearHeld(ad, k, false), ...own], [CRANK])),
    body,
  };
}

/** When each gear is left and how long the clutch stays open for it; the gearbox designer's ShiftFigures are such. */
export interface LaunchShift {
  rpmBefore: number;
  pauseS: number;
}

/** The driver's data for a drive whose load has the control `control`; `shifts` by gear, the protocol's own by default. */
export function launchSpecOf(d: CarDrive | AwdDrive, control: ManualSpec, shifts: ReadonlyArray<LaunchShift | undefined> = []): LaunchSpec {
  const awd = 'awd' in d ? d : null;
  const one = 'awd' in d ? null : d;
  const masses = awd ? awdRunMasses(awd) : runMasses(one!);
  const m = drivingMassKg(d.car);
  const { frontShare } = d.car.body;
  // The outside ratio and loss: the axle's own, or the driven axle's behind the centre and the transfer case.
  const primary = awd ? (primaryAxle(awd.centre) ?? 'rear') : null;
  const axleRatio = awd ? overallRatio(awd, awd.gears[0]!.name) / awd.gears[0]!.ratio : one!.axle.ratio;
  const front = awd ? (primaryAxle(awd.centre) === null ? awd.centre.frontShare : 0.5) : 0;
  const axleEfficiency = awd ? front * awd.front.efficiency + (1 - front) * awd.rear.efficiency : one!.axle.efficiency;
  const share = awd ? 0.5 : d.car.drive === 'fwd' ? frontShare : 1 - frontShare;
  return {
    driven: awd ? (primary === 'front' ? [FL, FR, RL, RR] : [RL, RR, FL, FR]) : [...one!.driven],
    axleRatio,
    gears: d.gears.map((g, k) => ({
      index: control.gears.findIndex((x) => x.name === g.name),
      efficiency: g.efficiency * axleEfficiency,
      shiftOmega: ((shifts[k]?.rpmBefore ?? d.map.limitRpm - RUN.shiftMarginRpm) * Math.PI) / 30,
      pauseS: shifts[k]?.pauseS ?? RUN.shiftS,
      rotatingKg: masses.locked[k]! - masses.body,
      downKg: masses.down[k]! - masses.body,
    })),
    launchOmega: launchOmega(d),
    spinLoss: { a: d.spinLoss.a, b: d.spinLoss.b },
    peakSlip: slipFor(d, Number.POSITIVE_INFINITY, (m * G * share) / 2),
    ...(isDualClutch(d.box) ? { powerShift: true } : {}),
  };
}
