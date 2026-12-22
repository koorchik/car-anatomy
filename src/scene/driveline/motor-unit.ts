// A motor on its axle (stage V6c-electric): the stator with its windings, the rotor on its shaft, the first pair of the
// reduction, the case round all of it with the differential, and the inverter on top. The second pair and the
// differential are the axle's own (axle-unit.ts): the first pair's big gear hangs on the axle's pinion shaft, so the two
// pairs turn as one train and the rotor by the drawn teeth from the differential's case.
//
// A rotor with magnets shows them, two to a pole in a V, with a notch between the poles; an induction rotor shows its
// cage, the bars and the ring at each end that joins them. One whose kind the record does not state has only the notches.
// Sizes: electric-plan.ts. Number of poles and bars, the case and the inverter: illustration.
//
// The windings and the rotor glow with the electric power (MOTOR_POWER, palette.ts); the model sets it.
//
// Local frame: at the differential's middle, X forward, Y up, Z to the car's right, mm as in the plan.

import * as THREE from 'three';
import { meshPhase } from '../../drivetrain/gear-geometry.ts';
import { CASE_R } from '../gearbox/diff-gears.ts';
import { acquireGearGeometry } from '../gearbox/gear-mesh.ts';
import { lathe, ring } from '../gearbox/scene-base.ts';
import { extrude, hullShape, merge, MM, roundedRect, zCylinder } from '../geometry.ts';
import { END_TURN_MM, LAMINATIONS, type MotorPlan } from './electric-plan.ts';
import { wrap, type TrainKit } from './train.ts';

const TAU = Math.PI * 2;
/** Radius of the rotor's shaft, mm. */
const SHAFT_R = 17;
/** Clearance and wall of the case, mm. */
const WALL = 10;
/** Illustration: poles of a rotor with magnets, bars of a cage. */
const POLES = 6;
const BARS = 34;
/** How far the ends of the windings are set back from the stator's bore and rim, mm. */
const WINDING_IN = 5;
const WINDING_OUT = 16;
/** Loops of the windings at each end, as drawn. */
const LOOPS = 36;
/** The inverter's box along the car and its height, mm. */
const INVERTER = { long: 236, high: 78 };

/** What a motor glows with: set by the model from the frame's electric power. */
export interface MotorMaterials {
  winding: THREE.MeshStandardMaterial;
  rotor: THREE.MeshStandardMaterial;
}

/** A box round (radius, 0) turned to the angle `a` clockwise from up, its middle at z, mm. */
function bar(radius: number, a: number, wide: number, thick: number, long: number, z: number, lean = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(wide * MM, thick * MM, long * MM);
  if (lean) g.rotateZ(lean);
  g.translate(0, radius * MM, z * MM);
  return g.rotateZ(-a);
}

export class MotorUnit {
  readonly plan: MotorPlan;
  private readonly kit: TrainKit;
  private readonly frame = new THREE.Group();
  private readonly rotorSpin = new THREE.Group();
  /** Rotor over differential case, by the drawn teeth. */
  readonly ratio: number;

  /** `counter` turns with the pinion of the axle's final drive (AxleUnit.pinionShaft). */
  constructor(kit: TrainKit, on: THREE.Object3D, plan: MotorPlan, counter: THREE.Object3D, materials: MotorMaterials) {
    this.kit = kit;
    this.plan = plan;
    const { first, second } = plan;
    this.ratio = (first.teeth[1] / first.teeth[0]) * (second.teeth[1] / second.teeth[0]);
    this.frame.position.copy(kit.at(plan.centre));
    this.frame.rotation.y = Math.PI / 2;
    on.add(this.frame);
    this.rotorSpin.position.set(plan.rotor[0] * MM, plan.rotor[1] * MM, 0);
    this.frame.add(this.rotorSpin);
    this.buildFirstPair(counter);
    this.buildRotor(materials.rotor);
    this.buildStator(materials.winding);
    this.buildCase();
    this.buildInverter(materials.winding);
    this.turn(0);
  }

  private get segments(): number {
    return this.kit.quality === 'low' ? 36 : 64;
  }

  private buildFirstPair(counter: THREE.Object3D): void {
    const { kit, plan } = this;
    const { teeth: [z1, z2], module, helix, pressureAngle, faceMm, rightMm } = plan.first;
    const common = { module, pressureAngle, shift: 0, faceWidth: faceMm };
    // The two gears of the countershaft are cut to one hand, so that the thrusts of their teeth take from each other.
    const wheel = kit.mesh(kit.keep(acquireGearGeometry({ ...common, teeth: z2, helix: -helix, boreRadius: 0 }, kit.quality)), kit.gearSteel, 'motor-gears');
    wheel.position.z = (rightMm - plan.second.rightMm) * MM;
    counter.add(wheel);
    const pinion = kit.mesh(kit.keep(acquireGearGeometry({ ...common, teeth: z1, helix, boreRadius: 0 }, kit.quality)), kit.gearSteel, 'motor-gears');
    pinion.position.z = rightMm * MM;
    pinion.rotation.z = -meshPhase(0, z2, z1, Math.atan2(plan.rotor[0] - plan.counter[0], plan.rotor[1] - plan.counter[1]));
    this.rotorSpin.add(pinion);
  }

  private buildRotor(glowing: THREE.MeshStandardMaterial): void {
    const { kit, plan, segments } = this;
    const [z0, z1] = plan.stack;
    const [long, z] = [z1 - z0, (z0 + z1) / 2];
    const R = LAMINATIONS.rotorOuter;
    const part = plan.machine === 'induction' ? 'rotor-induction' : plan.machine === 'permanent-magnet' ? 'rotor-magnet' : 'rotor';
    this.rotorSpin.add(kit.mesh(ring(SHAFT_R, R, long, z, segments), glowing, part));
    const [from, to] = [z0 - END_TURN_MM - 6, plan.first.rightMm + plan.first.faceMm / 2 + 8];
    this.rotorSpin.add(kit.mesh(zCylinder(SHAFT_R * MM, (to - from) * MM, 24, 0, 0, ((from + to) / 2) * MM), kit.steel, part));
    const marks: THREE.BufferGeometry[] = [];
    if (plan.machine === 'induction') {
      for (let k = 0; k < BARS; k++) marks.push(bar(R - 2.6, (k * TAU) / BARS, 5, 6, long + 4, z));
      for (const end of [z0 - 6, z1 + 6]) marks.push(ring(R - 24, R - 1, 12, end, segments));
    } else {
      for (let k = 0; k < POLES; k++) {
        const a = (k * TAU) / POLES;
        marks.push(bar(R - 1.4, a + Math.PI / POLES, 5, 3.2, long + 1, z));
        if (!plan.machine) continue;
        // The V of a pole opens outward; its magnets lie in slots through the whole stack and show at its ends.
        for (const s of [-1, 1]) marks.push(bar(R - 21, a + s * 0.21, 27, 6, long + 3, z, s * 0.42));
      }
    }
    const material = plan.machine === 'induction' ? kit.metal('#c98a4b', 0.85, 0.35) : kit.metal('#2d3540', 0.35, 0.45);
    this.rotorSpin.add(kit.mesh(merge(marks), material, part));
  }

  private buildStator(winding: THREE.MeshStandardMaterial): void {
    const { kit, plan, segments } = this;
    const [z0, z1] = plan.stack;
    const { statorInner, statorOuter } = LAMINATIONS;
    const stator = new THREE.Group();
    stator.position.set(plan.rotor[0] * MM, plan.rotor[1] * MM, 0);
    this.frame.add(stator);
    kit.shell(stator, ring(statorInner, statorOuter, z1 - z0, (z0 + z1) / 2, segments), 'stator', 0);
    // The ends of the windings, a crown of loops at each end of the stack: whatever the view, the rotor shows through them.
    const [rIn, rOut] = [statorInner + WINDING_IN, statorOuter - WINDING_OUT];
    const middle = (rIn + rOut) / 2;
    const loops: THREE.BufferGeometry[] = [];
    for (const [face, out] of [[z0, -1], [z1, 1]] as const) {
      const at = (d: number): number => face + out * d;
      loops.push(ring(rIn, rOut, 7, at(3.5), segments), ring(middle - 9, middle + 9, 7, at(END_TURN_MM - 3.5), segments));
      for (let k = 0; k < LOOPS; k++) {
        const a = (k * TAU) / LOOPS;
        for (const r of [rIn + 5, rOut - 5]) loops.push(bar(r + Math.sign(middle - r) * 5, a, 7, 8, END_TURN_MM - 8, at(END_TURN_MM / 2)));
      }
    }
    const ends = kit.mesh(merge(loops), winding, 'winding');
    stator.add(ends);
    kit.still(ends);
    // The stator slides off its rotor to the side the gears are not on.
    kit.explode(stator, new THREE.Vector3(0, 0, -1), 190);
  }

  /** One case for the motor, the gears and the differential. */
  private buildCase(): void {
    const { kit, plan } = this;
    const [rx, ry] = plan.rotor;
    const [cx, cy] = plan.counter;
    const [z0] = plan.stack;
    const tip = (r: number, module: number): number => (r + module + WALL) * MM;
    const pitch = (p: { teeth: [number, number]; module: number; helix: number }, k: 0 | 1): number => (p.module * p.teeth[k]) / 2 / Math.cos((p.helix * Math.PI) / 180);
    const { first, second } = plan;
    const gears = hullShape([
      { x: 0, y: 0, r: tip(pitch(second, 1), second.module) },
      { x: cx * MM, y: cy * MM, r: tip(pitch(first, 1), first.module) },
      { x: rx * MM, y: ry * MM, r: tip(pitch(first, 0), first.module) },
    ]);
    const left = second.rightMm - second.faceMm / 2 - WALL / 2;
    const right = first.rightMm + first.faceMm / 2 + WALL;
    const box = extrude(gears, (right - left) * MM, { thickness: 3 * MM, segments: 1 }, 14);
    box.translate(0, 0, ((left + right) / 2) * MM);
    const R = LAMINATIONS.statorOuter + WALL;
    const end = z0 - END_TURN_MM - WALL;
    const motor = lathe([[0, end], [R - 34, end], [R, end + 18], [R, left], [0, left]], this.segments);
    motor.translate(rx * MM, ry * MM, 0);
    // Round the differential's far half, down to its left output.
    const hub = lathe([[0, -92], [46, -92], [CASE_R + WALL, -60], [CASE_R + WALL, left], [0, left]], 36);
    kit.shell(this.frame, merge([box, motor, hub]), 'motor-case', 400);
  }

  /** The inverter on the motor: its box with ribs, the three phases down to the windings and the battery's cable. */
  private buildInverter(winding: THREE.MeshStandardMaterial): void {
    const { kit, plan } = this;
    const [rx, ry] = plan.rotor;
    const [z0, z1] = plan.stack;
    const [left, right] = [z0 - END_TURN_MM - 4, plan.first.rightMm];
    const long = right - left;
    const z = (left + right) / 2;
    const y0 = ry + LAMINATIONS.statorOuter + WALL + 4;
    const box = extrude(roundedRect((rx - INVERTER.long / 2) * MM, y0 * MM, (rx + INVERTER.long / 2) * MM, (y0 + INVERTER.high) * MM, 12 * MM), long * MM, { thickness: 3 * MM, segments: 1 }, 6);
    box.translate(0, 0, z * MM);
    const ribs = Array.from({ length: 7 }, (_, k) => {
      const g = new THREE.BoxGeometry(6 * MM, 9 * MM, (long - 26) * MM);
      return g.translate((rx + (k - 3) * 30) * MM, (y0 + INVERTER.high + 5) * MM, z * MM);
    });
    const unit = new THREE.Group();
    this.frame.add(unit);
    unit.add(kit.mesh(merge([box, ...ribs]), kit.metal('#4a5560', 0.55, 0.5), 'inverter'));
    // High-voltage cables are orange on every car; this one goes toward the battery, which is not drawn.
    const inward = Math.sign(rx);
    const cable = [-1, 1].map((s) => {
      const g = new THREE.CapsuleGeometry(9 * MM, 90 * MM, 4, 12);
      return g.rotateZ(Math.PI / 2).translate((rx + inward * (INVERTER.long / 2 + 40)) * MM, (y0 + INVERTER.high / 2) * MM, (z + s * 16) * MM);
    });
    unit.add(kit.mesh(merge(cable), kit.metal('#e8641b', 0, 0.55), 'hv-cable'));
    const reach = (LAMINATIONS.statorOuter + LAMINATIONS.statorInner) / 2;
    const [bottom, top] = [ry + reach, y0 + 6];
    const phases = [-1, 0, 1].map((k) => bar(0, 0, 11, top - bottom, 4, z1 + END_TURN_MM / 2).translate((rx + k * 26) * MM, ((bottom + top) / 2) * MM, 0));
    unit.add(kit.mesh(merge(phases), winding, 'winding'));
    kit.still(unit);
    kit.explode(unit, new THREE.Vector3(0, 1, 0), 620);
  }

  /** Turns the rotor for the differential case's angle, rad, forward positive. */
  turn(diffCase: number): void {
    this.rotorSpin.rotation.z = -wrap(this.ratio * diffCase);
  }

  /** The rotor's angle as drawn, forward positive, rad. */
  rotorAngle(): number {
    return -this.rotorSpin.rotation.z;
  }
}
