// The computed fire of the first two steps of «How a car works»: the inside of the cylinder's page (CylinderGas) in the
// front cylinder of the engine that stands in the car, at its own size, in place of the engine model's simple gas. What it
// shows, and how hard the gas pushes, is read from a cycle worked out ahead (fire-cycles.ts). The metal stays the car's.
//
// A chunk of its own, which scene.ts fetches once the step's card and the car are on the screen; until its first cycle is
// there the engine model draws its gas as everywhere else.

import type * as THREE from 'three';
import type { CycleRecord } from '../../combustion/cycle.ts';
import type { Cylinder, Engine } from '../../engine/kinematics.ts';
import { crownHeight } from '../../scene/car/push-arrow.ts';
import { CylinderGas } from '../../scene/cylinder/cylinder-gas.ts';
import { momentAt, newMoment } from '../../scene/cylinder/moment.ts';
import { CYLINDER_PARTS } from '../../scene/cylinder/parts.ts';
import { UNITS } from '../../scene/cylinder/scale.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import type { LentCylinder, PistonEngineModel } from '../../scene/piston-engine.ts';
import { FireCycles } from './fire-cycles.ts';

/** Crank degrees in a cycle. */
const CYCLE = 720;

export class HowFire {
  readonly inside: CylinderGas;
  readonly cycles: FireCycles;
  private readonly model: PistonEngineModel;
  private readonly lent: LentCylinder;
  private readonly moment = newMoment();
  private record: CycleRecord | null = null;
  private shown = false;
  private compiled = false;

  /** `band`: where the engine draws in the car (CAR_BANDS). `calm`: the visitor asked for less motion. */
  constructor(engine: Engine, model: PistonEngineModel, cylinder: Cylinder, band: number, calm: boolean) {
    registerParts(CYLINDER_PARTS);
    this.model = model;
    this.cycles = new FireCycles(engine);
    this.lent = { n: cylinder.n, glow: 0 };
    // The engine's own light stands in for the lamp: one light more would make every material in the car anew.
    this.inside = new CylinderGas(this.cycles.cylinder, { calm, lamp: false });
    const { group, chamber } = this.inside;
    const anchors = model.systemsAnchors();
    const { frame, bank } = anchors.cylinders.find((c) => c.n === cylinder.n)!;
    // By the piston, which is what the volume is counted over: the engine model draws its deck a few millimetres higher.
    group.position.y = crownHeight(engine, cylinder, cylinder.fire) + chamber.gap * UNITS;
    // The gas has its intake on the left.
    if (anchors.banks[bank]!.exhaustSide < 0) group.rotation.y = Math.PI;
    group.traverse((o) => (o.renderOrder += band));
    // The liner here is a whole glass tube: only the crown shows the heat.
    this.inside.heat.showLiner(false);
    group.visible = false;
    frame.add(group);
  }

  /**
   * Has the shaders of all it draws made by `make` while it is still out of sight: made at once in the frame that first
   * shows it, they held the picture for a fifth of a second. Without them it shows all the same, only not as smoothly.
   */
  async compile(make: (part: THREE.Object3D) => Promise<unknown>): Promise<void> {
    try {
      await Promise.all([this.inside.group, ...this.model.valvesInGlass(this.lent.n)].map(make));
    } catch (error) {
      console.error(error);
    }
    this.compiled = true;
  }

  /** The first cycle and the shaders are here, and the fire can stand in for the simple gas. */
  get ready(): boolean {
    return this.compiled && this.cycles.most > 0;
  }

  /** On the two steps of the cylinder; elsewhere the engine draws all its cylinders itself. */
  show(on: boolean): void {
    const shown = on && this.ready;
    if (shown === this.shown) return;
    this.shown = shown;
    this.inside.group.visible = shown;
    this.model.lendCylinder(shown ? this.lent : null);
  }

  /**
   * The picture at a place of the cylinder's cycle (cyclePhase) with a drop of this size. Gives back the gas's push on the
   * piston as a share of the hardest one of a whole drop, 0 where it does not push; null while there is no fire to show.
   * Before the engine model's own update, which takes the light from here.
   */
  update(phase: number, drop: number): number | null {
    if (!this.shown) return null;
    const { inside, cycles, moment } = this;
    const record = cycles.pick(drop)!;
    if (record !== this.record) {
      this.record = record;
      inside.setCycle(record);
      inside.flame.strength = cycles.thickness(record);
    }
    momentAt(record, phase * CYCLE, moment);
    inside.update(moment, record.operating.spark);
    this.lent.glow = moment.flameRadius > 0 ? Math.min(1, moment.flameRadius / inside.chamber.radius) * inside.flame.share : 0;
    return Math.max(0, moment.force / cycles.most);
  }
}
