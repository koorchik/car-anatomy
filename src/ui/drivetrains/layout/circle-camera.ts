// The camera of a scene that goes round a circle (corner-scene.ts, vector-scene.ts): from behind the car and the outside of
// the turn, or from above, over the car and the ground the way ahead takes. It goes round beside the car and does not turn
// with its body, so a car that runs wide or swings its tail is seen to do so.

import * as THREE from 'three';
import type { PlanePose } from '../../../drive-layout/corner.ts';
import type { Stage } from '../../../scene/stage.ts';
import { StageRoom } from './stage-room.ts';

/** From behind the car and the outside of the turn, high: the circle runs up the picture past the page's title. */
export const CIRCLE_HOME = [0.6, 0.62, 1] as const;
/** From above the way ahead goes up and to the right by this, rad, for the same reason. */
const TOP_TURN = 0.5;
/** What the camera frames, scene units: the car and the ground round it, more of it ahead, where the page's title stands. */
const ROOM = { home: [[-30, 0, -58], [30, 10, 36]], top: [[-62, 0, -100], [62, 10, 62]], topPhone: [[-40, 0, -70], [40, 10, 46]] } as const;
/** The same while the steps are open: beside their card half the stage is left, and over their sheet on a phone a low
 *  band, and the steps speak of what stands at the wheels. So near already that no scene comes nearer. */
const STEPS_ROOM = { home: [[-15, 0, -30], [15, 10, 27]], top: [[-40, 0, -70], [40, 10, 46]], homePhone: [[-11, 0, -22], [11, 10, 28]], topPhone: [[-20, 0, -38], [20, 10, 42]] } as const;
/** The shell's own width of a phone, px (base.css). */
export const PHONE = 860;
const UP = new THREE.Vector3(0, 1, 0);

export class CircleCamera {
  private readonly room = new StageRoom();
  /** How far the camera is turned from the car's own heading now, rad. */
  private turned = 0;
  /** What it frames the scene about, before it turns with the circle. */
  private readonly centre = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  private isTop = false;
  private readonly close: number;

  /** @param close The surroundings of the car shown, as a share of what a scene of four cars needs; a phone's may be another. */
  constructor(close = 1, phone = close) {
    this.close = window.innerWidth <= PHONE ? phone : close;
  }

  get top(): boolean {
    return this.isTop;
  }

  /** @param steps The card of the scene's steps is open and takes a part of the stage. */
  lookFrom(stage: Stage, top: boolean, steps: boolean): void {
    this.isTop = top;
    const phone = window.innerWidth <= PHONE;
    const [from, to] = steps ? STEPS_ROOM[top ? (phone ? 'topPhone' : 'top') : phone ? 'homePhone' : 'home'] : ROOM[!top ? 'home' : phone ? 'topPhone' : 'top'];
    const close = steps ? 1 : this.close;
    this.room.frame(stage, new THREE.Box3(new THREE.Vector3(...from).multiplyScalar(close), new THREE.Vector3(...to).multiplyScalar(close)));
    // At once: on the way there the camera would not keep to the circle.
    stage.setCameraPreset(top ? 'top' : 'home', { durationS: 0 });
    this.turned = 0;
    this.centre.copy(stage.controls.target);
  }

  leave(stage: Stage): void {
    this.room.frame(stage, null);
  }

  /**
   * Keeps beside a car at `at` on a circle of this radius. The model stands still at the scene's origin, so it is the
   * camera that turns about it, and the visitor's own view with it.
   */
  goRound(stage: Stage, at: PlanePose, radiusM: number): void {
    const course = Math.atan2(at.x, radiusM - at.y);
    const want = course - at.yaw + (this.isTop ? TOP_TURN : 0);
    const by = Math.atan2(Math.sin(want - this.turned), Math.cos(want - this.turned));
    const { camera, controls } = stage;
    // Where the target stands with the turn: a new size of the stage puts it back to where the frame began.
    this.spot.copy(this.centre).applyAxisAngle(UP, this.turned + by);
    if (Math.abs(by) < 1e-5 && this.spot.distanceToSquared(controls.target) < 1e-6) return;
    this.turned += by;
    camera.position.sub(controls.target).applyAxisAngle(UP, by).add(this.spot);
    controls.target.copy(this.spot);
    camera.lookAt(controls.target);
  }
}
