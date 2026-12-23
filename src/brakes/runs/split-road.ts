// A road whose two sides differ, by its place: the line between them is the one the car's centre of mass started on, so
// a wheel that crosses it stands on the other side's surface. This is what a scene that draws the line needs; the
// surfaces of StopSetup.surfaceMu go along with the wheels instead (mu-split.ts).
//
// A tyre whose patch lies over the line holds the road with both parts: its friction goes from one side's to the
// other's over the patch's width. No DOM; a step allocates nothing.

import type { M, Rad } from '../units.ts';
import type { WheelPlaces } from './mu-split.ts';

export interface SplitRoad {
  /** Friction as a share of the dry road's (SURFACE_MU), to the left of the line and to its right. */
  left: number;
  right: number;
  /** What a wheel that slides ploughs up on either side (SURFACE_PLOUGH); nothing by default. */
  plough?: Omit<SplitRoad, 'plough'>;
  /** Width of the tyres' patches. */
  patchM: M;
}

/** What lies under each wheel of a car whose centre of mass is `y` to the left of the line, turned by `yaw`. */
export function surfacesUnder({ left, right, patchM }: Omit<SplitRoad, 'plough'>, places: WheelPlaces, y: M, yaw: Rad, out: { [wheel: number]: number; readonly length: number }): void {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  for (let w = 0; w < out.length; w++) {
    const at = y + places.x[w]! * sin + places.y[w]! * cos;
    const onLeft = Math.min(1, Math.max(0, 0.5 + at / patchM));
    out[w] = left * onLeft + right * (1 - onLeft);
  }
}
