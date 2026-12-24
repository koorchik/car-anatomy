// The same car with another drive (stage V2c1; drivetrains plan, the launch scene): a pure function from a car's own
// driveline to its counterfactual ones, front, rear, all-wheel with the visitor's split and with the centre locked. The
// last is the plan's "all-wheel drive with the ideal split" (decision 19): on a straight a locked centre turns both
// axles alike and the tyres share the force by their stiffness, that is nearly by their loads, so both axles reach their
// peaks together. No mechanism sets such a split, and none is claimed.
//
// Only the axles change. The body, its mass and its springs, the engine and the gearbox stay, and an axle the car does
// not drive gets a copy of the one it does (its differential, halfshafts and final drive), geared so that the car keeps
// its road speed per engine speed on that axle's tyres. A gearbox that holds the final drive in its case keeps it when it
// moves to the other axle, so on staggered tyres that lane is geared as much shorter as its tyres are smaller (5 % on the
// 911). What a real conversion would weigh and lose is left out: the lanes show what the choice of axles alone does.
//
// A dual-clutch box joins two output shafts at its final drive, so the drive cannot leave between them, as it does in
// another transaxle (withoutFinalDrive). There the centre stands on the box's differential case, as on a cross-engined
// all-wheel drive that takes its rear axle from the front one's ring gear, and the shafts turn at wheel speed. One whose
// drive does leave ahead of the final drive (DctFinalDesc.outputAhead, its spec then names the pair) is as any transaxle.

import type { AwdAxle } from '../drivetrain/awd-car.ts';
import type { AxleName, DrivenAxle, Driveline, InterAxleLink } from '../drivetrain/driveline-record.ts';
import type { GearboxSpec } from '../drivetrain/spec.ts';
import { Metres, Millimetres } from '../shared/units.ts';
import { tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import type { LaunchLane } from './launch-bound.ts';

/** The race's lanes, and the car as made. */
export type K2Lane = LaunchLane | 'own';

/** What a lane needs of the car besides its driveline. */
export interface LaneCar {
  car: CarRecord;
  /** The gearbox's own description, as gearboxSpec gives it. */
  box: Pick<GearboxSpec, 'kind' | 'finalDrive'>;
}

type Shaft = AwdAxle['shaft'];

/** Shafts of an axle that has none of its own [estimates, the WRX STI's sizes]: inside the case, and under the floor. @source drivetrains/missing-shafts */
const CASE_SHAFT = { tubeOuterMm: Millimetres(32), tubeWallMm: Millimetres(6), couplingNmPerRad: null, ujoints: 0, centreBearing: false, lengthM: Metres(0.35) } as const satisfies Shaft;
/** @source drivetrains/missing-shafts */
const FLOOR_SHAFT = { tubeOuterMm: Millimetres(63.5), tubeWallMm: Millimetres(1.6), couplingNmPerRad: null, ujoints: 2, centreBearing: true } as const;
/**
 * The same behind a dual-clutch box, where they turn at wheel speed and carry the wheels' whole torque: tubes about i²
 * times stiffer (i = 3.6, a final drive), whose inertia grows as much, so they swing as the fast ones do.
 * @source drivetrains/missing-shafts
 */
const WHEEL_SPEED_CASE_SHAFT = { ...CASE_SHAFT, tubeOuterMm: Millimetres(60), tubeWallMm: Millimetres(11) } as const satisfies Shaft;
/** @source drivetrains/missing-shafts */
const WHEEL_SPEED_FLOOR_SHAFT = { ...FLOOR_SHAFT, tubeOuterMm: Millimetres(120), tubeWallMm: Millimetres(3) } as const;
/** Share of the wheelbase the shaft to the far axle spans: from a transaxle at one end, or from a gearbox amidships. @source drivetrains/missing-shafts */
const FAR_SHARE = 0.7;
/** @source drivetrains/missing-shafts */
const NEAR_SHARE = 0.35;

/** Two clutches take their drive from the other axle's shaft, which these lanes have not: an open differential stands in their place. */
const withoutTwin = (axle: DrivenAxle): DrivenAxle => (axle.device.kind === 'twin-clutch' ? { ...axle, device: { kind: 'open' } } : axle);

/** The gearbox ends in its own final drive: a dual-clutch one always, a transaxle by its case. */
export const finalDriveInCase = (box: LaneCar['box']): boolean => box.kind === 'dct' || !!box.finalDrive;

/** The shaft under the floor to an axle that had none: from a transaxle at the other end, or from a gearbox amidships. */
export const floorShaft = ({ car, box }: LaneCar): NonNullable<Shaft> => ({
  ...(box.kind === 'dct' && !box.finalDrive ? WHEEL_SPEED_FLOOR_SHAFT : FLOOR_SHAFT), lengthM: Metres(car.body.wheelbaseM * (finalDriveInCase(box) ? FAR_SHARE : NEAR_SHARE)),
});

const other = (axle: AxleName): AxleName => (axle === 'front' ? 'rear' : 'front');

/**
 * The driveline of a lane. `splitFront` is the front share the free centre of 'split' holds; the locked one's gears do
 * not matter. With one driven axle a transfer case goes and its high range moves into the final drive.
 */
export function laneDriveline(own: Driveline, lane: K2Lane, { car, box }: LaneCar, splitFront = 0.5): Driveline {
  if (lane === 'own' || (lane === 'fwd' && own.driven === 'front') || (lane === 'rwd' && own.driven === 'rear')) return own;
  if ('motors' in own.power) throw new Error(`${own.car}: the lanes change the axles behind a gearbox, not motors`);
  const dual = box.kind === 'dct' && !box.finalDrive;
  /** The final drive is in the gearbox's case. */
  const inBox = finalDriveInCase(box);
  const radii = tyreRadiiM(car);
  const from: AxleName = own.driven === 'both' ? 'rear' : own.driven;
  /** An axle of the car: its own, or the other one's copy, geared for this end's tyres unless the box holds its gears. */
  const axle = (end: AxleName, geared = true): DrivenAxle => {
    const mine = own[end];
    if (mine) return withoutTwin(mine);
    const copy = own[other(end)];
    if (!copy) throw new Error(`${own.car}: no driven axle to copy`);
    return { ...copy, shaft: null, finalDrive: geared ? { ...copy.finalDrive, ratio: (copy.finalDrive.ratio * radii[end]) / radii[other(end)] } : copy.finalDrive };
  };
  if (lane === 'fwd' || lane === 'rwd') {
    const end: AxleName = lane === 'fwd' ? 'front' : 'rear';
    const a = axle(end, !inBox);
    const high = own.transfer?.high ?? 1;
    // The way to a front final drive in the gearbox's case is of a car that drives both axles.
    const { frontShaft: _, ...driveline } = own.driveline;
    return {
      ...own, driveline, driven: end, transfer: null, link: null, front: null, rear: null,
      [end]: { ...a, finalDrive: { ...a.finalDrive, ratio: a.finalDrive.ratio * high }, shaft: inBox ? null : (a.shaft ?? own[other(end)]?.shaft ?? null) },
    };
  }
  const link: InterAxleLink = { kind: 'centre', centre: { device: { kind: 'open' }, frontShare: splitFront, lock: true } };
  if (own.driven === 'both') return { ...own, link, front: own.front && withoutTwin(own.front), rear: own.rear && withoutTwin(own.rear) };
  const shaftOf = (end: AxleName): Shaft => {
    const mine = own[end]?.shaft;
    if (mine) return mine;
    if (inBox && end === from) return dual ? WHEEL_SPEED_CASE_SHAFT : CASE_SHAFT;
    return floorShaft({ car, box });
  };
  const both = (end: AxleName): DrivenAxle => {
    const a = axle(end);
    // The dual-clutch box's gears hold the final drive already; what is left is the difference of the tyres.
    const finalDrive = dual ? { ratio: a.finalDrive.ratio / own[from]!.finalDrive.ratio, teeth: null, kind: 'helical' as const } : a.finalDrive;
    return { ...a, finalDrive, shaft: shaftOf(end) };
  };
  return { ...own, driven: 'both', link, front: both('front'), rear: both('rear') };
}

/** Whether a lane runs with its centre locked. */
export const laneLocked = (lane: K2Lane): boolean => lane === 'ideal';
