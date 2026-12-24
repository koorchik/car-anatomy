// A car driven by a motor on one or on each axle, with nothing between them (stage V1d; drivetrains plan, decision 12): no
// crank, no clutch, no gearbox and no centre device, on the same core and the same VehicleStep as every other car.
//
//   motor rotor ─ fixed reduction ─ differential ─ halfshafts ─ wheels      (once per driven axle)
//
// Each axle is the axle draft of final-drive.ts hung on the rotor, its final drive the motor's reduction. The two drafts
// share no member, link, spring or element, so the axles meet only through the road and the body. The motors turn as the
// hybrid's do (power-split-car.ts): a torque on the rotor member, set every step by the control (control/motors.ts).
//
// It takes the body as numbers and not as a CarRecord, which names a catalogue engine; electricBodyOf reads them from any
// CarBody. Main thread, scripts and tests: the page steps it there.

import { type KilogramSquareMetres, type Metres, NewtonMetres, type RadPerS, type Watts } from '../shared/units.ts';
import type { CarBody } from '../vehicle/car.ts';
import type { ChassisPort } from '../vehicle/chassis-port.ts';
import { LongitudinalChassis, longitudinalSpec, type LongitudinalSpec } from '../vehicle/longitudinal.ts';
import { longitudinalOf, tyreFor, type Tyre } from '../vehicle/tyre.ts';
import { VehicleStep } from '../vehicle/vehicle-step.ts';
import { FL, FR, RL, RR, type WheelBus } from '../vehicle/wheel-bus.ts';
import { FRONT, REAR } from './awd.ts';
import { MOTOR_LAG_S, type MotorAxleSpec, type MotorControlSpec } from './control/motors.ts';
import { buildCore, memberIndex, mergeDrafts, type CoreDraft, type DrivetrainCore } from './core.ts';
import type { AxleName, DrivenAxle, Driveline, MotorAxleDef } from './driveline-record.ts';
import {
  axleDraft, CASE_INERTIA, FINAL_DRIVE_EFFICIENCY, PINION_INERTIA, shaftTorsion, SIDE_INERTIA, SIDE_LEFT, SIDE_RIGHT, type AxleParts,
} from './final-drive.ts';
import { REDUCTION_MESHES } from './mesh-efficiency.ts';

/** The rotors: the only members an electric drivetrain adds to the axles'. */
const MOTOR = 'motor';
export const FRONT_MOTOR = FRONT + MOTOR;
export const REAR_MOTOR = REAR + MOTOR;

/**
 * Rotor inertia per N·m of peak torque, kg·m²/(N·m), for a motor whose rotor nobody weighed [estimate: the Prius 3's
 * MG2 from ORNL's teardown, 0.0237 kg·m² at 207 N·m (src/data/gearboxes/power-split.ts); torque and inertia both grow
 * with the length of a rotor of one diameter].
 * @source drivetrains/rotor-inertia
 */
export const ROTOR_INERTIA_PER_NM = NewtonMetres(0.0237 / 207);
export { REDUCTION_MESHES };

/** The body an electric driveline moves: its longitudinal chassis and its tyre. */
export interface ElectricBody {
  /** Shared car id, the driveline's `car`. */
  id: string;
  chassis: LongitudinalSpec;
  tyre: Tyre;
}

/** The body of a car of the site: an electric one's own, or a CarRecord's, to put motors under it. */
export const electricBodyOf = (car: CarBody): ElectricBody => ({ id: car.id, chassis: longitudinalSpec(car), tyre: tyreFor(car) });

/** An electric driveline ready to drive. */
export interface ElectricDrive {
  body: ElectricBody;
  driveline: Driveline;
  /** Null on an axle without a motor. */
  front: AxleParts | null;
  rear: AxleParts | null;
  draft: CoreDraft;
  core: DrivetrainCore;
  /** Per wheel, FL, FR, RL, RR: inertia, kg·m², and rolling radius, m. */
  wheelInertia: Float64Array;
  radius: Float64Array;
  tyre: Tyre;
  control: MotorControlSpec;
}

/** The rotor's inertia, kg·m²: the motor's own figure or the estimate from its torque. */
export const rotorInertia = (m: MotorAxleDef): KilogramSquareMetres => (m.rotorInertia ?? ROTOR_INERTIA_PER_NM * m.maxNm) as KilogramSquareMetres;

/** Throws on a description an electric drivetrain has no place for. */
function motorsOf(d: Driveline): { front: MotorAxleDef | null; rear: MotorAxleDef | null } {
  if (!('motors' in d.power)) throw new Error(`${d.car}: an electric driveline has motors, not a gearbox`);
  const { motors } = d.power;
  for (const name of ['front', 'rear'] as const) {
    const driven = d.driven === 'both' || d.driven === name;
    if (driven !== (motors[name] !== null) || driven !== (d[name] !== null)) {
      throw new Error(`${d.car}: a driven ${name} axle and only it has a motor and its axle's description`);
    }
    const m = motors[name];
    if (m && !(m.maxNm > 0 && m.maxKw > 0 && m.maxRpm > 0 && rotorInertia(m) > 0)) {
      throw new Error(`${d.car}: the ${name} motor needs a positive torque, power, speed and inertia`);
    }
  }
  if (d.link && d.link.kind !== 'none') throw new Error(`${d.car}: nothing links two axles with a motor each`);
  if (d.transfer || d.clutch) throw new Error(`${d.car}: motors take no transfer case and no clutch`);
  return motors;
}

function axleParts(d: Driveline, name: AxleName, axle: DrivenAxle): AxleParts {
  if (axle.shaft) throw new Error(`${d.car}: a motor sits on its axle, without a shaft to it`);
  const { device } = axle;
  // The motors' control (control/motors.ts) steps no clutches and takes the side gears' speed for the wheels'.
  if (device.kind === 'twin-clutch' || device.kind === 'superposition') throw new Error(`${d.car}: a ${device.kind} unit on a motor's axle is not modelled`);
  if (axle.hubRatio !== null) throw new Error(`${d.car}: hub reductions on a motor's axle are not modelled`);
  return {
    ratio: axle.finalDrive.ratio,
    efficiency: FINAL_DRIVE_EFFICIENCY[axle.finalDrive.kind] ** REDUCTION_MESHES,
    differential: device,
    propshaft: null,
    halfshaftStiffness: shaftTorsion(axle.halfshaft.diameterMm, axle.halfshaft.lengthM),
    wheelInertia: d.wheelInertia,
    slots: name === 'front' ? [FL, FR] : [RL, RR],
  };
}

/** One driven axle: the rotor as a member of its own and the axle on it. */
function motorAxleDraft(prefix: string, m: MotorAxleDef, parts: AxleParts): CoreDraft {
  const motor = prefix + MOTOR;
  const members = [{ id: motor, inertia: rotorInertia(m) }];
  const rotor: CoreDraft = { members, links: [], springs: [], elements: [], prefer: [motor], drag: null, meshes: [] };
  return mergeDrafts(rotor, axleDraft(motor, parts, prefix));
}

/** An electric car ready to drive from its body and its driveline (power: motors, link 'none' with two of them). */
export function electricDriveOf(body: ElectricBody, d: Driveline): ElectricDrive {
  if (d.car !== body.id) throw new Error(`the driveline of ${d.car} on the body of ${body.id}`);
  const motors = motorsOf(d);
  const front = d.front && axleParts(d, 'front', d.front);
  const rear = d.rear && axleParts(d, 'rear', d.rear);
  const draft = mergeDrafts(
    ...(front ? [motorAxleDraft(FRONT, motors.front!, front)] : []),
    ...(rear ? [motorAxleDraft(REAR, motors.rear!, rear)] : []),
  );
  const core = buildCore(draft);
  const { chassis } = body;
  const axle = (prefix: string, m: MotorAxleDef | null, parts: AxleParts | null, radius: Metres): MotorAxleSpec | null =>
    m && parts && {
      motor: memberIndex(core, prefix + MOTOR),
      sides: [memberIndex(core, prefix + SIDE_LEFT), memberIndex(core, prefix + SIDE_RIGHT)],
      limits: { maxNm: m.maxNm, maxW: (1000 * m.maxKw) as Watts, maxOmega: ((m.maxRpm * Math.PI) / 30) as RadPerS },
      ratio: parts.ratio,
      radius,
      inertia: (parts.ratio ** 2 * (rotorInertia(m) + PINION_INERTIA) + CASE_INERTIA + 2 * (SIDE_INERTIA + d.wheelInertia)) as KilogramSquareMetres,
    };
  return {
    body, driveline: d, front, rear, draft, core,
    wheelInertia: new Float64Array(4).fill(d.wheelInertia),
    radius: Float64Array.of(chassis.radiusFront, chassis.radiusFront, chassis.radiusRear, chassis.radiusRear),
    tyre: body.tyre,
    control: {
      kind: 'motors',
      front: axle(FRONT, motors.front, front, chassis.radiusFront),
      rear: axle(REAR, motors.rear, rear, chassis.radiusRear),
      layout: { massKg: chassis.roadLoad.massKg, frontShare: chassis.frontShare, cgHeightM: chassis.cgHeightM, wheelbaseM: chassis.wheelbaseM },
      lagS: MOTOR_LAG_S,
    },
  };
}

/**
 * The car standing still, on the longitudinal chassis unless told otherwise; `bus`: the wheels' bus of a chassis that
 * holds its own (RoadChassis). MotorControl.step goes before each step of it.
 */
export function electricVehicle(ed: ElectricDrive, chassis: ChassisPort = new LongitudinalChassis(ed.body.chassis), bus?: WheelBus): VehicleStep {
  const tyre = longitudinalOf(ed.tyre);
  return new VehicleStep({ core: ed.core, chassis, tyres: [tyre, tyre, tyre, tyre], wheelInertia: ed.wheelInertia, propshaft: -1, ...(bus ? { bus } : {}) });
}
