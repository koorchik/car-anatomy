// Two cars side by side on one scale (the scene «Two layouts side by side», stage W6): two DrivelineModel in one model of
// the stage, their front axles on one line and the same gap between their bodies whatever cars they are. The frame the
// camera is set for is that of the two largest cars of the section, so a smaller car is a smaller car on the screen too.
//
// Drawn over them, on the ground or on top of everything, is what the pair is compared by: the line through both front
// axles, a bracket from it to the front of each engine, the length of the two halfshafts of an axle, and under every axle
// a bar as long as its share of the weight at rest. They are instances of one box, a draw call a layer. Their figures are
// in `figures` and the places of their captions in `labels`; the words are the page's.
//
// The way of the torque is walked on both cars at once (path-walk.ts): a step lights its own parts by lending them
// another material, so the walk costs no draw call.
//
// Frame: the cars' front-axle frames with the front axles at z = 0, x to the cars' right, y up; ahead is −z (model.ts).

import * as THREE from 'three';
import type { DrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { CarRecord, Vec3 } from '../../vehicle/car.ts';
import { engineBoxInCar } from '../../vehicle/packaging.ts';
import { inert, overlayMaterial } from '../arrows.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { DRIVE_OVERLAY, OVERLAY_WHITE, PAIR_ENGINE, PAIR_LOAD, TORQUE_WAY } from '../palette.ts';
import type { ElectricInputs } from './electric-plan.ts';
import { DrivelineModel } from './model.ts';
import { gatedSteps, pathStages, type PathStage } from './path-walk.ts';
import { hasEngine, type DrivelineInputs } from './plan.ts';
import { torquePath, type TorqueStep } from './torque-path.ts';

export type PairSide = 'a' | 'b';
export const PAIR_SIDES: readonly PairSide[] = ['a', 'b'];
export type PairInputs = DrivelineInputs | ElectricInputs;
export type PairFrame = Readonly<Record<PairSide, DrivelineFrame>>;

/** Between the two bodies, m. */
export const PAIR_GAP_M = 1.1;
/** The bar of a whole car's weight, m: between the insides of the wheels. */
export const LOAD_BAR_M = 1.3;

/** What the marks of a car measure. */
export interface PairFigures {
  /** How far the engine reaches ahead of the front axle, m, negative when it stands behind; null in a car with motors. */
  readonly engineAheadM: number | null;
  /** The axle whose halfshafts are measured, and their length between the joints, left and right, m. */
  readonly halfshafts: { readonly axle: 'front' | 'rear'; readonly left: number; readonly right: number };
  /** Share of the weight on the front axle at rest. */
  readonly frontShare: number;
}

export type PairLabelKind = 'name' | 'engine' | 'halfshaft-left' | 'halfshaft-right' | 'load-front' | 'load-rear';
export interface PairLabel {
  readonly side: PairSide;
  readonly kind: PairLabelKind;
  /** In the model's frame. */
  readonly at: THREE.Vector3;
}

export type PairLayer = 'sizes' | 'loads';

/** Sizes that carry no number, scene units (1 = 100 mm). */
const LINE = 0.14;
const EDGE = 0.1;
/** The volume an engine takes, seen through. */
const VOLUME = 0.22;
const TICK = 1.6;
const BAR_DEPTH = 1.5;
const GROUND = 0.06;
const BESIDE = 1.6;
const ABOVE_SHAFT = 1.7;
/** How far apart the units of a car go beside another car, a share of what they do on their own page. */
const APART = 0.55;
/** How far under the middle of the free area the cars stand: the page's name and its tabs take the top of it. */
const UNDER_TITLE = 2.4;

interface Box {
  at: THREE.Vector3;
  size: THREE.Vector3;
  color: string;
}
const box = (x: number, y: number, z: number, dx: number, dy: number, dz: number, color: string): Box => ({ at: new THREE.Vector3(x, y, z), size: new THREE.Vector3(dx, dy, dz), color });

function boxes(list: readonly Box[], order?: number): THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> {
  const mesh = inert(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), overlayMaterial(OVERLAY_WHITE), list.length), order);
  const m = new THREE.Matrix4();
  const color = new THREE.Color();
  list.forEach(({ at, size, color: c }, i) => {
    mesh.setMatrixAt(i, m.compose(at, new THREE.Quaternion(), size));
    mesh.setColorAt(i, color.set(c));
  });
  return mesh;
}

/** The twelve edges of a box between two corners. */
function edges(p: THREE.Vector3, q: THREE.Vector3): Box[] {
  const [mid, size] = [p.clone().add(q).divideScalar(2), new THREE.Vector3(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z))];
  const list: Box[] = [];
  for (const axis of [0, 1, 2]) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const du of [-0.5, 0.5]) {
      for (const dv of [-0.5, 0.5]) {
        const c = mid.clone();
        c.setComponent(u, mid.getComponent(u) + du * size.getComponent(u));
        c.setComponent(v, mid.getComponent(v) + dv * size.getComponent(v));
        list.push({ at: c, size: new THREE.Vector3(EDGE, EDGE, EDGE).setComponent(axis, size.getComponent(axis)), color: PAIR_ENGINE });
      }
    }
  }
  return list;
}

/** What the frame of all pairs is made of. */
type Outline = Pick<CarRecord, 'dimensions'>;

class Side {
  readonly model: DrivelineModel;
  readonly figures: PairFigures;
  readonly labels: PairLabel[] = [];
  readonly path: readonly TorqueStep[];
  readonly stages: readonly PathStage[];
  readonly gated: readonly boolean[];
  /** x of the car's middle in the model's frame. */
  readonly middle: number;
  readonly sizes: Box[] = [];
  readonly loads: Box[] = [];
  readonly volumes: Box[] = [];

  constructor(side: PairSide, inputs: PairInputs, quality: MeshQuality) {
    const { car } = inputs;
    this.model = new DrivelineModel(inputs, { quality });
    const { plan, group } = this.model;
    // Seen from ahead, as the page looks at them, the first car is on the left.
    const out = side === 'a' ? 1 : -1;
    const half = (car.dimensions!.widthM * 10) / 2;
    this.middle = out * ((PAIR_GAP_M * 10) / 2 + half);
    group.position.set(this.middle, 0, -plan.midX * 10);
    group.userData.noFit = true;
    this.path = torquePath(plan);
    this.stages = pathStages(this.path);
    this.gated = gatedSteps(this.path);

    const engine = 'engine' in inputs && hasEngine(plan) ? engineBoxInCar(plan.placed, inputs.engine) : null;
    const engineAheadM = engine && engine.max[0];
    const measured = plan.front.drive ? plan.front : plan.rear;
    const { inner, outer } = measured.drive!;
    const long = (s: 0 | 1): number => Math.hypot(...inner[s].map((v, i) => v - outer[s][i]!));
    this.figures = { engineAheadM, halfshafts: { axle: measured.which, left: long(0), right: long(1) }, frontShare: car.body.frontShare };

    const at = ([x, y, z]: Vec3): THREE.Vector3 => new THREE.Vector3(this.middle - y * 10, z * 10, -x * 10);
    const label = (kind: PairLabelKind, p: THREE.Vector3): void => void this.labels.push({ side, kind, at: p });
    label('name', new THREE.Vector3(this.middle, GROUND, -(car.dimensions!.frontOverhangM * 10 + 2)));
    if (engine) {
      // A bracket on the ground beside the car, from the front axle to the front of the engine, and the box the engine
      // takes: its own block is glass in the X-ray.
      const x = this.middle + out * (half + BESIDE);
      const z = -engine.max[0] * 10;
      this.sizes.push(
        box(x, GROUND, z / 2, LINE * 1.6, LINE, Math.abs(z), PAIR_ENGINE),
        box((x + this.middle) / 2, GROUND, z, Math.abs(x - this.middle) + TICK, LINE, LINE, PAIR_ENGINE),
        ...edges(at(engine.min), at(engine.max)),
      );
      const [p, q] = [at(engine.min), at(engine.max)];
      this.volumes.push({ at: p.clone().add(q).divideScalar(2), size: new THREE.Vector3(Math.abs(p.x - q.x), Math.abs(p.y - q.y), Math.abs(p.z - q.z)), color: PAIR_ENGINE });
      label('engine', new THREE.Vector3(x, GROUND, z - 1.6));
    }
    for (const s of [0, 1] as const) {
      const [p, q] = [at(inner[s]), at(outer[s])];
      const y = Math.max(p.y, q.y) + ABOVE_SHAFT;
      const c = DRIVE_OVERLAY.across;
      this.sizes.push(
        box((p.x + q.x) / 2, y, (p.z + q.z) / 2, Math.abs(p.x - q.x), LINE, LINE, c),
        ...[p, q].map((e) => box(e.x, y - ABOVE_SHAFT / 2, e.z, LINE * 0.7, ABOVE_SHAFT, LINE * 0.7, c)),
      );
      label(s === 0 ? 'halfshaft-left' : 'halfshaft-right', new THREE.Vector3((p.x + q.x) / 2, y, (p.z + q.z) / 2));
    }
    const full = LOAD_BAR_M * 10;
    for (const [axle, share] of [[plan.front, car.body.frontShare], [plan.rear, 1 - car.body.frontShare]] as const) {
      const z = -axle.wheels[0][0] * 10;
      const left = this.middle - full / 2;
      this.loads.push(box(this.middle, GROUND / 2, z, full, GROUND, BAR_DEPTH, PAIR_LOAD.whole), box(left + (full * share) / 2, GROUND, z, full * share, GROUND * 2, BAR_DEPTH, PAIR_LOAD.axle));
      label(axle.which === 'front' ? 'load-front' : 'load-rear', new THREE.Vector3(this.middle, GROUND, z + BAR_DEPTH / 2 + 1.7));
    }
  }
}

export class PairModel implements SceneModel<PairFrame> {
  readonly group = new THREE.Group();
  readonly labels: readonly PairLabel[];
  private readonly sides: Readonly<Record<PairSide, Side>>;
  private readonly marks: Readonly<Record<PairLayer, THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial>>>;
  /** The engines' volumes; absent when both cars have motors. */
  private readonly volumes: THREE.InstancedMesh<THREE.BoxGeometry, THREE.MeshBasicMaterial> | null;
  private readonly on: Record<PairLayer, boolean> = { sizes: true, loads: true };
  private readonly frame: THREE.Mesh;
  private readonly lit: Readonly<Record<keyof typeof TORQUE_WAY, THREE.MeshStandardMaterial>>;
  private readonly lent = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private walk: number | null = null;
  private apart = 0;

  /** @param largest The outlines of every car that can stand here, for the one frame of all pairs. */
  constructor(inputs: Readonly<Record<PairSide, PairInputs>>, largest: readonly Outline[], quality: MeshQuality = 'high') {
    this.sides = { a: new Side('a', inputs.a, quality), b: new Side('b', inputs.b, quality) };
    const { a, b } = this.sides;
    this.labels = [...a.labels, ...b.labels];
    // Through both front axles, from the outside of one car to the outside of the other.
    const reach = (s: Side, car: Outline): number => s.middle + Math.sign(s.middle) * (car.dimensions!.widthM * 5 + BESIDE);
    const [from, to] = [reach(a, inputs.a.car), reach(b, inputs.b.car)];
    const line = box((from + to) / 2, GROUND * 2, 0, Math.abs(to - from), LINE, LINE, DRIVE_OVERLAY.sum);
    this.marks = { sizes: boxes([line, ...a.sizes, ...b.sizes], 31), loads: boxes([...a.loads, ...b.loads]) };
    const volumes = [...a.volumes, ...b.volumes];
    this.volumes = volumes.length ? boxes(volumes, 29) : null;
    if (this.volumes) {
      this.volumes.material.opacity = VOLUME;
      this.volumes.userData.noFit = true;
      this.group.add(this.volumes);
    }
    const most = (of: (o: Outline) => number): number => 10 * Math.max(...largest.map(of));
    const [width, height] = [2 * most((o) => o.dimensions!.widthM) + PAIR_GAP_M * 10, most((o) => o.dimensions!.heightM)];
    const [ahead, behind] = [most((o) => o.dimensions!.frontOverhangM), most((o) => o.dimensions!.lengthM - o.dimensions!.frontOverhangM)];
    this.frame = inert(new THREE.Mesh(new THREE.BoxGeometry(width, height, ahead + behind).translate(0, height / 2 + UNDER_TITLE, (behind - ahead) / 2)));
    this.frame.visible = false;
    for (const mark of Object.values(this.marks)) mark.userData.noFit = true;
    this.group.add(a.model.group, b.model.group, this.marks.sizes, this.marks.loads, this.frame);
    const way = (color: string, glow: number): THREE.MeshStandardMaterial => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, metalness: 0.2, roughness: 0.6 });
    this.lit = { now: way(TORQUE_WAY.now, 1), always: way(TORQUE_WAY.always, 0.75), sometimes: way(TORQUE_WAY.sometimes, 0.6) };
    this.setView('xray');
  }

  figures(side: PairSide): PairFigures {
    return this.sides[side].figures;
  }

  car(side: PairSide): DrivelineModel {
    return this.sides[side].model;
  }

  update(frame: PairFrame): void {
    for (const side of PAIR_SIDES) this.sides[side].model.update(frame[side]);
  }

  setView(view: ViewMode): void {
    this.giveBack();
    for (const side of PAIR_SIDES) this.sides[side].model.setView(view);
    this.light();
  }

  setExplode(amount: number): void {
    this.apart = amount;
    for (const side of PAIR_SIDES) this.sides[side].model.setExplode(amount * APART);
    this.showMarks();
  }

  setFailure(): void {}

  setLayer(layer: PairLayer, on: boolean): void {
    this.on[layer] = on;
    this.showMarks();
  }

  /** Whether a layer's marks and captions show: a car pulled apart has nothing left where they point. */
  shows(layer: PairLayer): boolean {
    return this.on[layer] && this.apart < 0.02;
  }

  private showMarks(): void {
    this.marks.sizes.visible = this.shows('sizes');
    if (this.volumes) this.volumes.visible = this.shows('sizes');
    this.marks.loads.visible = this.shows('loads');
  }

  // ---- The way of the torque ----

  /** How many stages the longer of the two ways has. */
  get stages(): number {
    return Math.max(...PAIR_SIDES.map((s) => this.sides[s].stages.length));
  }

  /** The steps a car's way takes at a stage; none once it has come to its wheels. */
  stepsAt(side: PairSide, stage: number): TorqueStep[] {
    const { path, stages } = this.sides[side];
    return (stages[stage]?.steps ?? []).map((i) => path[i]!);
  }

  /** Lights both ways up to a stage; null gives the parts their own look back. */
  setWalk(stage: number | null): void {
    this.giveBack();
    this.walk = stage;
    this.light();
  }

  private light(): void {
    if (this.walk === null) return;
    for (const side of PAIR_SIDES) {
      const { model, path, stages, gated } = this.sides[side];
      const last = Math.min(this.walk, stages.length - 1);
      for (let k = 0; k <= last; k++) {
        for (const i of stages[k]!.steps) {
          const material = k === this.walk ? this.lit.now : gated[i] ? this.lit.sometimes : this.lit.always;
          for (const mesh of model.stepMeshes(path[i]!)) {
            if (!this.lent.has(mesh)) this.lent.set(mesh, mesh.material);
            mesh.material = material;
          }
        }
      }
    }
  }

  private giveBack(): void {
    for (const [mesh, material] of this.lent) mesh.material = material;
    this.lent.clear();
  }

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
    this.giveBack();
    for (const side of PAIR_SIDES) this.sides[side].model.dispose();
    for (const mark of [...Object.values(this.marks), ...(this.volumes ? [this.volumes] : [])]) {
      mark.geometry.dispose();
      mark.material.dispose();
      mark.dispose();
    }
    this.frame.geometry.dispose();
    for (const material of Object.values(this.lit)) material.dispose();
  }
}
