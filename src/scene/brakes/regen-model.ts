// The car of the scene 'Regeneration' (stage B5f): the drivetrain section's Tesla with its motors (DrivelineModel) on the
// drive's road, the brakes of its record in the wheels, the battery in the floor and the energy on its way from the wheels
// into the battery or into the discs, a ball for every 10 kJ (energy-flow.ts). An arrow at every tyre is its braking
// force in two parts, the motor's and the pads'.
//
// The battery's box and where the balls run are [illustration]: Tesla publishes neither. How far its charge fills the box, the
// number of the balls, the lengths of the arrows and the discs' colours are the record's.
//
// The scene of the driveline models (train.ts): x to the car's right, y up, z backward, the origin on the road under the
// wheelbase's middle. The car stands where the camera frames it and the road runs back under it.

import * as THREE from 'three';
import { ACCEPT_COLD, ACCEPT_WARM } from '../../brakes/blend.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { motorPowerShare, newDrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { Kilowatts, NewtonMetres, Radians, RadPerS } from '../../shared/units.ts';
import { WHEELS } from '../../vehicle/wheel-bus.ts';
import { Arrows, arrowHeadGeometry, arrowShaftGeometry, inert, outOfFrame, overlayMaterial } from '../arrows.ts';
import { RoadModel } from '../car/road-model.ts';
import type { ElectricInputs } from '../driveline/electric-plan.ts';
import { DrivelineModel } from '../driveline/model.ts';
import { DRIVELINE_PARTS } from '../driveline/parts.ts';
import { M } from '../driveline/train.ts';
import { MM } from '../geometry.ts';
import { glassMaterial } from '../materials.ts';
import { tag, type SceneModel, type ViewMode } from '../model-types.ts';
import { BRAKING_SHARE, TRACTION_BATTERY } from '../palette.ts';
import type { PartDictionary } from '../parts-registry.ts';
import { calliperPaint, carBrakeShape } from './car-brake.ts';
import { progress, type Portion } from './energy-flow.ts';
import { scaleColour } from './heat-material.ts';
import { regenParts } from './regen-parts.ts';

/** 1 kN of braking at a tyre: six times the site's scale, for a gentle stop is what the scene is about; its legend says so. */
export const FORCE_M_PER_KN = 0.25;
const ARROW = 0.42;
/** The brake's middle, mm outward from the wheel's. */
const BRAKE_Z = -26;
/** The battery [illustration], m: across, high, its floor over the road, and clear of the wheels along the car. */
const PACK = { across: 1.36, high: 0.11, floor: 0.16, clear: 0.16 } as const;
/** The balls: their radius and how far apart they lie in the battery, m; the most of either kind drawn. */
const BALL = { radius: 0.042, apart: 0.125, most: 360 } as const;
/** From this share of its way a ball that ends in a disc melts away. */
const MELTS_FROM = 0.8;
/** Pulled apart further than this, the balls and the arrows have no car to stand on. */
const APART_HIDES = 0.01;
/** Over everything, the body's glass included. */
const ON_ALL = 120;
const ROAD_PARTS = new Set(['drv.road', 'drv.ice', 'drv.snow', 'drv.ramp']);

export interface RegenFrame {
  /** The way of the car, m, and the angle of each wheel, rad: FL, FR, RL, RR. */
  distanceM: number;
  angle: ArrayLike<number>;
  /** The braking force at each tyre that comes from its motor and from its pads, N. */
  motorN: ArrayLike<number>;
  padsN: ArrayLike<number>;
  /** The power each axle's motor takes from its wheels, W. */
  motorW: readonly [number, number];
  /** The face of each wheel's disc, °C. */
  surface: ArrayLike<number>;
  /** Charge, 0…1, and the battery's temperature, °C. */
  soc: number;
  batteryC: number;
  /** The energy on its way and there, at `t` s of the record. */
  portions: readonly Portion[];
  t: number;
}

/** A way of the balls: its corners and how long it is to each. */
interface Way {
  points: THREE.Vector3[];
  lengths: number[];
}

export class RegenModel implements SceneModel<RegenFrame> {
  readonly group = new THREE.Group();
  readonly parts: PartDictionary = { ...DRIVELINE_PARTS, ...regenParts() };
  private readonly car: DrivelineModel;
  private readonly frame = newDrivelineFrame();
  /** Each motor's electric power as a share of its most, negative as it gives back. */
  private readonly motors: [number, number] = [0, 0];
  private readonly maxKw: readonly [number, number];
  private readonly road = new RoadModel();
  private readonly pack = new THREE.Group();
  private readonly packGlass = glassMaterial(TRACTION_BATTERY.case, 0.1, 0.6);
  private readonly charge: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly discs: [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private readonly shown = [Number.NaN, Number.NaN];
  private readonly paints: THREE.Material[] = [];
  private readonly arrows: Arrows;
  private readonly arrowParts: [THREE.BufferGeometry, THREE.BufferGeometry, THREE.Material];
  private readonly balls: THREE.InstancedMesh;
  /** By wheel, into the battery and into the disc. */
  private readonly ways: Array<{ battery: Way; disc: Way }> = [];
  private readonly slots: THREE.Vector3[] = [];
  private readonly patches: THREE.Vector3[] = [];
  private readonly colors = { battery: new THREE.Color(BRAKING_SHARE.motor), disc: new THREE.Color(BRAKING_SHARE.friction) };
  private readonly caseColor = new THREE.Color(TRACTION_BATTERY.case);
  private readonly coldColor = new THREE.Color(TRACTION_BATTERY.cold);
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly still = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();
  private overlaysOn = true;
  private apart = 0;

  constructor(inputs: ElectricInputs, brakes: BrakeSpec, { phone = false }: { phone?: boolean } = {}) {
    this.car = new DrivelineModel(inputs, { quality: phone ? 'low' : 'high' });
    const { power } = inputs.driveline;
    if (!('motors' in power)) throw new Error(`${inputs.driveline.car}: no motors to brake it`);
    this.maxKw = [power.motors.front?.maxKw ?? 1, power.motors.rear?.maxKw ?? 1];
    this.frame.motors = this.motors;
    this.group.add(this.car.group);

    this.discs = [this.discMaterial(), this.discMaterial()];
    this.fitBrakes(brakes);

    // The road of the drive runs along +Z with the car's nose there; here the nose looks the other way.
    const roadFrame = new THREE.Group();
    roadFrame.rotation.y = Math.PI;
    roadFrame.add(this.road.group);
    roadFrame.userData.noFit = true;
    roadFrame.traverse((part) => (part.raycast = () => {}));
    this.group.add(roadFrame);

    const { plan } = this.car;
    const reach = (axle: typeof plan.front): number => axle.tyre.radiusMm / 1000 + PACK.clear;
    // Between the wheels, by the car's x: a little nearer to neither axle.
    const [front, back] = [plan.midX * M + reach(plan.front) * M, -plan.midX * M - reach(plan.rear) * M];
    const long = back - front;
    const [across, high] = [PACK.across * M, PACK.high * M];
    const box = new THREE.BoxGeometry(across, high, long).translate(0, PACK.floor * M + high / 2, (front + back) / 2);
    const lid = tag(new THREE.Mesh(box, this.packGlass), 'brk.battery');
    lid.renderOrder = 2;
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: TRACTION_BATTERY.case, transparent: true, opacity: 0.7 }));
    edges.raycast = () => {};
    edges.renderOrder = 3;
    // Its charge fills the box from the front to the back.
    this.charge = tag(new THREE.Mesh(new THREE.BoxGeometry(across * 0.95, high * 0.5, 1).translate(0, 0, 0.5), new THREE.MeshStandardMaterial({ color: TRACTION_BATTERY.charge, roughness: 0.5, metalness: 0.1 })), 'brk.battery');
    this.charge.position.set(0, PACK.floor * M + high * 0.3, front + long * 0.02);
    this.charge.userData.long = long * 0.96;
    this.pack.add(this.charge, lid, edges);
    this.group.add(this.pack);

    // Ball by ball in rows across the battery, from its middle out to both ends.
    const [columns, rows] = [Math.floor((PACK.across - 0.1) / BALL.apart), Math.floor((long / M - 0.08) / BALL.apart)];
    for (let k = 0; k < rows; k++) {
      const row = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * BALL.apart * M + (rows % 2 ? 0 : (BALL.apart / 2) * M);
      for (let c = 0; c < columns; c++) {
        const column = (c % 2 ? 1 : -1) * Math.ceil(c / 2) * BALL.apart * M + (columns % 2 ? 0 : (BALL.apart / 2) * M);
        this.slots.push(new THREE.Vector3(column, PACK.floor * M + high * 0.8, (front + back) / 2 + row));
      }
    }

    [plan.front, plan.rear].forEach((axle, a) => {
      const motor = this.car.anchors()[`motor-${axle.which}`]!;
      const end = new THREE.Vector3(0, PACK.floor * M + high * 0.8, a === 0 ? front : back);
      const disc = brakes[axle.which];
      const radius = disc.kind === 'disc' ? disc.effectiveRadiusM : disc.radiusM;
      axle.wheels.forEach((wheel, side) => {
        const hub = this.car.at(wheel);
        const patch = new THREE.Vector3(hub.x, 0.3, hub.z);
        const inner = this.car.at(axle.drive?.inner[side] ?? [wheel[0], 0, wheel[2]]);
        // Behind the axle at the front, ahead of it at the rear, where the calliper stands.
        const pads = new THREE.Vector3(hub.x + Math.sign(hub.x) * BRAKE_Z * MM, hub.y, hub.z + (a === 0 ? 1 : -1) * radius * M);
        this.patches.push(new THREE.Vector3(hub.x, 0.35, hub.z));
        this.ways.push({ battery: wayOf([patch, hub, inner, motor, end]), disc: wayOf([patch, hub, pads]) });
      });
    });

    const shaft = arrowShaftGeometry();
    const head = arrowHeadGeometry();
    const flat = overlayMaterial('#ffffff');
    this.arrowParts = [shaft, head, flat];
    const pairs = [...new Array<string>(WHEELS).fill(BRAKING_SHARE.motor), ...new Array<string>(WHEELS).fill(BRAKING_SHARE.friction)];
    this.arrows = new Arrows(shaft, head, flat, pairs, new Array<number>(2 * WHEELS).fill(ARROW), ON_ALL);
    this.balls = inert(new THREE.InstancedMesh(outOfFrame(new THREE.IcosahedronGeometry(BALL.radius * M, phone ? 1 : 2)), overlayMaterial('#ffffff'), BALL.most), ON_ALL + 1);
    this.balls.boundingBox = new THREE.Box3();
    this.balls.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
    this.balls.count = 0;
    this.balls.setColorAt(0, this.colors.battery);
    this.group.add(this.arrows.shafts, this.arrows.heads, this.balls);
  }

  private discMaterial(): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.55, emissiveIntensity: 0.5 });
  }

  /** The discs and the callipers of the record in place of the plain discs the driveline has, and one road for all wheels. */
  private fitBrakes(brakes: BrakeSpec): void {
    const plain: THREE.Object3D[] = [];
    this.car.group.traverse((o) => {
      if (o.userData.part === 'drv.brake-disc') plain.push(o);
      else if (ROAD_PARTS.has(o.userData.part as string)) o.layers.disableAll();
    });
    const { plan } = this.car;
    const shapes = [plan.front, plan.rear].map((axle) => carBrakeShape(brakes[axle.which], axle.tyre.rimMm));
    plain.forEach((old, k) => {
      const a = k < 2 ? 0 : 1;
      const brake = brakes[a === 0 ? 'front' : 'rear'];
      const spin = old.parent!;
      const disc = tag(new THREE.Mesh(shapes[a]!.turning, this.discs[a]), 'brk.disc');
      const paint = new THREE.MeshStandardMaterial({ color: brake.kind === 'disc' ? calliperPaint(brake) : '#3d4347', metalness: 0.25, roughness: 0.45 });
      const calliper = tag(new THREE.Mesh(shapes[a]!.standing, paint), 'brk.caliper');
      disc.position.z = calliper.position.z = BRAKE_Z * MM;
      const back = (a === 0 ? 1 : -1) * (k % 2 === 0 ? -1 : 1);
      calliper.rotation.z = (back * -Math.PI) / 2;
      disc.castShadow = calliper.castShadow = false;
      spin.add(disc);
      spin.parent!.add(calliper);
      spin.remove(old);
      (old as THREE.Mesh).geometry.dispose();
      this.paints.push(paint);
    });
  }

  update(f: RegenFrame): void {
    const { angles } = this.frame;
    this.road.setDistance(f.distanceM, 0);
    for (let w = 0; w < WHEELS; w++) angles.wheels[w] = f.angle[w]! as Radians;
    for (const a of [0, 1] as const) {
      const axle = angles.axles[a]!;
      axle.sides[0] = f.angle[2 * a]! as Radians;
      axle.sides[1] = f.angle[2 * a + 1]! as Radians;
      axle.diffCase = ((axle.sides[0] + axle.sides[1]) / 2) as Radians;
      this.motors[a] = motorPowerShare((-f.motorW[a]) as NewtonMetres, 1 as RadPerS, this.maxKw[a] as Kilowatts);
      this.heat(a, Math.max(f.surface[2 * a]!, f.surface[2 * a + 1]!));
    }
    this.car.update(this.frame);

    this.charge.scale.z = Math.max(1e-3, Math.min(1, f.soc)) * (this.charge.userData.long as number);
    const frost = 1 - Math.max(0, Math.min(1, (f.batteryC - ACCEPT_COLD) / (ACCEPT_WARM - ACCEPT_COLD)));
    this.packGlass.color.copy(this.caseColor).lerp(this.coldColor, frost);
    this.packGlass.emissive.copy(this.coldColor).multiplyScalar(0.35 * frost);

    if (this.arrows.shafts.visible) this.drawArrows(f);
    if (this.balls.visible) this.drawBalls(f);
  }

  /** The disc in the false colours of its temperature: nothing here is hot enough to glow. */
  private heat(axle: 0 | 1, celsius: number): void {
    const whole = Math.round(celsius);
    if (whole === this.shown[axle]) return;
    this.shown[axle] = whole;
    const material = this.discs[axle];
    material.color.set(scaleColour(whole));
    material.emissive.copy(material.color);
  }

  /** Backward from every patch, the pads' part from where the motor's ends. */
  private drawArrows(f: RegenFrame): void {
    const scale = (FORCE_M_PER_KN * M) / 1000;
    for (let w = 0; w < WHEELS; w++) {
      const { x, y, z } = this.patches[w]!;
      const motor = Math.max(0, f.motorN[w]!) * scale;
      this.arrows.set(w, x, y, z, 0, 0, motor);
      this.arrows.set(WHEELS + w, x, y, z + motor, 0, 0, Math.max(0, f.padsN[w]!) * scale);
    }
    this.arrows.commit();
  }

  private drawBalls(f: RegenFrame): void {
    let n = 0;
    let landed = 0;
    for (const p of f.portions) {
      if (p.at > f.t || n >= BALL.most) break;
      const s = progress(p, f.t);
      const way = this.ways[p.wheel]![p.to];
      let size = 1;
      if (p.to === 'battery') {
        // The way ends at the battery's edge; its place is kept from the moment it goes.
        const slot = this.slots[landed++ % this.slots.length]!;
        const enters = 0.75;
        if (s < enters) along(way, s / enters, this.at);
        else this.at.copy(way.points.at(-1)!).lerp(slot, (s - enters) / (1 - enters));
      } else {
        if (s >= 1) continue;
        along(way, s, this.at);
        size = s < MELTS_FROM ? 1 : (1 - s) / (1 - MELTS_FROM);
      }
      this.balls.setMatrixAt(n, this.matrix.compose(this.at, this.still, this.size.setScalar(size)));
      this.balls.setColorAt(n, this.colors[p.to]);
      n++;
    }
    this.balls.count = n;
    this.balls.instanceMatrix.needsUpdate = true;
    if (this.balls.instanceColor) this.balls.instanceColor.needsUpdate = true;
  }

  /** The balls lying in the battery and those still on their way, as drawn. */
  get ballCount(): number {
    return this.balls.count;
  }

  /** How many balls the battery has room for. */
  get slotCount(): number {
    return this.slots.length;
  }

  setOverlays(on: boolean): void {
    this.overlaysOn = on;
    const together = this.apart <= APART_HIDES;
    this.arrows.shafts.visible = this.arrows.heads.visible = on && together;
    this.balls.visible = together;
  }

  setView(mode: ViewMode): void {
    this.car.setView(mode);
    this.road.setView(mode);
  }

  setExplode(amount: number): void {
    this.apart = amount;
    this.car.setExplode(amount);
    this.pack.position.y = amount * 9;
    this.setOverlays(this.overlaysOn);
  }

  setFailure(): void {}

  dispose(): void {
    this.road.group.removeFromParent();
    this.road.dispose();
    this.arrows.dispose();
    for (const part of this.arrowParts) part.dispose();
    this.balls.geometry.dispose();
    (this.balls.material as THREE.Material).dispose();
    this.balls.dispose();
    this.pack.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose();
      (mesh.material as THREE.Material | undefined)?.dispose();
    });
    for (const m of [...this.discs, ...this.paints]) m.dispose();
    this.car.dispose();
  }
}

function wayOf(points: THREE.Vector3[]): Way {
  const lengths = [0];
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1]! + points[i]!.distanceTo(points[i - 1]!));
  return { points, lengths };
}

/** The point a share `s` of the way along. */
function along({ points, lengths }: Way, s: number, out: THREE.Vector3): THREE.Vector3 {
  const to = Math.max(0, Math.min(1, s)) * lengths.at(-1)!;
  let i = 1;
  while (i < points.length - 1 && lengths[i]! < to) i++;
  return out.copy(points[i - 1]!).lerp(points[i]!, (to - lengths[i - 1]!) / (lengths[i]! - lengths[i - 1]! || 1));
}
