// A car of the pair's scenes on the move as the picture plays it: what its model is built of, its overlays' car, and a
// recorded run as their frames. A car that tries on the other one's tyres is drawn on them.

import { carEngineSpec } from '../../../data/car-engine.ts';
import { cgHeightOf, factorySetup, LAYOUT_CARS, outlineOf } from '../../../data/drive-layouts.ts';
import { drivelineRecords } from '../../../data/driveline-drive.ts';
import { onTyresOf } from '../../../data/k2-car.ts';
import { fourShaftScales } from '../../../drive-layout/awd-flow.ts';
import { CornerPose } from '../../../drive-layout/corner.ts';
import type { DrivelineGround } from '../../../drive-layout/driveline-frame.ts';
import { shaftScales } from '../../../drive-layout/flow-rig.ts';
import type { K2Record } from '../../../drive-layout/k2-record.ts';
import { launchCarOf } from '../../../drive-layout/launch-car.ts';
import { LaunchPose, type PoseCar } from '../../../drive-layout/launch-pose.ts';
import { overlayCarOf, type OverlayCar } from '../../../drive-layout/overlay-frame.ts';
import { gearboxSpec } from '../../../drivetrain/catalogue.ts';
import { oneAxleDrive, twoAxleDrive } from '../../../drivetrain/driveline.ts';
import { buildEngine } from '../../../engine/kinematics.ts';
import type { DrivelineModel } from '../../../scene/driveline/model.ts';
import type { DrivelineInputs } from '../../../scene/driveline/plan.ts';
import { cgBehindFrontAxleM, type Vec3 } from '../../../vehicle/car.ts';
import { onChassis } from '../../../vehicle/car-tyre.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { parseTyreSize } from '../../../vehicle/tyre-size.ts';
import { clutchesOf, shaftsOf } from '../layout/stage.ts';
import { recordOf } from './motion-race.ts';
import type { CarId } from '../../../data/ids.ts';
import { MetricHp } from '../../../shared/units.ts';

/** The road under a run: its friction as a share of the dry one's, and its name. */
export interface MotionGround {
  readonly mu: number;
  readonly name: DrivelineGround;
}

export interface MotionCar {
  readonly id: CarId;
  readonly inputs: DrivelineInputs;
  /** The centre of mass in the car's front-axle frame, which the body leans about. */
  readonly cg: Vec3;
  /** From the front axle to the nose, m. */
  readonly noseM: number;
  overlayCar: (model: DrivelineModel) => OverlayCar;
  /** A run of this car as the frames of its model: with a body that only pitches (the start) or leans too (the turn). */
  pose(kind: 'start' | 'turn', record: K2Record, ground: MotionGround, drawn: OverlayCar): LaunchPose;
}

/** @param tyresOf The car whose tyre sizes this one stands on; null: its own. */
export function motionCar(id: CarId, tyresOf: string | null): MotionCar {
  const records = drivelineRecords(id);
  const { driveline } = records;
  const car = tyresOf === null ? recordOf(id) : onTyresOf(recordOf(id), tyresOf);
  const engine = buildEngine(carEngineSpec(car.engine)!);
  const { fullNm, stiffness } = driveline.driven === 'both' ? fourShaftScales(twoAxleDrive(records)) : shaftScales(oneAxleDrive(records));
  const { wheelPowerW } = launchCarOf(car, MetricHp(LAYOUT_CARS[id]!.powerHp), factorySetup(car));
  const [front, rear] = onChassis(tyreFor(car), [parseTyreSize(car.tyre.size), parseTyreSize(car.tyre.sizeRear ?? car.tyre.size)]);
  return {
    id,
    inputs: { car, driveline, engine, gearbox: gearboxSpec(records.gearbox) },
    cg: [-cgBehindFrontAxleM(car), 0, cgHeightOf(car).m],
    noseM: outlineOf(car).frontOverhangM,
    overlayCar: ({ plan }) => overlayCarOf(car, shaftsOf(plan, fullNm, stiffness), clutchesOf(plan, engine, driveline)),
    pose: (kind, record, { mu, name }, drawn) => {
      const made: PoseCar = { car, driveline, tyre: front.set, tyreRear: rear.set, surfaceMu: mu, ground: name, shafts: drawn.shafts.map((s) => s.id), clutches: drawn.clutches.map((c) => c.id), stiffness, fullW: wheelPowerW };
      return kind === 'start' ? new LaunchPose(made, record) : new CornerPose(made, record);
    },
  };
}
