// The drive of a build on its own brakes: those of a design (brakes plan, stage B8d), or the donor's (stage B7a) where the
// site has a record of them. The pedal then works them through their hydraulics and they heat. Any other car keeps the
// brakes of its drive, which hold the same torque however long they work.

import { airflowOf } from '../brake-designer/to-spec.ts';
import { Metres } from '../shared/units.ts';
import { knownSpec } from './brakes.ts';
import type { DriveBuild } from './drive.ts';

export function withOwnBrakes(drive: DriveBuild): DriveBuild {
  const { build } = drive.perf;
  const spec = knownSpec(build);
  if (!spec) return drive;
  const brakes = { spec, radius: Array.from(drive.cd.radius, Metres), ...(build.brakes?.design.ducts ? { airflow: airflowOf(build.brakes.design) } : {}) };
  return { ...drive, spec: { ...drive.spec, brakes } };
}
