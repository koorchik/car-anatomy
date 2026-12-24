// What a driveline's picture depends on, as one string (stage V6c): a page that changes a unit builds the model anew only
// when the key changes, as the designers do with theirs. Everything the model stands and sizes is in its plan
// (plan.ts); the engine and the gearbox are drawn from their own records, so what their bodies read is added. Torque
// capacities, clutches' sizes and lags are not in it: they change what a frame says, not what is built.
//
// A car with motors on its axles has its own key, electricGeometryKey (electric-plan.ts).
//
// With the plan come the places of the units that can slip, for the overlays' heat (overlays.ts).
//
// No three.js.

import type { CentreBody } from '../../drive-layout/driveline-frame.ts';
import type { OverlayClutch } from '../../drive-layout/overlay-frame.ts';
import { engineEnvelope, flywheelRadiusMm } from '../../engine/envelope.ts';
import type { Metres, Watts } from '../../shared/units.ts';
import { planDriveline, type DrivelineInputs, type DrivelinePlan } from './plan.ts';

export function drivelineKey(inputs: DrivelineInputs, centres: readonly CentreBody[] = []): string {
  // The shell is drawn from the placed car, whose shape is added below without its mass and figures.
  const { placed, shell: _shell, estimated: _, ...plan } = planDriveline(inputs);
  const { engine, gearbox, driveline } = inputs;
  const { spec } = engine;
  return JSON.stringify([
    plan,
    [placed.packaging, placed.dimensions, placed.mount, placed.body.wheelbaseM],
    [spec.bore, spec.stroke, spec.valvetrain, engine.deck, engine.zMin, engine.zMax, engine.isRotary, engine.banks.map((b) => [b.alpha, b.cylinders])],
    // The pan by the oil it holds and the flywheel by its mass: power-unit.ts draws both.
    [engineEnvelope(engine), flywheelRadiusMm(engine)],
    [gearbox.kind, gearbox.axes, gearbox.members, gearbox.gears, gearbox.sleeves ?? null, gearbox.finalDrive ?? null],
    driveline.car,
    [...new Set(centres)].sort(),
  ]);
}

/** Friction power that lights a unit between the axles fully, W [illustrative]: 300 N·m at 100 rad/s. */
export const CENTRE_FULL_W = 30e3;

/** The unit between the axles that can slip, where the heat of its slip is drawn; none for centre gears without friction and for a dog. */
export function centreClutches(plan: DrivelinePlan, shown: CentreBody | null = plan.centre?.body ?? null): OverlayClutch[] {
  const { centre } = plan;
  if (!centre || shown === 'dog') return [];
  const axis: [number, number, number] = [-1, 0, 0];
  if (centre.coupling) return [{ id: 'centre', at: centre.coupling, axis, radiusM: 0.084 as Metres, lengthM: 0.1 as Metres, fullW: CENTRE_FULL_W as Watts }];
  if (shown === null) return [];
  // The drums as centre-bodies.ts draws them: a viscous unit's behind the centre gears, the others' round their own.
  const [back, radiusM, lengthM] = shown === 'viscous' ? [0.107, 0.064, 0.04] : [0, 0.074, 0.108];
  return [{ id: 'centre', at: [centre.at[0] - back, centre.at[1], centre.at[2]], axis, radiusM: radiusM as Metres, lengthM: lengthM as Metres, fullW: CENTRE_FULL_W as Watts }];
}
