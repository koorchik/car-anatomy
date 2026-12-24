// A design on a car's Driveline (stage V3a2 of the drivetrains section): the way a design drives anything but the one
// axle its own box was made for. A car with both axles driven (the WRX STI, whose DriveCar does not exist) takes it by
// itself, and the car builder asks for it when a build puts the donor on other driven axles (CarBuild.driveline). The
// core is the site's own for such a car (driveline.ts: twoAxleDrive, oneAxleDrive), so the full run is that of
// awd-runs.ts and the quasi-static model (evaluate.ts) reads its gears, masses and split from the very drive the run
// steps. The box is the design's, its final drive goes to the axles in the proportion they had, the clutch and the damper
// are the design's.
//
// d.drive keeps meaning how the box is laid out (a crown wheel or a helical pair); which wheels turn is the driveline's.
// Main thread, scripts and tests.

import { freeCentreShare, overallRatio, primaryRadius, type AwdDriveOptions } from '../drivetrain/awd.ts';
import type { GearboxRecord } from '../drivetrain/catalogue.ts';
import { oneAxleDrive, twoAxleDrive, type AxleDevice, type DrivenAxle, type Driveline, type OneAxleDrive, type TwoAxleDrive } from '../drivetrain/driveline.ts';
import { awdRunMasses, drivenWheels } from '../drivetrain/launch-spec.ts';
import { runMasses } from '../drivetrain/runs.ts';
import { CARS } from '../data/cars.ts';
import { Kilograms, Millimetres, Newtons } from '../shared/units.ts';
import { refit } from '../tyres/refit.ts';
import { cgHeightM, type CarRecord } from '../vehicle/car.ts';
import type { AxleTyres } from '../vehicle/car-tyre.ts';
import { tyreFor, type Tyre } from '../vehicle/tyre.ts';
import { parseTyreSize } from '../vehicle/tyre-size.ts';
import { FL, RL } from '../vehicle/wheel-bus.ts';
import type { GearboxDesign } from './design.ts';
import { mainAxle } from './line-car.ts';
import { designLayout } from './to-spec.ts';
import { designDiff, designDifferential, designLaunch, designVehicle, type DesignEngine, type DesignVehicle, type LinkGrip } from './vehicle.ts';
import type { GearboxRecordId } from '../data/ids.ts';

export type LineDrive = OneAxleDrive | TwoAxleDrive;

/** What a design drives when it is not the one axle of its car's DriveCar. */
export interface DesignLine {
  driveline: Driveline;
  /** The car with its mass, tyres and weight split; by default the design's own car on its figures. */
  car?: CarRecord;
  /** The tyre sizes of its two axles where the design's one size does not say them; `car`, when there is one, has them. */
  tyres?: { size: string; sizeRear: string };
  /** What joins its two driven axles, for the quasi-static model, once the design's gears are in it; by default free gears hold their split and anything else lets each axle pull what it can. */
  link?: (driveline: Driveline) => LinkGrip;
}

const sameDevice = (d: GearboxDesign, device: AxleDevice): boolean => {
  if (device.kind === 'twin-clutch' || device.kind === 'superposition') return true;
  const own = designDiff(device);
  return (Object.keys(own) as Array<keyof typeof own>).every((k) => own[k] === d[k]);
};

/**
 * `base` with the design's box, final drive, clutch and differential in it. The final drive goes to every driven axle in
 * the proportion the axles have; a dual-clutch box keeps it in its case, so behind one the axles have only what is left
 * of that proportion. The differential is the main axle's, and stays that axle's own device until the design's fields
 * say otherwise.
 */
export function designDriveline(d: GearboxDesign, base: Driveline, gearboxId: GearboxRecordId): Driveline {
  const main = mainAxle(base);
  const own = base[main]!;
  const scale = (d.type === 'dct' ? 1 : d.finalDrive) / own.finalDrive.ratio;
  const geared = (axle: DrivenAxle | null): DrivenAxle | null =>
    axle && (scale === 1 ? axle : { ...axle, finalDrive: { ...axle.finalDrive, ratio: axle.finalDrive.ratio * scale, teeth: null } });
  const out: Driveline = {
    ...base,
    power: { gearbox: gearboxId },
    front: geared(base.front),
    rear: geared(base.rear),
    clutch: d.type === 'dct' ? null : { outerMm: Millimetres(d.clutchMm), innerMm: Millimetres((2 * d.clutchMm) / 3), clampN: Newtons(d.clampN) },
  };
  if (!sameDevice(d, own.device)) out[main] = { ...out[main]!, device: designDifferential(d) };
  return out;
}

/** The car a design drives on a driveline when nobody hands a record: the design's mass, weight split, tyres and road load. */
function lineCar(d: GearboxDesign, line: Driveline, v: DesignVehicle, sizes?: DesignLine['tyres']): CarRecord {
  const base = v.base;
  const { size, sizeRear } = base.tyre;
  const tyre = sizes ? { ...sizes, id: d.tyre } :
    line.driven === 'front' ? { size: d.tyreSize, sizeRear: sizeRear ?? size, id: d.tyre } : line.driven === 'rear' || sizeRear ? { size, sizeRear: d.tyreSize, id: d.tyre } : { size: d.tyreSize, id: d.tyre };
  return {
    ...base,
    massKg: Kilograms(d.massKg),
    // The design's mass already carries the driver.
    massBasis: 'eu',
    body: { ...base.body, frontShare: d.frontShare },
    tyre,
    roadLoad: { a: v.roadLoad.a, b: v.roadLoad.b, c: v.roadLoad.c, source: 'designer' },
  };
}

/** The tyres of a car's two axles, each the drivetrain's tyre `stock` in the size that stands there now (src/tyres/refit.ts). */
function axleTyres(stock: Tyre, d: GearboxDesign, { tyre: now }: CarRecord): AxleTyres {
  const made = CARS[d.car].tyre;
  const at = (size: string, own: string): Tyre => refit(stock, { size: parseTyreSize(size), made: parseTyreSize(own) });
  return [at(now.size, made.size), at(now.sizeRear ?? now.size, made.sizeRear ?? made.size)];
}

const drives = new Map<string, LineDrive>();

/**
 * The design in its car on a driveline, as the core drives it; `o` for the centre's options of a car with two driven axles.
 * @source gearboxes/numerics
 */
export function designLineDrive(d: GearboxDesign, line: DesignLine, engineOf?: DesignEngine, o: AwdDriveOptions = {}): LineDrive {
  const key = JSON.stringify([d, line, engineOf?.key ?? null, o]);
  const hit = drives.get(key);
  if (hit) return hit;
  const v = designVehicle(d, engineOf);
  const gearbox: GearboxRecord = { id: 'designer', name: d.name, car: d.car, layout: designLayout(d), published: { ratios: [], reverse: null, ratedTorqueNm: null, centreMm: null }, sources: [], secondary: [], unverified: [] };
  const driveline = designDriveline(d, line.driveline, gearbox.id);
  const car = line.car ?? lineCar(d, driveline, v, line.tyres);
  const records = { car, driveline: car.id === driveline.car ? driveline : { ...driveline, car: car.id }, gearbox, map: v.map };
  const launch = designLaunch(d, v);
  const own = driveline.driven === 'both' ? twoAxleDrive(records, { ...o, ...launch }) : oneAxleDrive(records, launch);
  // The core has one tyre for the car: that of the axle always driven.
  const tyre = axleTyres(own.tyre, d, car)[mainAxle(driveline) === 'front' ? 0 : 1];
  const made = tyre === own.tyre ? own : { ...own, tyre };
  if (drives.size > 24) drives.clear();
  drives.set(key, made);
  return made;
}

/** What the quasi-static model takes from the drive: each gear crank to wheels, and the masses at the tyres (runMasses). */
export interface LineModel {
  v: DesignVehicle;
  gears: ReadonlyArray<{ overall: number; efficiency: number; mLocked: number; mDown: number }>;
  mBody: number;
}

const models = new WeakMap<LineDrive, LineModel>();

export function lineModel(d: GearboxDesign, line: DesignLine, engineOf?: DesignEngine): LineModel {
  const drive = designLineDrive(d, line, engineOf);
  const hit = models.get(drive);
  if (hit) return hit;
  const own = designVehicle(d, engineOf);
  const common = { ...own, tyre: drive.tyre, massKg: own.massKg, wheelInertia: drive.wheelInertia[FL]!, ...(line.car ? { cgHeightM: cgHeightM(line.car) } : {}) };
  let v: DesignVehicle;
  let masses: ReturnType<typeof runMasses>;
  let ratio: number;
  if ('awd' in drive) {
    // Before a part-time drive's dog is in, only its own axle pulls.
    const slots = drivenWheels(drive);
    const s = drive.centre.device.kind === 'coupling' ? 0.5 : drive.centre.frontShare;
    const radius = primaryRadius(drive);
    const stock = tyreFor(drive.car);
    const tyres = axleTyres(stock, d, drive.car);
    ratio = overallRatio(drive, drive.gears[0]!.name) / drive.gears[0]!.ratio;
    v = {
      ...common,
      radius,
      otherRadius: radius,
      drive: slots[0] === FL ? 'fwd' : 'rwd',
      ...(slots.length === 4 ? { both: { freeShare: freeCentreShare(drive.centre), ...(line.link ? { link: line.link(drive.driveline) } : {}), ...(tyres.some((x) => x !== stock) ? { tyres } : {}) } } : {}),
      axleRatio: ratio,
      axleEfficiency: s * drive.front.efficiency + (1 - s) * drive.rear.efficiency,
    };
    masses = awdRunMasses(drive);
  } else {
    const front = drive.driven[0] === FL;
    ratio = drive.axle.ratio;
    v = { ...common, radius: drive.radius[drive.driven[0]]!, otherRadius: drive.radius[front ? RL : FL]!, drive: front ? 'fwd' : 'rwd', axleRatio: ratio, axleEfficiency: drive.axle.efficiency };
    masses = runMasses(drive);
  }
  const model: LineModel = {
    v,
    gears: drive.gears.map((g, k) => ({ overall: g.ratio * ratio, efficiency: g.efficiency, mLocked: masses.locked[k]!, mDown: masses.down[k]! })),
    mBody: masses.body,
  };
  models.set(drive, model);
  return model;
}
