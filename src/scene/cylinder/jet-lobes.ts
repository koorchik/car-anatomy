// How far the flame of a pre-chamber reaches along each of the core's rays: farther where a jet flies. A picture of where the
// charge is lit; how much of the cylinder the flame holds stays the computed one (flame-shape.ts). Axes of the core: x along
// the ridge, y across it, z up.

import { RAY_COUNT, RAYS } from '../../combustion/chamber.ts';
import { JETS } from '../../combustion/prechamber.ts';
import { smooth } from './scale.ts';

/** Down from the horizontal, radians: past the valves and not yet into the piston. */
const DOWN = 0.42;
/** Two of the jets lie across the ridge, in the plane that the cylinder is cut along. */
export const JET_WAYS: ReadonlyArray<readonly [number, number, number]> = Array.from({ length: JETS }, (_, i) => {
  const turn = Math.PI / 2 + (2 * Math.PI * i) / JETS;
  return [Math.cos(DOWN) * Math.cos(turn), Math.cos(DOWN) * Math.sin(turn), -Math.sin(DOWN)] as const;
});

/** How much farther a jet's tip is than what lies between two, and the width of its lobe, radians. */
const FARTHER = 2.6;
const WIDTH = 0.3;
/** The lobes grow together while the flame takes this much of the cylinder. */
const TOGETHER = [0.12, 0.6] as const;

const LOBES = new Float32Array(RAY_COUNT);
for (let i = 0; i < RAY_COUNT; i++) {
  let nearest = -1;
  for (const [x, y, z] of JET_WAYS) nearest = Math.max(nearest, x * RAYS.x[i]! + y * RAYS.y[i]! + z * RAYS.z[i]!);
  LOBES[i] = FARTHER * Math.exp(-((Math.acos(Math.min(1, nearest)) / WIDTH) ** 2));
}

/** Of a round flame's radius, for a flame that holds this share of the cylinder. */
export const jetReach = (ray: number, filled: number): number => 1 + LOBES[ray]! * (1 - smooth(TOGETHER[0], TOGETHER[1], filled));
