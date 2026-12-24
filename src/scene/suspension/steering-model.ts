// The steering scene's 3D (stage P13, src/ui/suspensions/steering-scene.ts): a car's front axle with what steers it,
// from the steering wheel to the road wheels, turned by the same steering-wheel angle as the numbers.
//
// An independent axle is the axle of the chassis models (IndependentAxleModel: two corners and the whole rack, or the
// box with its pitman arm, idler arm and relay rod, relay-linkage.ts) with the rack or the rod moved as the gear moves it
// (SteeringRig.cornerRack); a steered solid axle is the solid axle's model
// (SolidAxleModel) at the rig's state, its wheels turned about their kingpins, with the knuckles' steering arms, the tie
// rod between them, the drag link to the right knuckle, the pitman arm and the steering box on the frame rail
// (templates/steered-beam.ts). Both get the steering wheel on its shaft and the parts of the assist chosen: a pump with
// a valve and a cylinder (hydraulic), an electric pump (electro-hydraulic), a motor on the column, on the pinion or on
// the rack, or the motors of steer by wire with the shaft cut.
//
// What the hardpoints do not give (the shaft's run and the steering wheel's place, the box's, pump's and motors' size
// and place, the frame rails) is typical drawing, an estimate (docs/suspension-model.md). Scene = (y, z, x)·10 of the
// axle's own frame, origin on the road under the middle of the axle, like a corner's.

import * as THREE from 'three';
import type { Radians } from '../../shared/units.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { merge as mergeAll } from '../geometry.ts';
import { glassMaterial } from '../materials.ts';
import type { PartInfo } from '../parts-info.ts';
import type { ResolvedCorner } from '../../suspension/setup.ts';
import type { AxleSpec, SolidAxleLinkage, Vec3 } from '../../suspension/spec.ts';
import type { SteeringAssist, SteeringGearKind } from '../../suspension/steering.ts';
import { rotateAbout } from '../../suspension/steering.ts';
import type { SteeringRig } from '../../suspension/steering-rig.ts';
import { mirrorY, sub, unit } from '../../suspension/vec.ts';
import { axleFrame, IndependentAxleModel } from './axle-model.ts';
import { boss, latheAlong, rodBetween, slab, toScene } from './geometry.ts';
import { SolidAxleModel, type SteerAxis } from './solid-axle-model.ts';
import { RELAY_PARTS } from './parts.ts';
import { relayGear } from './relay-linkage.ts';
import { STEERING_PARTS } from './steering-parts.ts';
import { STEER_ARC } from '../palette.ts';
import { RIG_HEAVE_M } from '../../suspension/steering-rig.ts';
import type { PartKey } from '../part-keys.ts';

export interface SteeringFrame {
  /** Steering-wheel angle, rad, positive to the left. */
  theta: number;
  /** A steered solid axle's heave, both wheels up, m; 0 on an independent axle. */
  heaveM: number;
}

export interface SteeringModelOptions {
  rig: SteeringRig;
  /** The left front corner resolved (an independent axle), or null for a steered solid axle. */
  corner: ResolvedCorner | null;
  wheel: { rimRadiusM: number; rimWidthM: number; tyreWidthM: number };
  assist: SteeringAssist;
  gear: SteeringGearKind;
}

const X = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

/** Sizes and places of the drawing, m: typical. */
const DRAW = {
  /** Steering wheel: rim radius and tube, its centre's height over the road, how far behind the front axle, and the
   *  driver's seat to the left of the centre line (a left-hand-drive car). */
  wheelR: 0.185,
  wheelTube: 0.014,
  wheelZ: 0.95,
  wheelBack: 0.85,
  driverY: 0.37,
  shaftR: 0.011,
  columnR: 0.025,
  /** The rack's pinion boss as the axle draws it: its y, and its top above and behind the rack, scene units. */
  pinionY: 0.16,
  pinionTop: new THREE.Vector3(0, 0.82, -0.59),
  /** The intermediate shaft's run up from the pinion before its upper joint. */
  intermediateM: 0.22,
  /** Hydraulic cylinder on the rack: radius, length and how far right of the centre its middle sits. */
  cylinderR: 0.05,
  cylinderM: 0.24,
  cylinderY: -0.18,
  /** Motors: radius and length. */
  motorR: 0.045,
  motorM: 0.14,
  hoseR: 0.007,
  /** Steering box: length along its shaft, width, height; the pitman arm's bar and the drag link's and tie rod's. */
  box: [0.17, 0.12, 0.13] as const,
  pitmanR: 0.014,
  dragR: 0.013,
  tieR: 0.013,
  kingpinR: 0.03,
  armR: 0.014,
  ballR: 0.022,
  railW: 0.06,
  railH: 0.11,
};

interface Materials {
  steel: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  darkGlass: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  hose: THREE.MeshStandardMaterial;
  motor: THREE.MeshStandardMaterial;
  motorGlass: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  rail: THREE.MeshStandardMaterial;
  railGlass: THREE.MeshStandardMaterial;
}

function materials(): Materials {
  return {
    steel: new THREE.MeshStandardMaterial({ color: '#8d9093', metalness: 0.85, roughness: 0.45 }),
    dark: new THREE.MeshStandardMaterial({ color: '#4a4e53', metalness: 0.7, roughness: 0.5 }),
    darkGlass: glassMaterial('#bcd9e4', 0.04, 0.42),
    chrome: new THREE.MeshStandardMaterial({ color: '#e4e7ea', metalness: 1, roughness: 0.12 }),
    hose: new THREE.MeshStandardMaterial({ color: '#1e2023', metalness: 0, roughness: 0.7 }),
    motor: new THREE.MeshStandardMaterial({ color: '#2f5f8a', metalness: 0.5, roughness: 0.45 }),
    motorGlass: glassMaterial('#7fb3dc', 0.06, 0.45),
    grip: new THREE.MeshStandardMaterial({ color: '#202225', metalness: 0.05, roughness: 0.75 }),
    rail: new THREE.MeshStandardMaterial({ color: '#3d4146', metalness: 0.6, roughness: 0.5 }),
    railGlass: glassMaterial('#9fb8c2', 0.06, 0.4),
  };
}

const S = (p: Vec3): THREE.Vector3 => toScene(p);
/** A rod along +Y from 0 to 1, posed between two points by pointRod. */
const unitRod = (r: number): THREE.BufferGeometry => new THREE.CylinderGeometry(r * 10, r * 10, 1, 14).translate(0, 0.5, 0);
/** A hose bent through the points (scene units). */
const hose = (points: THREE.Vector3[], r: number): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 32, r * 10, 8, false);

/** Points of an arc line, and how far up and down the axle's heave it reaches, m (a little past the rig's slider). */
const ARC_POINTS = 41;
const ARC_REACH_M = RIG_HEAVE_M + 0.03;
const LONG_AXIS: Vec3 = [1, 0, 0];

/** Radius of an arc's thin tube, m: a line one pixel wide is lost beside the rods. */
const ARC_TUBE_M = 0.004;

/** An empty arc (writeArc gives it its shape), drawn over the parts, shown in the mechanism view only. */
function arcLine(color: string): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.9 }));
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}

/** The arc the end `end` of a rod from `centre` runs on (both body points at design, ISO) as the axle rises and falls:
 *  `end` turned about the car's long axis through `centre`. Built anew: only when the steering wheel or the axle
 *  moves, not every frame. */
function writeArc(mesh: THREE.Mesh, centre: Vec3, end: Vec3): void {
  const r = Math.hypot(end[1] - centre[1], end[2] - centre[2]);
  const reach = Math.asin(Math.min(1, ARC_REACH_M / Math.max(r, 1e-6)));
  const points: THREE.Vector3[] = [];
  for (let i = 0; i < ARC_POINTS; i++) {
    const p = rotateAbout(end, centre, LONG_AXIS, -reach + (2 * reach * i) / (ARC_POINTS - 1));
    points.push(new THREE.Vector3(p[1] * 10, p[2] * 10, p[0] * 10));
  }
  mesh.geometry.dispose();
  mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), ARC_POINTS, ARC_TUBE_M * 10, 6, false);
}

export class SteeringModel implements SceneModel<SteeringFrame> {
  readonly group = new THREE.Group();
  readonly parts: Record<string, PartInfo>;
  readonly rig: SteeringRig;
  readonly independent: IndependentAxleModel | null;
  readonly solid: SolidAxleModel | null;
  private readonly m = materials();
  /** Ours, not the axle's: disposed with the model. */
  private readonly own = new THREE.Group();
  /** Meshes with a glass look in the X-ray, and those hidden in the mechanism view. */
  private readonly shells: Array<{ mesh: THREE.Mesh; solid: THREE.Material; glass: THREE.Material }> = [];
  private readonly housings: THREE.Object3D[] = [];
  /** The steering wheel, turned about its shaft by the steering-wheel angle. */
  private readonly steeringWheel = new THREE.Group();
  private readonly wheelAxis = new THREE.Vector3();
  /** A steered solid axle's parts that move: the knuckles' arms (in the axle), the drag link and the pitman arm. */
  private readonly knuckles: THREE.Group[] = [];
  private readonly tieRod: THREE.Mesh | null = null;
  private readonly dragLink: THREE.Mesh | null = null;
  private readonly pitman: THREE.Mesh | null = null;
  private readonly axes: [SteerAxis, SteerAxis] | null = null;
  /** A steered solid axle's arcs in the mechanism view: the drag link's knuckle end about the pitman ball (redrawn as
   *  the pitman arm swings) and the track bar's axle end about its body mount (fixed). */
  private readonly dragArc: THREE.Mesh | null = null;
  private readonly trackArc: THREE.Mesh | null = null;
  private readonly frame: SteeringFrame = { theta: 0, heaveM: 0 };
  private readonly axleFrame = axleFrame();
  private readonly p = new Float64Array(3);
  private readonly mat = new THREE.Matrix4();
  private readonly mat2 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly v1 = new THREE.Vector3();
  private readonly v2 = new THREE.Vector3();

  constructor(options: SteeringModelOptions) {
    const rig = options.rig;
    this.rig = rig;
    const m = this.m;
    let parts: Record<string, PartInfo>;
    let pinionTop: THREE.Vector3;
    let shaftCut = false;
    let boxInput: THREE.Vector3 | null = null;
    if (rig.beam) {
      const spec = rig.spec.front.axle as AxleSpec<SolidAxleLinkage>;
      this.solid = new SolidAxleModel({ which: 'front', spec, wheel: options.wheel });
      this.independent = null;
      this.group.add(this.solid.group);
      parts = { ...this.solid.parts, ...RELAY_PARTS };
      const b = rig.beam.beam;
      const dirL = unit(sub(b.kingpinUpper, b.kingpinLower));
      this.axes = [
        { point: b.kingpinLower, dir: dirL },
        { point: mirrorY(b.kingpinLower), dir: mirrorY(dirL) },
      ];
      // The knuckles' steering arms and kingpin bosses, in the axle; the right one also carries the drag link's arm.
      for (let side = 0; side < 2; side++) {
        const mir = (p: Vec3): Vec3 => (side === 0 ? p : mirrorY(p));
        const lo = S(mir(b.kingpinLower));
        const up = S(mir(b.kingpinUpper));
        const arm = S(mir(b.armBall));
        const geos = [rodBetween(lo, up, DRAW.kingpinR * 10, 16), rodBetween(this.onKingpin(lo, up, arm), arm, DRAW.armR * 10, 10), new THREE.SphereGeometry(DRAW.ballR * 10, 12, 8).translate(arm.x, arm.y, arm.z)];
        if (side === 1) {
          const drag = S(b.dragKnuckle);
          geos.push(rodBetween(this.onKingpin(lo, up, drag), drag, DRAW.armR * 10, 10), new THREE.SphereGeometry(DRAW.ballR * 10, 12, 8).translate(drag.x, drag.y, drag.z));
        }
        geos.push(new THREE.SphereGeometry(DRAW.kingpinR * 13, 14, 10).translate(lo.x, lo.y, lo.z), new THREE.SphereGeometry(DRAW.kingpinR * 13, 14, 10).translate(up.x, up.y, up.z));
        const mesh = tag(new THREE.Mesh(mergeAll(geos), m.steel), 'susp.axle-knuckle');
        mesh.castShadow = true;
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        g.add(mesh);
        this.solid.axleGroup.add(g);
        this.knuckles.push(g);
      }
      this.tieRod = tag(new THREE.Mesh(unitRod(DRAW.tieR), m.steel), 'susp.beam-tie-rod');
      this.solid.axleGroup.add(this.tieRod);
      this.dragLink = tag(new THREE.Mesh(unitRod(DRAW.dragR), m.steel), 'susp.drag-link');
      this.pitman = tag(new THREE.Mesh(unitRod(DRAW.pitmanR), m.dark), 'susp.pitman-arm');
      for (const mesh of [this.tieRod, this.dragLink, this.pitman]) mesh.castShadow = true;
      this.own.add(this.dragLink, this.pitman);
      // The box on the left frame rail: the pitman shaft runs along the car out of its front.
      const shaft = S(b.pitmanShaft);
      const [bl, bw, bh] = DRAW.box;
      const boxKey = options.gear === 'worm-roller' ? 'susp.box-worm' : 'susp.box-ball';
      const boxGeo = new THREE.BoxGeometry(bw * 10, bh * 10, bl * 10).translate(shaft.x, shaft.y, shaft.z - (bl / 2 + 0.02) * 10);
      const box = tag(new THREE.Mesh(mergeAll([boxGeo, boss(shaft.clone().add(new THREE.Vector3(0, 0, -0.1)), FORWARD, 0.35, 0.5)]), m.dark), boxKey);
      box.castShadow = true;
      this.own.add(box);
      // The gear is the mechanism: it stays in that view, or the column and the pitman arm would hang in the air.
      this.shells.push({ mesh: box, solid: m.dark, glass: m.darkGlass });
      // Frame rails either side, the box bolted to the outside of the left one.
      const railY = shaft.x - (bw / 2 + DRAW.railW / 2) * 10;
      const railZ0 = shaft.z - 0.7 * 10;
      const railZ1 = shaft.z + 0.45 * 10;
      for (const y of [railY, -railY]) {
        const rail = tag(new THREE.Mesh(new THREE.BoxGeometry(DRAW.railW * 10, DRAW.railH * 10, railZ1 - railZ0).translate(y, shaft.y, (railZ0 + railZ1) / 2), m.rail), 'susp.body');
        this.own.add(rail);
        this.shells.push({ mesh: rail, solid: m.rail, glass: m.railGlass });
        this.housings.push(rail);
      }
      pinionTop = boxInput = new THREE.Vector3(shaft.x, shaft.y + bh * 5, shaft.z - (bl + 0.02) * 10);
      // The arcs (the plan's step 8). Both rods' joints turn about the car's long axis in the front view, so in heave
      // each end runs on its own rod's arc; where the arcs part, the knuckle turns with the steering wheel held.
      this.dragArc = arcLine(STEER_ARC.dragLink);
      this.own.add(this.dragArc);
      const lateral = spec.linkage.lateral;
      if (lateral.kind === 'panhard') {
        this.trackArc = arcLine(STEER_ARC.trackBar);
        writeArc(this.trackArc, lateral.body, lateral.axle);
        this.own.add(this.trackArc);
      }
    } else {
      if (!options.corner) throw new Error('An independent axle needs its corner');
      this.independent = new IndependentAxleModel({ which: 'front', corner: options.corner, wheel: options.wheel, barMm: 0, relay: relayGear(rig.spec.steering!.gear) });
      this.solid = null;
      this.group.add(this.independent.group);
      parts = { ...this.independent.parts };
      const steer = options.corner.axle.spec.linkage.rods.find((r) => r.steer)!;
      const inner = S(steer.body);
      const relay = this.independent.relay;
      if (relay) pinionTop = boxInput = relay.input.clone();
      else {
        pinionTop = new THREE.Vector3(DRAW.pinionY * 10, inner.y, inner.z).add(DRAW.pinionTop);
        this.rackAssist(options.assist, inner);
        shaftCut = options.assist === 'by-wire';
      }
    }
    this.group.add(this.own);
    this.column(pinionTop, options.assist, shaftCut);
    if (boxInput) this.boxAssist(options.assist, boxInput);
    this.parts = { ...parts, ...STEERING_PARTS };
    this.setView('solid');
    this.update(this.frame);
  }

  /** The point of the kingpin through `lo` and `up` at the height of `p`. */
  private onKingpin(lo: THREE.Vector3, up: THREE.Vector3, p: THREE.Vector3): THREE.Vector3 {
    const k = (p.y - lo.y) / (up.y - lo.y);
    return lo.clone().lerp(up, k);
  }

  /** The shaft from the gear's input up to the steering wheel, with its joints, and the wheel. By wire, the shaft
   *  stops at the feedback motor behind the wheel. */
  private column(input: THREE.Vector3, assist: SteeringAssist, cut: boolean): void {
    const m = this.m;
    const sw = new THREE.Vector3(DRAW.driverY * 10, DRAW.wheelZ * 10, -DRAW.wheelBack * 10);
    const up = new THREE.Vector3(0, 0.8, -0.6).normalize();
    const joint = input.clone().addScaledVector(up, DRAW.intermediateM * 10);
    const axis = this.wheelAxis.copy(joint).sub(sw).normalize();
    // The column's lower end: the shaft runs in its tube from the upper joint.
    const tubeFrom = sw.clone().addScaledVector(axis, 1.2);
    const tubeTo = sw.clone().addScaledVector(axis, Math.min(sw.distanceTo(joint) - 0.6, 5.5));
    const geos: THREE.BufferGeometry[] = [rodBetween(tubeFrom, tubeTo, DRAW.columnR * 10, 16)];
    const shafts: THREE.BufferGeometry[] = [];
    if (cut) {
      // Steer by wire: the shaft ends in the feedback motor; the pinion's stub is all that is left below.
      shafts.push(rodBetween(input, input.clone().addScaledVector(up, 0.3), DRAW.shaftR * 10, 10));
    } else {
      // Up to the wheel's hub: the tube hides it in the solid view, and the mechanism view shows it whole.
      shafts.push(rodBetween(input, joint, DRAW.shaftR * 10, 10), rodBetween(joint, sw, DRAW.shaftR * 10, 10));
      shafts.push(new THREE.SphereGeometry(0.22, 12, 8).translate(joint.x, joint.y, joint.z));
    }
    const tube = tag(new THREE.Mesh(mergeAll(geos), m.dark), 'susp.steering-column');
    const shaft = tag(new THREE.Mesh(mergeAll(shafts), m.chrome), 'susp.steering-column');
    this.own.add(tube, shaft);
    this.shells.push({ mesh: tube, solid: m.dark, glass: m.darkGlass });
    this.housings.push(tube);
    // The wheel: a rim, three spokes and the hub, its own frame with +Z along the shaft toward the driver.
    const rim = new THREE.TorusGeometry(DRAW.wheelR * 10, DRAW.wheelTube * 10, 12, 48);
    const spokes = [Math.PI / 2, Math.PI + Math.PI / 6, -Math.PI / 6].map((a) =>
      rodBetween(new THREE.Vector3(0, 0, 0.05), new THREE.Vector3(Math.cos(a) * DRAW.wheelR * 10, Math.sin(a) * DRAW.wheelR * 10, 0), 0.1, 8),
    );
    const hub = new THREE.CylinderGeometry(0.55, 0.6, 0.5, 24).rotateX(Math.PI / 2).translate(0, 0, 0.2);
    // A mark on the top of the rim, to see the turn.
    const mark = new THREE.BoxGeometry(0.35, 0.3, 0.3).translate(0, DRAW.wheelR * 10, 0);
    const wheel = tag(new THREE.Mesh(mergeAll([rim, ...spokes, hub]), m.grip), 'susp.steering-wheel');
    const markMesh = tag(new THREE.Mesh(mark, m.chrome), 'susp.steering-wheel');
    const inner = new THREE.Group();
    inner.add(wheel, markMesh);
    // The wheel's plane square to the shaft, its top up.
    const zAxis = axis.clone().negate();
    const xAxis = new THREE.Vector3().crossVectors(UP, zAxis).normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
    this.steeringWheel.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
    this.steeringWheel.position.copy(sw);
    this.steeringWheel.add(inner);
    this.own.add(this.steeringWheel);
    // The motor of the column, or the feedback motor of steer by wire, on the column below the wheel.
    if (assist === 'electric-column' || cut) {
      const at = sw.clone().addScaledVector(axis, 2.6);
      const side = new THREE.Vector3().crossVectors(axis, UP).normalize();
      const housing = boss(at, axis, 0.5, 1.0, 20);
      const motor = boss(at.clone().addScaledVector(side, 0.9).addScaledVector(UP, -0.2), side, DRAW.motorR * 10, DRAW.motorM * 10, 20);
      this.motor(mergeAll([housing, motor]), cut ? 'susp.sbw-feedback' : 'susp.eps-column');
    }
  }

  /** A motor-coloured part with its card. */
  private motor(geo: THREE.BufferGeometry, key: PartKey): THREE.Mesh {
    const mesh = tag(new THREE.Mesh(geo, this.m.motor), key);
    mesh.castShadow = true;
    this.own.add(mesh);
    this.shells.push({ mesh, solid: this.m.motor, glass: this.m.motorGlass });
    return mesh;
  }

  /** A dark housing with its card, hidden in the mechanism view. */
  private housing(geo: THREE.BufferGeometry, key: PartKey): THREE.Mesh {
    const mesh = tag(new THREE.Mesh(geo, this.m.dark), key);
    mesh.castShadow = true;
    this.own.add(mesh);
    this.shells.push({ mesh, solid: this.m.dark, glass: this.m.darkGlass });
    this.housings.push(mesh);
    return mesh;
  }

  private hoses(points: THREE.Vector3[][], key: PartKey): void {
    const mesh = tag(new THREE.Mesh(mergeAll(points.map((p) => hose(p, DRAW.hoseR))), this.m.hose), key);
    this.own.add(mesh);
    // Gone with the pump, the valve and the cylinder they join, or they would hang in the air.
    this.housings.push(mesh);
  }

  /** The assist's parts on a rack: the rack is along scene x at the inner tie-rod joints' height. */
  private rackAssist(assist: SteeringAssist, inner: THREE.Vector3): void {
    const y = inner.y;
    const z = inner.z;
    const valveAt = new THREE.Vector3(DRAW.pinionY * 10, y + 0.45, z - 0.3);
    if (assist === 'hydraulic' || assist === 'electro-hydraulic') {
      const cx = DRAW.cylinderY * 10;
      const half = DRAW.cylinderM * 5;
      this.housing(
        latheAlong([[0.0001, -half], [DRAW.cylinderR * 10, -half], [DRAW.cylinderR * 10, half], [0.0001, half]], new THREE.Vector3(cx, y, z), X, 28, true),
        'susp.hps-cylinder',
      );
      this.housing(boss(valveAt, new THREE.Vector3(0, 0.8, -0.6), 0.42, 0.55, 20), 'susp.hps-valve');
      // Pipes from the valve to each end of the cylinder.
      this.hoses(
        [
          [valveAt.clone().add(new THREE.Vector3(-0.3, 0.1, 0)), new THREE.Vector3(cx + half - 0.2, y + 0.75, z - 0.2), new THREE.Vector3(cx + half - 0.3, y + 0.45, z)],
          [valveAt.clone().add(new THREE.Vector3(-0.3, -0.1, 0.2)), new THREE.Vector3(cx - half + 0.4, y + 0.7, z + 0.2), new THREE.Vector3(cx - half + 0.3, y + 0.45, z)],
        ],
        'susp.hps-cylinder',
      );
      // The pump: on the engine ahead of the axle, by a belt; or with its own motor under the rack's right end.
      const pumpAt = assist === 'hydraulic' ? new THREE.Vector3(-2.6, y + 3.4, z + 2.4) : new THREE.Vector3(-4.2, y - 0.2, z - 1.1);
      const pump = boss(pumpAt, X, 0.45, 0.9, 20);
      if (assist === 'hydraulic') {
        const pulley = boss(pumpAt.clone().add(new THREE.Vector3(0.75, 0, 0)), X, 0.65, 0.15, 28);
        this.housing(mergeAll([pump, pulley]), 'susp.hps-pump');
      } else {
        this.housing(pump, 'susp.ehps-pump');
        this.motor(boss(pumpAt.clone().add(new THREE.Vector3(-1.0, 0, 0)), X, DRAW.motorR * 10, DRAW.motorM * 10, 20), 'susp.ehps-pump');
      }
      const key = assist === 'hydraulic' ? 'susp.hps-pump' : 'susp.ehps-pump';
      this.hoses(
        [
          [pumpAt.clone().add(new THREE.Vector3(0, 0.45, 0)), pumpAt.clone().lerp(valveAt, 0.5).add(new THREE.Vector3(0, 0.6, 0)), valveAt.clone().add(new THREE.Vector3(0.2, 0.3, 0))],
          [pumpAt.clone().add(new THREE.Vector3(0.2, -0.3, 0.2)), pumpAt.clone().lerp(valveAt, 0.5).add(new THREE.Vector3(0, 0.2, 0.3)), valveAt.clone().add(new THREE.Vector3(0.3, 0, 0.2))],
        ],
        key,
      );
    } else if (assist === 'electric-pinion') {
      const at = valveAt.clone();
      const housing = boss(at, new THREE.Vector3(0, 0.8, -0.6), 0.45, 0.5, 20);
      const motor = boss(at.clone().add(new THREE.Vector3(0.9, 0.1, 0.1)), X, DRAW.motorR * 10, DRAW.motorM * 10, 20);
      this.motor(mergeAll([housing, motor]), 'susp.eps-pinion');
    } else if (assist === 'electric-rack' || assist === 'by-wire') {
      const cx = -0.3 * 10;
      const key = assist === 'by-wire' ? 'susp.sbw-actuator' : 'susp.eps-rack';
      const nut = latheAlong([[0.0001, -0.9], [0.52, -0.9], [0.52, 0.9], [0.0001, 0.9]], new THREE.Vector3(cx, y, z), X, 28, true);
      const motor = boss(new THREE.Vector3(cx - 0.2, y - 0.25, z - 0.95), X, DRAW.motorR * 10, DRAW.motorM * 10, 20);
      const belt = slab(new THREE.Vector3(cx + 0.6, y - 0.1, z - 0.95), new THREE.Vector3(cx + 0.6, y, z), X, 0.85, 0.3);
      this.motor(mergeAll([nut, motor, belt]), key);
    }
  }

  /** The assist's parts on a box: a pump (and its pipes to the box) or the motor on the column. */
  private boxAssist(assist: SteeringAssist, input: THREE.Vector3): void {
    if (assist !== 'hydraulic' && assist !== 'electro-hydraulic') return;
    const box = input.clone().add(new THREE.Vector3(0, -0.4, 0.9));
    // On the engine ahead of the axle, by a belt; or with its own motor on the frame rail ahead of the box.
    const pumpAt = assist === 'hydraulic' ? new THREE.Vector3(box.x - 2.5, box.y + 3, box.z + 6) : new THREE.Vector3(box.x - 0.2, box.y - 0.3, box.z + 3.4);
    const pump = boss(pumpAt, X, 0.45, 0.9, 20);
    if (assist === 'hydraulic') this.housing(mergeAll([pump, boss(pumpAt.clone().add(new THREE.Vector3(0.75, 0, 0)), X, 0.65, 0.15, 28)]), 'susp.hps-pump');
    else {
      this.housing(pump, 'susp.ehps-pump');
      this.motor(boss(pumpAt.clone().add(new THREE.Vector3(-1.0, 0, 0)), X, DRAW.motorR * 10, DRAW.motorM * 10, 20), 'susp.ehps-pump');
    }
    const key = assist === 'hydraulic' ? 'susp.hps-pump' : 'susp.ehps-pump';
    this.hoses(
      [
        [pumpAt.clone().add(new THREE.Vector3(0, 0.45, 0)), pumpAt.clone().lerp(box, 0.5).add(new THREE.Vector3(0, 0.7, 0)), box.clone().add(new THREE.Vector3(0.2, 0.5, 0))],
        [pumpAt.clone().add(new THREE.Vector3(0.2, -0.3, 0.2)), pumpAt.clone().lerp(box, 0.5).add(new THREE.Vector3(0, 0.2, 0.3)), box.clone().add(new THREE.Vector3(-0.2, 0.5, 0.2))],
      ],
      key,
    );
  }

  /** Points `mesh` (a unit rod along +Y) from `a` to `b`. */
  private pointRod(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
    const d = this.v2.copy(b).sub(a);
    const len = d.length();
    mesh.position.copy(a);
    mesh.quaternion.setFromUnitVectors(UP, d.divideScalar(len));
    mesh.scale.set(1, len, 1);
  }

  /** Scene position of an axle point (design, ISO) at the axle's state. */
  private axlePoint(state: Float64Array, p: Vec3, out: THREE.Vector3): THREE.Vector3 {
    this.solid!.axle.solver.point(state, p, this.p);
    return out.set(this.p[1]! * 10, this.p[2]! * 10, this.p[0]! * 10);
  }

  update(frame: SteeringFrame): void {
    if (frame !== this.frame) Object.assign(this.frame, frame);
    const f = this.frame;
    const rig = this.rig;
    const theta = rig.clamp(f.theta);
    // Counter-clockwise for the driver in a left turn: about the shaft toward the driver.
    this.steeringWheel.children[0]!.rotation.z = theta;
    if (this.independent) {
      const af = this.axleFrame;
      af.travel[0] = af.travel[1] = 0;
      af.rack = rig.cornerRack(theta);
      this.independent.update(af);
      return;
    }
    const b = rig.beam!;
    const at = rig.beamAt(theta, f.heaveM) ?? rig.beamAt(theta, 0);
    if (!at) return;
    const solid = this.solid!;
    const axes = this.axes!;
    solid.setSteer(axes, at.turn);
    solid.showState(at.state);
    // Knuckles: each turned about its kingpin, in the axle's own frame.
    for (let i = 0; i < 2; i++) {
      const a = axes[i]!;
      const k = S(a.point);
      const u = this.v1.set(a.dir[1], a.dir[2], a.dir[0]).normalize();
      this.q.setFromAxisAngle(u, at.turn[i]!);
      const g = this.knuckles[i]!;
      g.matrix.makeTranslation(k.x, k.y, k.z).multiply(this.mat.makeRotationFromQuaternion(this.q)).multiply(this.mat2.makeTranslation(-k.x, -k.y, -k.z));
      g.matrixWorldNeedsUpdate = true;
    }
    // The tie rod between the arms, in the axle.
    const armL = S(rotateAbout(b.beam.armBall, axes[0].point, axes[0].dir, at.turn[0]));
    const armR = S(rotateAbout(mirrorY(b.beam.armBall), axes[1].point, axes[1].dir, at.turn[1]));
    this.pointRod(this.tieRod!, armL, armR);
    // The drag link from the pitman ball on the body to the right knuckle's arm, placed by the axle's state.
    const phi = b.sign * rig.input(theta);
    const ball = S(b.pitmanBall(phi as Radians));
    const knuckleEnd = this.axlePoint(at.state, rotateAbout(b.beam.dragKnuckle, axes[1].point, axes[1].dir, at.turn[1]), new THREE.Vector3());
    this.pointRod(this.dragLink!, ball, knuckleEnd);
    // The drag link's arc through its knuckle end at rest (the axle in heave keeps it on the arc).
    const rest = f.heaveM === 0 ? at : rig.beamAt(theta, 0);
    if (rest) {
      this.axlePoint(rest.state, rotateAbout(b.beam.dragKnuckle, axes[1].point, axes[1].dir, rest.turn[1]), this.v1);
      writeArc(this.dragArc!, b.pitmanBall(phi as Radians), [this.v1.z / 10, this.v1.x / 10, this.v1.y / 10]);
    }
    this.pointRod(this.pitman!, S(b.beam.pitmanShaft), ball);
  }

  setView(view: ViewMode): void {
    this.independent?.setView(view);
    this.solid?.setView(view);
    for (const s of this.shells) s.mesh.material = view === 'xray' ? s.glass : s.solid;
    for (const h of this.housings) h.visible = view !== 'mechanism';
    for (const arc of [this.dragArc, this.trackArc]) if (arc) arc.visible = view === 'mechanism';
  }

  setExplode(amount: number): void {
    this.independent?.setExplode(amount);
    this.solid?.setExplode(amount);
  }

  setFailure(part: string | null): void {
    this.independent?.setFailure(part);
    this.solid?.setFailure(part);
  }

  dispose(): void {
    this.independent?.dispose();
    this.solid?.dispose();
    disposeTree(this.own);
    for (const k of this.knuckles) disposeTree(k);
    if (this.tieRod) this.tieRod.geometry.dispose();
    for (const mat of Object.values(this.m)) mat.dispose();
  }
}
