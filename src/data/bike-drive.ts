// A motorcycle's drive by its id: finds the bike's record, its gearbox and engine, and hands them to bikeDriveOf
// (src/drivetrain/bike-runs.ts). The lookup lives here and not in the drivetrain core, which imports no text data.
// Main thread, scripts and tests only.

import { catalogueTorqueMap } from '../designer/torque-map.ts';
import { bikeDriveOf, type BikeDrive } from '../drivetrain/bike-runs.ts';
import { gearboxSpec } from '../drivetrain/catalogue.ts';
import { bikeById } from './bikes.ts';
import { engineById } from './engines.ts';
import { gearboxById } from './gearboxes.ts';

export function buildBikeDrive(bikeId: string): BikeDrive {
  const bike = bikeById(bikeId);
  if (!bike) throw new Error(`no bike ${bikeId}`);
  const gearbox = gearboxById(bike.gearbox);
  const engine = engineById(bike.engine);
  if (!gearbox || !engine) throw new Error(`${bikeId}: gearbox ${bike.gearbox} or engine ${bike.engine} not in the catalogue`);
  if (gearbox.layout.kind !== 'sequential') throw new Error(`${bikeId}: gearbox ${bike.gearbox} is not a sequential box`);
  return bikeDriveOf({ bike, desc: gearbox.layout.desc, spec: gearboxSpec(gearbox), engine, map: catalogueTorqueMap(engine) });
}
