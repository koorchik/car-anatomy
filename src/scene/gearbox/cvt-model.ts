// Parametric 3D model of a belt or chain CVT (stage K14): the primary and secondary pulleys, each a fixed and a
// movable cone sheave with the movable one's piston behind it, the chain as links (one InstancedMesh) along the path the
// variator's geometry gives, the reduction pair behind the secondary, the shafts and a case.
//
// The ratio sets everything that moves apart from the turning (variator.ts): the working radii, the movable sheaves'
// travel Δx = 2Δr·tan λ, and the chain's path, two arcs and two straight runs of the same length at every ratio. The
// movable sheaves sit on opposite sides (primary toward the engine, secondary away from it), as in real variators,
// and the secondary's sheaves stand back so the two grooves line up: the chain's misalignment stays under half a
// millimetre over the range; the chain is drawn in the mean plane of the two grooves.
//
// Frame (`mounted`): the primary on Z at x = y = 0, the axes in the spec's millimetres, spec millimetres behind the
// case's front face map to −z·MM, so the engine side is +Z. Angles turn clockwise seen from the front, as everywhere.
//
// A SceneModel<CvtFrame> (model-types.ts); what every gearbox model does the same way is in scene-base.ts.

import * as THREE from 'three';
import type { CvtDesc } from '../../drivetrain/layouts/cvt.ts';
import type { GearboxSpec, VariatorDef } from '../../drivetrain/spec.ts';
import type { Gearbox } from '../../drivetrain/topology.ts';
import { ratioLimits, variatorLength, variatorPose, type VariatorPose } from '../../drivetrain/variator.ts';
import { extrude, hullShape, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { tag, type SceneModel } from '../model-types.ts';
import { acquireGearGeometry, drawnGear, type MeshQuality } from './gear-mesh.ts';
import { GearboxSceneBase, lathe } from './scene-base.ts';
import type { PartKey } from '../part-keys.ts';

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
 * from the front). `at(s, out)` writes the point at arc length s (mm, wrapped to the loop's length). The model keeps
 * one loop and sets it each frame, so drawing the chain allocates nothing.
 */
export class ChainLoop {
  length = 0;
  private sx = 0;
  private sy = 0;
  private rp = 0;
  private rs = 0;
  private a1 = 0;
  private a2 = 0;
  private runA = 0;
  private runB = 0;
  private readonly seg = [0, 0, 0, 0];
  private readonly p1 = { x: 0, y: 0 };
  private readonly s1 = { x: 0, y: 0 };
  private readonly s2 = { x: 0, y: 0 };
  private readonly p2 = { x: 0, y: 0 };

  set(pose: VariatorPose, sx: number, sy: number): this {
    const c = Math.hypot(sx, sy);
    const ux = sx / c;
    const uy = sy / c;
    // The run leaving the primary lies on the left of the line toward the secondary (clockwise travel).
    const nx = -uy;
    const ny = ux;
    const g = pose.gamma;
    const m1x = nx * Math.cos(g) - ux * Math.sin(g);
    const m1y = ny * Math.cos(g) - uy * Math.sin(g);
    const m2x = -nx * Math.cos(g) - ux * Math.sin(g);
    const m2y = -ny * Math.cos(g) - uy * Math.sin(g);
    this.sx = sx;
    this.sy = sy;
    this.rp = pose.rp;
    this.rs = pose.rs;
    this.a1 = Math.atan2(m1y, m1x);
    this.a2 = Math.atan2(m2y, m2x);
    const straight = c * Math.cos(g);
    const seg = this.seg;
    seg[0] = straight;
    seg[1] = pose.rs * (Math.PI + 2 * g);
    seg[2] = straight;
    seg[3] = pose.rp * (Math.PI - 2 * g);
    this.length = seg[0] + seg[1] + seg[2] + seg[3];
    const { p1, s1, s2, p2 } = this;
    p1.x = pose.rp * m1x;
    p1.y = pose.rp * m1y;
    s1.x = sx + pose.rs * m1x;
    s1.y = sy + pose.rs * m1y;
    s2.x = sx + pose.rs * m2x;
    s2.y = sy + pose.rs * m2y;
    p2.x = pose.rp * m2x;
    p2.y = pose.rp * m2y;
    this.runA = Math.atan2(s1.y - p1.y, s1.x - p1.x);
    this.runB = Math.atan2(p2.y - s2.y, p2.x - s2.x);
    return this;
  }

  at(s: number, out: ChainPoint = { x: 0, y: 0, heading: 0 }): ChainPoint {
    const { seg, length, p1, s1, s2, p2 } = this;
    let d = s - Math.floor(s / length) * length;
    if (d < seg[0]!) {
      const f = d / seg[0]!;
      out.x = p1.x + (s1.x - p1.x) * f;
      out.y = p1.y + (s1.y - p1.y) * f;
      out.heading = this.runA;
      return out;
    }
    d -= seg[0]!;
    if (d < seg[1]!) {
      const phi = this.a1 - d / this.rs;
      out.x = this.sx + this.rs * Math.cos(phi);
      out.y = this.sy + this.rs * Math.sin(phi);
      out.heading = phi - Math.PI / 2;
      return out;
    }
    d -= seg[1]!;
    if (d < seg[2]!) {
      const f = d / seg[2]!;
      out.x = s2.x + (p2.x - s2.x) * f;
      out.y = s2.y + (p2.y - s2.y) * f;
      out.heading = this.runB;
      return out;
    }
    d -= seg[2]!;
    const phi = this.a2 - d / this.rp;
    out.x = this.rp * Math.cos(phi);
    out.y = this.rp * Math.sin(phi);
    out.heading = phi - Math.PI / 2;
    return out;
  }
}

/** A new loop for a pose (tests; the model reuses one). */
export const chainLoop = (pose: VariatorPose, sx: number, sy: number): ChainLoop => new ChainLoop().set(pose, sx, sy);

/**
 * Where the middle of a pulley's groove stands along its axis, mm from the fixed sheave's reference plane, toward the
 * movable sheave's side when positive: the movable sheave has closed in by `shift`, so the middle moves half of it.
 */
export const grooveMiddle = (side: 1 | -1, shift: number): number => (-side * shift) / 2;

interface PulleyView {
  axis: { x: number; y: number };
  spin: THREE.Group;
  /** The movable sheave with its piston, moved along the axis by the sheave travel. */
  movable: THREE.Group;
  /** Holds the movable sheave: pulled off along the shaft when the model is taken apart, so the ratio keeps `movable`. */
  apart: THREE.Group;
  /** Both sheaves, set along the shaft by `offset` so the two grooves line up (see the constructor). */
  sheaves: THREE.Group;
  offset: number;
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
  private readonly loop = new ChainLoop();
  private readonly point: ChainPoint = { x: 0, y: 0, heading: 0 };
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

    const pulley = (member: string, side: 1 | -1, key: PartKey, offset: number): PulleyView => {
      const axis = axisOf(member);
      const frame = new THREE.Group();
      frame.position.set(axis.x * MM, axis.y * MM, this.chainZ);
      const spin = new THREE.Group();
      frame.add(spin);
      const sheaves = new THREE.Group();
      sheaves.position.z = offset * MM;
      spin.add(sheaves);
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
      sheaves.add(tag(new THREE.Mesh(fixed, material), 'gbx-cvt-sheave'));
      const apart = new THREE.Group();
      sheaves.add(apart);
      const movable = new THREE.Group();
      apart.add(movable);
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
      return { axis, spin, movable, apart, sheaves, offset, side, material };
    };
    // The movable sheaves on opposite sides move the two grooves' middles the same way, by half of each travel; the
    // secondary's sheaves stand back by the mean of that sum over the range (between the ends and the ratio 1, where
    // rp + rs is largest), so the grooves line up within a fraction of a millimetre at every ratio.
    const middles = (i: number) => {
      const p = variatorPose(v, i);
      return grooveMiddle(-1, p.secondaryShift) - grooveMiddle(1, p.primaryShift);
    };
    const { low } = ratioLimits(v);
    this.primary = pulley(v.primary, 1, 'gbx-cvt-primary', 0);
    this.secondary = pulley(v.secondary, -1, 'gbx-cvt-secondary', -(middles(low) + middles(1)) / 2);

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
    // Taken apart: the movable sheaves slide off their shafts away from the chain and the case lifts off. The ratio
    // moves the sheaves inside their `apart` groups, so it never undoes this.
    this.explode(this.primary.apart, new THREE.Vector3(0, 0, this.primary.side), 40);
    this.explode(this.secondary.apart, new THREE.Vector3(0, 0, this.secondary.side), 40);
    this.explode(shell, new THREE.Vector3(0, 1, 0), 2 * rCase);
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
    const loop = this.loop.set(pose, this.secondary.axis.x, this.secondary.axis.y);
    const z = this.chainZ + ((this.grooveZ('primary') + this.grooveZ('secondary')) / 2) * MM;
    const step = loop.length / this.links;
    const d = this.dummy;
    const p = this.point;
    for (let k = 0; k < this.links; k++) {
      loop.at(frame.chainTravel + k * step, p);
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

  /** The middle of a pulley's groove in the pose drawn last, mm along the shafts from the chain's nominal plane. */
  grooveZ(which: 'primary' | 'secondary'): number {
    const view = which === 'primary' ? this.primary : this.secondary;
    return view.offset + grooveMiddle(view.side, which === 'primary' ? this.pose.primaryShift : this.pose.secondaryShift);
  }
}
