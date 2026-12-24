// A drivetrain design as DrivelineModel draws it (stage V9b): the donor's records with the design's driveline, and the
// places no record of the donor has, because the donor never had the part. A joint, a propshaft and a take-off that the
// visitor added stand where the section's other cars have theirs, and `added` names them, so the page can say that they
// are drawn and not measured. The figures of the design do not read any of this.
//
// Two shapes the plan (plan.ts) has no picture for are drawn as the nearest one it has:
//   - a clutch that hangs the axle over the gearbox on the far one, and one the design puts behind the gearbox, stand there
//     in the place of the centre gears: the frame then asks for the coupling (`mode`). Only behind a longitudinal box with
//     the front final drive in its case does the plan have a picture of its own for a coupling at the gearbox;
//   - a gearbox with its final drive in its case that turns only the far axle keeps the case and gets a shaft from it;
//   - behind a dual-clutch box the design's shafts turn at wheel speed (k2-lanes.ts), which leaves the axles pairs of 1:1.
//     Both are drawn with the donor's final drive, so whoever turns the shafts takes the ratio of the drawn teeth.
//
// Front-axle frame of the car, as in plan.ts. Main thread and tests.

import { factoryDesign } from '../../drive-layout/designer/constraints.ts';
import { drives, type DrivelineDesign } from '../../drive-layout/designer/design.ts';
import { donorOf, type GearedDonor } from '../../drive-layout/designer/donors.ts';
import { designToDriveline } from '../../drive-layout/designer/to-driveline.ts';
import { hungAxle } from '../../drive-layout/driveline-frame.ts';
import type { AwdAxle, AxleName } from '../../drivetrain/awd-car.ts';
import type { CentreMode } from '../../drivetrain/awd-rig.ts';
import type { Driveline, InterAxleLink } from '../../drivetrain/driveline-record.ts';
import { carEngineSpec } from '../../data/car-engine.ts';
import { buildEngine, type Engine } from '../../engine/kinematics.ts';
import { Metres, Millimetres } from '../../shared/units.ts';
import { carPoint, type CarPoint } from '../../vehicle/car.ts';
import { wheelCentre } from '../../vehicle/packaging.ts';
import { electricGeometryKey, type ElectricInputs } from './electric-plan.ts';
import { drivelineKey } from './plan-key.ts';
import { finalDriveInBox, type DrivelineInputs } from './plan.ts';

/** What is drawn that the donor does not have: an axle's differential, and the shaft along the car. */
export type AddedPart = 'front-axle' | 'rear-axle' | 'shaft';

export interface DesignInputs {
  inputs: DrivelineInputs | ElectricInputs;
  /** The device to show in the centre unit, where it is not the one the drawn link says. */
  mode: CentreMode | null;
  added: readonly AddedPart[];
}

/** Inner joints of an axle that had none, from the car's middle, and a front one's below the wheel's centre, m [as the section's cars have them]. */
const JOINT_Y = 0.15;
const FRONT_JOINT_LOW = 0.03;
/** Where a shaft leaves a transverse gearbox behind the front axle, m, and how high; its middle bearing hangs lower. */
const TAKE_OFF = carPoint(Metres(-0.3), Metres(0), Metres(0.3));
const FLOOR_Z = 0.275;
/** The pinion's flange ahead of a rear axle and behind a front one, m. */
const FLANGE_M = 0.24;
/** A unit ahead of the engine of a car with its engine in the middle, and one ahead of the gearbox of a rear-engined car, m. */
const AHEAD_OF_ENGINE_M = 0.09;
const AHEAD_OF_AXLE_M = 0.42;

/** A shaft on the car's floor as the plan reads it: its joints and its size. */
const SHAFT = { tubeOuterMm: Millimetres(63.5), tubeWallMm: Millimetres(1.6), couplingNmPerRad: null, ujoints: 2, centreBearing: true, lengthM: Metres(1) } as const satisfies AwdAxle['shaft'];

const engines = new Map<string, Engine>();

/** The donor's engine; built once, for every design of the donor. */
function engineOf(id: string): Engine {
  let engine = engines.get(id);
  if (!engine) engines.set(id, (engine = buildEngine(carEngineSpec(id)!)));
  return engine;
}

/** The points of the shaft from the gearbox to the far axle, the gearbox's end first. */
function shaftPoints({ car }: GearedDonor, far: AxleName, joint: CarPoint): CarPoint[] {
  if (far === 'rear') {
    const end = joint[0] + FLANGE_M;
    return [TAKE_OFF, [((TAKE_OFF[0] + end) / 2 - 0.05) as Metres, 0 as Metres, FLOOR_Z as Metres], [end as Metres, 0 as Metres, joint[2]]];
  }
  const engineFront = car.packaging?.crankFront;
  const x = car.mount.position === 'mid' && engineFront ? engineFront[0] + AHEAD_OF_ENGINE_M : -car.body.wheelbaseM + AHEAD_OF_AXLE_M;
  return [[x as Metres, 0 as Metres, (joint[2] + 0.035) as Metres], [(-FLANGE_M) as Metres, 0 as Metres, joint[2]]];
}

function gearedInputs(d: DrivelineDesign, donor: GearedDonor): DesignInputs {
  const { car, box, own } = donor;
  const made = designToDriveline(d);
  const engine = engineOf(car.engine);
  if (made === own) return { inputs: { car, driveline: own, engine, gearbox: box }, mode: null, added: [] };
  const added: AddedPart[] = [];
  const near: AxleName = car.mount.position === 'front' ? 'front' : 'rear';
  const far: AxleName = near === 'front' ? 'rear' : 'front';
  const places = { ...made.driveline.diffOutputs };
  for (const axle of ['front', 'rear'] as const) {
    if (!drives(d, axle) || places[axle]) continue;
    const [x, , z] = wheelCentre(car, axle, 'left');
    places[axle] = [x, JOINT_Y as Metres, (axle === 'front' ? z - FRONT_JOINT_LOW : z) as Metres];
    added.push(`${axle}-axle`);
  }
  let propshaft = made.driveline.propshaft;
  let { front, rear } = made;
  if (drives(d, far) && !propshaft) {
    propshaft = { points: shaftPoints(donor, far, places[far]!) };
    added.push('shaft');
  }
  // One far axle behind a gearbox with its final drive inside: the record has no shaft, the picture needs one.
  if (d.driven === far && finalDriveInBox(box)) {
    const shaft = { ...SHAFT, ujoints: propshaft!.points.length === 3 ? 2 : propshaft!.points.length };
    if (far === 'front') front = front && { ...front, shaft: front.shaft ?? shaft };
    else rear = rear && { ...rear, shaft: rear.shaft ?? own.rear?.shaft ?? shaft };
  }
  if (box.kind === 'dct' && d.driven === 'both') {
    const { finalDrive } = own[near]!;
    front = front && { ...front, finalDrive: front.finalDrive.ratio > 2 ? front.finalDrive : finalDrive };
    rear = rear && { ...rear, finalDrive: rear.finalDrive.ratio > 2 ? rear.finalDrive : finalDrive };
  }
  let { link } = made;
  let mode: CentreMode | null = null;
  let cut: DrivelineInputs['cut'];
  const hung = hungAxle(link);
  const atBox = link?.kind === 'coupling' && link.place === 'gearbox';
  // The only gearbox the plan stands a coupling behind, or takes a way forward from (plan.ts).
  const planned = near === 'front' && !donor.transverse && finalDriveInBox(box);
  if (link && hung && (atBox ? !planned : hung === near)) {
    if (link.kind === 'coupling') {
      mode = 'coupling';
      if (link.decoupler) cut = { axle: hung, side: link.decoupler };
    }
    link = inCentre(link);
  }
  // The donor's own way forward goes from a unit behind its gearbox, so it is there whenever such a unit is.
  const frontShaft = planned && d.driven === 'both' && (hung === null || atBox) ? own.driveline.frontShaft : undefined;
  const driveline: Driveline = { ...made, front, rear, link, driveline: { diffOutputs: places, propshaft, ...(frontShaft ? { frontShaft } : {}) } };
  return { inputs: { car, driveline, engine, gearbox: box, ...(cut ? { cut } : {}) }, mode, added };
}

/** A clutch between the axles as a unit behind the gearbox, in the centre gears' place. */
const inCentre = (link: InterAxleLink): InterAxleLink => ({
  kind: 'centre',
  centre: { device: link.kind === 'centre' ? link.centre.device : { kind: 'open' }, frontShare: 0.5, lock: false },
});

/** What the model of a design is built from. */
export function designInputs(d: DrivelineDesign): DesignInputs {
  const donor = donorOf(d.donor);
  if (donor.kind === 'engine') return gearedInputs(d, donor);
  const added = (['front', 'rear'] as const).filter((axle) => drives(d, axle) && !drives(factoryDesign(d.donor), axle)).map((axle): AddedPart => `${axle}-axle`);
  return { inputs: { car: donor.car, driveline: designToDriveline(d) }, mode: null, added };
}

/** When the model has to be built anew. */
export const designModelKey = ({ inputs, mode }: DesignInputs): string => `${mode ?? ''}|${'engine' in inputs ? drivelineKey(inputs) : electricGeometryKey(inputs)}`;
