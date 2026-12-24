// Any driveline of the site as a drivetrain the solver steps (stage V1a; the drivetrains plan's description of a
// driveline): the plain description (driveline-record.ts, re-exported here with its adapters) turned into the core's
// drafts, the same ones carDriveOf (car-model.ts) and awdDriveOf (awd.ts) merge for DriveCar and AwdCar. A car whose
// description came from one of those records gets the core it always had, bit for bit (tests/driveline.test.ts).
//
//   gearbox ─ launch ┬─ one driven axle: the axle draft on the gearbox output
//                    └─ both: transfer case and centre device (centreDraft), then an axle draft per output
//
// What a driveline drives is the description's, not the car record's: `driven` may differ from CarRecord.drive, which is
// how the section compares one car with another car's layout. The drive then carries the car's record with `drive` set to
// the description's (carOn), since its readers ask the record which wheels are driven. drivelineDrive returns a CarDrive or an AwdDrive, so what
// takes those today (the rigs, runs.ts and awd-runs.ts, the car's load) takes any driveline.
//
// Main thread, scripts and tests: it derives the gearbox (topology.ts). Code that must stay light, or runs in the
// worklet, imports driveline-record.ts or types alone.

import { peakTorque, type EngineTorqueMap } from '../engine/torque-map.ts';
import type { KilogramSquareMetres, NewtonMetresPerRad } from '../shared/units.ts';
import { tyreRadiiM, type CarRecord } from '../vehicle/car.ts';
import { tyreFor } from '../vehicle/tyre.ts';
import { FL, FR, RL, RR } from '../vehicle/wheel-bus.ts';
import {
  addLash, centreDraft, CENTRE_FRONT, CENTRE_REAR, checkAxles, decouplerOf, drivenRatio, freewheels, FRONT, REAR, withoutFinalDrive, type AwdDrive, type AwdDriveOptions,
} from './awd.ts';
import type { AwdAxle, CentreDef } from './awd-car.ts';
import { gearParts, isDualClutch, type CarDrive, type CarDriveOptions, type CarGear } from './car-model.ts';
import { gearboxSpec, type GearboxRecord } from './catalogue.ts';
import { buildCore, engineLaunch, gearboxDraft, gearLossDraft, launchDraft, mergeDrafts, type CoreDraft, type LaunchParts } from './core.ts';
import { awdCarOf, driveCarOf, type DrivenAxles, type Driveline } from './driveline-record.ts';
import { DISC_DAMPER, DMF_DAMPER, dryClutch, MANUAL_SPIN_LOSS } from './elements.ts';
import {
  axleDraft, axleRatio, FINAL_DRIVE_EFFICIENCY, hubParts, lashOf, PROPSHAFT_FITTINGS, seriesStiffness, shaftTorsion, tubeInertia, tubeTorsion, type AxleParts,
} from './final-drive.ts';
import type { DamperDef, DifferentialDef, FrictionDef } from './spec.ts';
import { buildGearbox, type Gearbox } from './topology.ts';
import { checkTwinClutches } from './vectoring-axle.ts';

export * from './driveline-record.ts';

/** The records a driveline's drive is built from; the caller finds them by the car's id (src/data/). */
export interface DrivelineRecords {
  car: CarRecord;
  driveline: Driveline;
  gearbox: GearboxRecord;
  /** The engine's torque map, catalogueTorqueMap of the car's engine. */
  map: EngineTorqueMap;
}

/** What stands between the engine and the gearbox when it is not the driveline's own: a design's clutch and damper (stage V3a2). */
export interface LaunchOptions {
  clutch?: FrictionDef;
  damper?: DamperDef;
  /** LaunchParts.engineInertia and discHub, where the design counts the clutch disc whole (vehicle.ts designLaunch). */
  engineInertia?: KilogramSquareMetres;
  discHub?: KilogramSquareMetres;
}

/** What drivelineDraft puts together: the parts sized from the records. An axle that is not driven is null. */
export interface DrivelineParts {
  /** The gearbox as the drivetrain runs it: with both axles driven a transaxle's own final drive is taken out (withoutFinalDrive). */
  box: Gearbox;
  launch: LaunchParts;
  /** The device between the axles; null with one driven axle. */
  centre: CentreDef | null;
  front: AxleParts | null;
  rear: AxleParts | null;
}

/** A driveline with one driven axle, ready to drive: all of a CarDrive and the description it came from. */
export interface OneAxleDrive extends CarDrive {
  driveline: Driveline;
}

/** A driveline with both axles driven, ready to drive: all of an AwdDrive and the description it came from. */
export interface TwoAxleDrive extends AwdDrive {
  driveline: Driveline;
}

/** Which way the gearbox output turns when the car goes forward, ±1: a two-shaft box without its final drive turns against the crank. */
function forwardOf(box: Gearbox, gearboxId: string): number {
  const first = box.states.find((s) => s.name === '1');
  if (!first?.ratio) throw new Error(`gearbox ${gearboxId} has no first gear`);
  return Math.sign(first.ratio);
}

/**
 * The drafts of a driveline, merged: the launch, the gearbox with its losses, and either the axle on the gearbox output
 * or the transfer case, the centre device and both axles. The order is that of carDriveOf and awdDriveOf, since the
 * base coordinates, and so the last bits of every step, follow it.
 */
export function drivelineDraft(d: Driveline, p: DrivelineParts): CoreDraft {
  const { input, output } = p.box.spec;
  const head = [launchDraft(input, p.launch), gearboxDraft(p.box), gearLossDraft(p.box)];
  const dir = forwardOf(p.box, p.box.spec.id);
  if (d.driven === 'both') {
    if (!p.centre || !p.front || !p.rear) throw new Error(`${d.car}: two driven axles need both axles' parts and the device between them`);
    return mergeDrafts(...head, centreDraft(output, dir, p.centre, d.transfer), axleDraft(CENTRE_FRONT, p.front, FRONT), axleDraft(CENTRE_REAR, p.rear, REAR));
  }
  const axle = p[d.driven];
  if (!axle) throw new Error(`${d.car}: the driven ${d.driven} axle has no parts`);
  if (dir < 0) throw new Error(`${d.car}: gearbox ${p.box.spec.id} turns the axle backwards in first`);
  return mergeDrafts(...head, axleDraft(output, axle));
}

/**
 * An axle sized from its record: the shaft as a tube with its coupling in series, the final drive's loaded loss. `ratio`
 * is the pinion's to the wheels (axleRatio, drivenRatio); a final drive in the gearbox leaves only the hubs' of it.
 */
function axleParts(axle: Omit<AwdAxle, 'shaft'> & { shaft: AwdAxle['shaft'] | null }, ratio: number, wheelInertia: number, slots: [number, number], inBox = false): AxleParts {
  const s = axle.shaft;
  const tube = s ? tubeTorsion(s.tubeOuterMm, s.tubeWallMm, s.lengthM) : 0 as NewtonMetresPerRad;
  return {
    ratio: inBox ? (axle.hubRatio ?? 1) : ratio,
    ...hubParts(axle),
    efficiency: inBox ? 1 : FINAL_DRIVE_EFFICIENCY[axle.finalDrive.kind],
    ...(inBox ? { inBox } : {}),
    differential: axle.differential,
    ...(axle.vectoring ? { vectoring: axle.vectoring } : {}),
    propshaft: s && {
      stiffness: s.couplingNmPerRad === null ? tube : seriesStiffness(tube, s.couplingNmPerRad),
      inertia: (tubeInertia(s.tubeOuterMm, s.tubeWallMm, s.lengthM) + 2 * PROPSHAFT_FITTINGS) as KilogramSquareMetres,
    },
    halfshaftStiffness: shaftTorsion(axle.halfshaft.diameterMm, axle.halfshaft.lengthM),
    wheelInertia: wheelInertia as KilogramSquareMetres,
    slots,
  };
}

/** What an axle shares its torque by: its own device, or another differential in place of all of it. */
const deviceOf = (own: Pick<AwdAxle, 'differential' | 'vectoring'>, other?: DifferentialDef): Pick<AwdAxle, 'differential' | 'vectoring'> =>
  other ? { differential: other, vectoring: undefined } : { differential: own.differential, vectoring: own.vectoring };

/** The engine, the damper and the clutch: a dual-clutch box has its clutches in its case, behind a dual-mass flywheel. */
function launchParts(d: Driveline, box: Gearbox, map: EngineTorqueMap, o: LaunchOptions = {}): LaunchParts {
  const dual = isDualClutch(box);
  if (dual !== (d.clutch === null)) throw new Error(`${d.car}: a dual-clutch box and only it takes its clutches from the gearbox record`);
  let clutch: LaunchParts['clutch'] = null;
  if (d.clutch) {
    clutch = dryClutch(peakTorque(map).nm, d.clutch.outerMm, d.clutch.innerMm);
    if (d.clutch.clampN !== null) clutch.clampN = d.clutch.clampN;
    if (o.clutch) clutch = o.clutch;
  }
  const damper = o.damper ?? (dual ? DMF_DAMPER : DISC_DAMPER);
  // A design that counts the disc whole brings its own parts of it.
  if (o.discHub !== undefined) return { engineInertia: o.engineInertia ?? map.inertia, damper, clutch, discHub: o.discHub };
  return engineLaunch(o.engineInertia ?? map.inertia, damper, clutch);
}

/**
 * The gears that take the car forward, first first, with the magnitude of the box's own ratio. The creeper of a box that
 * has one (GearboxSpec.crawler) stands apart: a run starts in first and never shifts into it.
 */
function forwardGears(box: Gearbox, dir: number): { gears: CarGear[]; crawler?: CarGear } {
  const all = box.states
    .filter((s) => s.kind === 'gear' && s.ratio !== null && dir * s.ratio > 0)
    .map((s) => ({ name: s.name, ...gearParts(box, s), ratio: Math.abs(s.ratio!), efficiency: s.efficiency ?? 1 }));
  const crawler = all.find((g) => g.name === box.spec.crawler);
  return crawler ? { gears: all.filter((g) => g !== crawler), crawler } : { gears: all };
}

const DRIVE_OF: Record<DrivenAxles, CarRecord['drive']> = { front: 'fwd', rear: 'rwd', both: 'awd' };

/**
 * The car on the axles its driveline drives: the record itself when it says the same, else a copy with that `drive`. The
 * runs, the differential's limit grade and the shunt's modes take the driven wheels' load and track by CarRecord.drive.
 */
const carOn = (car: CarRecord, driven: DrivenAxles): CarRecord => (car.drive === DRIVE_OF[driven] ? car : { ...car, drive: DRIVE_OF[driven] });

/** What both kinds of drive share, from the records and the merged drafts. */
function common(records: DrivelineRecords, p: DrivelineParts) {
  const { driveline, gearbox, map } = records;
  const car = carOn(records.car, driveline.driven);
  const draft = drivelineDraft(driveline, p);
  const r = tyreRadiiM(car);
  const j = driveline.wheelInertia;
  return {
    car, driveline, gearbox, box: p.box, map, launch: p.launch, spinLoss: p.box.spec.spinLoss ?? MANUAL_SPIN_LOSS, draft, core: buildCore(draft),
    wheelInertia: Float64Array.of(j, j, j, j),
    radius: Float64Array.of(r.front, r.front, r.rear, r.rear),
    tyre: tyreFor(car),
    ...forwardGears(p.box, forwardOf(p.box, gearbox.id)),
  };
}

const checkRecords = ({ car, driveline: d, gearbox }: DrivelineRecords): void => {
  if (d.car !== car.id) throw new Error(`the driveline of ${d.car} on the body of ${car.id}`);
  if (!('gearbox' in d.power) || d.power.gearbox !== gearbox.id) throw new Error(`${d.car}: gearbox ${gearbox.id} is not the driveline's`);
};

/** A driveline with one driven axle ready to drive, with carDriveOf's options (car-model.ts). */
export function oneAxleDrive(records: DrivelineRecords, o: CarDriveOptions & LaunchOptions = {}): OneAxleDrive {
  const { driveline: d, gearbox, map } = records;
  const drive = driveCarOf(d);
  checkRecords(records);
  const own = d.driven === 'front' ? d.front! : d.rear!;
  const box = buildGearbox(gearboxSpec(gearbox));
  // A transaxle's final drive is in its case (spec.finalDrive), so the axle starts at the side gears.
  const inBox = !!box.spec.finalDrive || isDualClutch(box);
  if (inBox && own.shaft) throw new Error(`${d.car}: a transaxle drives its wheels without a propshaft`);
  const driven: [number, number] = d.driven === 'front' ? [FL, FR] : [RL, RR];
  const shaft = o.propshaft === false ? null : own.shaft;
  const parts = { finalDrive: own.finalDrive, halfshaft: own.halfshaft, shaft, ...deviceOf(drive, o.differential), ...(own.hubRatio === null ? {} : { hubRatio: own.hubRatio }) };
  const axle = axleParts(parts, axleRatio(parts), d.wheelInertia, driven, inBox);
  const lashScale = o.lashScale ?? 0;
  if (lashScale > 0) axle.lash = lashOf(axle.ratio, axle.propshaft !== null, lashScale);
  const p: DrivelineParts = { box, launch: launchParts(d, box, map, o), centre: null, front: null, rear: null, [d.driven]: axle };
  return { ...common(records, p), drive, axle, driven };
}

/** A driveline with both axles driven ready to drive, in the transfer case's neutral until a range is set, with awdDriveOf's options (awd.ts). */
export function twoAxleDrive(records: DrivelineRecords, o: AwdDriveOptions & LaunchOptions = {}): TwoAxleDrive {
  const { car, driveline: d, gearbox, map } = records;
  const awd = awdCarOf(d);
  checkRecords(records);
  const box = buildGearbox(withoutFinalDrive(gearboxSpec(gearbox)));
  const centre: CentreDef = { ...awd.centre, ...o.centre };
  const roll = tyreRadiiM(car);
  checkAxles(d.car, awd, centre, roll.front / roll.rear);
  const front = axleParts({ ...awd.front, ...deviceOf(awd.front, o.frontDifferential), freewheelHubs: freewheels(awd.front, centre), decoupler: decouplerOf(awd.front, centre) }, drivenRatio(awd.front, 'front', centre), d.wheelInertia, [FL, FR]);
  const rear = axleParts({ ...awd.rear, ...deviceOf(awd.rear, o.rearDifferential), ...(o.rearUnit ? { vectoring: o.rearUnit } : {}), freewheelHubs: freewheels(awd.rear, centre), decoupler: decouplerOf(awd.rear, centre) }, drivenRatio(awd.rear, 'rear', centre), d.wheelInertia, [RL, RR]);
  checkTwinClutches(d.car, centre.device, front.vectoring, rear.vectoring);
  addLash([front, rear], o.lashScale);
  return { ...common(records, { box, launch: launchParts(d, box, map, o), centre, front, rear }), awd, centre, front, rear };
}

/** Any driveline ready to drive, on its own devices: `'awd' in drive` tells the two kinds apart. */
export function drivelineDrive(records: DrivelineRecords): OneAxleDrive | TwoAxleDrive {
  return records.driveline.driven === 'both' ? twoAxleDrive(records) : oneAxleDrive(records);
}
