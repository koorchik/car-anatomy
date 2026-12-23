// What pulls at the steering rack, over the car (stage V8a): the rack with its tie rods and the two kingpin axes as thin
// lines, an arrow at each end of the rack for the force of that wheel, and a thicker white one in the middle for the
// sum, which the hands on the steering wheel have to hold. The two arrows of a car with equal halfshafts are long and
// nearly cancel; what is left is the white one. Lengths are on a scale of their own (RACK_SCALE): the forces of a tyre
// are ten times as large.
//
// Three draw calls. Frame: the car's front-axle frame as the other overlays draw it (car-frame.ts); LayoutStage.attach
// seats the group. Drawn on top of everything and never picked.

import * as THREE from 'three';
import type { SteerAxle, SteerMoment } from '../../drive-layout/torque-steer.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { toScene } from '../car/car-frame.ts';
import { OVERLAY_WHITE, RACK_FORCE } from '../palette.ts';

/** Length of an arrow per newton, scene units: 1 kN = 400 mm. */
export const RACK_SCALE = 4 / 1000;

/** Sizes that carry no number, scene units. */
const SIDE_WIDTH = 0.1;
const SUM_WIDTH = 0.17;
const LINE_R = 0.05;
/** How far over the rack the sum stands, and how far the kingpin axes are drawn below and above the wheel's middle, m. */
const SUM_OVER_M = 0.16;
const AXIS_M: readonly [number, number] = [0.3, 0.42];

const UP = new THREE.Vector3(0, 1, 0);

export class SteerOverlay {
  readonly group = new THREE.Group();
  /** Where the sum's label stands, in the group. */
  readonly labelAt = new THREE.Vector3();
  private readonly axle: SteerAxle;
  private readonly arrows: Arrows;
  private readonly lines: THREE.InstancedMesh;
  private readonly ends: readonly [THREE.Vector3, THREE.Vector3];
  private readonly sumAt: THREE.Vector3;
  private readonly disposables: Array<{ dispose(): void }> = [];

  constructor(axle: SteerAxle) {
    this.axle = axle;
    const { rackEnd } = axle.picture;
    const shaft = arrowShaftGeometry();
    const head = arrowHeadGeometry();
    const flat = overlayMaterial(OVERLAY_WHITE);
    const thin = overlayMaterial(RACK_FORCE.linkage);
    thin.opacity = 0.6;
    const line = outOfFrame(new THREE.CylinderGeometry(1, 1, 1, 8).translate(0, 0.5, 0));
    this.disposables.push(shaft, head, flat, thin, line);
    this.arrows = new Arrows(shaft, head, flat, [RACK_FORCE.left, RACK_FORCE.right, RACK_FORCE.sum], [SIDE_WIDTH, SIDE_WIDTH, SUM_WIDTH], ON_TOP + 2);
    // The rack, two tie rods, two axes.
    this.lines = inert(new THREE.InstancedMesh(line, thin, 5), ON_TOP + 1);
    this.lines.boundingBox = new THREE.Box3();
    this.lines.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    this.ends = [toScene(rackEnd), toScene(mirror(rackEnd))];
    this.sumAt = toScene([rackEnd[0], 0, rackEnd[2] + SUM_OVER_M]);
    this.labelAt.copy(this.sumAt);
    this.group.add(this.lines, this.arrows.shafts, this.arrows.heads);
    this.group.traverse((o) => (o.userData.noFit = true));
    this.setOffset(axle.kingpinOffsetM);
  }

  /** Stands the kingpin axes this far inboard of the wheels' middles. */
  setOffset(offsetM: number): void {
    const { rackEnd, knuckle, axisAt, axisUp } = this.axle.picture;
    const y = axisAt[1] + this.axle.kingpinOffsetM - offsetM;
    const on = (s: number): Vec3 => [axisAt[0] + s * axisUp[0], y + s * axisUp[1], axisAt[2] + s * axisUp[2]];
    const [low, high] = [on(-AXIS_M[0]), on(AXIS_M[1])];
    const segments: Array<[Vec3, Vec3]> = [
      [mirror(rackEnd), rackEnd],
      [rackEnd, knuckle],
      [mirror(rackEnd), mirror(knuckle)],
      [low, high],
      [mirror(low), mirror(high)],
    ];
    segments.forEach(([a, b], i) => {
      const from = toScene(a);
      const way = toScene(b).sub(from);
      const length = way.length();
      this.lines.setMatrixAt(i, new THREE.Matrix4().compose(from, new THREE.Quaternion().setFromUnitVectors(UP, way.divideScalar(length)), new THREE.Vector3(LINE_R, length, LINE_R)));
    });
    this.lines.instanceMatrix.needsUpdate = true;
  }

  update(m: SteerMoment): void {
    const { axisCos, steerPerRackM, picture } = this.axle;
    const perNm = (steerPerRackM / axisCos) * picture.sign * RACK_SCALE;
    // Left is +X in this frame. An arrow ends where its force pulls the rack from, so the two never cross the middle.
    for (let s = 0; s < 2; s++) {
      const at = this.ends[s]!;
      const x = (m.jointNm[s]! + m.pullNm[s]!) * perNm;
      const inward = (s === 0 ? -1 : 1) * x > 0;
      this.arrows.set(s, inward ? at.x - x : at.x, at.y, at.z, x, 0, 0);
    }
    const { x, y, z } = this.sumAt;
    const sum = m.rackN * picture.sign * RACK_SCALE;
    this.arrows.set(2, x, y, z, sum, 0, 0);
    this.arrows.commit();
  }

  dispose(): void {
    this.arrows.dispose();
    this.lines.dispose();
    for (const d of this.disposables) d.dispose();
  }
}

const mirror = (p: Vec3): Vec3 => [p[0], -p[1], p[2]];
