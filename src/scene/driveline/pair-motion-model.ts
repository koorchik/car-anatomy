// Two cars side by side on the move (the pair page's slippery start and gas in a turn, stage W8): two DrivelineModel in
// one model of the stage, each under overlays of its own (overlays.ts). The first car stands on the left as the camera
// sees them from behind. Neither goes anywhere: the road moves under them, and a car that is ahead of the other stands
// so much farther forward (`aheadM`).
//
// The frame the camera is set for is that of the two largest cars of the section, as in PairModel, so a smaller car is
// smaller on the screen too, and a change of the pair does not move the camera.
//
// Frame: forward is −Z, x to the cars' right, y up, the wheelbases' middles at z = 0; scene units, 1 = 100 mm.

import * as THREE from 'three';
import { newOverlayFrame, type OverlayCar, type OverlayFrame } from '../../drive-layout/overlay-frame.ts';
import type { Metres } from '../../shared/units.ts';
import type { CarRecord, Vec3 } from '../../vehicle/car.ts';
import { inert } from '../arrows.ts';
import { drawCalls } from '../car/detail.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { DrivelineModel } from './model.ts';
import { DrivelineOverlays, overlayRoom, type OverlayGain, type OverlayLayer } from './overlays.ts';
import { PAIR_SIDES, type PairFrame, type PairInputs, type PairSide } from './pair-model.ts';
import { M } from './train.ts';

/** From the middle of one car to that of the other, m: room for a friction circle and a load bar between them [illustration]. */
export const MOTION_LANE_M = 3.4;
/** The frame reaches so far past the noses, m: seen from behind, that is where the page's title and its tabs stand. */
const AHEAD_M = 3.2;
/** A name hangs over the roof by this, scene units. */
const OVER_ROOF = 2;
/** Units pulled apart no longer stand where the overlays are drawn. */
const APART = 0.01;

/** How a car's body stands against its wheels: up, m, nose down and left side up, rad. */
export interface BodyStance {
  heaveM: number;
  pitch: number;
  roll?: number;
}

class Side {
  readonly model: DrivelineModel;
  readonly overlays: DrivelineOverlays;
  readonly overlay: OverlayFrame;
  readonly drawn: OverlayCar;
  /** Holds the car at its place beside the other. */
  readonly stand = new THREE.Group();
  /** Over the roof, in the stand's frame. */
  readonly roof: THREE.Vector3;

  constructor(side: PairSide, inputs: PairInputs, overlayCar: (model: DrivelineModel) => OverlayCar, quality: MeshQuality) {
    this.model = new DrivelineModel(inputs, { quality });
    const car = overlayCar(this.model);
    const { plan } = this.model;
    this.drawn = { ...car, axlesXM: [plan.front.wheels[0][0] as Metres, plan.rear.wheels[0][0] as Metres] };
    this.overlays = new DrivelineOverlays(this.drawn).seat('gearbox', plan.midX);
    this.overlay = newOverlayFrame(this.drawn);
    this.model.group.add(this.overlays.group);
    this.stand.position.x = ((side === 'a' ? -1 : 1) * MOTION_LANE_M * M) / 2;
    this.stand.userData.noFit = true;
    this.stand.add(this.model.group);
    this.model.showRoads(false);
    this.roof = new THREE.Vector3(0, inputs.car.dimensions!.heightM * M + OVER_ROOF, 0);
  }
}

export class PairMotionModel implements SceneModel<PairFrame> {
  readonly group = new THREE.Group();
  private readonly sides: Readonly<Record<PairSide, Side>>;
  private readonly frame: THREE.Mesh;
  /** Draw calls the scene adds beside the cars; null: no phone, everything is drawn. */
  private beside: number | null = null;
  private apart = false;

  /** @param largest The outlines of every car that can stand here, for the one frame of all pairs. */
  constructor(
    inputs: Readonly<Record<PairSide, PairInputs>>,
    overlayCars: Readonly<Record<PairSide, (model: DrivelineModel) => OverlayCar>>,
    largest: ReadonlyArray<Pick<CarRecord, 'dimensions'>>,
    quality: MeshQuality = 'high',
  ) {
    this.sides = { a: new Side('a', inputs.a, overlayCars.a, quality), b: new Side('b', inputs.b, overlayCars.b, quality) };
    const most = (of: 'widthM' | 'heightM' | 'lengthM'): number => M * Math.max(...largest.map((o) => o.dimensions![of]));
    this.frame = inert(new THREE.Mesh(new THREE.BoxGeometry(MOTION_LANE_M * M + most('widthM'), most('heightM'), most('lengthM') + AHEAD_M * M).translate(0, most('heightM') / 2, (-AHEAD_M * M) / 2)));
    this.frame.visible = false;
    this.group.add(this.sides.a.stand, this.sides.b.stand, this.frame);
    this.setView('xray');
  }

  car(side: PairSide): DrivelineModel {
    return this.sides[side].model;
  }

  overlays(side: PairSide): DrivelineOverlays {
    return this.sides[side].overlays;
  }

  /** A side's car as its overlays have it: the shafts and the clutches a frame of theirs lists. */
  overlayCar(side: PairSide): OverlayCar {
    return this.sides[side].drawn;
  }

  /** What a side's overlays draw at the next update: the scene writes it. */
  overlay(side: PairSide): OverlayFrame {
    return this.sides[side].overlay;
  }

  /** Where a car stands: so far ahead of its lane's own place, m, and how its body leans about `cg` of its own frame. */
  place(side: PairSide, aheadM: number, stance: BodyStance, cg: Vec3): void {
    const { model, stand } = this.sides[side];
    stand.position.z = -aheadM * M;
    model.setBodyPose(stance.heaveM, stance.pitch, cg, stance.roll ?? 0);
  }

  /** Whether the frame keeps its room ahead of the noses: beside the steps' card the page's title is not over the cars. */
  setRoomAhead(on: boolean): void {
    const { frame } = this;
    const { min, max } = (frame.geometry.boundingBox ??= new THREE.Box3().setFromBufferAttribute(frame.geometry.getAttribute('position') as THREE.BufferAttribute));
    const long = max.z - min.z;
    frame.scale.z = on ? 1 : (long - AHEAD_M * M) / long;
    frame.position.z = on ? 0 : (-(min.z + max.z) / 2) * frame.scale.z;
  }

  /** Where a car's name hangs, in the model's frame. */
  roof(side: PairSide, out: THREE.Vector3): THREE.Vector3 {
    const { stand, roof } = this.sides[side];
    return out.copy(roof).add(stand.position);
  }

  /** x of a car's middle, scene units: the ground of its own turn stands there. */
  middle(side: PairSide): number {
    return this.sides[side].stand.position.x;
  }

  update(frame: PairFrame): void {
    for (const side of PAIR_SIDES) {
      const { model, overlays, overlay } = this.sides[side];
      model.update(frame[side]);
      overlays.update(overlay);
      model.steerWheels(overlay.steer[0]!);
    }
  }

  setGain(gain: OverlayGain | null): void {
    for (const side of PAIR_SIDES) this.sides[side].overlays.setGain(gain);
  }

  setLayer(layer: OverlayLayer, on: boolean): void {
    for (const side of PAIR_SIDES) this.sides[side].overlays.setLayer(layer, on);
  }

  setView(view: ViewMode): void {
    for (const side of PAIR_SIDES) this.sides[side].model.setView(view);
    this.fit();
  }

  /** A phone's frame: what the scene draws beside the cars, in draw calls. The overlays take what is left, half each. */
  setBeside(calls: number | null): void {
    this.beside = calls;
    this.fit();
  }

  /** Draw calls of both cars without their overlays. */
  get carCalls(): number {
    for (const side of PAIR_SIDES) this.sides[side].overlays.group.removeFromParent();
    const calls = drawCalls(this.group);
    for (const side of PAIR_SIDES) this.sides[side].model.group.add(this.sides[side].overlays.group);
    return calls;
  }

  private fit(): void {
    if (this.beside === null) return;
    const each = Math.floor(overlayRoom(this.carCalls + this.beside) / 2);
    for (const side of PAIR_SIDES) this.sides[side].overlays.fit(each);
  }

  setExplode(amount: number): void {
    this.apart = amount > APART;
    for (const side of PAIR_SIDES) {
      const { model, overlays } = this.sides[side];
      model.setExplode(amount);
      overlays.group.visible = !this.apart;
    }
  }

  setFailure(): void {}

  setHighlight(on: boolean): void {
    for (const side of PAIR_SIDES) this.sides[side].model.setHighlight(on);
  }

  setGhost(alpha: number): void {
    for (const side of PAIR_SIDES) this.sides[side].model.setGhost(alpha);
  }

  setRenderBand(base: number): void {
    for (const side of PAIR_SIDES) this.sides[side].model.setRenderBand(base);
  }

  dispose(): void {
    for (const side of PAIR_SIDES) {
      this.sides[side].overlays.dispose();
      this.sides[side].model.dispose();
    }
    this.frame.geometry.dispose();
    (this.frame.material as THREE.Material).dispose();
  }
}
