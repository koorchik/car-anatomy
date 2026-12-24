// The car of the scene 'Between the axles' (stage B1a): the car's own body in glass (src/scene/driveline/car-body.ts) on
// its four wheels with the brakes of its record, a road that runs under it, the forces, friction circles and axle loads of the
// drivetrain section's overlays, the load in the boot, and the marks a locked wheel draws. The page fills the overlays'
// frame (src/drive-layout/overlay-frame.ts); this only shows it, and whatever is not a number of the model is marked
// [illustration] here.
//
// The car stands where the camera frames it and the road runs back under it, as in the drive (road-model.ts).
//
// A stop worked out ahead (updateRun, the event 'Flat out') turns the car over the road about its centre of mass; the
// road keeps its direction, so the camera need not follow anything.
//
// Scene of the driveline models (train.ts): x to the car's right, y up, z backward, the origin on the road under the
// wheelbase's middle.

import * as THREE from 'three';
import { newOverlayFrame, overlayCarOf, type OverlayFrame } from '../../drive-layout/overlay-frame.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { cgBehindFrontAxleM, type CarBody, type CarRecord } from '../../vehicle/car.ts';
import type { SurfaceId } from '../../vehicle/surface.ts';
import { drawCalls } from '../car/detail.ts';
import { ROAD, RoadModel } from '../car/road-model.ts';
import { drivelineBody, type DrivelineBody } from '../driveline/car-body.ts';
import { shellOf } from '../driveline/electric-plan.ts';
import { DrivelineOverlays, FORCE_SCALE, overlayRoom } from '../driveline/overlays.ts';
import { wheelsOf, type AxlePlan, type CarPlan } from '../driveline/plan.ts';
import { M, TAU } from '../driveline/train.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import { castAluminiumMaterial } from '../materials.ts';
import { disposeTree, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { ROAD_FILM, SKID_MARK } from '../palette.ts';
import { calliperPaint, carBrakeShape, discColor } from './car-brake.ts';
import { balanceParts } from './parts.ts';
import { SkidTrails } from './skid-trails.ts';
import type { Newtons } from '../../shared/units.ts';

/** The wheels and the body come this far apart when the car is pulled apart, scene units. */
const APART = { wheel: 5, disc: 2.2 };
/** Beyond this the overlays no longer stand where the wheels are. */
const APART_HIDES = 0.01;
/** The body turns about a point this high over the road, m [illustration]. */
const PITCH_AXIS_M = 0.3;
/** Where the brake's middle stands in the wheel, mm outward from the wheel's own [illustration]. */
const BRAKE_Z = -26;
/** A skid mark reaches back as far as the road does. */
const MARK_MAX_M = ROAD.behindM;
/** Over the road, scene units: the film, then the marks on it. */
export const FILM_Y = -0.03;
export const MARK_Y = -0.025;
/** The boot's crate: packed tools and tiles rather than suitcases, a little lighter than water [illustration]. */
const LOAD_M3_PER_KG = 1.6e-3;

export const FILM_ALPHA: Readonly<Record<Exclude<SurfaceId, 'dry'>, number>> = { wet: 0.5, snow: 0.82, ice: 0.62, gravel: 0.8 };

/** Forces are drawn twice the site's size, 1 kN = 80 mm, as the scene's legend says: here they are the whole picture. */
const FORCES = 2 * FORCE_SCALE;

export interface BalanceFrame {
  /** The road covered since the last frame, m. A wheel the overlays' frame calls locked does not turn with it. */
  advanceM: number;
  /** The nose goes down, rad. */
  pitch: number;
}

/** A moment of a stop worked out ahead: the record's own numbers (src/brakes/runs/stop-record.ts). */
export interface RunPose {
  t: number;
  /** Of the centre of mass: along the road and to the left, m; heading, positive to the left, and the nose down, rad. */
  x: number;
  y: number;
  yaw: number;
  pitch: number;
  /** How far each wheel has turned, rad. */
  angle: ArrayLike<number>;
  /** How far the front wheels are steered to the left, rad; straight without. */
  steer?: number;
}

/** What the car stands on in place of the drive's road, moved under it the same way (road-model.ts). */
export interface ModelGround {
  readonly group: THREE.Group;
  setView(mode: ViewMode): void;
  setDistance(alongM: number, asideM: number): void;
  dispose(): void;
}

/** A mark behind a wheel, in metres back from its patch: from `head` (0 while it is being drawn) to `tail`. */
interface Mark {
  head: number;
  tail: number;
}

export class BalanceModel implements SceneModel<BalanceFrame> {
  readonly group = new THREE.Group();
  readonly parts: ReturnType<typeof balanceParts>;
  readonly overlays: DrivelineOverlays;
  /** What the overlays draw: the page writes it before update(). */
  readonly overlay: OverlayFrame;
  /** What turns over the road when the car swings round: everything of the car. It stands about the centre of mass. */
  private readonly vehicle = new THREE.Group();
  /** The centre of mass, with what lies in the boot, ahead of the wheelbase's middle, scene units. */
  private cgAhead: number;
  private readonly wheelbaseM: number;
  private readonly body: DrivelineBody;
  /** What pitches: the body and the load in it. */
  private readonly sprung = new THREE.Group();
  private readonly road: ModelGround;
  /** The front wheels, which steer. */
  private readonly steered: THREE.Group[] = [];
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
  private readonly restN: [Newtons, Newtons];
  private readonly phone: boolean;
  private trails: SkidTrails | null = null;
  private distance = 0;
  private overlaysOn = true;
  private apart = 0;

  constructor(car: CarBody, brakes: BrakeSpec, { phone = false, ground, forces = FORCES, arrow }: { phone?: boolean; ground?: ModelGround; forces?: number; arrow?: number } = {}) {
    this.phone = phone;
    this.road = ground ?? new RoadModel();
    // Without a packaging, as an electric car or one of the drivetrains' records, the bay follows from the car's profile.
    const { packaging, mount } = car as Partial<CarRecord>;
    const shell = packaging && mount ? (car as CarRecord) : { ...shellOf(car, null), mount: mount ?? { position: 'front' as const } };
    this.parts = balanceParts('mount' in car);
    const axle = (which: 'front' | 'rear'): AxlePlan => ({ which, ...wheelsOf(car, which), drive: null });
    // A car without its driveline: what the body and the wheels need.
    const plan: CarPlan = { midX: -car.body.wheelbaseM / 2, front: axle('front'), rear: axle('rear'), centre: null, shafts: [], shell, estimated: [] };

    this.body = drivelineBody(plan);
    this.sprung.position.y = PITCH_AXIS_M * M;
    this.body.group.position.y -= PITCH_AXIS_M * M;
    this.sprung.add(this.body.group);
    this.vehicle.add(this.sprung);
    this.group.add(this.vehicle);
    this.wheelbaseM = car.body.wheelbaseM;
    this.cgAhead = (car.body.wheelbaseM / 2 - cgBehindFrontAxleM(car)) * M;

    this.buildWheels(plan, brakes);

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

    this.restN = [0 as Newtons, 0 as Newtons];
    const overlayCar = { ...overlayCarOf(car), restN: this.restN };
    this.overlays = new DrivelineOverlays(overlayCar, forces, arrow).seat('gearbox', plan.midX);
    this.overlays.setLayer('yaw', false);
    this.overlay = newOverlayFrame(overlayCar);
    this.vehicle.add(this.overlays.group);
  }

  private buildWheels(plan: CarPlan, brakes: BrakeSpec): void {
    const rubber = new THREE.MeshStandardMaterial({ color: '#1d2023', roughness: 0.92 });
    const alloy = castAluminiumMaterial();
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
      const brake = brakes[axle.which];
      const isDisc = brake.kind === 'disc';
      const shape = carBrakeShape(brake, rim);
      const rotor = new THREE.MeshStandardMaterial(isDisc ? { color: discColor(brake), metalness: 0.85, roughness: 0.42 } : { color: '#6b6f72', metalness: 0.6, roughness: 0.6 });
      const holder = new THREE.MeshStandardMaterial(isDisc ? { color: calliperPaint(brake), metalness: 0.25, roughness: 0.45 } : { color: '#3d4347', metalness: 0.4, roughness: 0.65 });
      axle.wheels.forEach(([x, y, z], side) => {
        const wheel = new THREE.Group();
        // Forward is −Z and the car's left −X.
        wheel.position.set(-y * M, z * M, -(x - plan.midX) * M);
        // Local Z outward from the car.
        const local = new THREE.Group();
        local.rotation.y = side === 0 ? -Math.PI / 2 : Math.PI / 2;
        const rimGroup = new THREE.Group();
        rimGroup.add(tag(new THREE.Mesh(tyre, rubber), 'brk.tyre'), tag(new THREE.Mesh(rimGeometry, alloy), 'brk.tyre'));
        const discGroup = new THREE.Group();
        discGroup.position.z = BRAKE_Z * MM;
        const turning = new THREE.Mesh(shape.turning, rotor);
        discGroup.add(isDisc ? tag(turning, 'brk.disc') : tag(turning, 'brk.drum'));
        const standing = new THREE.Mesh(shape.standing, holder);
        const caliper = isDisc ? tag(standing, 'brk.caliper') : tag(standing, 'brk.drum');
        caliper.position.z = BRAKE_Z * MM;
        // Behind the axle at the front and ahead of it at the rear, as on most cars: toward the middle of the car.
        const back = (axle.which === 'front' ? 1 : -1) * (side === 0 ? -1 : 1);
        if (isDisc) caliper.rotation.z = (back * -Math.PI) / 2;
        local.add(rimGroup, discGroup, caliper);
        wheel.add(local);
        this.vehicle.add(wheel);
        if (axle.which === 'front') this.steered.push(wheel);
        for (const mesh of rimGroup.children) mesh.castShadow = true;
        this.rims.push(rimGroup);
        this.discs.push(discGroup);
        this.radii.push(r / 1000);
        this.marks.push({ head: MARK_MAX_M, tail: MARK_MAX_M });
        this.patches.push({ x: wheel.position.x, z: wheel.position.z, width: width * 0.86 * MM });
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
    this.restN[0] = frontRestN as Newtons;
    this.restN[1] = rearRestN as Newtons;
    this.cgAhead = this.wheelbaseM * (0.5 - rearRestN / (frontRestN + rearRestN)) * M;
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

  /** Where the wheels touch the road from the centre of mass, m: ahead of it and to the left, FL, FR, RL, RR, with the mark's width. */
  get wheelsFromCg(): ReadonlyArray<{ ahead: number; left: number; width: number }> {
    return this.patches.map(({ x, z, width }) => ({ ahead: (-z - this.cgAhead) / M, left: -x / M, width: width / M }));
  }

  /** The centre of mass ahead of the wheelbase's middle, m. */
  get cgAheadM(): number {
    return this.cgAhead / M;
  }

  /** A stop worked out ahead in place of the pedal's: its marks lie on the road until it is taken away. */
  setRun(trails: SkidTrails | null): void {
    this.trails?.mesh.removeFromParent();
    this.trails?.dispose();
    this.trails = trails;
    this.markMesh.visible = false;
    for (const mark of this.marks) mark.head = mark.tail = MARK_MAX_M;
    if (trails) {
      trails.base = -this.cgAhead;
      this.group.add(trails.mesh);
      return;
    }
    this.vehicle.position.set(0, 0, 0);
    this.vehicle.rotation.y = 0;
    for (const wheel of this.steered) wheel.rotation.y = 0;
    this.film.position.x = (ROAD.laneM / 2) * M;
  }

  /** A moment of that stop: the car stands where the camera has it and turns, the road and its marks run under it. */
  updateRun({ t, x, y, yaw, pitch, angle, steer = 0 }: RunPose): void {
    this.road.setDistance(x, y);
    this.film.position.x = (ROAD.laneM / 2 - y) * M;
    // Ahead of the middle by the centre of mass, back along the turned car: the centre of mass itself stays.
    this.vehicle.rotation.y = yaw;
    this.vehicle.position.set(this.cgAhead * Math.sin(yaw), 0, this.cgAhead * (Math.cos(yaw) - 1));
    this.sprung.rotation.x = -pitch;
    for (let i = 0; i < 4; i++) this.rims[i]!.rotation.z = this.discs[i]!.rotation.z = -this.outward[i]! * (angle[i]! % TAU);
    for (const wheel of this.steered) wheel.rotation.y = steer;
    this.trails?.show(t, x, y);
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
    this.vehicle.remove(this.overlays.group);
    const calls = drawCalls(this.group);
    this.vehicle.add(this.overlays.group);
    this.overlays.fit(overlayRoom(calls));
  }

  setExplode(amount: number): void {
    this.apart = amount;
    this.body.setExplode(amount);
    this.rims.forEach((g) => (g.position.z = amount * APART.wheel));
    this.discs.forEach((g) => (g.position.z = BRAKE_Z * MM + amount * APART.disc));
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
    this.trails?.dispose();
    disposeTree(this.group);
  }
}

/** What lies on the asphalt: a strip as wide as the road, fading out toward both ends in its vertices' alpha. */
export function filmGeometry(): THREE.BufferGeometry {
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
