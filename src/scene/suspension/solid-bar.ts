// The anti-roll bar of a solid axle in 3D: its torsion section runs across the car behind the axle, in bushes on brackets
// of the housing (or the de Dion tube), and rides with it; from its ends the arms reach forward, and a link stands up
// from each to the body. When one wheel rises over the other the axle tilts under the body, the links hold the arms'
// ends, and each arm turns about the section by the closed form of a link of fixed length.
//
// The diameter and the arm's length are the car's (the design's barMm and barArmMm); where the bar runs is typical
// drawing, an estimate, chosen to clear the axle, its rods, the springs, the dampers and the half-shafts
// (tests/suspension-bar.test.ts). Scene = (y, z, x)·10 of the axle's own frame.

import * as THREE from 'three';
import { merge } from '../geometry.ts';
import { tag } from '../model-types.ts';
import type { Vec3 } from '../../suspension/spec.ts';
import { roundedPath } from './bar-path.ts';
import { boss, rodBetween, slab, toScene } from './geometry.ts';
import type { PartKey } from '../part-keys.ts';

/** The place, m, from the wheels' centre line: the arms' ends and links, the torsion section's height, the links. */
const PLACE = {
  /** The arm's end behind the axle's line, and its distance from the car's middle. */
  endBackM: 0.065,
  acrossM: 0.3,
  /** The bar under the axle's line. */
  downM: 0.085,
  linkM: 0.15,
  /** The brackets on the torsion section, from the car's middle. */
  bracketM: 0.2,
};
const SIZE = { linkR: 0.008, ballR: 0.015, eyeOfBar: 1.6, eyeR: 0.0165, bendM: 0.05 };

const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);

interface BarSide {
  arm: THREE.Mesh;
  link: THREE.Mesh;
  /** The link's joint on the body, the axle's frame at rest, scene units. */
  top: THREE.Vector3;
  /** The arm's axis at the bend, the axle's design frame, scene units. */
  pivot: THREE.Vector3;
}

export class SolidBar {
  /** The links' joints on the body, for its hangers. */
  readonly bodyPoints: Vec3[];
  private readonly sides: BarSide[] = [];
  private readonly arm: number;
  private readonly axle: THREE.Object3D;
  private readonly inverse = new THREE.Matrix4();
  private readonly t = new THREE.Vector3();
  private readonly d = new THREE.Vector3();

  /**
   * `axle`: the rigid axle's group, which carries the bar; `body`: the group of the links. `tubeAt`: where a bracket at a
   * point across the car meets the tube. `diameterMm` over 0.
   */
  constructor(
    wheelCentre: Vec3,
    bar: { diameterMm: number; armM: number },
    axle: THREE.Object3D,
    body: THREE.Object3D,
    tubeAt: (p: Vec3) => THREE.Vector3,
    looks: { bar: THREE.Material; link: THREE.Material; bracket: THREE.Material },
    keys: { bar: PartKey; link: PartKey; axle: PartKey },
  ) {
    this.axle = axle;
    this.arm = bar.armM * 10;
    const r = bar.diameterMm / 200;
    const endX = wheelCentre[0] - PLACE.endBackM;
    const z = wheelCentre[2] - PLACE.downM;
    const at = (x: number, y: number, up = 0): Vec3 => [x, y, z + up];
    const bend = toScene(at(endX - bar.armM, PLACE.acrossM));
    const end = toScene(at(endX, PLACE.acrossM));
    this.bodyPoints = [at(endX, PLACE.acrossM, PLACE.linkM), at(endX, -PLACE.acrossM, PLACE.linkM)];

    const section = tag(new THREE.Mesh(rodBetween(new THREE.Vector3(-bend.x, bend.y, bend.z), bend, r, 14), looks.bar), keys.bar);
    const brackets: THREE.BufferGeometry[] = [];
    for (const s of [1, -1]) {
      const p = at(endX - bar.armM, s * PLACE.bracketM);
      const seat = toScene(p);
      brackets.push(slab(tubeAt(p), seat, X, 0.12, 0.3), boss(seat, X, r + 0.09, 0.3, 14));
    }
    const mounts = tag(new THREE.Mesh(merge(brackets), looks.bracket), keys.axle);
    axle.add(section, mounts);

    const path = roundedPath([bend.clone().addScaledVector(X, -SIZE.bendM * 10), bend, end], SIZE.bendM * 10);
    const armGeo = merge([
      new THREE.TubeGeometry(path, 24, r, 12, false),
      new THREE.SphereGeometry(Math.max(r * SIZE.eyeOfBar, SIZE.eyeR * 10), 14, 10).translate(end.x, end.y, end.z),
    ]).translate(-bend.x, -bend.y, -bend.z);
    const linkLen = PLACE.linkM * 10;
    const linkGeo = merge([
      new THREE.CylinderGeometry(SIZE.linkR * 10, SIZE.linkR * 10, linkLen, 10).translate(0, linkLen / 2, 0),
      new THREE.SphereGeometry(SIZE.ballR * 10, 12, 8),
      new THREE.SphereGeometry(SIZE.ballR * 10, 12, 8).translate(0, linkLen, 0),
    ]);
    for (const [i, s] of [1, -1].entries()) {
      const arm = tag(new THREE.Mesh(armGeo, looks.bar), keys.bar);
      // The right arm is the left one mirrored: its geometry is symmetric but for the side its bend comes from.
      if (s < 0) arm.scale.x = -1;
      arm.position.set(s * bend.x, bend.y, bend.z);
      const link = tag(new THREE.Mesh(linkGeo, looks.link), keys.link);
      axle.add(arm);
      body.add(link);
      this.sides.push({ arm, link, top: toScene(this.bodyPoints[i]!), pivot: arm.position.clone() });
    }
    for (const o of [section, ...this.sides.map((b) => b.arm)]) o.castShadow = true;
  }

  /** Turns the arms and stands the links for the axle's pose (its group's position and quaternion), `drop` its shift when
   *  pulled apart: the links go with it. */
  pose(drop: THREE.Vector3): void {
    this.axle.updateMatrix();
    this.inverse.copy(this.axle.matrix).invert();
    const a = this.arm;
    const L = PLACE.linkM * 10;
    for (const side of this.sides) {
      // The body joint in the axle's frame, from the arm's pivot: the arm turns in the plane of y (up) and z (forward).
      const top = this.t.copy(side.top).add(drop).applyMatrix4(this.inverse).sub(side.pivot);
      const reach = Math.hypot(top.y, top.z);
      const inPlane = L * L - top.x * top.x;
      const c = Math.max(-1, Math.min(1, (a * a + reach * reach - inPlane) / (2 * a * reach)));
      const up = Math.atan2(top.y, top.z) - Math.acos(c);
      side.arm.rotation.x = -up;
      const end = this.t.set(0, Math.sin(up) * a, Math.cos(up) * a).add(side.pivot).applyMatrix4(this.axle.matrix);
      side.link.position.copy(end);
      side.link.quaternion.setFromUnitVectors(UP, this.d.copy(side.top).add(drop).sub(end).normalize());
    }
  }
}
