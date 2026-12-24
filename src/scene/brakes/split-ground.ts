// The road of the scene 'A split road' (stage B5e): a wide test pad whose left half is covered with one thing and the
// right half with another, the line between them where the car started, and the lane it is to keep painted round it. The
// car stays where the camera has it and the pad moves under it both ways, like the drive's road (road-model.ts); it is
// one mesh too. The width is an illustration: a car that has lost its way must still stand on what the model has under it.

import * as THREE from 'three';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { ROAD, ROAD_PERIOD_M } from '../car/road-model.ts';
import { RibbonBuilder, ROAD_COLOURS, ROAD_UNIT, RoadLook } from '../car/road-look.ts';
import type { ViewMode } from '../model-types.ts';
import { ROAD_FILM } from '../palette.ts';

/** The pad to each side of the line, and the grass beyond, m [illustration]. */
export const PAD_M = 240;
const GRASS_M = 60;
/** How much of the asphalt each covering hides [illustration]: not all, for the page's own light words stand over it. */
const COVERS: Readonly<Record<Exclude<SurfaceId, 'dry'>, number>> = { wet: 0.6, snow: 0.42, ice: 0.46, gravel: 0.6 };
/** Beyond the lane the covering thins out, from one distance off the line to the other, m, down to this much of it: the page's title is read over it [illustration]. */
const FULL_TO_M = 2.1;
const THIN_FROM_M = 4;
const THIN = 0.4;

/** The colour of a side of the pad, at a share of its covering. */
export function padColour(surface: SurfaceId, share = 1): THREE.Color {
  const asphalt = new THREE.Color(ROAD_COLOURS.asphalt);
  return surface === 'dry' ? asphalt : asphalt.lerp(new THREE.Color(ROAD_FILM[surface]), COVERS[surface] * share);
}

export class SplitGround {
  readonly group = new THREE.Group();
  private readonly look = new RoadLook();
  private mesh: THREE.Mesh | null = null;
  private lane = true;
  private sides: readonly [left: SurfaceId, right: SurfaceId];

  constructor(left: SurfaceId, right: SurfaceId) {
    this.sides = [left, right];
    this.setSides(left, right);
  }

  /** Paints the lane or leaves the pad bare, for a way of another shape. */
  setLane(on: boolean): void {
    if (on === this.lane) return;
    this.lane = on;
    this.setSides(...this.sides);
  }

  /** What lies to the left of the line and to its right. */
  setSides(left: SurfaceId, right: SurfaceId): void {
    this.sides = [left, right];
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    const x0 = -ROAD.behindM - ROAD_PERIOD_M;
    const x1 = ROAD.aheadM;
    const b = new RibbonBuilder();
    const rect = (l: number, r: number, from: number = x0, to: number = x1): void => {
      const [a0, r0, a1, r1] = [b.vertex(from, l), b.vertex(from, r), b.vertex(to, l), b.vertex(to, r)];
      b.quad(a0, r0, a1, r1);
    };
    b.set('grass', ROAD_COLOURS.grass);
    rect(PAD_M + GRASS_M, PAD_M);
    rect(-PAD_M, -PAD_M - GRASS_M);
    for (const [surface, side] of [[left, 1], [right, -1]] as const) {
      const [near, far] = [padColour(surface), padColour(surface, THIN)];
      const strip = (from: number, to: number, inner: THREE.Color, outer: THREE.Color): void => {
        // The left edge of the way first, whichever side it is.
        const row = (x: number): [number, number] => {
          b.set('asphalt', inner);
          const i = b.vertex(x, side * from);
          b.set('asphalt', outer);
          const o = b.vertex(x, side * to);
          return side > 0 ? [o, i] : [i, o];
        };
        b.quad(...row(x0), ...row(x1));
      };
      strip(0, FULL_TO_M, near, near);
      strip(FULL_TO_M, THIN_FROM_M, near, far);
      strip(THIN_FROM_M, PAD_M, far, far);
    }
    b.set('paint', ROAD_COLOURS.paint);
    // The lane the car is to keep, broken as the drive's own line, so the road is seen to move.
    const edge = ROAD.laneM / 2;
    if (this.lane) for (const side of [1, -1]) for (let x = x0; x < x1; x += ROAD_PERIOD_M / 4) rect(side * edge + ROAD.lineM / 2, side * edge - ROAD.lineM / 2, x, x + ROAD.strokeM / 2);
    this.mesh = this.look.mesh(b.build());
    this.group.add(this.mesh);
  }

  setView(mode: ViewMode): void {
    this.look.setView(mode);
  }

  /** Moves the pad under a car that has gone `alongM` along the line and stands `asideM` to its left. */
  setDistance(alongM: number, asideM: number): void {
    this.group.position.z = -(((alongM % ROAD_PERIOD_M) + ROAD_PERIOD_M) % ROAD_PERIOD_M) * ROAD_UNIT;
    this.group.position.x = -asideM * ROAD_UNIT;
  }

  dispose(): void {
    this.mesh?.removeFromParent();
    this.mesh?.geometry.dispose();
    this.look.dispose();
  }
}
