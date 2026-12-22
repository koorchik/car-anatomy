// The driveline of any car the core drives today, in its body (stage V6a, the drivetrain section's scene): the engine as
// a plain block where the record puts it, the gearbox's case, the propshafts with their joints and centre bearing, the
// centre unit or the coupling with the transfer case, each driven axle with its final drive and the differential of its
// kind, the halfshafts with their constant-velocity joints, the wheels at the tyres' true size with the road under each,
// and the body round it all. Where every part stands is in plan.ts; what turns it is a DrivelineFrame, which a rig, a
// recorded run or the drive mode fills. A car with motors on its axles (stage V6c-electric, electric-plan.ts) has a motor
// with its reduction and inverter at each driven axle and nothing between them.
//
// Views (model-types.ts): «solid» is the painted car, «xray» its glass body with the driveline solid inside, the
// cases in glass, and «mechanism» only what turns. Pulled apart, the units part along the car and the cases go up. The
// halfshafts and the propshafts glow with the torque they carry, a motor with its electric power: in one colour while it
// draws and in another while it gives back.
//
// Part keys start with `drv.` (parts.ts, registered by the page) and the body's with `car.`.

import * as THREE from 'three';
import type { DrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { CentreMode } from '../../drivetrain/awd-rig.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { MOTOR_POWER } from '../palette.ts';
import { gearboxToCar } from '../../vehicle/gearbox-place.ts';
import { AxleUnit } from './axle-unit.ts';
import { drivelineBody, type DrivelineBody } from './car-body.ts';
import { isElectric, planElectric, type ElectricInputs } from './electric-plan.ts';
import { MotorUnit, type MotorMaterials } from './motor-unit.ts';
import { planDriveline, type CarPlan, type DrivelineInputs } from './plan.ts';
import { PowerUnit } from './power-unit.ts';
import { ShaftUnit } from './shaft-unit.ts';
import { DrivelineTrain } from './train.ts';

export interface DrivelineModelOptions {
  quality?: MeshQuality;
  /** Without the body: a scene that has its own, or none. */
  body?: boolean;
}

/** How far apart the units go when the car is pulled apart, mm, and how high the gearbox's case is lifted. */
const SPREAD = 460;
/** A motor's glow: drawing, and giving back; stronger than a shaft's, which is seen from its whole length. */
const DRIVE_GLOW = new THREE.Color(MOTOR_POWER.drive).multiplyScalar(2.5);
const REGEN_GLOW = new THREE.Color(MOTOR_POWER.regen).multiplyScalar(2.5);
/** The body draws after everything inside it. */
const BODY_ORDER = 60;

type UnitName = 'front' | 'power' | 'centre' | 'prop-front' | 'prop-rear' | 'rear';

export class DrivelineModel extends DrivelineTrain implements SceneModel<DrivelineFrame> {
  readonly plan: CarPlan;
  /** Denser than on the bare driveline: these cases stand inside a glass body. */
  protected override readonly caseGlass: readonly [number, number] = [0.09, 0.62];
  private readonly axles: [AxleUnit | null, AxleUnit | null] = [null, null];
  private readonly shafts: Partial<Record<'front' | 'rear', ShaftUnit>> = {};
  /** Null in a car with motors. */
  private readonly power: PowerUnit | null = null;
  private readonly motors: [MotorUnit | null, MotorUnit | null] = [null, null];
  private readonly motorMaterials: [MotorMaterials | null, MotorMaterials | null] = [null, null];
  private readonly body: DrivelineBody | null;
  private readonly units = new Map<UnitName, { group: THREE.Group; x: number }>();
  private readonly lockable: boolean;
  private readonly coupled: boolean;

  constructor(inputs: DrivelineInputs | ElectricInputs, options: DrivelineModelOptions = {}) {
    const plan = isElectric(inputs) ? planElectric(inputs) : planDriveline(inputs);
    super(plan.midX, 'drv.', options.quality ?? 'high');
    this.plan = plan;
    this.lockable = plan.centre?.lock ?? false;
    this.coupled = plan.centre?.kind === 'coupling';
    const kit = this.kit();
    // The engine and the gearbox, by the crankshaft's front end of the record or of the plan.
    if ('placed' in plan && 'engine' in inputs) {
      const back = gearboxToCar(plan.placed, inputs.engine, 0)([0, 0, 0]);
      this.power = new PowerUnit(kit, this.place('power', back[0]), plan, inputs.engine, inputs.gearbox);
      this.points.engine = this.at(plan.placed.packaging!.crankFront);
    }
    if (plan.centre) {
      this.parent = this.place('centre', plan.centre.at[0]);
      this.buildCentre({ ...plan.centre, stub: !this.coupled });
      if (this.coupled) this.buildTransferGears(plan);
    }
    for (const { axle, chain, radiusMm } of plan.shafts) {
      const name = `prop-${axle}` as const;
      const on = this.place(name, (chain.start[0] + chain.end[0]) / 2);
      this.shafts[axle] = new ShaftUnit(kit, on, chain, radiusMm, name, this.propMaterials[axle], this.lockMaterial);
    }
    const alloy = this.alloy();
    const marker = this.marker();
    const both = [plan.front, plan.rear] as const;
    both.forEach((axle, a) => {
      const on = this.place(axle.which, axle.wheels[0][0]);
      if (axle.drive) this.axles[a] = new AxleUnit(kit, on, axle, [this.halfMaterials[2 * a]!, this.halfMaterials[2 * a + 1]!]);
      const motor = 'motors' in plan ? plan.motors[a] : null;
      if (motor) {
        const materials = { winding: this.metal('#b87333', 0.8, 0.4), rotor: this.metal('#8b939b', 0.8, 0.42) };
        this.motorMaterials[a] = materials;
        this.motors[a] = new MotorUnit(kit, on, motor, this.axles[a]!.pinionShaft, materials);
        this.points[`motor-${axle.which}`] = this.at([motor.centre[0] + motor.rotor[0] / 1000, 0, motor.centre[2] + motor.rotor[1] / 1000]);
      }
      axle.wheels.forEach((at, s) => {
        this.buildWheel(2 * a + s, { at, ...axle.tyre, rimWidthMm: Math.max(140, axle.tyre.widthMm * 0.86), disc: true }, alloy, marker, on);
      });
    });
    this.buildRoads(both.flatMap((axle) => axle.wheels.map(([x, y]): [number, number, number] => [x, y, 0])), true, (k) => this.units.get(k < 2 ? 'front' : 'rear')!.group);
    this.body = options.body === false ? null : drivelineBody(plan);
    if (this.body) {
      this.group.add(this.body.group);
      this.body.setRenderBand(BODY_ORDER);
    }
    this.spreadUnits();
    this.namePoints();
    this.setView('xray');
  }

  /** The record has no dimensions: the body drawn is a stand-in for the page to caption. */
  get simplifiedBody(): boolean {
    return this.body?.simplified ?? false;
  }

  /** What the plan had to estimate, for the page's note. */
  get estimated(): readonly string[] {
    return this.plan.estimated;
  }

  /** The group of a unit, made on its first call with its place along the car, m. */
  private place(name: UnitName, x: number): THREE.Group {
    const group = new THREE.Group();
    this.mounted.add(group);
    this.units.set(name, { group, x });
    return group;
  }

  /**
   * How a transverse box turns the propshaft (a power transfer unit): a wheel in mesh with the final drive's ring gear,
   * a shaft across the car and a bevel pair onto the propshaft. Plain bodies without teeth, so they need no angle; the
   * unit's own gears are not published.
   */
  private buildTransferGears({ front, centre }: CarPlan): void {
    const final = front.drive?.final;
    if (final?.kind !== 'helical') return;
    const ring = (final.module * final.teeth[1]) / 2 / Math.cos((final.helix * Math.PI) / 180);
    const [x, y, z] = [centre!.at[0] + 0.06, centre!.at[1], centre!.at[2]];
    const wheelY = front.drive!.centre[1] + final.ringY;
    const reach = Math.hypot(front.drive!.centre[0] - x, front.drive!.centre[2] - z) * 1000 - ring;
    const across = this.along([x, y, z], [x, y + 1, z]).group;
    const at = (wheelY - y) * 1000;
    const [lo, hi] = [Math.min(at, -40) - 16, Math.max(at, 40) + 16];
    const cone = lathe([[0, 14], [44, 14], [62, 24], [62, 32], [0, 32]], 40);
    across.add(this.mesh(merge([zCylinder(15 * MM, (hi - lo) * MM, 20, 0, 0, ((lo + hi) / 2) * MM), zCylinder(reach * MM, final.faceMm * MM, 56, 0, 0, at * MM), cone]), this.gearSteel, 'ptu'));
    this.shell(across, lathe([[0, at - 24], [reach * 0.6, at - 24], [reach + 10, at - 18], [reach + 10, at + 18], [reach * 0.6, at + 24], [0, at + 24]], 44), 'ptu', 160);
    const along = this.along([x, y, z], centre!.at).group;
    along.add(this.mesh(merge([lathe([[0, 18], [15, 18], [36, 62], [36, 72], [0, 72]], 32), zCylinder(15 * MM, 40 * MM, 20, 0, 0, 60 * MM)]), this.gearSteel, 'ptu'));
  }

  /** Pulled apart, the units keep their order along the car and go apart from its middle. */
  private spreadUnits(): void {
    const order = [...this.units.values()].sort((a, b) => b.x - a.x);
    order.forEach(({ group }, k) => this.explode(group, new THREE.Vector3(0, 0, k - (order.length - 1) / 2), SPREAD));
  }

  private namePoints(): void {
    const { front, rear, centre } = this.plan;
    front.wheels.forEach((p, s) => (this.points[`wheel-${s === 0 ? 'fl' : 'fr'}`] = this.at(p)));
    rear.wheels.forEach((p, s) => (this.points[`wheel-${s === 0 ? 'rl' : 'rr'}`] = this.at(p)));
    if (front.drive) this.points['diff-front'] = this.at(front.drive.centre);
    if (rear.drive) this.points['diff-rear'] = this.at(rear.drive.centre);
    if (centre) this.points.centre = this.at(centre.at);
  }

  override setView(view: ViewMode): void {
    super.setView(view);
    this.body?.setView(view);
  }

  override setExplode(amount: number): void {
    super.setExplode(amount);
    this.body?.setExplode(amount);
  }

  override setHighlight(on: boolean): void {
    super.setHighlight(on);
    this.body?.setHighlight(on);
  }

  override setGhost(alpha: number): void {
    super.setGhost(alpha);
    this.body?.setGhost(alpha);
  }

  override setRenderBand(base: number): void {
    super.setRenderBand(base);
    this.body?.setRenderBand(base + BODY_ORDER);
  }

  override dispose(): void {
    this.body?.dispose();
    super.dispose();
  }

  protected override ownMode(): CentreMode {
    return this.coupled ? 'coupling' : 'open';
  }

  /** Whether the car's own centre unit has a lock for its driver. */
  get hasLock(): boolean {
    return this.lockable;
  }

  protected turnShafts(frame: DrivelineFrame): void {
    const { axles } = frame.angles;
    this.axles.forEach((axle, a) => {
      if (axle) axle.turn(axles[a]!, frame.devices?.[a] ?? undefined);
      this.motors[a]?.turn(axles[a]!.diffCase);
      const materials = this.motorMaterials[a];
      if (!materials) return;
      const share = frame.motors?.[a as 0 | 1] ?? 0;
      const color = share < 0 ? REGEN_GLOW : DRIVE_GLOW;
      this.setGlow(materials.winding, Math.min(1, Math.abs(share)), color);
      this.setGlow(materials.rotor, 0.4 * Math.min(1, Math.abs(share)), color);
    });
    if (frame.angles.engine !== undefined) this.power?.turn(frame.angles.engine);
    for (const which of ['front', 'rear'] as const) {
      const shaft = this.shafts[which];
      if (!shaft) continue;
      const a = which === 'front' ? 0 : 1;
      const unit = this.axles[a]!;
      // The shaft turns with the pinion it drives, by the drawn teeth; ahead of a coupling it has a speed of its own.
      const angle = this.coupled ? axles[a]!.prop : unit.ratio * axles[a]!.diffCase;
      shaft.turn(unit.spinSign * angle);
    }
  }

  protected override lifted(wheel: number, height: number): void {
    const a = wheel < 2 ? 0 : 1;
    const axle = this.axles[a];
    if (!axle) return;
    const rise = axle.lift((wheel % 2) as 0 | 1, height);
    this.leanWheels(a, axle.roll);
    this.shafts[a === 0 ? 'front' : 'rear']?.lift(rise);
  }

  // ---- What the tests read ----

  /** Each driven axle's case angle as drawn, forward positive, rad; null on an axle that is not driven. */
  caseAngles(): Array<number | null> {
    return this.axles.map((a) => a?.caseAngle() ?? null);
  }

  /** The motor on an axle, by the axle it turns. */
  motorOn(axle: 'front' | 'rear'): MotorUnit | null {
    return this.motors[axle === 'front' ? 0 : 1];
  }

  /** The device each driven axle shows. */
  axleDevices(): Array<string | null> {
    return this.axles.map((a) => a?.shownDevice ?? null);
  }

  /** A propshaft of the model, by the axle it drives. */
  shaftTo(axle: 'front' | 'rear'): ShaftUnit | null {
    return this.shafts[axle] ?? null;
  }
}
