// The scale of a small plan of the road from above, with the ways of two cars on it: the charts of 'A split road' and of
// 'ESP and traction' draw on it. Pure.

import type { PathPoint } from '../../scene/brakes/path-trace.ts';

export const PLAN = { w: 480, h: 164, top: 4, bottom: 18, left: 6, right: 8 } as const;
/** Kept clear round the ways, m. */
const ROOM_M = 3;

/** Metres of the road to pixels of the plan: x along the road, y to its left, which is up. */
export interface PlanScale {
  px: number;
  x(m: number): number;
  y(m: number): number;
}

/** The scale both ways fit at, from the foot's touch at `brakeAtM` on; the line of the road stays in sight. */
export function splitPlan(ways: ReadonlyArray<readonly PathPoint[]>, laneHalfM: number): PlanScale {
  let [x0, x1, y0, y1] = [0, 20, -laneHalfM - ROOM_M, laneHalfM + ROOM_M];
  for (const way of ways)
    for (const [x, y] of way) {
      x0 = Math.min(x0, x - ROOM_M);
      x1 = Math.max(x1, x + ROOM_M);
      y0 = Math.min(y0, y - ROOM_M);
      y1 = Math.max(y1, y + ROOM_M);
    }
  const w = PLAN.w - PLAN.left - PLAN.right;
  const h = PLAN.h - PLAN.top - PLAN.bottom;
  const px = Math.min(w / (x1 - x0), h / (y1 - y0));
  // What is left over goes to both sides of the road alike.
  const up = PLAN.top + (h - px * (y1 - y0)) / 2;
  return { px, x: (m) => PLAN.left + (m - x0) * px, y: (m) => up + (y1 - m) * px };
}
