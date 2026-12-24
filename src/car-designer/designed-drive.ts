// Where the drive of a build stands in its car (stage V9c), for the 3D of the builder and of the drive mode: the driven
// axles, their halfshafts' inner joints, and what stands beyond the gearbox's case (scene/car/designed-line.ts). The places
// are the drivetrain designer's own (scene/driveline/design-inputs.ts), so both pages show one car: what no record has is
// the drivetrains section's estimate.
//
// A car whose gearbox leaves its final drive to a separate axle (the E30) gets no other driven axles in 3D: a front
// one would stand in its engine's sump. The pages say so.

import { drives, type DrivelineDesign } from '../drive-layout/designer/design.ts';
import { hungAxle } from '../drive-layout/driveline-frame.ts';
import type { CentreMode } from '../drivetrain/awd-rig.ts';
import type { AxleName, Driveline } from '../drivetrain/driveline-record.ts';
import type { DesignedLine } from '../scene/car/designed-line.ts';
import { designInputs } from '../scene/driveline/design-inputs.ts';
import type { CarRecord, Vec3 } from '../vehicle/car.ts';
import { DRIVE, drivenOf } from './driveline.ts';
import type { CarBuild } from './build.ts';

export interface DesignedDrive {
  drive: CarRecord['drive'];
  joints: Driveline['driveline']['diffOutputs'];
  /** Null where nothing but the gearbox drives the wheels. */
  line: DesignedLine | null;
}

/** Whether the 3D of the build shows its own drive: with the final drive in the gearbox's case, or on the donor's own axle. */
export function drawsDrive({ driveline }: Pick<CarBuild, 'driveline'>, car: Pick<CarRecord, 'drive'>, finalDriveInCase: boolean): boolean {
  return !driveline || finalDriveInCase || DRIVE[drivenOf(driveline)] === car.drive;
}

/** What the unit between the axles shows: the plates of a clutch, a Torsen's helical gears, a shut dog, open gears. */
function modeOf({ link }: Driveline, asked: CentreMode | null): CentreMode {
  if (asked) return asked;
  if (link?.kind === 'dog') return 'locked';
  if (link?.kind === 'coupling') return 'coupling';
  if (link?.kind !== 'centre') return 'open';
  const { kind } = link.centre.device;
  return kind === 'viscous' ? 'coupling' : kind === 'torsen' ? 'torsen' : kind === 'locked' ? 'locked' : 'open';
}

/** A design's drive in its car. `unitAt`: where the car's own gearbox has the unit between the axles behind its case. */
export function designedDrive(d: DrivelineDesign, car: CarRecord, unitAt: Vec3 | null): DesignedDrive {
  const { inputs, mode } = designInputs(d);
  const { driveline } = inputs;
  const { link } = driveline;
  const joints = driveline.driveline.diffOutputs;
  const drive = DRIVE[d.driven];
  const far: AxleName = car.mount.position === 'front' ? 'rear' : 'front';
  if (!drives(d, far)) return { drive, joints, line: null };
  const recorded = driveline.driveline.propshaft!.points;
  // From the unit to the far pinion, whichever way the record lists them.
  const path = recorded[0]![0] < recorded.at(-1)![0] === (far === 'front') ? recorded : [...recorded].reverse();
  const centre = !link ? null : hungAxle(link) === far ? 'coupling' : 'gears';
  const share = link?.kind === 'centre' ? link.centre.frontShare : link && 'primary' in link && link.primary === 'front' ? 1 : 0;
  return {
    drive,
    joints,
    line: { driveline, far, points: unitAt ? [unitAt, ...path.slice(1)] : [...path], centre, takeOff: car.mount.axis === 'transverse', mode: modeOf(driveline, mode), share },
  };
}
