// The car of the scene 'Between the axles' (stage B1a): the car's own body in glass (src/scene/driveline/car-body.ts) on
// its four wheels with their brakes, a road that runs under it, the forces, friction circles and axle loads of the
// drivetrain section's overlays, the load in the boot, and the marks a locked wheel draws. The page fills the overlays'
// frame (src/drive-layout/overlay-frame.ts); this only shows it, and whatever is not a number of the model is marked
// [illustration] here.
//
// The car stands where the camera frames it and the road runs back under it, as in the drive (road-model.ts).
//
// Scene of the driveline models (train.ts): x to the car's right, y up, z backward, the origin on the road under the
// wheelbase's middle.

import * as THREE from 'three';
import { newOverlayFrame, overlayCarOf, type OverlayFrame } from '../../drive-layout/overlay-frame.ts';
import type { CarRecord } from '../../vehicle/car.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { drawCalls } from '../car/detail.ts';
import { ROAD, RoadModel } from '../car/road-model.ts';
import { drivelineBody, type DrivelineBody } from '../driveline/car-body.ts';
import { DrivelineOverlays, FORCE_SCALE, overlayRoom } from '../driveline/overlays.ts';
import { wheelsOf, type AxlePlan, type CarPlan } from '../driveline/plan.ts';
import { M, TAU } from '../driveline/train.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { extrude, merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { ROAD_FILM, SKID_MARK } from '../palette.ts';
import { BRAKE_PARTS } from './parts.ts';

/** The wheels and the body come this far apart when the car is pulled apart, scene units. */
const APART = { wheel: 5, disc: 2.2 };
/** Beyond this the overlays no longer stand where the wheels are. */
const APART_HIDES = 0.01;
/** The body turns about a point this high over the road, m [illustration]. */
const PITCH_AXIS_M = 0.3;
/** The disc beside its rim and the caliper, as drawn, mm [illustration: the sizes of real discs are the car's data]. */
const DISC = { ofRim: 0.74, width: 32, hat: 0.42, inboard: -26 } as const;
/** A skid mark reaches back as far as the road does. */
const MARK_MAX_M = ROAD.behindM;
/** Over the road, scene units: the film, then the marks on it. */
const FILM_Y = -0.03;
const MARK_Y = -0.025;
/** The boot's crate: packed tools and tiles rather than suitcases, a little lighter than water [illustration]. */
const LOAD_M3_PER_KG = 1.6e-3;

const FILM_ALPHA: Readonly<Record<Exclude<SurfaceId, 'dry'>, number>> = { wet: 0.5, snow: 0.82, ice: 0.62 };

/** Forces are drawn twice the site's size, 1 kN = 80 mm, as the scene's legend says: here they are the whole picture. */
const FORCES = 2 * FORCE_SCALE;

export interface BalanceFrame {
  /** The road covered since the last frame, m. A wheel the overlays' frame calls locked does not turn with it. */
  advanceM: number;
  /** The nose goes down, rad. */
  pitch: number;
}

/** A mark behind a wheel, in metres back from its patch: from `head` (0 while it is being drawn) to `tail`. */
interface Mark {
  head: number;
  tail: number;
}

export class BalanceModel implements SceneModel<BalanceFrame> {
  readonly group = new THREE.Group();
  readonly parts = BRAKE_PARTS;
  readonly overlays: DrivelineOverlays;
  /** What the overlays draw: the page writes it before update(). */
  readonly overlay: OverlayFrame;
  private readonly body: DrivelineBody;
  /** What pitches: the body and the load in it. */
  private readonly sprung = new THREE.Group();
  private readonly road = new RoadModel();
  private readonly film: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly crate: THREE.Mesh;
  /** By wheel, FL, FR, RL, RR. */
  private readonly rims: THREE.Group[] = [];
  private readonly discs: THREE.Group[] = [];
  private readonly outward = [-1, 1, -1, 1] as const;
  private readonly radii: number[] = [];
  private readonly marks: Mark[] = [];
  private readonly markMesh: THREE.InstancedMesh;
  private readonly patches: Array<{ x: number; z: number; width: number }> = [];
  private readonly matrix = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly still = new THREE.Quaternion();
  /** The axle loads at rest, which the ticks of the load bars stand at. */
  private readonly restN: [number, number];
  private readonly phone: boolean;
  private distance = 0;
  private overlaysOn = true;
  private apart = 0;

  constructor(car: CarRecord, { phone = false }: { phone?: boolean } = {}) {
    this.phone = phone;
    const axle = (which: 'front' | 'rear'): AxlePlan => ({ which, ...wheelsOf(car, which), drive: null });
    // A car without its driveline: what the body and the wheels need.
    const plan: CarPlan = { midX: -car.body.wheelbaseM / 2, front: axle('front'), rear: axle('rear'), centre: null, shafts: [], shell: car, estimated: [] };

    this.body = drivelineBody(plan);
    this.sprung.position.y = PITCH_AXIS_M * M;
    this.body.group.position.y -= PITCH_AXIS_M * M;
    this.sprung.add(this.body.group);
    this.group.add(this.sprung);

    this.buildWheels(plan);

    // The crate stands over the rear axle, and grows from its floor.
    this.crate = tag(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#b98a4e', roughness: 0.85 })), 'brk.load');
    const rear = plan.rear.wheels[0];
    this.crate.position.set(0, (plan.rear.tyre.radiusMm / 1000 + 0.2 - PITCH_AXIS_M) * M, -(rear[0] - plan.midX) * M);
    this.crate.visible = false;
    this.sprung.add(this.crate);

    // The road of the drive runs along +Z with the car's nose there; here the nose looks the other way.
    const roadFrame = new THREE.Group();
    roadFrame.rotation.y = Math.PI;
    roadFrame.add(this.road.group);
    this.film = new THREE.Mesh(filmGeometry(), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true }));
    this.film.position.set((ROAD.laneM / 2) * M, FILM_Y, 0);
    this.film.renderOrder = -2;
    this.film.visible = false;
    roadFrame.add(this.film);
    this.markMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: SKID_MARK, transparent: true, opacity: 0.8, depthWrite: false }), 4);
    this.markMesh.frustumCulled = false;
    this.markMesh.renderOrder = -1;
    this.markMesh.visible = false;
    this.group.add(roadFrame, this.markMesh);
    for (const o of [roadFrame, this.markMesh]) {
      o.userData.noFit = true;
      o.traverse((part) => (part.raycast = () => {}));
    }

    this.restN = [0, 0];
    const overlayCar = { ...overlayCarOf(car), restN: this.restN };
    this.overlays = new DrivelineOverlays(overlayCar, FORCES).seat('gearbox', plan.midX);
    this.overlays.setLayer('yaw', false);
    this.overlay = newOverlayFrame(overlayCar);
    this.group.add(this.overlays.group);
  }

  private buildWheels(plan: CarPlan): void {
    const rubber = new THREE.MeshStandardMaterial({ color: '#1d2023', roughness: 0.92 });
    const alloy = castAluminiumMaterial();
    const iron = new THREE.MeshStandardMaterial({ color: '#8d9296', metalness: 0.85, roughness: 0.42 });
    const paint = new THREE.MeshStandardMaterial({ color: '#c8392c', metalness: 0.25, roughness: 0.45 });
    for (const axle of [plan.front, plan.rear]) {
      const { radiusMm: r, widthMm: width, rimMm: rim } = axle.tyre;
      const half = width / 2;
      const tyre = lathe([[rim, -half + 8], [rim + 12, -half], [r - 30, -half + 2], [r - 6, -half + 14], [r, -half + 34], [r, half - 34], [r - 6, half - 14], [r - 30, half - 2], [rim + 12, half], [rim, half - 8]], 48);
      const spokes: THREE.BufferGeometry[] = [
        lathe([[rim - 6, -half], [rim, -half], [rim - 10, -half + 14], [rim - 10, half - 14], [rim, half], [rim - 6, half]], 48),
        zCylinder(66 * MM, 26 * MM, 24, 0, 0, (half - 38) * MM),
      ];
      // Ten thin spokes leave the disc and the caliper behind them in sight.
      for (let n = 0; n < 10; n++) {
        const spoke = new THREE.BoxGeometry(17 * MM, (rim - 62) * MM, 18 * MM);
        spoke.translate(0, ((rim + 50) / 2) * MM, (half - 34) * MM);
        spoke.rotateZ((n * TAU) / 10);
        spokes.push(spoke);
      }
      const rimGeometry = merge(spokes);
      const R = rim * DISC.ofRim;
      const discGeometry = merge([
        lathe([[R * DISC.hat, -DISC.width / 2], [R, -DISC.width / 2], [R, DISC.width / 2], [R * DISC.hat, DISC.width / 2], [R * DISC.hat, -DISC.width / 2]], 64),
        zCylinder(R * DISC.hat * MM, 52 * MM, 32, 0, 0, 12 * MM),
      ]);
      const caliperGeometry = caliperShape(R, axle.which === 'front' ? 0.95 : 0.72);
      axle.wheels.forEach(([x, y, z], side) => {
        const holder = new THREE.Group();
        // Forward is −Z and the car's left −X.
        holder.position.set(-y * M, z * M, -(x - plan.midX) * M);
        // Local Z outward from the car.
        const local = new THREE.Group();
        local.rotation.y = side === 0 ? -Math.PI / 2 : Math.PI / 2;
        const rimGroup = new THREE.Group();
        rimGroup.add(tag(new THREE.Mesh(tyre, rubber), 'brk.tyre'), tag(new THREE.Mesh(rimGeometry, alloy), 'brk.tyre'));
        const discGroup = new THREE.Group();
        discGroup.position.z = DISC.inboard * MM;
        discGroup.add(tag(new THREE.Mesh(discGeometry, iron), 'brk.disc'));
        const caliper = tag(new THREE.Mesh(caliperGeometry, paint), 'brk.caliper');
        caliper.position.z = DISC.inboard * MM;
        // Behind the axle at the front and ahead of it at the rear, as on most cars: toward the middle of the car.
        const back = (axle.which === 'front' ? 1 : -1) * (side === 0 ? -1 : 1);
        caliper.rotation.z = (back * -Math.PI) / 2;
        local.add(rimGroup, discGroup, caliper);
        holder.add(local);
        this.group.add(holder);
        for (const mesh of rimGroup.children) mesh.castShadow = true;
        this.rims.push(rimGroup);
        this.discs.push(discGroup);
        this.radii.push(r / 1000);
        this.marks.push({ head: MARK_MAX_M, tail: MARK_MAX_M });
        this.patches.push({ x: holder.position.x, z: holder.position.z, width: width * 0.86 * MM });
      });
    }
  }

  /** The road under the car: dry asphalt, or what lies on it. */
  setSurface(surface: SurfaceId): void {
    this.film.visible = surface !== 'dry';
    if (surface === 'dry') return;
    this.film.material.color.set(ROAD_FILM[surface]);
    this.film.material.opacity = FILM_ALPHA[surface];
  }

  /** The load over the rear axle, kg, with the axle loads at rest it gives, N; no load takes the crate away. */
  setLoad(kg: number, frontRestN: number, rearRestN: number): void {
    this.restN[0] = frontRestN;
    this.restN[1] = rearRestN;
    this.crate.visible = kg > 0;
    // Longer across the car than along it, and low.
    const edge = Math.cbrt(Math.max(0, kg) * LOAD_M3_PER_KG) * M;
    this.crate.scale.set(edge * 1.5, edge * 0.8, edge * 0.8);
  }

  update({ advanceM, pitch }: BalanceFrame): void {
    this.distance += advanceM;
    this.road.setDistance(this.distance, 0);
    // Nose down is a turn that takes −Z down.
    this.sprung.rotation.x = -pitch;
    let drawn = false;
    for (let i = 0; i < 4; i++) {
      const locked = this.overlay.locked[i] === 1;
      if (!locked) {
        // Local Z points outward, so the two sides of the car turn opposite ways about it.
        const turn = (this.outward[i]! * advanceM) / this.radii[i]!;
        this.rims[i]!.rotation.z = (this.rims[i]!.rotation.z - turn) % TAU;
        this.discs[i]!.rotation.z = this.rims[i]!.rotation.z;
      }
      drawn = this.draw(i, locked, advanceM) || drawn;
    }
    this.markMesh.visible = drawn;
    if (drawn) this.markMesh.instanceMatrix.needsUpdate = true;
    if (this.overlays.group.visible) this.overlays.update(this.overlay);
  }

  /** The mark of wheel i, moved back with the road; false when there is none in sight. */
  private draw(i: number, locked: boolean, advanceM: number): boolean {
    const mark = this.marks[i]!;
    // A new mark starts where the old one has left the wheel.
    if (locked && mark.head > 0) mark.head = mark.tail = 0;
    else if (!locked) mark.head = Math.min(MARK_MAX_M, mark.head + advanceM);
    mark.tail = Math.min(MARK_MAX_M, mark.tail + advanceM);
    const length = (mark.tail - mark.head) * M;
    const { x, z, width } = this.patches[i]!;
    this.at.set(x, MARK_Y, z + mark.head * M + length / 2);
    this.markMesh.setMatrixAt(i, this.matrix.compose(this.at, this.still, this.size.set(width, 1, Math.max(length, 1e-6))));
    return length > 1e-3;
  }

  /** Takes the marks off the road: another car, or a still picture. */
  clearMarks(): void {
    for (const mark of this.marks) mark.head = mark.tail = MARK_MAX_M;
  }

  setOverlays(on: boolean): void {
    this.overlaysOn = on;
    this.overlays.group.visible = on && this.apart <= APART_HIDES;
  }

  setView(mode: ViewMode): void {
    this.body.setView(mode);
    this.road.setView(mode);
    if (this.phone) this.fit();
  }

  /** On a phone the overlays take the draw calls the car and the road leave. */
  private fit(): void {
    this.group.remove(this.overlays.group);
    const calls = drawCalls(this.group);
    this.group.add(this.overlays.group);
    this.overlays.fit(overlayRoom(calls));
  }

  setExplode(amount: number): void {
    this.apart = amount;
    this.body.setExplode(amount);
    this.rims.forEach((g) => (g.position.z = amount * APART.wheel));
    this.discs.forEach((g) => (g.position.z = DISC.inboard * MM + amount * APART.disc));
    this.setOverlays(this.overlaysOn);
  }

  setFailure(): void {}

  dispose(): void {
    this.overlays.group.removeFromParent();
    this.overlays.dispose();
    this.road.group.removeFromParent();
    this.road.dispose();
    this.body.group.removeFromParent();
    this.body.dispose();
    this.markMesh.dispose();
    disposeTree(this.group);
  }
}

/** A caliper over the disc of radius R mm: an arc of `span` rad about +Y, with a bridge over the disc's edge. */
function caliperShape(R: number, span: number): THREE.BufferGeometry {
  const inner = R * 0.6;
  const outer = R + 16;
  const arc = (r0: number, r1: number): THREE.Shape => {
    const s = new THREE.Shape();
    const [a0, a1] = [Math.PI / 2 - span / 2, Math.PI / 2 + span / 2];
    s.moveTo(Math.cos(a0) * r0 * MM, Math.sin(a0) * r0 * MM);
    s.absarc(0, 0, r1 * MM, a0, a1, false);
    s.absarc(0, 0, r0 * MM, a1, a0, true);
    return s;
  };
  const face = (z: number): THREE.BufferGeometry => extrude(arc(inner, outer), 26 * MM, { thickness: 3 * MM, segments: 2 }).translate(0, 0, z * MM);
  const bridge = extrude(arc(R + 3, outer), 60 * MM);
  // The pistons' covers, on the outer face: three fat ones or two.
  const count = span > 0.8 ? 3 : 2;
  const pistons = Array.from({ length: count }, (_, i) => {
    const a = Math.PI / 2 + ((i - (count - 1) / 2) * span) / (count + 0.4);
    const r = (inner + outer) / 2;
    return zCylinder(17 * MM, 6 * MM, 20, Math.cos(a) * r * MM, Math.sin(a) * r * MM, 50 * MM);
  });
  return merge([face(-34), face(34), bridge, ...pistons]);
}

/** What lies on the asphalt: a strip as wide as the road, fading out toward both ends in its vertices' alpha. */
function filmGeometry(): THREE.BufferGeometry {
  const half = (ROAD.laneM - 0.05) * M;
  const rows: Array<[number, number]> = [[-ROAD.behindM, 0], [-ROAD.behindM * 0.4, 1], [ROAD.aheadM * 0.12, 1], [ROAD.aheadM * 0.5, 0]];
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  rows.forEach(([x, a], i) => {
    for (const side of [1, -1]) {
      position.push(side * half, 0, x * M);
      color.push(1, 1, 1, a);
    }
    if (i > 0) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
