// The K2 run of a drivetrain design (stage V9b): the donor with the design's driveline, mass and height of the centre of
// mass, on the donor's chassis. A request names the design by its code (K2Request.design), so it crosses to the worker
// like any other; k2-electric.ts asks here. What cannot run says so beforehand (drive-layout/designer/runnable.ts).
//
// Three donors have no chassis in the suspension section and none in k2-chassis.ts, so they stand on typical axles of the
// layouts below, as the cars there do: the run shows what the drive does to the car, not its suspension. Main thread,
// worker, scripts and tests.

import { synthConfig } from '../audio/synth-config.ts';
import { decodeDriveline } from '../drive-layout/designer/codec.ts';
import { hasCentreGears, type DrivelineDesign } from '../drive-layout/designer/design.ts';
import { donorOf, type ElectricDonor, type GearedDonor } from '../drive-layout/designer/donors.ts';
import { designCar } from '../drive-layout/designer/evaluate.ts';
import { runProblem } from '../drive-layout/designer/runnable.ts';
import { ElectricK2Run } from '../drive-layout/k2-electric.ts';
import { CIRCLE_RUN, k2CarOf, K2Run, LAUNCH_RUN, type CircleRun, type LaunchRun } from '../drive-layout/k2-runs.ts';
import { drivelineDrive } from '../drivetrain/driveline.ts';
import { electricBodyOf, electricDriveOf } from '../drivetrain/electric.ts';
import { buildEngine } from '../engine/kinematics.ts';
import { Millimetres, type Seconds } from '../shared/units.ts';
import { catalogueChassis } from '../suspension-designer/catalogue.ts';
import type { ChassisDesign } from '../suspension-designer/design.ts';
import { figuresDesign, recordFigures, type CarFigures } from '../suspension-designer/page-cars.ts';
import { buildChassis } from '../suspension/chassis.ts';
import { carEngineSpec } from './car-engine.ts';
import { k2ChassisDesign } from './k2-chassis.ts';
import { withFigures, type K2Figures, type K2Request } from './k2-car.ts';
import { electricChassis } from './electric-chassis.ts';
import type { BodyCarId } from './ids.ts';

/** Layouts of the donors without a chassis, front and rear: the makers' own, but for the LuAZ, whose front trailing arms no layout of a steered axle has. */
const STAND_INS: Readonly<Partial<Record<BodyCarId, CarFigures['layouts']>>> = {
  'porsche-911-carrera-4-992': ['macpherson', 'multilink'],
  'luaz-969m': ['double-wishbone', 'trailing-arm'],
};

const chassisDesigns = new Map<string, ChassisDesign>();

function chassisDesignOf({ id, car }: GearedDonor): ChassisDesign {
  const known = k2ChassisDesign(id) ?? chassisDesigns.get(id);
  if (known) return known;
  if (!Object.hasOwn(STAND_INS, id)) throw new Error(`${id}: no chassis for a run`);
  const design = { ...figuresDesign(recordFigures(car, STAND_INS[id]!)), tyre: car.tyre.id };
  chassisDesigns.set(id, design);
  return design;
}

function gearedRun(donor: GearedDonor, d: DrivelineDesign, r: K2Request, stepS?: number): K2Run {
  const { driveline, massKg, frontShare, cgHeightM } = designCar(d);
  const car = withFigures(donor.car, { massKg, frontShare, cgHeightM });
  const drive = { ...drivelineDrive({ car, driveline, gearbox: donor.gearbox, map: donor.map }), tyre: donor.tyre };
  const chassis = buildChassis(catalogueChassis({ ...chassisDesignOf(donor), massKg, frontShare, cgHeightMm: Millimetres(cgHeightM * 1000) }));
  const engine = synthConfig(buildEngine(carEngineSpec(donor.car.engine)!)).sim;
  const protocol: LaunchRun | CircleRun = r.run?.kind === 'circle' ? { ...CIRCLE_RUN, ...r.run } : { ...LAUNCH_RUN, ...(r.run as Partial<LaunchRun> | undefined) };
  // The clutch beside the centre gears is shut to pull away and open to turn, as the quick figures have it.
  const clutch = protocol.kind === 'launch' && d.centreClutchNm > 0 && hasCentreGears(d) ? { centreClutch: 1 } : {};
  return new K2Run(k2CarOf(drive, chassis, engine), { ...protocol, ...clutch, surfaceMu: r.surfaceMu }, stepS as Seconds | undefined);
}

function electricRun(donor: ElectricDonor, d: DrivelineDesign, r: K2Request, stepS?: number): ElectricK2Run {
  const { driveline, massKg, frontShare, cgHeightM } = designCar(d);
  const figures: K2Figures = { massKg, frontShare, cgHeightM };
  const drive = electricDriveOf({ ...electricBodyOf(withFigures(donor.car, figures)), tyre: donor.tyre }, driveline);
  const { toKmh, toM, maxS } = { ...LAUNCH_RUN, ...(r.run as Partial<LaunchRun> | undefined) };
  return new ElectricK2Run(drive, electricChassis(donor.id, figures), { toKmh, toM, maxS, surfaceMu: r.surfaceMu }, stepS as Seconds | undefined);
}

/** The run of a request that names a design. Throws for a code that is none and for a design that cannot make the run. */
export function designRunOf(r: K2Request, stepS?: number): K2Run | ElectricK2Run {
  const d = decodeDriveline(r.design ?? '');
  if (!d) throw new Error('design-run: no drivetrain design in the request');
  const kind = r.run?.kind ?? 'launch';
  if (kind !== 'launch' && kind !== 'circle') throw new Error('design-run: a design runs a launch or a circle');
  const donor = donorOf(d.donor);
  const problem = runProblem(kind, donor.kind === 'motors');
  if (problem) throw new Error(`${d.donor}: the design cannot make a ${kind}: ${problem}`);
  return donor.kind === 'motors' ? electricRun(donor, d, r, stepS) : gearedRun(donor, d, r, stepS);
}
