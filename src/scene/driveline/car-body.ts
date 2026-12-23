// The body round a driveline (stage V6a): the car's own shell from its record's dimensions (src/scene/car/body-shell.ts),
// or, for a car whose record has none yet, a plain body from what every record has: the wheelbase, the tracks and the
// tyres. Its height follows the tyres' size, about 4.75 rolling radii as on the cars whose height the site has, and its
// overhangs are a usual car's, so it is a stand-in, and `simplified` says so to the page.
//
// Scene of the model (train.ts): x to the right, y up, z backward, the origin on the road under the wheelbase's middle.

import * as THREE from 'three';
import { archFor, BodyShell, shellGlass, type ShellCar, type WheelArch } from '../car/body-shell.ts';
import { extrude } from '../geometry.ts';
import { tag, type ViewMode } from '../model-types.ts';
import { HIGHLIGHT } from '../palette.ts';
import type { AxlePlan, CarPlan } from './plan.ts';
import { M } from './train.ts';

/** The paint of a body seen from outside. */
export const BODY_PAINT = '#7f9cab';
/** Room round a wheel for its travel, and inward for the lock of a steered one, m. */
const TRAVEL_M = 0.05;
const STEER_ROOM_M = 0.16;
/** The stand-in body: height in rolling radii, overhangs and the glass-house, m. */
const HEIGHT_IN_RADII = 4.75;
const NOSE_M = 0.82;
const TAIL_M = 0.85;

/** The shell's parts whose cards speak of an engine, and the ones that stand for them in a car with motors. */
const NO_ENGINE: Record<string, string> = { 'car.bonnet': 'drv.frunk', 'car.bulkhead': 'drv.bulkhead' };

export interface DrivelineBody {
  readonly group: THREE.Group;
  /** The record has no dimensions, so this is not the car's own shape. */
  readonly simplified: boolean;
  /** Height of the roof, m. */
  readonly heightM: number;
  setView(view: ViewMode): void;
  setExplode(amount: number): void;
  setHighlight(on: boolean): void;
  setGhost(alpha: number): void;
  setRenderBand(base: number): void;
  dispose(): void;
}

const arch = (car: ShellCar, axle: AxlePlan): WheelArch => {
  const [x, , z] = axle.wheels[0];
  const inner = axle.wheels[0][1] - axle.tyre.widthMm / 2000 - (axle.which === 'front' ? STEER_ROOM_M : 0.02);
  return archFor(x, z, axle.tyre.radiusMm / 1000 + TRAVEL_M, Math.min(inner, car.body.trackFrontM / 2), null);
};

/** The car's own shell, painted in the view from outside. */
function shellBody(plan: CarPlan, paint: string): DrivelineBody {
  const car = plan.shell;
  const shell = new BodyShell(car, [arch(car, plan.front), arch(car, plan.rear)], { paint });
  // The shell's own scene looks forward along +Z with its origin under the front axle.
  shell.group.rotation.y = Math.PI;
  const group = new THREE.Group();
  group.position.z = plan.midX * M;
  group.add(shell.group);
  shell.group.traverse((o) => {
    o.userData.pickLast = true;
    // No engine under the bonnet: the lid and the wall behind it have cards that say what is there.
    if ('motors' in plan && NO_ENGINE[o.userData.part as string]) o.userData.part = NO_ENGINE[o.userData.part as string];
  });
  return {
    group,
    simplified: false,
    heightM: car.dimensions!.heightM,
    setView: (view) => shell.setView(view),
    setExplode: (amount) => shell.setExplode(amount),
    setHighlight: (on) => shell.setHighlight(on),
    setGhost: (alpha) => shell.setGhost(alpha),
    setRenderBand: (base) => shell.setRenderBand(base),
    dispose: () => shell.dispose(),
  };
}

/** The outline of the stand-in body from the side, scene units, with a round arch over each wheel. */
function sideShape(plan: CarPlan, height: number, floor: number): THREE.Shape {
  const L = -2 * plan.midX;
  // From the car's front-axle frame, with forward to the right of the drawing.
  const p = (x: number, z: number): [number, number] => [(x - plan.midX) * M, z * M];
  const belt = height * 0.6;
  const s = new THREE.Shape();
  s.moveTo(...p(NOSE_M - 0.08, floor + 0.06));
  s.lineTo(...p(NOSE_M, floor + 0.18));
  s.lineTo(...p(NOSE_M - 0.05, belt * 0.86));
  s.lineTo(...p(-0.42, belt * 1.03));
  s.lineTo(...p(-0.42 - 0.62, height * 0.985));
  s.lineTo(...p(-1.5, height));
  s.lineTo(...p(-L + 0.1, height * 0.985));
  s.lineTo(...p(-L - TAIL_M + 0.2, belt));
  s.lineTo(...p(-L - TAIL_M, belt * 0.92));
  s.lineTo(...p(-L - TAIL_M + 0.05, floor + 0.12));
  for (const axle of [plan.rear, plan.front]) {
    const [x, , z] = axle.wheels[0];
    const r = axle.tyre.radiusMm / 1000 + 0.07;
    const half = Math.sqrt(Math.max(0, r * r - (z - floor) ** 2));
    s.lineTo(...p(x - half, floor));
    const a = Math.atan2(floor - z, half);
    s.absarc((x - plan.midX) * M, z * M, r * M, Math.PI - a, a, true);
  }
  s.closePath();
  return s;
}

/** A plain body from the wheelbase, the tracks and the tyres. */
class StandInBody implements DrivelineBody {
  readonly group = new THREE.Group();
  readonly simplified = true;
  readonly heightM: number;
  private readonly paint: THREE.MeshStandardMaterial;
  private readonly glass: THREE.MeshStandardMaterial;
  private readonly lines = new THREE.LineBasicMaterial({ color: '#d4ebf2', transparent: true, opacity: 0.45, depthWrite: false });
  private readonly shell: THREE.Mesh;
  private readonly edges: THREE.LineSegments;

  constructor(plan: CarPlan, paint: string) {
    this.paint = new THREE.MeshStandardMaterial({ color: paint, metalness: 0.35, roughness: 0.5 });
    const r = Math.max(plan.front.tyre.radiusMm, plan.rear.tyre.radiusMm) / 1000;
    this.heightM = r * HEIGHT_IN_RADII;
    const wide = Math.max(...[plan.front, plan.rear].map((a) => 2 * a.wheels[0][1] + a.tyre.widthMm / 1000)) + 0.04;
    const geometry = extrude(sideShape(plan, this.heightM, r * 0.62), wide * M, { thickness: 0.05 * M, segments: 3 }, 20);
    // Drawn along +X forward and extruded across: forward to −Z, the width along X.
    geometry.rotateY(Math.PI / 2);
    this.glass = shellGlass('#bcd9e4', 0.02, 0.3);
    this.shell = tag(new THREE.Mesh(geometry, this.paint), 'drv.body');
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 28), this.lines);
    this.edges.raycast = () => {};
    this.edges.renderOrder = 2;
    this.group.add(this.shell, this.edges);
    this.shell.userData.pickLast = true;
  }

  setView(view: ViewMode): void {
    this.group.visible = view !== 'mechanism';
    this.shell.material = view === 'solid' ? this.paint : this.glass;
    this.shell.castShadow = view === 'solid';
    this.edges.visible = view !== 'solid';
  }

  setExplode(amount: number): void {
    this.group.position.y = Math.min(1, Math.max(0, amount)) * 7;
  }

  setHighlight(on: boolean): void {
    for (const m of [this.paint, this.glass]) {
      m.emissive.set(on ? HIGHLIGHT.suspension : '#000000');
      m.emissiveIntensity = 0.28;
    }
  }

  setGhost(alpha: number): void {
    const a = Math.min(1, Math.max(0, alpha));
    // An opaque material's shader ignores its opacity, so it is built anew when it turns into a ghost and back.
    if (this.paint.transparent !== a < 1) this.paint.needsUpdate = true;
    this.paint.transparent = a < 1;
    this.paint.depthWrite = a >= 1;
    this.paint.opacity = a;
    this.glass.opacity = a;
    this.lines.opacity = 0.45 * a;
  }

  setRenderBand(base: number): void {
    this.shell.renderOrder = base;
    this.edges.renderOrder = base + 2;
  }

  dispose(): void {
    this.shell.geometry.dispose();
    this.edges.geometry.dispose();
    for (const m of [this.paint, this.glass, this.lines]) m.dispose();
  }
}

/** The body of the car whose driveline this is: its own from its dimensions, a stand-in without them. */
export const drivelineBody = (plan: CarPlan, paint = BODY_PAINT): DrivelineBody => (plan.shell.dimensions ? shellBody(plan, paint) : new StandInBody(plan, paint));

const turned = new THREE.Vector3();

/**
 * Turns a body's holder about a point of the scene, the nose down by `pitch` and the left side up by `roll`, rad, and
 * lifts it by `heaveM`. Forward is −Z.
 */
export function leanBody(holder: THREE.Object3D, about: THREE.Vector3, heaveM: number, pitch: number, roll = 0): void {
  holder.rotation.set(-pitch, 0, -roll);
  holder.position.copy(about).sub(turned.copy(about).applyEuler(holder.rotation));
  holder.position.y += heaveM * M;
}
