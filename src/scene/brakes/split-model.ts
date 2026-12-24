// The car of the scene 'A split road' (stage B5e): the model of 'Between the axles' on a pad whose two halves differ
// (split-ground.ts), with its front wheels turned by the hands. Over it stand the tyres' forces in their friction circles
// and two arcs: how the brakes turn the car, in the overlays' colour of a yaw moment, and round it how the tyres' side
// forces turn it back, in the colour of those forces, both on the overlays' scale. On the road lie the car's own way and
// that of the other stop, with the outline of the car that made it.
//
// The page writes the overlays' frame and says the moments; nothing here is worked out.

import { Box3, Vector3 } from 'three';
import type { BrakeSpec } from '../../brakes/spec.ts';
import type { StopRows } from '../../brakes/runs/stop-record.ts';
import type { CarBody, CarRecord } from '../../vehicle/car.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { arrowHeadGeometry, CoupleArcs, overlayMaterial } from '../arrows.ts';
import { YAW_SCALE } from '../driveline/overlays.ts';
import { DRIVE_OVERLAY, SPLIT_TRACE } from '../palette.ts';
import { BalanceModel, type RunPose } from './balance-model.ts';
import { PathTrace, type PathCar, type PathPoint } from './path-trace.ts';
import { SkidTrails } from './skid-trails.ts';
import { SplitGround } from './split-ground.ts';

/** From above the car fills the picture and its forces must be told apart on ice: 1 kN = 150 mm, as the scene's legend says, scene units a newton. */
const FORCES = 1.5e-3;
/** The shafts of the arrows: the four forces are what the scene is about, and no thinner than its arcs, scene units. */
const ARROW = 0.2;
/** The arc of what holds the car stands round the arc of what turns it, scene units. */
const HOLD_RADIUS = 12;
const HOLD_WIDTH = 0.17;
const HOLD_HEIGHT = 0.4;
/** The bands on the road, m. */
const OWN_M = 0.16;
const OTHER_M = 0.12;

export class SplitModel extends BalanceModel {
  protected readonly ground: SplitGround;
  private readonly hold: CoupleArcs;
  private readonly holdHead = arrowHeadGeometry();
  private readonly holdMaterial = overlayMaterial(DRIVE_OVERLAY.across);
  private own: PathTrace | null = null;
  private other: PathTrace | null = null;
  protected readonly outline: PathCar;

  constructor(car: CarBody, brakes: BrakeSpec, sides: readonly [left: SurfaceId, right: SurfaceId], { phone = false }: { phone?: boolean } = {}) {
    const ground = new SplitGround(...sides);
    super(car, brakes, { phone, ground, forces: FORCES, arrow: ARROW });
    this.ground = ground;
    // How the load moves is the other scene's; the wheels here show it by their circles.
    for (const layer of ['loads', 'slip', 'heat', 'windUp'] as const) this.overlays.setLayer(layer, false);
    this.overlays.setLayer('yaw', true);
    this.hold = new CoupleArcs(HOLD_RADIUS, HOLD_WIDTH, this.holdHead, this.holdMaterial);
    this.hold.group.position.set(0, HOLD_HEIGHT, (-car.body.wheelbaseM / 2 + this.cgAheadM) * 10);
    this.hold.group.traverse((o) => (o.userData.noFit = true));
    this.hold.set(0, 0, 0);
    this.overlays.group.add(this.hold.group);
    const { dimensions } = car as Partial<CarRecord>;
    const { wheelbaseM, trackFrontM } = car.body;
    const [front, length, width] = dimensions ? [dimensions.frontOverhangM, dimensions.lengthM, dimensions.widthM] : [0.85, wheelbaseM + 1.75, trackFrontM + 0.25];
    const noseM = wheelbaseM / 2 - this.cgAheadM + front;
    this.outline = { noseM, tailM: noseM - length, halfWidthM: width / 2 };
  }

  /** The car with some room for it to swing round, world units: what the page's words keep clear of. */
  carBox(): Box3 {
    const { noseM, tailM, halfWidthM } = this.outline;
    return new Box3(new Vector3(-15 * halfWidthM, 0, 10 * tailM), new Vector3(15 * halfWidthM, 14, 10 * noseM));
  }

  setSides(left: SurfaceId, right: SurfaceId): void {
    this.ground.setSides(left, right);
  }

  /** The stop the car itself makes; null while it is being worked out. */
  setOwn(record: StopRows | null, path: readonly PathPoint[] = []): void {
    this.drop(this.own);
    this.own = null;
    this.setRun(record && new SkidTrails(record, this.wheelsFromCg));
    if (!record) return;
    this.own = new PathTrace(path, { color: SPLIT_TRACE.now, widthM: OWN_M });
    // Over the other way where the two run together.
    this.own.setOrder(-0.5);
    this.group.add(this.own.group);
  }

  /** The stop it is laid beside, or none. */
  setOther(path: readonly PathPoint[] | null): void {
    this.drop(this.other);
    this.other = null;
    if (!path) return;
    this.other = new PathTrace(path, { color: SPLIT_TRACE.other, widthM: OTHER_M, car: this.outline, opacity: 0.85 });
    this.group.add(this.other.group);
  }

  /** A moment: the car's pose and the yaw moment of the tyres' side forces, N·m, to the left positive; that of the brakes is in the overlays' frame. The other stop is shown at `otherS` of its own record. */
  updateSplit(pose: RunPose, holdNm: number, otherS = pose.t): void {
    this.updateRun(pose);
    this.hold.set(0, holdNm, Math.abs(holdNm) * YAW_SCALE);
    const base = -this.cgAheadM * 10;
    this.own?.show(pose.t, pose.x, pose.y, base);
    this.other?.show(otherS, pose.x, pose.y, base);
  }

  /** How the car looks from above, m from its centre of mass: the page's chart draws the same. */
  get plan(): PathCar {
    return this.outline;
  }

  private drop(trace: PathTrace | null): void {
    trace?.group.removeFromParent();
    trace?.dispose();
  }

  override dispose(): void {
    this.drop(this.own);
    this.drop(this.other);
    this.own = this.other = null;
    this.hold.group.removeFromParent();
    this.hold.dispose();
    this.holdHead.dispose();
    this.holdMaterial.dispose();
    super.dispose();
  }
}
