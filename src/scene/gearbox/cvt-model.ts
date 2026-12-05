// Parametric 3D model of a belt or chain CVT (stage K14): the primary and secondary pulleys, each a fixed and a
// movable cone sheave with the movable one's piston behind it, the chain as links (one InstancedMesh) along the path the
// variator's geometry gives, the reduction pair behind the secondary, the shafts and a case.
//
// The ratio sets everything that moves apart from the turning (variator.ts): the working radii, the movable sheaves'
// travel Δx = 2Δr·tan λ, and the chain's path, two arcs and two straight runs of the same length at every ratio. The
// movable sheaves sit on opposite sides (primary toward the engine, secondary away from it), as in real variators,
// so the chain's plane moves only a little; the chain is drawn in the mean plane of the two grooves.
//
// Frame (`mounted`): the primary on Z at x = y = 0, the axes in the spec's millimetres, spec millimetres behind the
// case's front face map to −z·MM, so the engine side is +Z. Angles turn clockwise seen from the front, as everywhere.
//
// A SceneModel<CvtFrame> (model-types.ts); what every gearbox model does the same way is in scene-base.ts.

import * as THREE from 'three';
import type { CvtDesc } from '../../drivetrain/layouts/cvt.ts';
import type { GearboxSpec, VariatorDef } from '../../drivetrain/spec.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { variatorLength, variatorPose, type VariatorPose } from '../../drivetrain/variator.ts';
import { extrude, hullShape, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { acquireGearGeometry, drawnGear, type MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';

/** What the model draws in a frame. */
export interface CvtFrame {
  /** Pulley ratio r_s/r_p. */
  ratio: number;
  /** Angles of the primary, the secondary and the output shaft, rad. */
  primaryAngle: number;
  secondaryAngle: number;
  outputAngle: number;
  /** How far the chain has run, mm (any start). */
  chainTravel: number;
  /** The power path glows: 0 in neutral, 1 under load. */
  glow: number;
}

export interface CvtModelOptions {
  quality?: MeshQuality;
}

// Layout estimates (not data), mm.
/** The chain: width between the sheaves, height of a link and its pitch. */
export const CHAIN_WIDTH = 24;
const CHAIN_HEIGHT = 9;
const CHAIN_PITCH = 8.5;
/** Shaft radius and how far the sheave rims stand past the largest working radius. */
const SHAFT_R = 18;
const RIM = 7;
/** Sheave thickness at the rim and the movable sheave's piston behind it. */
const SHEAVE_BACK = 6;
const PISTON_LENGTH = 26;
const CASE_MARGIN = 14;

const TAU = Math.PI * 2;
const wrap = (angle: number): number => angle - Math.floor(angle / TAU) * TAU;

/** Point and direction of travel on the chain's loop, mm in the pulleys' plane. */
export interface ChainPoint {
  x: number;
  y: number;
  /** Direction of travel, rad (standard, from +X toward +Y). */
  heading: number;
}

/**
 * The chain's loop for a pose: from where it leaves the primary toward the secondary, along the straight run, round
 * the secondary, back along the other run and round the primary, travelling the way the pulleys turn (clockwise seen
 * from the front). `at(s)` gives the point at arc length s (mm, wrapped to the loop's length).
 */
export function chainLoop(pose: VariatorPose, sx: number, sy: number): { length: number; at(s: number): ChainPoint } {
  const c = Math.hypot(sx, sy);
  const ux = sx / c;
  const uy = sy / c;
  // The run leaving the primary lies on the left of the line toward the secondary (clockwise travel).
  const nx = -uy;
  const ny = ux;
  const g = pose.gamma;
  const m1 = { x: nx * Math.cos(g) - ux * Math.sin(g), y: ny * Math.cos(g) - uy * Math.sin(g) };
  const m2 = { x: -nx * Math.cos(g) - ux * Math.sin(g), y: -ny * Math.cos(g) - uy * Math.sin(g) };
  const a1 = Math.atan2(m1.y, m1.x);
  const a2 = Math.atan2(m2.y, m2.x);
  const straight = c * Math.cos(g);
  const wrapS = Math.PI + 2 * g;
  const wrapP = Math.PI - 2 * g;
  const seg = [straight, pose.rs * wrapS, straight, pose.rp * wrapP];
  const length = seg[0]! + seg[1]! + seg[2]! + seg[3]!;
  const p1 = { x: pose.rp * m1.x, y: pose.rp * m1.y };
  const s1 = { x: sx + pose.rs * m1.x, y: sy + pose.rs * m1.y };
  const s2 = { x: sx + pose.rs * m2.x, y: sy + pose.rs * m2.y };
  const p2 = { x: pose.rp * m2.x, y: pose.rp * m2.y };
  const runA = Math.atan2(s1.y - p1.y, s1.x - p1.x);
  const runB = Math.atan2(p2.y - s2.y, p2.x - s2.x);
  return {
    length,
    at(s: number): ChainPoint {
      let d = s - Math.floor(s / length) * length;
      if (d < seg[0]!) {
        const f = d / seg[0]!;
        return { x: p1.x + (s1.x - p1.x) * f, y: p1.y + (s1.y - p1.y) * f, heading: runA };
      }
      d -= seg[0]!;
      if (d < seg[1]!) {
        const phi = a1 - d / pose.rs;
        return { x: sx + pose.rs * Math.cos(phi), y: sy + pose.rs * Math.sin(phi), heading: phi - Math.PI / 2 };
      }
      d -= seg[1]!;
      if (d < seg[2]!) {
        const f = d / seg[2]!;
        return { x: s2.x + (p2.x - s2.x) * f, y: s2.y + (p2.y - s2.y) * f, heading: runB };
      }
      d -= seg[2]!;
      const phi = a2 - d / pose.rp;
      return { x: pose.rp * Math.cos(phi), y: pose.rp * Math.sin(phi), heading: phi - Math.PI / 2 };
    },
  };
}

interface PulleyView {
  axis: { x: number; y: number };
  spin: THREE.Group;
  /** The movable sheave with its piston, moved along the axis by the sheave travel. */
  movable: THREE.Group;
  /** +1: the movable sheave is on the engine side (+Z), −1 away from it. */
  side: 1 | -1;
  material: THREE.MeshStandardMaterial;
}

export class CvtModel extends GearboxSceneBase implements SceneModel<CvtFrame> {
  readonly spec: GearboxSpec;
  readonly variator: VariatorDef;
  private readonly quality: MeshQuality;
  private readonly primary: PulleyView;
  private readonly secondary: PulleyView;
  private readonly output: THREE.Group;
  private readonly chain: THREE.InstancedMesh;
  private readonly chainMaterial: THREE.MeshStandardMaterial;
  private readonly gearMaterial: THREE.MeshStandardMaterial;
  private readonly links: number;
  private readonly chainZ: number;
  private readonly tanL: number;
  private readonly dummy = new THREE.Object3D();
  /** The pose drawn last, for tests and the page's readouts. */
  pose: VariatorPose;

  constructor(box: Gearbox, desc: CvtDesc, o: CvtModelOptions = {}) {
    super();
    const spec = box.spec;
    if (!spec.variator) throw new Error(`${spec.id}: no variator to draw`);
    this.spec = spec;
    this.variator = spec.variator;
    this.quality = o.quality ?? 'high';
    const v = this.variator;
    this.tanL = Math.tan((v.sheaveHalfAngle * Math.PI) / 180);
    const segments = this.quality === 'high' ? 64 : 36;
    const axisOf = (member: string) => {
      const m = spec.members.find((x) => x.id === member)!;
      const a = spec.axes.find((x) => x.id === m.axis)!;
      return { x: a.x, y: a.y };
    };
    const steel = () => this.own(new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.85, roughness: 0.32 }));
    this.chainZ = -desc.pulleyZ * MM;

    const pulley = (member: string, side: 1 | -1, key: string): PulleyView => {
      const axis = axisOf(member);
      const frame = new THREE.Group();
      frame.position.set(axis.x * MM, axis.y * MM, this.chainZ);
      const spin = new THREE.Group();
      frame.add(spin);
      const material = steel();
      const rOut = v.rMax + RIM;
      // The fixed sheave's face: at the smallest working radius half the chain's width from the plane, flaring out by
      // tan λ per mm of radius; the back is flat. Its local z: the movable sheave's side is +side.
      const halfW = CHAIN_WIDTH / 2;
      const face = (r: number) => halfW + (r - v.rMin) * this.tanL;
      const fixed = lathe([
        [SHAFT_R, -side * face(SHAFT_R)],
        [rOut, -side * face(rOut)],
        [rOut, -side * (face(rOut) + SHEAVE_BACK)],
        [SHAFT_R, -side * (face(rOut) + SHEAVE_BACK)],
        [SHAFT_R, -side * face(SHAFT_R)],
      ], segments);
      spin.add(tag(new THREE.Mesh(fixed, material), 'gbx-cvt-sheave'));
      const movable = new THREE.Group();
      spin.add(movable);
      const back = face(rOut) + SHEAVE_BACK;
      const moving = lathe([
        [SHAFT_R + 4, side * face(SHAFT_R + 4)],
        [rOut, side * face(rOut)],
        [rOut, side * back],
        [rOut * 0.82, side * back],
        [rOut * 0.82, side * (back + PISTON_LENGTH)],
        [SHAFT_R + 4, side * (back + PISTON_LENGTH)],
        [SHAFT_R + 4, side * face(SHAFT_R + 4)],
      ], segments);
      movable.add(tag(new THREE.Mesh(moving, material), 'gbx-cvt-movable'));
      // The shaft through the pulley, long enough for the piston and the bearings.
      const shaftLength = 2 * (back + PISTON_LENGTH + 30);
      spin.add(tag(new THREE.Mesh(zCylinder(SHAFT_R * MM, shaftLength * MM, 24), material), key));
      this.mounted.add(frame);
      return { axis, spin, movable, side, material };
    };
    this.primary = pulley(v.primary, 1, 'gbx-cvt-primary');
    this.secondary = pulley(v.secondary, -1, 'gbx-cvt-secondary');

    // The chain: links along the loop, one InstancedMesh.
    this.links = Math.round(variatorLength(v) / CHAIN_PITCH);
    const link = new THREE.BoxGeometry(CHAIN_PITCH * 0.92 * MM, CHAIN_HEIGHT * MM, CHAIN_WIDTH * MM);
    this.chainMaterial = this.own(new THREE.MeshStandardMaterial({ color: '#8d949c', metalness: 0.9, roughness: 0.38 }));
    this.chain = tag(new THREE.InstancedMesh(link, this.chainMaterial, this.links), 'gbx-cvt-chain');
    this.chain.frustumCulled = false;
    this.mounted.add(this.chain);

    // The reduction pair: the drive gear on the secondary's shaft, the driven gear on the output shaft.
    this.gearMaterial = steel();
    const out = axisOf(spec.output);
    const outFrame = new THREE.Group();
    outFrame.position.set(out.x * MM, out.y * MM, 0);
    this.output = new THREE.Group();
    outFrame.add(this.output);
    this.mounted.add(outFrame);
    for (const g of spec.gears) {
      const geometry = acquireGearGeometry({ ...g, boreRadius: 0 }, this.quality);
      this.acquired.push(geometry);
      const mesh = tag(new THREE.Mesh(geometry, this.gearMaterial), 'gbx-cvt-reduction');
      mesh.position.z = -g.z * MM;
      // The tooth phases the derivation gives (topology.ts), so the pair meshes.
      mesh.rotation.z = -(box.phases[g.id] ?? 0);
      if (g.member === v.secondary) {
        // On the secondary's shaft, in the secondary's frame (whose z sits at the pulley).
        mesh.position.z -= this.chainZ;
        this.secondary.spin.add(mesh);
      } else {
        this.output.add(mesh);
      }
    }
    const driven = spec.gears.find((g) => g.member === spec.output)!;
    const rf = drawnGear({ ...driven, boreRadius: 0 }).rf;
    const outLength = 140;
    this.output.add(tag(new THREE.Mesh(zCylinder(Math.min(SHAFT_R, rf * 0.5) * MM, outLength * MM, 24, 0, 0, -driven.z * MM), steel()), 'gbx-cvt-output'));
    // The secondary's shaft reaches back to its reduction gear.
    const drive = spec.gears.find((g) => g.member === v.secondary)!;
    const reach = drive.z - desc.pulleyZ;
    this.secondary.spin.add(tag(new THREE.Mesh(zCylinder(SHAFT_R * 0.8 * MM, (reach + 20) * MM, 24, 0, 0, -(reach / 2) * MM), this.secondary.material), 'gbx-cvt-secondary'));

    // The case round the pulleys and the reduction pair.
    const rCase = v.rMax + RIM + CASE_MARGIN;
    const circles = [
      { x: 0, y: 0, r: rCase * MM },
      { x: this.secondary.axis.x * MM, y: this.secondary.axis.y * MM, r: rCase * MM },
      { x: out.x * MM, y: out.y * MM, r: (drawnGear({ ...driven, boreRadius: 0 }).ra + CASE_MARGIN) * MM },
    ];
    const depth = drive.z + driven.faceWidth / 2 + 30 - (desc.pulleyZ - 80);
    const shellGeometry = extrude(hullShape(circles), depth * MM, undefined, 48);
    shellGeometry.translate(0, 0, -(desc.pulleyZ - 80 + depth) * MM);
    const solid = this.own(castAluminiumMaterial());
    const glass = this.glass('#9fb3c8', 0.04, 0.4);
    const shell = tag(new THREE.Mesh(shellGeometry, glass), 'gbx-cvt-case');
    shell.userData.ownOrder = 2;
    this.shells.push({ mesh: shell, solid, glass });
    this.mounted.add(shell);
    this.points.input = new THREE.Vector3(0, 0, -(desc.pulleyZ - 80) * MM);

    // Sit on the floor, centred along the length.
    const bounds = new THREE.Box3().setFromObject(this.mounted);
    this.mounted.position.set(0, -bounds.min.y, -(bounds.min.z + bounds.max.z) / 2);
    this.explode(this.primary.movable, new THREE.Vector3(0, 0, 1), 40);
    this.explode(this.secondary.movable, new THREE.Vector3(0, 0, -1), 40);
    this.pose = variatorPose(v, 1);
    this.setView('xray');
    this.update({ ratio: 1, primaryAngle: 0, secondaryAngle: 0, outputAngle: 0, chainTravel: 0, glow: 0 });
  }

  update(frame: CvtFrame): void {
    const v = this.variator;
    const pose = variatorPose(v, frame.ratio);
    this.pose = pose;
    this.primary.spin.rotation.z = -wrap(frame.primaryAngle);
    this.secondary.spin.rotation.z = -wrap(frame.secondaryAngle);
    this.output.rotation.z = -wrap(frame.outputAngle);
    // The movable sheaves back off by their travel from where they stand at the smallest radius: a larger radius
    // closes the groove (the travel is measured toward the fixed sheave).
    this.primary.movable.position.z = -this.primary.side * pose.primaryShift * MM;
    this.secondary.movable.position.z = -this.secondary.side * pose.secondaryShift * MM;
    // The chain: links at equal steps along the loop, run on by the travel. Its plane: the mean of the two grooves'.
    const loop = chainLoop(pose, this.secondary.axis.x, this.secondary.axis.y);
    const shiftP = (-this.primary.side * pose.primaryShift) / 2;
    const shiftS = (-this.secondary.side * pose.secondaryShift) / 2;
    const z = this.chainZ + ((shiftP + shiftS) / 2) * MM;
    const step = loop.length / this.links;
    const d = this.dummy;
    for (let k = 0; k < this.links; k++) {
      const p = loop.at(frame.chainTravel + k * step);
      // A link's middle stands at the pitch line, its height outward.
      d.position.set(p.x * MM, p.y * MM, z);
      d.rotation.set(0, 0, p.heading);
      d.updateMatrix();
      this.chain.setMatrixAt(k, d.matrix);
    }
    this.chain.instanceMatrix.needsUpdate = true;
    this.setGlow(this.chainMaterial, frame.glow);
    this.setGlow(this.gearMaterial, frame.glow);
  }
}
