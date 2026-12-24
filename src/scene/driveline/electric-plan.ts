// Where a motor on an axle stands with its reduction and its inverter (stage V6c-electric): the plan DrivelineModel draws
// a car with a motor on one or on each axle from. There is no engine, no gearbox and nothing between the axles, so the
// plan has no centre unit and no shafts, and says so by leaving them empty.
//
// From the record: the wheelbase, the tracks, the tyres, the reduction and the motors' torques, and the inner joints of
// the halfshafts where it has them. Drawn to look right, and listed in `estimated`: which way from its axle a motor lies,
// the gears of the reduction (their product is the record's ratio) and the motors' size.
//
// Layout across the car, mm to the car's right of the differential's middle: the motor on the left, then the gear on the
// differential's case with the pinion that turns it, then the first pair, whose small gear is on the rotor's shaft.
//
// Front-axle frame of the car, like plan.ts.

import type { AxleName, Driveline, DrivenAxle, MotorAxleDef } from '../../drivetrain/driveline-record.ts';
import { type Degrees, type Metres, Millimetres, RAD_PER_DEG } from '../../shared/units.ts';
import { carPoint, type CarBody, type CarPackaging, type Vec3 } from '../../vehicle/car.ts';
import type { ShellCar } from '../car/body-shell.ts';
import { deviceOf, OUTER_JOINT_IN_M, wheelsOf, type AxlePlan, type CarPlan, type DrivePlan, type FinalPlan } from './plan.ts';

/** The records a car with motors on its axles is drawn from: no engine, no gearbox, and as much of a car as has neither. */
export interface ElectricInputs {
  car: Pick<CarBody, 'id' | 'body' | 'tyre' | 'dimensions'>;
  /** `power` is motors. */
  driveline: Driveline;
}

/** A pair of helical gears: the driving teeth first, and the size they are cut to. */
export interface PairPlan {
  teeth: [number, number];
  module: Millimetres;
  helix: Degrees;
  pressureAngle: Degrees;
  faceMm: Millimetres;
  /** Middle of the gears to the car's right of the differential's, mm. */
  rightMm: Millimetres;
}

/** A motor with its first pair of gears; the second pair is the axle's final drive (DrivePlan.final). */
export interface MotorPlan {
  which: AxleName;
  /** The differential's middle, car frame, m: the rest is measured from it, mm forward and up. */
  centre: Vec3;
  counter: [number, number];
  rotor: [number, number];
  first: PairPlan;
  second: PairPlan;
  /** The stack of the stator and the rotor: its ends to the car's right of the differential's middle, mm. */
  stack: [number, number];
  machine: MotorAxleDef['machine'] | null;
}

export interface ElectricPlan extends CarPlan {
  /** By axle, front and rear; null on an axle without a motor. */
  motors: [MotorPlan | null, MotorPlan | null];
}

/**
 * The laminations, mm: the 2010 Prius's MG2 as ORNL measured it (ORNL/TM-2010/253, table 2.7: stator 264/161.9, rotor
 * 160.4, stack 50.8 mm at 207 N·m). A motor of another torque keeps the diameters and gets a longer or a shorter stack,
 * the same assumption that estimates its rotor's inertia (ROTOR_INERTIA_PER_NM, electric.ts).
 */
export const LAMINATIONS = { statorOuter: 132, statorInner: 80.95, rotorOuter: 80.2, stackMm: 50.8, atNm: 207 } as const;
/** How far the windings stand out of the stack at each end, mm. */
export const END_TURN_MM = 26;
/** Clearance and wall of the case round the stator and the gears, mm. */
export const CASE_WALL_MM = 10;
/** The front bulkhead stands at least this far behind the front motor's case, m. */
const BULKHEAD_BEHIND_M = 0.02;

/** Pitch radius of the gear on the differential's case and of the first pair's big one, mm: as drawn. */
const RING_R = 100;
const COUNTER_R = 78;
const HELIX = 25;
const PRESSURE_ANGLE = 20;
/** Teeth of the two small gears: enough not to be undercut, few enough for the reduction. */
const PINION_TEETH: readonly [number, number] = [20, 27];
/** Which way the countershaft lies from the axle, and the rotor from the countershaft, rad over level. */
const COUNTER_UP = (35 * Math.PI) / 180;
const ROTOR_UP = (-10 * Math.PI) / 180;
/** The gears across the car, mm: their middles to the right of the differential's, and their widths. */
const SECOND = { rightMm: Millimetres(40), faceMm: Millimetres(28) };
const FIRST = { rightMm: Millimetres(77), faceMm: Millimetres(22) };
/** Right end of the motor with its windings, clear of the gears beside it, mm. */
const MOTOR_RIGHT_MM = 8;
/** Inner joints of the halfshafts of a car whose record has none, m from the middle [estimate: clear of the gears]. */
const INNER_JOINT_M = 0.16;

/**
 * Teeth of the two pairs of a reduction, driving first: of the small gears allowed, the pairs whose product is nearest
 * to the ratio. A pair shares no divisor, so that every tooth meets every other, and the first pair reduces as much as
 * the second, give or take a tenth.
 */
export function reductionTeeth(ratio: number): [[number, number], [number, number]] {
  if (!(ratio > 4 && ratio < 20)) throw new Error(`a motor's reduction of ${ratio} is not drawn as two pairs of gears`);
  const coprime = (a: number, b: number): boolean => (b ? coprime(b, a % b) : a === 1);
  const [least, most] = PINION_TEETH;
  const each = Math.sqrt(ratio);
  let best: [[number, number], [number, number]] | null = null;
  let off = Number.POSITIVE_INFINITY;
  for (let a = least; a <= most; a++) {
    for (let b = Math.ceil(a * each * 0.95); b <= a * each * 1.05; b++) {
      if (!coprime(a, b)) continue;
      for (let c = least; c <= most; c++) {
        const d = Math.round((ratio * a * c) / b);
        const error = Math.abs((b * d) / (a * c) / ratio - 1);
        if (coprime(c, d) && error < off - 1e-12) [best, off] = [[[a, b], [c, d]], error];
      }
    }
  }
  return best!;
}

/** A pair whose big gear has this pitch radius, mm. */
const pairOf = (teeth: [number, number], bigR: number, at: { rightMm: Millimetres; faceMm: Millimetres }): PairPlan => ({
  teeth, module: ((2 * bigR * Math.cos(HELIX * RAD_PER_DEG)) / teeth[1]) as Millimetres, helix: HELIX as Degrees, pressureAngle: PRESSURE_ANGLE as Degrees, ...at,
});

function motorPlan(which: AxleName, m: MotorAxleDef, ratio: number, centre: Vec3): MotorPlan {
  const [one, two] = reductionTeeth(ratio);
  const first = pairOf(one, COUNTER_R, FIRST);
  const second = pairOf(two, RING_R, SECOND);
  // Both motors lie toward the middle of the car.
  const inward = which === 'front' ? -1 : 1;
  const toCounter = RING_R * (1 + two[0] / two[1]);
  const toRotor = COUNTER_R * (1 + one[0] / one[1]);
  const counter: [number, number] = [inward * toCounter * Math.cos(COUNTER_UP), toCounter * Math.sin(COUNTER_UP)];
  const right = MOTOR_RIGHT_MM - END_TURN_MM;
  return {
    which, centre, counter,
    rotor: [counter[0] + inward * toRotor * Math.cos(ROTOR_UP), counter[1] + toRotor * Math.sin(ROTOR_UP)],
    first, second,
    stack: [right - (LAMINATIONS.stackMm * m.maxNm) / LAMINATIONS.atNm, right],
    machine: m.machine ?? null,
  };
}

/** The second pair as the axle unit draws it: the gear on the case, and the pinion on the countershaft. */
function finalOf(m: MotorPlan): FinalPlan {
  const { teeth, module, helix, pressureAngle, faceMm, rightMm } = m.second;
  return {
    // Cut with their fronts to the car's right, so that the gears' own Z runs along `rightMm`.
    kind: 'helical', teeth, module, helix, pressureAngle, faceMm, shift: [0, 0], ringY: -rightMm / 1000, facesRight: true,
    pinion: [m.counter[0] / 1000, m.counter[1] / 1000],
    shaftMm: [-faceMm / 2 - 12, m.first.rightMm - rightMm + m.first.faceMm / 2 + 8],
  };
}

/**
 * The luggage room under the bonnet stands in for the engine bay a body is drawn round: under the lid, from the
 * windscreen to the nose. The bulkhead is at its cabin end, or behind the front motor where that reaches further back.
 */
export function shellOf(car: ElectricInputs['car'], front: MotorPlan | null): ShellCar {
  const d = car.dimensions;
  if (!d) return { ...car, mount: { position: 'front' } };
  const { bonnetFront, cowl } = d.profile;
  const bay: CarPackaging['bay'] = {
    min: carPoint((cowl[0] + 0.03) as Metres, -0.45 as Metres, (d.groundClearanceM + 0.2) as Metres),
    max: carPoint((bonnetFront[0] - 0.05) as Metres, 0.45 as Metres, (Math.min(bonnetFront[1], cowl[1]) - 0.06) as Metres),
  };
  const behindMotor = front ? front.centre[0] + (front.rotor[0] - LAMINATIONS.statorOuter - CASE_WALL_MM) / 1000 - BULKHEAD_BEHIND_M : bay.min[0];
  return { ...car, mount: { position: 'front' }, packaging: { bay }, bulkheadX: Math.min(bay.min[0], behindMotor) };
}

/** These records are of a car whose axles are turned by motors. */
export const isElectric = (inputs: { driveline: Driveline }): inputs is ElectricInputs => 'motors' in inputs.driveline.power;

/** The plan of a car with a motor on one or on each axle. */
export function planElectric({ car, driveline: d }: ElectricInputs): ElectricPlan {
  if (!('motors' in d.power)) throw new Error(`${d.car}: no motors on its axles`);
  if ((d.link && d.link.kind !== 'none') || d.transfer) throw new Error(`${d.car}: nothing joins two axles with a motor each`);
  const { motors } = d.power;
  // What the core refuses (electric.ts) is not drawn as something else either.
  for (const which of ['front', 'rear'] as const) {
    if (motors[which] && !d[which]) throw new Error(`${d.car}: the ${which} motor turns no axle`);
  }
  const estimated = ['motors'];
  const plans: Record<AxleName, MotorPlan | null> = { front: null, rear: null };

  const drivePlan = (which: AxleName, axle: DrivenAxle, { wheels }: Pick<AxlePlan, 'wheels'>): DrivePlan => {
    const motor = motors[which];
    if (!motor) throw new Error(`${d.car}: the driven ${which} axle has no motor`);
    if (axle.hubRatio !== null || axle.shaft) throw new Error(`${d.car}: a motor on its axle with a shaft or hub reductions is not drawn`);
    const { kind } = axle.device;
    if (kind === 'twin-clutch' || kind === 'superposition') throw new Error(`${d.car}: a ${kind} unit on a motor's axle is not drawn`);
    const known = d.driveline.diffOutputs[which];
    if (!known) estimated.push(`${which}-joints`);
    const joint: Vec3 = known ?? [wheels[0][0], INNER_JOINT_M, wheels[0][2]];
    const centre: Vec3 = [joint[0], 0, joint[2]];
    const plan = motorPlan(which, motor, axle.finalDrive.ratio, centre);
    plans[which] = plan;
    return {
      centre,
      inner: [joint, [joint[0], -joint[1], joint[2]]],
      outer: [[wheels[0][0], wheels[0][1] - OUTER_JOINT_IN_M, wheels[0][2]], [wheels[1][0], wheels[1][1] + OUTER_JOINT_IN_M, wheels[1][2]]],
      final: finalOf(plan),
      pinionBehind: which === 'front',
      flangeM: null,
      ...deviceOf(d, axle.device),
      vectoring: null,
      // The reduction and the differential share the motor's own case (motor-unit.ts).
      inBox: true,
      coupled: false,
      solid: false,
      hub: null,
      freewheel: false,
    };
  };
  const axlePlan = (which: AxleName): AxlePlan => {
    const wheels = wheelsOf(car, which);
    const axle = d[which];
    return { which, ...wheels, drive: axle ? drivePlan(which, axle, wheels) : null };
  };
  const [front, rear] = [axlePlan('front'), axlePlan('rear')];
  return { midX: -car.body.wheelbaseM / 2, front, rear, centre: null, shafts: [], shell: shellOf(car, plans.front), estimated, motors: [plans.front, plans.rear] };
}

/**
 * When the car has to be built anew: two sets of records with the same key are the same drawing. It is made of the plan
 * itself, so whatever a unit adds to its plan is in the key; of the body, only what its shell is drawn from. A motor's
 * power, the car's mass and the inertias change no shape.
 */
export function electricGeometryKey(inputs: ElectricInputs): string {
  const { shell, ...plan } = planElectric(inputs);
  const { id, dimensions, packaging, bulkheadX, body: { wheelbaseM, trackFrontM, trackRearM } } = shell;
  return JSON.stringify([plan, { id, dimensions, packaging, bulkheadX, wheelbaseM, trackFrontM, trackRearM }]);
}
