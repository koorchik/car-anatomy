// What a wheel's hub can hold (stage V6c): a reduction, one spur pair whose pinion stands on the halfshaft straight above
// the gear on the wheel's axis, and a freewheeling hub, whose ring ties the wheel to its shaft or lets it turn alone.
//
// One mesh turns its two gears against each other, so ahead of a reduction the halfshafts run against the wheels, and the
// final drive has its crown wheel on the other side of the pinion (axle-unit.ts). The halfshaft stands above the wheel's
// axis, which is what the pair is there for besides its ratio: the axle clears more ground. The gears' size, the case
// and the hub's parts are drawn to look right, not data.
//
// Every angle is about the car's own way: forward positive.

import * as THREE from 'three';
import { meshPhase } from '../../drivetrain/gear-geometry.ts';
import type { Degrees, Millimetres, Radians } from '../../shared/units.ts';
import { acquireGearGeometry } from '../gearbox/gear-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { extrude, gearShape, hullShape, merge, MM, zCylinder } from '../geometry.ts';
import type { HubPlan } from './plan.ts';
import { M, wrap, type TrainKit } from './train.ts';
import type { TrainPart } from '../part-keys.ts';

/** The gears stand this far inboard of the wheel's middle, and are this wide, mm. */
export const HUB_GEARS_IN = 72;
const FACE = 24;
/** The case round them: half its width and its wall, mm. */
const CASE_HALF_WIDTH = 20;
const WALL = 10;
/** How far the stub on the wheel's axis reaches past the wheel's middle into a freewheeling hub, mm. */
const INTO_HUB = 58;

export interface HubReducerPlace {
  /** Turns with the halfshaft about X; the pinion is cut on it. */
  shaft: THREE.Object3D;
  /** Stands still with the wheel's carrier, its origin where the halfshaft's axis is and level with it. */
  carrier: THREE.Object3D;
  /** Middle of the wheel from that origin along X, mm, and which way is outward. */
  wheelX: number;
  out: 1 | -1;
}

export class HubReducer {
  /** Turns with the wheel. */
  private readonly gear = new THREE.Group();
  private readonly ratio: number;

  /** `material` is the halfshaft's, so the pair glows with the torque it carries. */
  constructor(kit: TrainKit, { shaft, carrier, wheelX, out }: HubReducerPlace, { teeth: [zp, zg], module, riseM }: HubPlan, material: THREE.Material, freewheel: boolean) {
    this.ratio = zg / zp;
    const x = (wheelX - out * HUB_GEARS_IN) * MM;
    const cut = { module: module as Millimetres, helix: 0 as Degrees, pressureAngle: 20 as Degrees, shift: 0, faceWidth: FACE as Millimetres };
    /** Lays a gear cut round Z along X. */
    const across = (geometry: THREE.BufferGeometry, part: TrainPart, angle: number): THREE.Group => {
      const holder = new THREE.Group();
      holder.rotation.y = Math.PI / 2;
      const mesh = kit.mesh(kit.keep(geometry), material, part);
      mesh.rotation.z = -angle;
      holder.add(mesh);
      return holder;
    };
    const pinion = across(acquireGearGeometry({ ...cut, teeth: zp, boreRadius: 0 }, kit.quality), 'hub-pinion', meshPhase(0 as Radians, zg, zp, 0 as Radians));
    pinion.position.x = x;
    // From the joint's cup, which ends on the inboard side of the case, through the pinion.
    const stub = kit.mesh(alongX(zCylinder(16 * MM, 74 * MM, 20)), material, 'hub-pinion');
    stub.position.x = x - out * 17 * MM;
    shaft.add(pinion, stub);
    this.gear.position.set(x, -riseM * M, 0);
    this.gear.add(across(acquireGearGeometry({ ...cut, teeth: zg, boreRadius: 0 }, kit.quality), 'hub-gear', 0));
    const reach = HUB_GEARS_IN + (freewheel ? INTO_HUB : 0);
    const axle = kit.mesh(alongX(zCylinder(17 * MM, (reach + 14) * MM, 20)), material, 'hub-gear');
    axle.position.x = ((out * (reach - 14)) / 2) * MM;
    this.gear.add(axle);
    carrier.add(this.gear);
    const tip = (z: number): number => (module * (z / 2 + 1) + WALL) * MM;
    const shape = hullShape([{ x: 0, y: 0, r: tip(zp) }, { x: 0, y: -riseM * M, r: tip(zg) }]);
    const housing = extrude(shape, 2 * CASE_HALF_WIDTH * MM, { thickness: 3 * MM, segments: 1 }).rotateY(Math.PI / 2);
    kit.shell(carrier, housing.translate(x, 0, 0), 'hub-case', 0);
  }

  /** The halfshaft has turned by `angle`, counted the wheel's way. */
  turn(angle: number): void {
    this.gear.rotation.x = -wrap(angle / this.ratio);
  }

  /** The wheel's side of the reduction for the halfshaft's angle. */
  atWheel(angle: number): number {
    return angle / this.ratio;
  }
}

const alongX = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateY(Math.PI / 2);

/** How far the ring slides out of the cap's teeth to let the wheel go, mm. */
const RING_THROW = 17;

/** On the wheel's outer face: the cap turns with the wheel, the splined shaft with the halfshaft, the ring joins them. */
export class FreewheelHub {
  private readonly shaft = new THREE.Group();
  private readonly ring = new THREE.Group();
  private readonly gold: THREE.MeshStandardMaterial;
  private readonly kit: TrainKit;
  private readonly wheel: THREE.Object3D;
  private closed: boolean | null = null;

  /** `holder` stands with the wheel, its Z outward; `wheel` turns in it. `through`: the shaft has to be drawn from the wheel's middle. */
  constructor(kit: TrainKit, holder: THREE.Object3D, wheel: THREE.Object3D, material: THREE.Material, through: boolean) {
    this.kit = kit;
    this.wheel = wheel;
    this.gold = kit.metal('#c9a64a', 0.9, 0.35);
    kit.drum(wheel, lathe([[0, 104], [40, 104], [50, 97], [52, 56], [60, 54], [60, 48], [24, 48]].reverse() as Array<[number, number]>, 36), 'freewheel');
    // The cap's inner teeth, at its foot.
    const teeth = new THREE.Shape();
    teeth.absarc(0, 0, 50 * MM, 0, Math.PI * 2, false);
    teeth.holes.push(new THREE.Path(gearShape(40 * MM, 36.5 * MM, 24, 0).getPoints()));
    wheel.add(kit.mesh(extrude(teeth, 14 * MM).translate(0, 0, 65 * MM), kit.steel, 'freewheel'));
    const splined = [extrude(gearShape(24 * MM, 21.5 * MM, 20, 0), 40 * MM).translate(0, 0, 76 * MM)];
    if (through) splined.push(zCylinder(17 * MM, 60 * MM, 20, 0, 0, 28 * MM));
    this.shaft.add(kit.mesh(merge(splined), material, 'freewheel-ring'));
    this.ring.add(kit.mesh(extrude(gearShape(39 * MM, 35.5 * MM, 24, 24.5 * MM), 12 * MM).translate(0, 0, 65 * MM), this.gold, 'freewheel-ring'));
    holder.add(this.shaft, this.ring);
  }

  /** `angle` is the shaft's at the wheel, forward positive; the holder's Z is to the car's left on a left wheel. */
  turn(angle: number, left: boolean, closed: boolean): void {
    this.shaft.rotation.z = wrap(left ? angle : -angle);
    // Closed, the ring stands in the cap's teeth and turns as one with the wheel.
    this.ring.rotation.z = closed ? this.wheel.rotation.z : this.shaft.rotation.z;
    if (closed === this.closed) return;
    this.closed = closed;
    this.ring.position.z = closed ? 0 : RING_THROW * MM;
    this.kit.glow(this.gold, closed ? 1 : 0);
  }

  /** Whether the ring ties the wheel to its shaft as drawn. */
  get locked(): boolean {
    return this.closed === true;
  }
}
