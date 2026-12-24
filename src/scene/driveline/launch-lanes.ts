// What the launch scene draws round the page's car (stage V5c): a strip of parallel lanes from the start line past the
// finish, and the same car once more in each other lane, with another drive (ghost-cars.ts). The page's car stays where the
// camera frames it: the strip and the ghosts move past it.
//
// Scene of the layouts' model (train.ts): forward is −Z, x to the right, the origin on the road under the wheelbase's
// middle. The strip is the overview's road (road-look.ts): one mesh.

import * as THREE from 'three';
import { drawCalls } from '../car/detail.ts';
import { GRASS_CELL_M, RibbonBuilder, ROAD_COLOURS, ROAD_UNIT, RoadLook } from '../car/road-look.ts';
import type { ViewMode } from '../model-types.ts';
import { ROAD_FILM } from '../palette.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { GhostCars, type GhostLane, type GhostPlace } from './ghost-cars.ts';
import type { CarPlan } from './plan.ts';
import { M } from './train.ts';

/** Width of a lane, m, and the strip's reach behind the start line and past it [illustration]. */
export const STRIP = { laneM: 3.4, behindM: 60, aheadM: 420, finishM: 100, lineM: 0.12, vergeM: 80 } as const;
/** A road under snow in the dusk of the stage: light enough to read as snow, dark enough for the page's pale title over it. */
const SNOW = { grass: '#72848f', asphalt: '#596973', paint: '#dfe7ea' } as const;
/** What lies on the road and beside it; a dry one has nothing. */
export type StripCover = 'snow' | 'ice' | 'wet';
const COVERS: Readonly<Record<StripCover, Partial<Record<'grass' | 'asphalt' | 'paint', string>>>> = { snow: SNOW, ice: { ...SNOW, asphalt: '#5f8696' }, wet: { asphalt: ROAD_FILM.wet } };

/**
 * Where the scene looks from: the right side, high, a little from behind. The lanes stack up the picture, so how far one
 * car is ahead of another is seen as such, and the bodies pitch in profile.
 */
export const LAUNCH_HOME = [1, 0.55, 0.25] as const;
/** Along the road the camera frames this much, scene units: on a wide screen more of it behind the cars, so they stand
 *  clear of the title on the left and the one that pulls away stays longer in sight. Beside the steps' card only the
 *  stage right of it is left, and the cars alone fill it; over their sheet on a phone all the lanes fit a low band. */
const ALONG = { wide: [-12, 48], beside: [-22, 22], phone: [-30, 30], sheet: [-60, 64] } as const;

/** What the camera frames instead of the car alone: every lane, from the page's car to the last of the `ghosts`. */
export function launchFrame(ghosts: number, place: keyof typeof ALONG): THREE.Box3 {
  const [ahead, behind] = ALONG[place];
  return new THREE.Box3(new THREE.Vector3(-STRIP.laneM * M * ghosts, 0, ahead), new THREE.Vector3(10, 12, behind));
}

/** Where a ghost is and how it stands, against the page's car. */
export interface GhostPose {
  /** How far ahead of the page's car it is, m. */
  aheadM: number;
  /** The angle of each wheel, FL, FR, RL, RR, rad. */
  angle: ArrayLike<number>;
  heaveM: number;
  pitch: number;
}

/** The road alone, for a scene that brings its own cars (pair-motion-model.ts). */
export class Strip {
  readonly group = new THREE.Group();
  readonly look = new RoadLook();
  private readonly geometry: THREE.BufferGeometry;
  private readonly noseM: number;

  /** `lanes` of them, the page's car in the rightmost; `noseM` ahead of the origin the cars' noses stand on the start line. */
  constructor(lanes: number, cover: StripCover | null, noseM: number) {
    this.noseM = noseM;
    const b = new RibbonBuilder();
    const rect = (left: number, right: number, from: number, to: number): void => {
      const a0 = b.vertex(from, left);
      const b0 = b.vertex(from, right);
      b.quad(a0, b0, b.vertex(to, left), b.vertex(to, right));
    };
    const colours = cover ? { ...ROAD_COLOURS, ...COVERS[cover] } : ROAD_COLOURS;
    const { laneM, behindM, aheadM, finishM, lineM, vergeM } = STRIP;
    const right = -laneM / 2;
    const left = right + lanes * laneM;
    // The grass by whole squares of its mowing, so the strip's edge does not cut one.
    b.set('grass', colours.grass);
    rect(vergeM, -vergeM, -behindM, Math.ceil(aheadM / GRASS_CELL_M) * GRASS_CELL_M);
    b.set('asphalt', colours.asphalt);
    rect(left, right, -behindM, aheadM);
    b.set('paint', colours.paint);
    for (let k = 0; k <= lanes; k++) rect(right + k * laneM + lineM / 2, right + k * laneM - lineM / 2, -behindM, aheadM);
    // The start line, a line across every ten metres, and a chequered finish.
    rect(left, right, 0, 0.35);
    for (let x = 10; x < aheadM; x += 10) if (x !== finishM) rect(left, right, x, x + (x % 50 === 0 ? 0.35 : 0.12));
    const cell = laneM / 8;
    for (const [row, colour] of [[0, colours.paint], [1, ROAD_COLOURS.chequerDark]] as const) {
      b.set('paint', colour);
      for (let r = 0; r < 3; r++) for (let c = (r + row) % 2; c < lanes * 8; c += 2) rect(right + (c + 1) * cell, right + c * cell, finishM + r * cell, finishM + (r + 1) * cell);
    }
    this.geometry = b.build();
    this.group.add(this.look.mesh(this.geometry));
    // The road's own scene looks along +Z.
    this.group.rotation.y = Math.PI;
    this.setDistance(0);
  }

  setDistance(m: number): void {
    this.group.position.z = (m - this.noseM) * ROAD_UNIT;
  }

  dispose(): void {
    this.group.removeFromParent();
    this.geometry.dispose();
    this.look.dispose();
  }
}

/** The strip with its ghosts, as one group for the stage's scene. */
export class LaunchLanes {
  readonly group = new THREE.Group();
  private readonly strip: Strip;
  private readonly ghosts: GhostCars;
  private readonly poses: GhostPlace[];

  /** `cg` is the centre of mass in the car's frame, which the bodies lean about. */
  constructor(plan: CarPlan, lanes: readonly GhostLane[], { snow, noseM, cg }: { snow: boolean; noseM: number; cg: Vec3 }) {
    this.strip = new Strip(lanes.length + 1, snow ? 'snow' : null, noseM - plan.midX);
    this.ghosts = new GhostCars(plan, lanes, cg);
    this.poses = lanes.map((_, k) => ({ x: -(k + 1) * STRIP.laneM * M, z: 0, yaw: 0, angle: [0, 0, 0, 0], heaveM: 0, pitch: 0 }));
    this.group.add(this.strip.group, this.ghosts.group);
  }

  /** Draw calls of all this, for a phone's budget. */
  get calls(): number {
    this.group.updateMatrixWorld(true);
    return drawCalls(this.group);
  }

  setView(view: ViewMode): void {
    this.strip.look.setView(view);
    this.ghosts.setView(view);
  }

  /** `wayM` is how far the page's car has gone. */
  update(wayM: number, poses: readonly GhostPose[]): void {
    this.strip.setDistance(wayM);
    this.poses.forEach((out, k) => {
      const { aheadM, angle, heaveM, pitch } = poses[k]!;
      Object.assign(out, { z: -aheadM * M, angle, heaveM, pitch });
    });
    this.ghosts.update(this.poses);
  }

  /** A point over a ghost's roof, in the scene: where its label hangs. */
  roof(k: number, out: THREE.Vector3): THREE.Vector3 {
    return this.ghosts.roof(k, out);
  }

  dispose(): void {
    this.group.removeFromParent();
    this.strip.dispose();
    this.ghosts.dispose();
  }
}
