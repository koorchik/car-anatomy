// The solid-axle page's rig in 3D (stage P6b, src/ui/suspensions/solid-scene.ts): the solid axle (solid-axle-model.ts)
// hung under its body, the body rolled by the rig's angle over a level road, the road raised by the heave and a block
// under the left wheel for the bump. The rig (src/suspension/solid-rig.ts) has solved where the wheels stand on that
// road, and this model draws that state: it does not solve again.
//
// Frames. The rig's world turns the axle's own frame by the roll φ about the car's x axis through the road under the
// middle of the axle, left side up positive: a body point (y, z) stands at height y·sin φ + z·cos φ. In the scene,
// (y, z, x)·10, that is a turn about the scene's Z axis by φ. The road and the block stay level in the world.

import * as THREE from 'three';
import type { Metres } from '../../shared/units.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import type { PartInfo } from '../parts-info.ts';
import type { SolidRigInput } from '../../suspension/solid-rig.ts';
import { drawnRimWidthM } from '../../vehicle/tyre-size.ts';
import { SolidAxleModel, type SolidAxleModelOptions } from './solid-axle-model.ts';

/** The wheel a solid axle's model draws, from a design's tyre size: rim radius, rim width (an
 *  estimate, drawnRimWidthM) and section width, m. */
export function solidWheel(a: { rimIn: number; tyreWidthMm: number }): SolidAxleModelOptions['wheel'] {
  return { rimRadiusM: (a.rimIn * 0.0254) / 2, rimWidthM: drawnRimWidthM((a.tyreWidthMm / 1000) as Metres), tyreWidthM: a.tyreWidthMm / 1000 };
}

/** The anti-roll bar a solid axle's model draws, from a design's: its diameter, 0 for none, and its arms' length. */
export function solidBar(a: { barMm: number; barArmMm: number }): NonNullable<SolidAxleModelOptions['bar']> {
  return { diameterMm: a.barMm, armM: a.barArmMm / 1000 };
}

/** The road's size beyond the wheels and along the car, m. */
const ROAD_SIDE_M = 0.6;
const ROAD_LENGTH_M = 2.6;
const ROAD_THICK_M = 0.02;
/** The bump block along the car, m, and how much wider than the tyre. */
const BLOCK_LENGTH_M = 0.5;
const BLOCK_EXTRA_M = 0.08;

export class SolidRigModel implements SceneModel<SolidRigInput> {
  readonly group = new THREE.Group();
  readonly axle: SolidAxleModel;
  readonly parts: Record<string, PartInfo>;
  private readonly body = new THREE.Group();
  private readonly road: THREE.Mesh;
  private readonly block: THREE.Mesh;
  private readonly roadMat = new THREE.MeshStandardMaterial({ color: '#2b3438', roughness: 0.95, metalness: 0 });
  private readonly blockMat = new THREE.MeshStandardMaterial({ color: '#8a8f86', roughness: 0.9, metalness: 0 });

  constructor(options: SolidAxleModelOptions) {
    this.axle = new SolidAxleModel(options);
    this.parts = this.axle.parts;
    this.body.add(this.axle.group);
    this.group.add(this.body);
    const spec = options.spec;
    const half = spec.wheelCentre[1];
    const roadGeo = new THREE.BoxGeometry((2 * half + 2 * ROAD_SIDE_M) * 10, ROAD_THICK_M * 10, ROAD_LENGTH_M * 10).translate(0, (-ROAD_THICK_M / 2) * 10, 0);
    this.road = new THREE.Mesh(roadGeo, this.roadMat);
    this.road.receiveShadow = true;
    this.road.userData.noFit = true;
    this.road.raycast = () => {};
    const blockGeo = new THREE.BoxGeometry((options.wheel.tyreWidthM + BLOCK_EXTRA_M) * 10, 1, BLOCK_LENGTH_M * 10).translate(0, 0.5, 0);
    this.block = new THREE.Mesh(blockGeo, this.blockMat);
    this.block.position.set(half * 10, 0, spec.wheelCentre[0] * 10);
    this.block.receiveShadow = true;
    this.block.castShadow = true;
    this.block.raycast = () => {};
    this.block.visible = false;
    this.group.add(this.road, this.block);
  }

  /** Draws the rig's solved state (SolidRig.state) under the body at the rig's input. */
  show(state: Float64Array, input: SolidRigInput): void {
    this.body.rotation.set(0, 0, input.rollRad);
    this.road.position.y = input.heaveM * 10;
    this.block.visible = input.bumpM > 1e-4;
    this.block.position.y = input.heaveM * 10;
    this.block.scale.y = Math.max(1e-3, input.bumpM * 10);
    this.axle.showState(state);
  }

  /** Nothing moves between the rig's changes. */
  update(): void {}

  setView(view: ViewMode): void {
    this.axle.setView(view);
  }

  setExplode(amount: number): void {
    this.axle.setExplode(amount);
  }

  setFailure(part: string | null): void {
    this.axle.setFailure(part);
  }

  anchors(): Record<string, THREE.Vector3> {
    return this.axle.anchors();
  }

  dispose(): void {
    this.axle.dispose();
    this.road.geometry.dispose();
    this.block.geometry.dispose();
    this.roadMat.dispose();
    this.blockMat.dispose();
  }
}
