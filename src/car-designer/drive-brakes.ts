// The drive of a build on the donor's own brakes (brakes plan, stage B7a), for a car whose brakes the site has a record
// of: the pedal then works them through their hydraulics and they heat. Any other car keeps the brakes of its drive,
// which hold the same torque however long they work.

import { brakesOf } from '../data/brake-records.ts';
import { Metres } from '../shared/units.ts';
import type { DriveBuild } from './drive.ts';

export function withOwnBrakes(drive: DriveBuild): DriveBuild {
  const record = brakesOf(drive.perf.donor.id);
  return record ? { ...drive, spec: { ...drive.spec, brakes: { spec: record.spec, radius: Array.from(drive.cd.radius, Metres) } } } : drive;
}
