// What turns the wheels of a design, for the quasi-static figures (stage V9a): the engine through its gears, or the
// motors. The masses that spin with the car need the whole core (awdRunMasses, runMasses), which takes a few
// milliseconds to build, so they are kept per layout: which axles, what kind of link and of devices, the hubs. The
// settings of a device move no mass, and a layout is built with the donor's settings, so the figures do not depend on
// what the visitor tried before. Main thread. No DOM, no text.

import { overallRatio, primaryRadius } from '../../drivetrain/awd.ts';
import { primaryAxle } from '../../drivetrain/awd-car.ts';
import { isDualClutch } from '../../drivetrain/car-model.ts';
import { motorLimitNm, type MotorAxleSpec } from '../../drivetrain/control/motors.ts';
import { drivelineDrive } from '../../drivetrain/driveline.ts';
import { electricBodyOf, electricDriveOf } from '../../drivetrain/electric.ts';
import { awdRunMasses } from '../../drivetrain/launch-spec.ts';
import { launchOmega, RUN } from '../../drivetrain/launch-protocol.ts';
import { runMasses } from '../../drivetrain/runs.ts';
import { shiftBreaks } from '../../drivetrain/shift-break.ts';
import { Kilograms, Metres, type MetresPerS, Newtons, RadPerS, Seconds } from '../../shared/units.ts';
import { FL } from '../../vehicle/wheel-bus.ts';
import { drivingMassKg } from '../../vehicle/car.ts';
import { factoryDesign, resolveDriveline } from './constraints.ts';
import type { DesignKey, DrivelineDesign } from './design.ts';
import { donorOf, type ElectricDonor, type GearedDonor } from './donors.ts';
import type { GearedPower, MotorPower } from './quasi-launch.ts';
import { designToDriveline } from './to-driveline.ts';

/** The fields that decide what turns; the others are settings of it. */
const LAYOUT_KEYS = ['donor', 'driven', 'cls', 'primary', 'dogEngaged', 'centreDevice', 'centreLock', 'couplingMode', 'deviceF', 'deviceR', 'low', 'hub'] as const satisfies readonly DesignKey[];
/** @source drivetrains/numerics */
const KEPT = 64;

/** An engine's power with the mass that turns with it in each gear, over the car's own, kg. */
type Layout = Omit<GearedPower, 'masses'> & { spinning: { locked: Kilograms[]; down: Kilograms[]; body: Kilograms }; frontLoss: number; rearLoss: number };
const layouts = new Map<string, Layout>();

function layoutOf(d: DrivelineDesign, donor: GearedDonor): Layout {
  const key = LAYOUT_KEYS.map((k) => d[k]).join(' ');
  const known = layouts.get(key);
  if (known) return known;
  const bare = resolveDriveline({ ...factoryDesign(d.donor), ...Object.fromEntries(LAYOUT_KEYS.map((k) => [k, d[k]])) });
  const drive = drivelineDrive({ car: donor.car, driveline: designToDriveline(bare), gearbox: donor.gearbox, map: donor.map });
  const awd = 'awd' in drive ? drive : null;
  const one = 'awd' in drive ? null : drive;
  const masses = awd ? awdRunMasses(awd) : runMasses(one!);
  const over = (list: readonly number[]): Kilograms[] => list.map((kg) => Kilograms(kg - drivingMassKg(donor.car)));
  const first = drive.gears[0]!;
  const layout: Layout = {
    kind: 'engine',
    map: drive.map,
    launchOmega: launchOmega(drive),
    spinLoss: drive.spinLoss,
    gears: drive.gears,
    outside: awd ? overallRatio(awd, first.name) / first.ratio : one!.axle.ratio,
    outsideEfficiency: 1,
    frontLoss: awd ? awd.front.efficiency : one!.axle.efficiency,
    rearLoss: awd ? awd.rear.efficiency : one!.axle.efficiency,
    radiusM: Metres(awd ? primaryRadius(awd) : drive.radius[one!.driven[0]]!),
    byFront: awd ? primaryAxle(awd.centre) === 'front' : one!.driven[0] === FL,
    powerShift: isDualClutch(drive.box),
    breaks: shiftBreaks(drive, RadPerS((drive.map.limitRpm - RUN.shiftMarginRpm) * (Math.PI / 30)), Seconds(RUN.shiftS), Newtons(RUN.sleeveN)),
    spinning: { locked: over(masses.locked), down: over(masses.down), body: Kilograms(masses.body - drivingMassKg(donor.car)) },
  };
  if (layouts.size >= KEPT) layouts.delete(layouts.keys().next().value!);
  layouts.set(key, layout);
  return layout;
}

/** The engine's power in the design's car of `massKg`; `frontShare` weighs the two final drives' losses, as the runs do. */
export function gearedPower(d: DrivelineDesign, donor: GearedDonor, massKg: Kilograms, frontShare: number): GearedPower {
  const { spinning, frontLoss, rearLoss, ...layout } = layoutOf(d, donor);
  return {
    ...layout,
    outsideEfficiency: frontShare * frontLoss + (1 - frontShare) * rearLoss,
    masses: { locked: spinning.locked.map((kg) => Kilograms(massKg + kg)), down: spinning.down.map((kg) => Kilograms(massKg + kg)), body: Kilograms(massKg + spinning.body) },
  };
}

/** The motors' power in the design's car of `massKg`. */
export function motorPower(d: DrivelineDesign, donor: ElectricDonor, massKg: Kilograms): MotorPower {
  const drive = electricDriveOf(electricBodyOf(donor.car), designToDriveline(d));
  const { front, rear } = drive.control;
  const force = (axle: MotorAxleSpec | null, efficiency: number) => (v: MetresPerS): Newtons =>
    Newtons(axle ? (motorLimitNm(axle.limits, RadPerS((v * axle.ratio) / axle.radius), 1) * axle.ratio * efficiency) / axle.radius : 0);
  // The wheels of an axle without a motor spin up with the car on its tyres' account.
  const turned = (axle: MotorAxleSpec | null): number => (axle ? axle.inertia / axle.radius ** 2 : 0);
  const idle = ([front, rear] as const).reduce((kg, axle, i) => kg + (axle ? 0 : (2 * drive.wheelInertia[2 * i]!) / drive.radius[2 * i]! ** 2), 0);
  return {
    kind: 'motors',
    frontN: force(front, drive.front?.efficiency ?? 1),
    rearN: force(rear, drive.rear?.efficiency ?? 1),
    spinning: { front: Kilograms(turned(front)), rear: Kilograms(turned(rear)), body: Kilograms(massKg + idle) },
  };
}

export const powerOf = (d: DrivelineDesign, massKg: Kilograms, frontShare: number): GearedPower | MotorPower => {
  const donor = donorOf(d.donor);
  return donor.kind === 'motors' ? motorPower(d, donor, massKg) : gearedPower(d, donor, massKg, frontShare);
};
