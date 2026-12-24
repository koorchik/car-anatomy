// A catalogue car as a load on the crank (stage K2c): the plain data VehicleLoad needs, built once on the main thread
// from the car's records, so the audio thread derives nothing. The same CarDrive as the tables and the runs, with the
// crank taken out of the drivetrain: LoadedCrank owns it. A car with both axles driven (AwdDrive, or drivelineDrive of
// any Driveline, stage V2a) goes the same way, with the control of what sits between its axles beside the gearbox's.

import { GEAR_TRIM } from '../audio/gear-trim.ts';
import { fullLoadNm, peakTorque } from '../engine/torque-map.ts';
import { CrankNm, type KilogramSquareMetres, Metres, Newtons, Seconds, type WheelNm } from '../shared/units.ts';
import { brakeFrontShare } from '../vehicle/brake-share.ts';
import { cgHeightM, drivingMassKg } from '../vehicle/car.ts';
import { G } from '../vehicle/constants.ts';
import { longitudinalSpec } from '../vehicle/longitudinal.ts';
import { CRANK_SLOT, type VehicleLoadSpec } from '../vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import { dctControlSpecOf, gearParts, isDualClutch, PROPSHAFT, type CarDrive } from './car-model.ts';
import { shiftMap } from './control/automatic.ts';
import type { DctCarSpec } from './control/dct-car.ts';
import { DCT_SLEEVE_N } from './control/dct.ts';
import type { ManualSpec } from './control/manual.ts';
import {
  CENTRE_CLUTCH, CENTRE_FRONT, CENTRE_HUMP, CENTRE_LOCK, CENTRE_REAR, couplingIds, FRONT, FRONT_SHAFT, HUB_LOCKS, humpOf, overallRatio, primaryRadius, RANGE_HIGH, RANGE_LOW, REAR, REAR_SHAFT, type AwdDrive,
} from './awd.ts';
import { brakeControlSpec } from './control/brakes.ts';
import { NOTHING_BETWEEN, type DrivelineControlSpec, type VectoringAxleSpec } from './control/driveline.ts';
import { vectoringBodyOf } from './control/vectoring.ts';
import type { Driveline } from './driveline-record.ts';
import { anchorCrank, buildCore, elementIndex, memberIndex, type DrivetrainCore } from './core.ts';
import { rattleSpec } from './gear-rattle.ts';
import { whineSpec } from './gear-whine.ts';
import { stableStep } from './modes.ts';
import { RUN } from './launch-protocol.ts';

/**
 * Deceleration the brakes give with the pedal floored, in g [estimate: more than the classic and street tyres hold
 * along the road (TYRE_MU · PEAK_OVER_MU: 0.94 and 1.19), so a floored pedal locks their wheels; the model has no ABS].
 * The semi-slick and the slick hold more, so on them a floored pedal stops short of the limit. No car's own total is in
 * the data.
 * @source gearboxes/floored-brake
 */
export const BRAKE_FLOORED_G = 1.2;

/**
 * Brake torque each wheel holds with the pedal floored, N·m: BRAKE_FLOORED_G of the car's weight at the tyres, split
 * front to rear by the site's one rule (brakeFrontShare), or by `front`, the share of a car whose own brakes the site
 * has on record (src/brakes/force-share.ts).
 */
export function brakeTorques(cd: Pick<CarDrive, 'car' | 'radius'>, front?: number): WheelNm[] {
  const { car } = cd;
  front ??= brakeFrontShare(car.body.frontShare, cgHeightM(car), car.body.wheelbaseM);
  const force = BRAKE_FLOORED_G * drivingMassKg(car) * G;
  const at = (i: number) => (force * (i === FL || i === FR ? front : 1 - front) * cd.radius[i]!) / 2;
  return [at(FL), at(FR), at(RL), at(RR)] as WheelNm[];
}

/**
 * Engine torque under which a dual-clutch box's shift is a power-off one, as a share of the engine's peak [estimate:
 * the torque a light foot holds the car at a steady speed with].
 * @source gearboxes/shift-timing
 */
const POWER_OFF_SHARE = 0.05;

/**
 * The auto clutch's and the lever's data from the derived gearbox, with element indices of `core`. A two-shaft box
 * without its final drive (withoutFinalDrive, the WRX STI's) turns its output against the crank, so its forward gears'
 * ratios are negative here and reverse's positive, as its members turn.
 */
export function manualSpec(cd: CarDrive | AwdDrive, core: DrivetrainCore): ManualSpec {
  const dual = isDualClutch(cd.box) ? cd : null;
  const gears = cd.box.states
    .filter((s) => s.kind === 'gear' && s.ratio !== null)
    .map((s) => {
      const parts = gearParts(cd.box, s);
      const element = cd.draft.elements.find((e) => e.id === parts.element);
      // A dual-clutch box's sleeves are the actuator's: no driver meets their rings.
      const synchro = !dual && element?.kind === 'synchro' ? element.synchro : undefined;
      return { name: s.name, element: elementIndex(core, parts.element), ratio: s.ratio!, ...(synchro ? { synchro } : {}), ...(dual ? { clutch: elementIndex(core, parts.clutch) } : {}) };
    });
  const first = cd.gears[0]!;
  return {
    kind: 'manual',
    clutch: elementIndex(core, first.clutch),
    input: memberIndex(core, cd.box.spec.input),
    output: memberIndex(core, cd.box.spec.output),
    gears,
    sleeveN: Newtons(dual ? DCT_SLEEVE_N : RUN.sleeveN),
    idleRpm: cd.map.idleRpm,
    brakeNm: brakeTorques(cd),
    ...(cd.gearbox.amt ? { amt: { ...cd.gearbox.amt, peakNm: peakTorque(cd.map).nm, limitRpm: cd.map.limitRpm } } : {}),
    ...(dual ? { dct: dctCarSpec(dual, core, gears), clutches: [...new Set(cd.box.spec.elements.filter((e) => e.kind === 'clutch').map((e) => elementIndex(core, e.id)))] } : {}),
  };
}

/** What a dual-clutch box's control unit needs in the car (control/dct-car.ts), with element indices of `core`. */
function dctCarSpec(cd: CarDrive | AwdDrive, core: DrivetrainCore, gears: ManualSpec['gears']): DctCarSpec {
  const control = dctControlSpecOf(cd, core);
  const manual = [...control.gears, control.reverse].map((g) => gears.findIndex((x) => x.name === g.name));
  // With both axles driven no wheel shows the road's speed by itself.
  const driven: readonly number[] = 'awd' in cd ? [FL, FR, RL, RR] : cd.driven;
  const radiusM = 'awd' in cd ? primaryRadius(cd) : cd.radius[cd.driven[0]]!;
  const map = shiftMap({
    ratios: cd.gears.map((g) => g.ratio),
    efficiencies: cd.gears.map((g) => g.efficiency),
    finalDrive: 'awd' in cd ? overallRatio(cd, cd.gears[0]!.name) / cd.gears[0]!.ratio : cd.axle.ratio,
    radiusM: Metres(radiusM),
    idleRpm: cd.map.idleRpm,
    limitRpm: cd.map.limitRpm,
    fullLoadNm: (rpm) => fullLoadNm(cd.map, rpm),
  });
  // Ahead of the final drives the output is a shaft of the box, which turns that much faster and against the crank.
  const ahead = control.gears[0]!.ratio < 0;
  const perOutput = ahead && 'awd' in cd ? (-radiusM * cd.gears[0]!.ratio) / overallRatio(cd, cd.gears[0]!.name) : radiusM;
  const undriven = [FL, FR, RL, RR].filter((i) => !driven.includes(i));
  return {
    ...control, manual, map, radiusM: Metres(perOutput), roadWheels: undriven.length ? undriven as [number, number] : null, roadRadiusM: Metres(cd.radius[undriven[0] ?? RL]!),
    idleRpm: cd.map.idleRpm, limitRpm: cd.map.limitRpm, powerOffNm: CrankNm(POWER_OFF_SHARE * peakTorque(cd.map).nm),
  };
}

/**
 * What the car has between its axles, with indices of `core` (control/driveline.ts): whichever of the elements of awd.ts
 * the core was built with. On a part-time car the lock between the outputs is its dog, with the freewheeling hubs.
 */
export function drivelineControlSpec(ad: AwdDrive, core: DrivetrainCore): DrivelineControlSpec {
  const at = (id: string): number => core.elements.ids.indexOf(id);
  const shaft = (id: string): number => {
    const j = core.springs.ids.indexOf(id);
    if (j < 0) throw new Error(`${ad.car.id}: no shaft ${id} in the drivetrain`);
    return j;
  };
  const device = ad.centre.device;
  let coupling: DrivelineControlSpec['coupling'] = null;
  if (device.kind === 'coupling') {
    const { kind: _, ...def } = device;
    coupling = { def, ids: couplingIds(ad) };
  }
  const hot = humpOf(ad.centre);
  const { partTime } = ad.centre;
  return {
    coupling,
    hump: hot && { def: hot, ids: { element: CENTRE_HUMP, front: CENTRE_FRONT, rear: CENTRE_REAR } },
    range: at(RANGE_HIGH) >= 0 ? { high: elementIndex(core, RANGE_HIGH), low: elementIndex(core, RANGE_LOW) } : null,
    lock: partTime ? -1 : at(CENTRE_LOCK),
    clutch: at(CENTRE_CLUTCH),
    dog: partTime ? elementIndex(core, CENTRE_LOCK) : -1,
    hubs: partTime ? HUB_LOCKS.map(at).filter((e) => e >= 0) : [],
    dogEngaged: partTime?.engaged ?? false,
    shafts: [shaft(FRONT_SHAFT), shaft(REAR_SHAFT)],
  };
}

/** The axles with a clutch for each wheel, for the control that steps them. */
function vectoringSpecs(cd: CarDrive | AwdDrive): VectoringAxleSpec[] {
  if (!('awd' in cd)) {
    const { vectoring: unit, ratio } = cd.axle;
    return unit ? [{ unit, body: vectoringBodyOf(cd.car, cd.driven[0] === FL ? 'front' : 'rear'), prefix: '', ratios: [ratio, ratio] }] : [];
  }
  return ([[cd.front, 'front', FRONT], [cd.rear, 'rear', REAR]] as const).flatMap(([axle, name, prefix]) =>
    axle.vectoring ? [{ unit: axle.vectoring, body: vectoringBodyOf(cd.car, name), prefix, ratios: [cd.front.ratio, cd.rear.ratio] as [number, number] }] : []);
}

/**
 * The car standing in neutral with the clutch up, as plain data that either thread builds a VehicleLoad from. It takes
 * the drive of any driveline (drivelineDrive), with one driven axle or both, and gives it the brakes' control its record has. Behind
 * both the propshaft whose torque reacts on the body is the rear axle's, and the car starts in the high range with its
 * centre open, a part-time one as its record says. An axle with a clutch for each wheel brings its control (control/vectoring.ts).
 */
export function vehicleLoadSpec(cd: CarDrive | AwdDrive): VehicleLoadSpec {
  const core = buildCore(anchorCrank(cd.draft, CRANK_SLOT));
  const control = manualSpec(cd, core);
  // Only a drive built from a Driveline says what its brakes do (OneAxleDrive, TwoAxleDrive).
  const def = (cd as { driveline?: Driveline }).driveline?.brake;
  const vectoring = vectoringSpecs(cd);
  const between = 'awd' in cd ? drivelineControlSpec(cd, core) : def || vectoring.length ? NOTHING_BETWEEN : null;
  return {
    kind: 'vehicle',
    drivetrain: core,
    chassis: { kind: 'longitudinal', core: longitudinalSpec(cd.car) },
    tyres: [cd.tyre, cd.tyre, cd.tyre, cd.tyre],
    wheelInertia: Array.from(cd.wheelInertia) as KilogramSquareMetres[],
    propshaft: core.springs.ids.indexOf('awd' in cd ? REAR_SHAFT : PROPSHAFT),
    control,
    ...(between ? { driveline: { ...between, ...(def ? { brake: brakeControlSpec(cd.car, def) } : {}), ...(vectoring.length ? { vectoring } : {}) } } : {}),
    maxStepS: Seconds(Math.min(0.001, stableStep(core))),
    whine: whineSpec(cd.box, core, control.gears.map((g) => g.name), control.clutch, GEAR_TRIM[cd.car.id] ?? 1, control.gears.map((g) => g.clutch ?? control.clutch)),
    rattle: rattleSpec(cd.box, core),
  };
}
