// How a car's own brakes share the force between its axles, from its record: the pressures a light foot makes
// (hydraulics.ts), the cold torque of the brakes under them (friction.ts) and the radii of the tyres that turn it into a
// force on the road. A page that knows the pistons starts its balance from here (src/data/brakes.ts), so the split it
// shows follows the record and is typed nowhere.
//
// The share is that of a foot below the booster's knee. With a servo in one circuit alone (the LuAZ) it moves towards
// the other axle past the knee; docs/brake-model.md says where that is.

import { Hydraulics, newHydraulicState } from './hydraulics.ts';
import type { BrakeSpec } from './spec.ts';
import { N, type M } from './units.ts';
import { ColdBrakes } from './wheel-brakes.ts';
import { FL, FR, RL, RR, WHEELS } from '../vehicle/wheel-bus.ts';

/** A foot no booster of a road car runs out of help at. @source brakes/record-share */
const LIGHT_FOOT = N(100);

/** β: the front axle's share of the brake force, both axles together 1, with every wheel turning forwards. @source brakes/record-share */
export function forceShare(spec: BrakeSpec, radii: { readonly front: M; readonly rear: M }, foot: N = LIGHT_FOOT): number {
  const { pressure } = new Hydraulics(spec).solve(foot, newHydraulicState());
  const torque = new Float64Array(WHEELS);
  new ColdBrakes(spec).torques(pressure, new Float64Array(WHEELS).fill(1), torque);
  const front = (torque[FL]! + torque[FR]!) / radii.front;
  return front / (front + (torque[RL]! + torque[RR]!) / radii.rear);
}
