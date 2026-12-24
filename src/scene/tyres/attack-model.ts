// The scene of the lap against the clock (tyres plan, stage T4a): a car on the test circuit whose tyres glow by their temperature,
// the rubber it leaves where it slides, and up to three ghosts of the same car on other tyres. One frame record drives
// all of it, so the page only copies a moment of its run into the record.
//
// The car is the body's shell and four wheels, not the overview's CarAssembly, which alone fills a phone's draws. The
// tracks, the wheelbase and the tyres are the record's; the body's lean is a drawing, not a model.
//
// Frame: the origin on the road under the centre of mass, scene = (y, z, x)·10 (car axes: x forward, y left, z up). The
// car stands and faces +z, the circuit turns and moves under it (track-model.ts), and the ghosts and the marks lie on
// the circuit. Wheels in the order FL, FR, RL, RR.

import * as THREE from 'three';
import { Celsius, G, Metres, MetresPerS2, Radians, type PerMetre } from '../../shared/units.ts';
import { cgBehindFrontAxleM } from '../../vehicle/car.ts';
import type { Track } from '../../vehicle/track.ts';
import { outerDiameterM, parseTyreSize, rollingRadiusM, type TyreSize } from '../../vehicle/tyre-size.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { archFor, bodyShape, BodyShell, shellGeometry, shellGlass, type ShellCar, type WheelArch } from '../car/body-shell.ts';
import { ROAD_UNIT } from '../car/road-look.ts';
import { centreAt, TrackModel, type CentrePoint } from '../car/track-model.ts';
import { merge } from '../geometry.ts';
import { markDamaged, tag, type SceneModel, type ViewMode } from '../model-types.ts';
import type { PartInfo } from '../parts-info.ts';
import { ATTACK_PARTS } from './attack-parts.ts';
import { ghostWheel, tyreGeometry, wheelWithDisc } from './attack-wheel.ts';
import { treadColour } from './heat-colour.ts';
import { lapShell, type AttackCar } from './shell-car.ts';
import { SkidMarks, STEP_M, type Foot } from './skid-marks.ts';

export type { AttackCar } from './shell-car.ts';

/** The body leans and dips this much a g of acceleration, rad [illustration: about half of a road car's, so the tyres stay in the arches]. */
export const LEAN_PER_G = { roll: Radians(0.028), pitch: Radians(0.014) } as const;
/** Lanes of the ghosts, m left of the centre line the car drives on: beside it, so that a small gap still shows two cars. */
export const GHOST_LANES: readonly Metres[] = [Metres(2.5), Metres(-2.5), Metres(4.7)];
/** Room of an arch for a wheel's travel, and inward for the lock of a steered one, m. */
const ARCH = { travelM: 0.05, steerM: 0.16, fixedM: 0.02 } as const;
const PAINT = '#8b979d';
const RUBBER = new THREE.Color('#17181a');
/** How far the tyre's own colour goes from rubber to the scale's, and how much of the scale it gives off as light. */
const GLOW = { tint: 0.55, light: 0.5 } as const;
/** The body's and the ghosts' places in the drawing order, over the road and its marks. */
const BAND = { body: 10, ghosts: 30 } as const;
/** More road than this between two frames is a jump of the page, not a drive: no mark across it. */
const JUMP_STEPS = Math.round(30 / STEP_M);

export interface GhostState {
  /** Metres ahead of the car along the lap, negative behind it. */
  ahead: Metres;
  hidden: boolean;
}

export interface AttackFrame {
  /** Driven since the first start line: the laps wrap, the wheels turn by it. */
  distance: Metres;
  /** What the body leans by: forward and to the left. */
  ax: MetresPerS2;
  ay: MetresPerS2;
  /** The front wheels' angle, left positive. */
  steer: Radians;
  /** Of each tread. */
  temperature: Celsius[];
  /** Share of each patch that slides, 0…1: a mark on the road. */
  slide: number[];
  /** In the order of the ghosts the model was given; one without a state is not drawn. */
  ghosts: GhostState[];
}

export const newAttackFrame = (ghosts = 0): AttackFrame => ({
  distance: Metres(0),
  ax: MetresPerS2(0),
  ay: MetresPerS2(0),
  steer: Radians(0),
  temperature: [Celsius(20), Celsius(20), Celsius(20), Celsius(20)],
  slide: [0, 0, 0, 0],
  ghosts: Array.from({ length: ghosts }, () => ({ ahead: Metres(0), hidden: false })),
});

/** The front wheels' angle that takes a car round a bend of curvature `kappa` (left positive), slip left out. */
export const bendSteer = (wheelbase: Metres, kappa: PerMetre): Radians => Math.atan(wheelbase * kappa) as Radians;

export interface AttackModelOptions {
  car: AttackCar;
  /** The tyre on the car: its window colours the treads. */
  tyre: TyreId;
  track: Track;
  /** Sizes other than the record's. */
  sizes?: { front: string; rear: string };
  /** A colour for each ghost, at most three. */
  ghosts?: readonly string[];
}

/** A wheel of the car; its patch's place is from the centre of mass. */
interface Wheel extends Foot {
  steer: THREE.Group;
  spin: THREE.Group;
  tyre: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  radius: Metres;
}

export class AttackModel implements SceneModel<AttackFrame> {
  readonly group = new THREE.Group();
  readonly road: TrackModel;
  readonly parts: Record<string, PartInfo>;
  /** The record has no dimensions, so the body is a usual car's on this car's wheels. */
  readonly simplified: boolean;
  private readonly shell: BodyShell;
  /** Leans about the road under the centre of mass. */
  private readonly body = new THREE.Group();
  private readonly wheels: Wheel[] = [];
  private readonly marks: SkidMarks;
  private readonly shellCar: ShellCar;
  private readonly arches: WheelArch[];
  private readonly sizes: readonly [TyreSize, TyreSize];
  /** The centre of mass behind the front axle. */
  private readonly cgBehind: Metres;
  private readonly wheelMaterial = new THREE.MeshStandardMaterial({ color: '#a7adb2', metalness: 0.85, roughness: 0.38 });
  private ghosts: Array<{ mesh: THREE.Mesh; material: THREE.MeshStandardMaterial }> = [];
  private ghostGeometry: THREE.BufferGeometry | null = null;
  private tyreType: TyreId;
  /** The last whole step of the lap the marks were laid at; −1 before the first frame. */
  private step = -1;
  private readonly at: CentrePoint = { x: 0, y: 0, heading: 0 };
  private failures: Array<() => void> = [];

  constructor(options: AttackModelOptions) {
    const { car, track, sizes } = options;
    this.tyreType = options.tyre;
    const { wheelbaseM, trackFrontM, trackRearM } = car.body;
    this.cgBehind = Metres(cgBehindFrontAxleM(car));
    const front = parseTyreSize(sizes?.front ?? car.tyre.size);
    const rear = parseTyreSize(sizes?.rear ?? sizes?.front ?? car.tyre.sizeRear ?? car.tyre.size);
    this.sizes = [front, rear];

    // ---- Body ----
    const drawn = lapShell(car);
    this.shellCar = drawn.car;
    this.simplified = drawn.simplified;
    const arch = (x: number, trackM: number, size: TyreSize, room: number): WheelArch =>
      archFor(x, rollingRadiusM(size), outerDiameterM(size) / 2 + ARCH.travelM, trackM / 2 - size.widthMm / 2000 - room);
    this.arches = [arch(0, trackFrontM, front, ARCH.steerM), arch(-wheelbaseM, trackRearM, rear, ARCH.fixedM)];
    this.shell = new BodyShell(this.shellCar, this.arches, { paint: PAINT });
    this.shell.group.position.z = this.cgBehind * ROAD_UNIT;
    this.shell.setRenderBand(BAND.body);
    this.body.add(this.shell.group);
    this.parts = { ...this.shell.parts, ...ATTACK_PARTS };

    // ---- Wheels: an axle's pair shares its geometry, every tyre has its own colour ----
    for (const [size, trackM, x] of [
      [front, trackFrontM, 0],
      [rear, trackRearM, -wheelbaseM],
    ] as const) {
      const tyre = tyreGeometry(size);
      const disc = wheelWithDisc(size);
      for (const side of [1, -1] as const) this.wheels.push(this.wheel(size, tyre, disc, Metres(this.cgBehind + x), Metres((side * trackM) / 2)));
    }

    // ---- Road ----
    this.road = new TrackModel(track);
    this.road.group.userData.noFit = true;
    this.marks = new SkidMarks(this.road.look);
    this.road.group.add(this.marks.mesh);
    this.group.add(this.road.group, this.body, ...this.wheels.map((w) => w.steer));
    this.setGhosts(options.ghosts ?? []);
    this.setView('solid');
    this.update(newAttackFrame());
    // That was a pose for the framing, not a place on the lap: the page's first frame draws no mark from the start line.
    this.step = -1;
  }

  private wheel(size: TyreSize, tyre: THREE.BufferGeometry, disc: THREE.BufferGeometry, forward: Metres, left: Metres): Wheel {
    const material = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.85 });
    const steer = new THREE.Group();
    const spin = new THREE.Group();
    // The loaded tyre stands a little lower than its free radius; what sinks is under the road.
    const radius = Metres(rollingRadiusM(size));
    steer.position.set(left * ROAD_UNIT, radius * ROAD_UNIT, forward * ROAD_UNIT);
    const mesh = tag(new THREE.Mesh(tyre, material), 'tyr.tyre');
    const rim = tag(new THREE.Mesh(disc, this.wheelMaterial), 'tyr.wheel');
    // Built with +X outboard: the right wheel is the left one turned round.
    if (left < 0) mesh.rotation.y = rim.rotation.y = Math.PI;
    spin.add(mesh, rim);
    steer.add(spin);
    return { steer, spin, tyre: mesh, material, forward, left, radius, width: Metres(size.widthMm / 1000) };
  }

  /** The tyre on the car, for its window. */
  setTyre(id: TyreId): void {
    this.tyreType = id;
  }

  /** The ghosts by their colours, at most three. The ones already here stay: a shader nobody uses is built anew, and the page would stop for it. */
  setGhosts(colours: readonly string[]): void {
    const wanted = colours.slice(0, GHOST_LANES.length);
    for (const { mesh, material } of this.ghosts.splice(wanted.length)) {
      mesh.removeFromParent();
      material.dispose();
    }
    this.ghosts = wanted.map((colour, k) => {
      const here = this.ghosts[k];
      if (here) {
        here.material.color.set(colour);
        here.material.emissive.set(colour);
        return here;
      }
      const material = shellGlass(colour, 0.16, 0.75);
      material.emissive.set(colour);
      material.emissiveIntensity = 0.35;
      // Both faces in one draw: a glass body does not need its far side sorted.
      material.forceSinglePass = true;
      this.road.look.fadeToo(material);
      const mesh = new THREE.Mesh((this.ghostGeometry ??= this.ghostBody()), material);
      mesh.name = 'ghost';
      mesh.raycast = () => {};
      mesh.renderOrder = BAND.ghosts + k;
      mesh.visible = false;
      this.road.group.add(mesh);
      return { mesh, material };
    });
  }

  /** The whole car as one geometry, its origin where the car's is. */
  private ghostBody(): THREE.BufferGeometry {
    const body = shellGeometry(bodyShape(this.shellCar, this.arches)).translate(0, 0, this.cgBehind * ROAD_UNIT);
    const axles = this.sizes.map(ghostWheel);
    const wheels = this.wheels.map((w, k) => axles[k < 2 ? 0 : 1]!.clone().translate(w.left * ROAD_UNIT, w.radius * ROAD_UNIT, w.forward * ROAD_UNIT));
    const whole = merge([body, ...wheels].map((g) => (g.deleteAttribute('uv'), g)));
    for (const g of [body, ...axles, ...wheels]) g.dispose();
    return whole;
  }

  update(f: AttackFrame): void {
    this.road.setDistance(f.distance);
    this.lean(f);
    this.turnWheels(f);
    this.colourTreads(f);
    this.layMarks(f);
    for (let k = 0; k < this.ghosts.length; k++) this.placeGhost(k, f);
  }

  private lean(f: AttackFrame): void {
    this.body.rotation.set((-LEAN_PER_G.pitch * f.ax) / G, 0, (LEAN_PER_G.roll * f.ay) / G);
  }

  private turnWheels(f: AttackFrame): void {
    for (let k = 0; k < 4; k++) {
      const w = this.wheels[k]!;
      if (k < 2) w.steer.rotation.y = f.steer;
      w.spin.rotation.x = (f.distance / w.radius) % (2 * Math.PI);
    }
  }

  private colourTreads(f: AttackFrame): void {
    for (let k = 0; k < 4; k++) {
      const { color, emissive } = this.wheels[k]!.material;
      treadColour(this.tyreType, f.temperature[k]!, emissive);
      color.lerpColors(RUBBER, emissive, GLOW.tint);
      emissive.multiplyScalar(GLOW.light);
    }
  }

  /** The marks from the last frame's place to this one, at every whole step of the lap, however long the frame was. */
  private layMarks(f: AttackFrame): void {
    const step = Math.floor(f.distance / STEP_M);
    if (step === this.step) return;
    if (step < this.step) this.marks.clear();
    const drove = this.step >= 0 && step > this.step && step - this.step <= JUMP_STEPS;
    for (let n = drove ? this.step + 1 : step; n <= step; n++) {
      this.marks.lay(centreAt(this.road.track, n * STEP_M, this.at), this.wheels, f.slide, drove);
    }
    this.step = step;
  }

  /** A ghost stands on the circuit where its own lap has it, on its own lane. */
  private placeGhost(k: number, f: AttackFrame): void {
    const { mesh } = this.ghosts[k]!;
    const state = f.ghosts[k];
    const lane = GHOST_LANES[k]!;
    mesh.visible = state !== undefined && !state.hidden;
    if (!state || state.hidden) return;
    const { x, y, heading } = centreAt(this.road.track, f.distance + state.ahead, this.at);
    mesh.position.set((y + Math.cos(heading) * lane) * ROAD_UNIT, 0, (x - Math.sin(heading) * lane) * ROAD_UNIT);
    mesh.rotation.y = heading;
  }

  setView(view: ViewMode): void {
    this.shell.setView(view);
    this.road.setView(view);
    for (const w of this.wheels) w.tyre.castShadow = view === 'solid';
  }

  setExplode(amount: number): void {
    const e = Math.min(1, Math.max(0, amount));
    this.shell.setExplode(e);
    for (const w of this.wheels) w.steer.position.x = (w.left + Math.sign(w.left) * e * 0.4) * ROAD_UNIT;
  }

  setFailure(part: string | null): void {
    for (const undo of this.failures) undo();
    this.failures = [];
    this.shell.setFailure(part);
    if (part === 'tyr.wheel') this.failures.push(markDamaged(this.wheelMaterial));
  }

  dispose(): void {
    this.setGhosts([]);
    this.ghostGeometry?.dispose();
    this.shell.dispose();
    this.marks.dispose();
    this.road.dispose();
    for (const w of this.wheels) {
      w.material.dispose();
      for (const o of w.spin.children) (o as THREE.Mesh).geometry.dispose();
    }
    this.wheelMaterial.dispose();
  }
}
