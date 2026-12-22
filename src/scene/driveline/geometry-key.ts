// When a driveline has to be built anew (stage V6c): two sets of records with the same key are the same drawing, so a page
// that swaps a device, a tyre or an engine keeps its DrivelineModel while the key stands. It is made of the plan itself
// (plan.ts), so whatever a unit adds to its plan is in the key too; what changes no shape, a clutch's capacity or the car's
// mass, is not.

import { engineEnvelope, flywheelRadiusMm } from '../../engine/envelope.ts';
import { planDriveline, type DrivelineInputs } from './plan.ts';

export function drivelineGeometryKey(inputs: DrivelineInputs): string {
  const { placed, ...plan } = planDriveline(inputs);
  const { id, mount, dimensions, packaging, tyre } = placed;
  const { wheelbaseM, trackFrontM, trackRearM } = placed.body;
  const { engine, gearbox } = inputs;
  const { bore, valvetrain } = engine.spec;
  return JSON.stringify([
    plan,
    { id, mount, dimensions, packaging, tyre, wheelbaseM, trackFrontM, trackRearM },
    [bore, valvetrain, engine.isRotary, engine.r, engine.deck, engine.zMin, engine.zMax, engine.banks, engine.cylinders.map((c) => [c.n, c.z]), engineEnvelope(engine), flywheelRadiusMm(engine)],
    gearbox,
  ]);
}
