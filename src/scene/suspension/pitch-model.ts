// The braking and acceleration scene's model (suspensions plan, the pitch scene; stage P9): the whole car as the roll
// scene draws it (roll-model.ts, both axles with their body slices, the load bars over the wheels), pitching and
// rolling as the chassis settles under the brakes or the drive. On it, in the body's frame beside the left wheels:
// each axle's side-view instant centre with its two lines, from the contact patch and from the wheel centre
// (pitch.ts, sideView); the one the axle's force reacts along now is bright, the other faint, and a dashed line shows
// where a 100 % anti would put it. Under the patches, arrows of the force along the road. On a rear-driven car with its
// engine in front, curved arrows about the propshaft's line show its torque's reactions: on the body at the gearbox,
// and on the live axle's beam, turning the other way; with the differential on the body the second arrow is on the
// body too, at the differential, and the two cancel there (steps 6 and 7).
//
// Frames as in roll-model.ts: scene = (y, z, x)·10, origin on the road under the centre of mass; the body group heaves,
// rolls and pitches about it. Moments about the car's x axis are about the scene's Z.

import * as THREE from 'three';
import type { Metres, MetresPerS2 } from '../../shared/units.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import type { PartInfo } from '../parts-info.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, inert, ON_TOP, outOfFrame, overlayMaterial } from '../arrows.ts';
import { POWER, ROLL_CENTRE, SUSPENSION_FORCE } from '../palette.ts';
import type { CarChassis } from '../../suspension/car-chassis.ts';
import type { Chassis } from '../../suspension/chassis.ts';
import { newSideView, reactsAtPatch, sideView, type PitchState, type SideView } from '../../suspension/pitch.ts';
import { newRollState, type RollState } from '../../suspension/roll.ts';
import { FORCE_SCALE } from './overlays.ts';
import { RollModel, type RollAxle, type RollBeamAxle, type RollSolidAxle } from './roll-model.ts';

export type PitchView = 'side' | 'rear';

export interface PitchModelOptions {
  chassis: Chassis;
  axles: readonly [RollAxle | RollBeamAxle | RollSolidAxle, RollAxle | RollBeamAxle | RollSolidAxle];
  shell?: CarChassis | null;
}

/** The colours of the construction (the panel's legend says the same). */
export const PITCH_COLORS = {
  /** The line the force reacts along now, and the instant centre. */
  active: ROLL_CENTRE.instant,
  /** The other line of the axle. */
  passive: '#6f8a7a',
  /** Where a 100 % anti would be. */
  full: '#ece6d6',
  /** The propshaft's torque and its reactions. */
  moment: POWER,
} as const;

/** How far a line runs when its instant centre is far away or at infinity, m. */
const LINE_REACH_M = 2.2;
/** Farthest instant centre drawn as a point, m from the wheel. */
const IC_FAR_M = 6;
/** Clear of the left tyre's outer face, m: the construction stands there, nearest the camera of the side view. */
const OUTSIDE_M = 0.18;
/** The curved arrows: radius, tube radius and the sweep a full-throttle torque reaches, scene units and rad. */
const ARC_R = 2.6;
const ARC_W = 0.09;
const ARC_MAX = (280 * Math.PI) / 180;
const ARC_SEGMENTS = 96;
/** Propshaft torque that sweeps the full arc, N·m. */
const ARC_FULL_NM = 900;
/** Where the gearbox stands behind the front axle, m (an estimate for the picture only). */
const GEARBOX_BEHIND_M = 1.25;
/** Height of the propshaft's line above the road at design, m (an estimate for the picture only). */
const SHAFT_Z_M = 0.38;

/** Width of the construction's rods, scene units: lines of WebGL are one pixel wide whatever is asked. */
const ROD_W = 0.045;

const UP = new THREE.Vector3(0, 1, 0);
/** Scratch for the arcs' heads, so a frame allocates nothing. */
const TANGENT = new THREE.Vector3();
/** The rods' colours, parsed once. */
const ROD_ACTIVE = new THREE.Color(PITCH_COLORS.active);
const ROD_PASSIVE = new THREE.Color(PITCH_COLORS.passive);

/** Straight rods between two points, one instanced mesh, each with its own colour. */
class Rods {
  readonly mesh: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly a = new THREE.Vector3();
  private readonly d = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    this.mesh = inert(new THREE.InstancedMesh(geometry, material, count));
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.boundingBox = new THREE.Box3();
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    for (let i = 0; i < count; i++) this.mesh.setColorAt(i, this.c.set('#ffffff'));
  }

  /** Rod i from (x0, y0, z0) to (x1, y1, z1), scene units. */
  set(i: number, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: THREE.Color): void {
    this.d.set(x1 - x0, y1 - y0, z1 - z0);
    const length = this.d.length();
    this.q.setFromUnitVectors(UP, length > 0 ? this.d.divideScalar(length) : UP);
    this.mesh.setMatrixAt(i, this.m.compose(this.a.set(x0, y0, z0), this.q, this.s.set(ROD_W, Math.max(length, 1e-6), ROD_W)));
    this.mesh.setColorAt(i, color);
  }

  commit(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** A curved arrow about the scene's Z, centred at the group's origin, whose sweep grows with the moment. */
class MomentArc {
  readonly group = new THREE.Group();
  private readonly turn = new THREE.Group();
  private readonly tube: THREE.Mesh;
  private readonly head: THREE.Mesh;
  private readonly geometry: THREE.TubeGeometry;

  constructor(material: THREE.Material, headGeo: THREE.BufferGeometry) {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= ARC_SEGMENTS; i++) {
      const a = (i / ARC_SEGMENTS) * ARC_MAX;
      points.push(new THREE.Vector3(Math.cos(a) * ARC_R, Math.sin(a) * ARC_R, 0));
    }
    this.geometry = outOfFrame(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), ARC_SEGMENTS, ARC_W, 8, false));
    this.tube = inert(new THREE.Mesh(this.geometry, material), ON_TOP + 2);
    this.head = inert(new THREE.Mesh(headGeo, material), ON_TOP + 2);
    this.turn.add(this.tube, this.head);
    this.group.add(this.turn);
    this.group.visible = false;
  }

  /** The moment about the car's x axis as a share of the full sweep; its sign is the sense (positive: left side up,
   *  counter-clockwise seen from in front of the car). */
  set(share: number): void {
    const sweep = Math.min(1, Math.abs(share)) * ARC_MAX;
    if (sweep < 0.12) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    // Counter-clockwise about +Z from the start angle; the opposite sense is the same arc turned half round Y.
    this.group.rotation.y = share > 0 ? 0 : Math.PI;
    this.turn.rotation.z = Math.PI / 2 - sweep / 2;
    const headLen = Math.min(ARC_W * 5, sweep * ARC_R * 0.4);
    const shown = sweep - headLen / ARC_R;
    this.geometry.setDrawRange(0, Math.max(1, Math.round((shown / ARC_MAX) * ARC_SEGMENTS)) * 8 * 6);
    this.head.position.set(Math.cos(shown) * ARC_R, Math.sin(shown) * ARC_R, 0);
    this.head.quaternion.setFromUnitVectors(UP, TANGENT.set(-Math.sin(shown), Math.cos(shown), 0));
    this.head.scale.set(ARC_W * 2.6, headLen, ARC_W * 2.6);
  }

  dispose(): void {
    this.geometry.dispose();
  }
}

export class PitchModel implements SceneModel<PitchState> {
  readonly group = new THREE.Group();
  readonly parts: Record<string, PartInfo>;
  /** Each axle's side view at the state last drawn, front and rear (the page's numbers read it). */
  readonly sides: [SideView, SideView] = [newSideView(), newSideView()];
  private readonly roll: RollModel;
  private readonly chassis: Chassis;
  private readonly rollState: RollState = newRollState();
  private readonly construction = new THREE.Group();
  private readonly rodMat = overlayMaterial('#ffffff');
  private readonly fullMat = new THREE.LineDashedMaterial({ color: PITCH_COLORS.full, dashSize: 0.25, gapSize: 0.18, depthTest: false, depthWrite: false, transparent: true, opacity: 0.6, toneMapped: false });
  private readonly icMat = overlayMaterial(PITCH_COLORS.active);
  private readonly dotGeo = outOfFrame(new THREE.SphereGeometry(0.16, 16, 12));
  private readonly rods: Rods;
  private readonly fullLines: THREE.LineSegments;
  private readonly ic: THREE.Mesh[];
  private readonly arcMat = overlayMaterial(PITCH_COLORS.moment);
  private readonly arcFaintMat = overlayMaterial(PITCH_COLORS.moment);
  private readonly headGeo = arrowHeadGeometry();
  private readonly shaftGeo = arrowShaftGeometry();
  private readonly arcs: { engine: MomentArc; axle: MomentArc; diff: MomentArc };
  private readonly arrowMat = overlayMaterial('#ffffff');
  private readonly fx: Arrows;
  private readonly side: number;

  constructor(options: PitchModelOptions) {
    const { chassis } = options;
    this.chassis = chassis;
    this.roll = new RollModel({ view: 'car', chassis, axles: options.axles, shell: options.shell ?? null, jack: false });
    this.roll.setConstruction(false);
    this.group.add(this.roll.group);
    this.parts = this.roll.parts;
    const left = chassis.corners[0];
    this.side = (Math.max(left.y, chassis.corners[2].y) + OUTSIDE_M) * 10;

    // Per axle: patch → IC and wheel centre → IC, a rod each; the 100 % line a dashed segment each.
    const fullGeo = outOfFrame(new THREE.BufferGeometry());
    fullGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    // The dashes' distances along each segment, written in drawAxle (Line.computeLineDistances allocates each call).
    fullGeo.setAttribute('lineDistance', new THREE.BufferAttribute(new Float32Array(4), 1).setUsage(THREE.DynamicDrawUsage));
    this.fullLines = new THREE.LineSegments(fullGeo, this.fullMat);
    this.fullLines.frustumCulled = false;
    this.fullLines.renderOrder = ON_TOP;
    this.fullLines.raycast = () => {};
    this.rods = new Rods(this.shaftGeo, this.rodMat, 4);
    this.ic = [0, 1].map(() => inert(new THREE.Mesh(this.dotGeo, this.icMat), ON_TOP + 1));
    this.construction.add(this.rods.mesh, this.fullLines, ...this.ic);
    this.roll.body.add(this.construction);

    this.arcFaintMat.opacity = 0.55;
    this.arcs = {
      engine: new MomentArc(this.arcMat, this.headGeo),
      axle: new MomentArc(this.arcMat, this.headGeo),
      diff: new MomentArc(this.arcFaintMat, this.headGeo),
    };
    const engineAt = chassis.axleX[0] - GEARBOX_BEHIND_M;
    this.arcs.engine.group.position.set(0, SHAFT_Z_M * 10, engineAt * 10);
    this.arcs.diff.group.position.set(0, SHAFT_Z_M * 10, chassis.axleX[1] * 10);
    this.arcs.axle.group.position.set(0, chassis.corners[2].designWheelZM * 10, chassis.axleX[1] * 10);
    // The engine's and the differential's reactions turn with the body; the axle's with the road (its beam).
    this.roll.body.add(this.arcs.engine.group, this.arcs.diff.group);
    this.group.add(this.arcs.axle.group);

    this.fx = new Arrows(this.shaftGeo, this.headGeo, this.arrowMat, [0, 1, 2, 3].map(() => SUSPENSION_FORCE.tyre), [0.07, 0.07, 0.07, 0.07]);
    for (let i = 0; i < 4; i++) this.fx.hide(i);
    this.fx.commit();
    this.group.add(this.fx.shafts, this.fx.heads);
  }

  /** Shows or hides the instant centres and their lines. */
  setConstruction(on: boolean): void {
    this.construction.visible = on;
  }

  update(s: PitchState): void {
    const r = this.rollState;
    r.ay = 0 as MetresPerS2;
    r.z = s.z;
    r.roll = s.roll;
    r.pitch = s.pitch;
    r.travel.set(s.travel);
    r.fz.set(s.fz);
    r.geometric.set(s.links);
    r.elastic.set(s.elastic);
    r.unsprung.set(s.unsprung);
    r.impossible = s.impossible;
    this.roll.update(r);
    const c = this.chassis;
    const brake = s.ax <= 0;
    for (let j = 0; j < 2; j++) {
      const k = j as 0 | 1;
      const v = sideView(c, k, s.travel[2 * k]! as Metres, s.travel[2 * k + 1]! as Metres, this.sides[k]);
      this.drawAxle(k, v, reactsAtPatch(c, k, brake), brake);
    }
    this.rods.commit();
    (this.fullLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.fullLines.geometry.getAttribute('lineDistance') as THREE.BufferAttribute).needsUpdate = true;
    // The propshaft's torque: the engine's reaction on the body, the pinion's on the beam or on the body.
    const share = s.shaftNm / ARC_FULL_NM;
    this.arcs.engine.set(share);
    if (s.shaftOnAxle) {
      this.arcs.axle.set(-share);
      this.arcs.diff.set(0);
    } else {
      this.arcs.axle.set(0);
      this.arcs.diff.set(-share);
    }
    // The axle's arrow follows its beam's height.
    this.arcs.axle.group.position.y = ((c.corners[2].designWheelZM + (s.travel[2]! + s.travel[3]!) / 2) + s.z - (c.axleX[1] - c.sprung.cgX) * s.pitch) * 10;
    // The forces along the road under the patches, on the road.
    for (let i = 0; i < 4; i++) {
      const corner = c.corners[i]!;
      this.fx.set(i, corner.y * 10, 0.05, corner.x * 10, 0, 0, s.fx[i]! * FORCE_SCALE);
    }
    this.fx.commit();
  }

  /** One axle's lines and instant centre, in the body's frame beside the left wheel. */
  private drawAxle(k: 0 | 1, v: SideView, atPatch: boolean, braking: boolean): void {
    const c = this.chassis;
    const x0 = c.axleX[k];
    const icOn = Number.isFinite(v.icX) && Math.hypot(v.icX - v.wheelX, v.icZ - v.wheelZ) < IC_FAR_M;
    // Toward the middle of the car: rearward from the front axle, forward from the rear one.
    const inward = k === 0 ? -1 : 1;
    this.lineTo(2 * k, x0, v.patchX, v.patchZ, v.slopeKP, icOn, v, inward, atPatch ? ROD_ACTIVE : ROD_PASSIVE);
    this.lineTo(2 * k + 1, x0, v.wheelX, v.wheelZ, v.slopeWC, icOn, v, inward, atPatch ? ROD_PASSIVE : ROD_ACTIVE);
    const dot = this.ic[k]!;
    dot.visible = icOn;
    if (icOn) dot.position.set(this.side, v.icZ * 10, (x0 + v.icX) * 10);
    // The 100 % line: through the point the force reacts at, at the slope the textbook anti needs, h/(β·L) toward the
    // middle (β the axle's share of the brake or drive force); it would hold all of the axle's transfer off the springs.
    const lon = c.spec.longitudinal;
    const df = c.spec.front.axle.driven;
    const driveFront = df && c.spec.rear.axle.driven ? lon.driveFront : df ? 1 : 0;
    const share = braking ? (k === 0 ? lon.brakeFront : 1 - lon.brakeFront) : k === 0 ? driveFront : 1 - driveFront;
    const full = this.fullLines.geometry.getAttribute('position') as THREE.BufferAttribute;
    const dist = this.fullLines.geometry.getAttribute('lineDistance') as THREE.BufferAttribute;
    const o = 2 * k * 3;
    dist.array[2 * k] = 0;
    dist.array[2 * k + 1] = LINE_REACH_M * 10;
    if (share < 0.05) {
      for (let i = 0; i < 6; i++) full.array[o + i] = 0;
      return;
    }
    const px = atPatch ? v.patchX : v.wheelX;
    const pz = atPatch ? v.patchZ : v.wheelZ;
    const rise = c.cgHeightM / (share * c.wheelbaseM);
    const n = Math.hypot(1, rise);
    full.array[o] = this.side;
    full.array[o + 1] = pz * 10;
    full.array[o + 2] = (x0 + px) * 10;
    full.array[o + 3] = this.side;
    full.array[o + 4] = (pz + (rise * LINE_REACH_M) / n) * 10;
    full.array[o + 5] = (x0 + px + (inward * LINE_REACH_M) / n) * 10;
  }

  /** Rod i from a point of the side view (x along the axle's frame, z up) to the instant centre, or along the normal
   *  to its path, (1, −tanθ), toward the middle of the car when the centre is far or at infinity. */
  private lineTo(i: number, x0: number, px: number, pz: number, slope: number, icOn: boolean, v: SideView, inward: number, color: THREE.Color): void {
    let bx: number = v.icX;
    let bz: number = v.icZ;
    if (!icOn) {
      const n = Math.hypot(1, slope);
      bx = px + (inward * LINE_REACH_M) / n;
      bz = pz - (inward * slope * LINE_REACH_M) / n;
    }
    this.rods.set(i, this.side, pz * 10, (x0 + px) * 10, this.side, bz * 10, (x0 + bx) * 10, color);
  }

  setView(view: ViewMode): void {
    this.roll.setView(view);
  }

  setExplode(amount: number): void {
    this.roll.setExplode(amount);
  }

  setFailure(part: string | null): void {
    this.roll.setFailure(part);
  }

  anchors(): Record<string, THREE.Vector3> {
    return this.roll.anchors();
  }

  dispose(): void {
    this.roll.dispose();
    this.rods.mesh.dispose();
    this.fullLines.geometry.dispose();
    for (const a of Object.values(this.arcs)) a.dispose();
    this.fx.dispose();
    this.headGeo.dispose();
    this.shaftGeo.dispose();
    this.dotGeo.dispose();
    for (const m of [this.rodMat, this.fullMat, this.icMat, this.arcMat, this.arcFaintMat, this.arrowMat]) m.dispose();
  }
}
