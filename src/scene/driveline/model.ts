// The driveline of any car the core drives today, in its body (stage V6a, the drivetrain section's scene): the engine as
// a plain block where the record puts it, the gearbox's case, the propshafts with their joints and centre bearing, the
// centre unit or the coupling with the transfer case, each driven axle with its final drive and the differential of its
// kind, the halfshafts with their constant-velocity joints, the wheels at the tyres' true size with the road under each,
// and the body round it all. Where every part stands is in plan.ts; what turns it is a DrivelineFrame, which a rig, a
// recorded run or the drive mode fills.
//
// Views (model-types.ts): «solid» is the painted car, «xray» its glass body with the driveline solid inside, the
// cases in glass, and «mechanism» only what turns. Pulled apart, the units part along the car and the cases go up. The
// halfshafts and the propshafts glow with the torque they carry.
//
// Part keys start with `drv.` (parts.ts, registered by the page) and the body's with `car.`.

import * as THREE from 'three';
import type { DrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { CentreMode } from '../../drivetrain/awd-rig.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { gearboxToCar } from '../../vehicle/gearbox-place.ts';
import { AxleUnit } from './axle-unit.ts';
import { drivelineBody, type DrivelineBody } from './car-body.ts';
import { planDriveline, type CentrePlan, type DrivelineInputs, type DrivelinePlan } from './plan.ts';
import { PowerUnit } from './power-unit.ts';
import { ShaftUnit } from './shaft-unit.ts';
import { CENTRE_AHEAD_MM, DrivelineTrain, TRANSFER_AHEAD_MM } from './train.ts';

export interface DrivelineModelOptions {
  quality?: MeshQuality;
  /** Without the body: a scene that has its own, or none. */
  body?: boolean;
}

/** How far apart the units go when the car is pulled apart, mm, and how high the gearbox's case is lifted. */
const SPREAD = 460;
/** The body draws after everything inside it. */
const BODY_ORDER = 60;

type UnitName = 'front' | 'power' | 'centre' | 'prop-front' | 'prop-rear' | 'rear';

export class DrivelineModel extends DrivelineTrain implements SceneModel<DrivelineFrame> {
  readonly plan: DrivelinePlan;
  /** Denser than on the bare driveline: these cases stand inside a glass body. */
  protected override readonly caseGlass: readonly [number, number] = [0.09, 0.62];
  private readonly axles: [AxleUnit | null, AxleUnit | null] = [null, null];
  private readonly shafts: Partial<Record<'front' | 'rear', ShaftUnit>> = {};
  private readonly power: PowerUnit;
  private readonly body: DrivelineBody | null;
  private readonly units = new Map<UnitName, { group: THREE.Group; x: number }>();
  private readonly lockable: boolean;
  private readonly coupled: boolean;
  /** One per wheel with a clutch of its own (FL, FR, RL, RR): its steel plates glow with the clamp. */
  private readonly sideClutches: Array<THREE.MeshStandardMaterial | null> = [null, null, null, null];

  constructor(inputs: DrivelineInputs, options: DrivelineModelOptions = {}) {
    const plan = planDriveline(inputs);
    super(plan.midX, 'drv.', options.quality ?? 'high');
    this.plan = plan;
    this.lockable = plan.centre?.lock ?? false;
    this.coupled = plan.centre?.kind === 'coupling';
    const kit = this.kit();
    // The engine and the gearbox, by the crankshaft's front end of the record or of the plan.
    const back = gearboxToCar(plan.placed, inputs.engine, 0)([0, 0, 0]);
    this.power = new PowerUnit(kit, this.place('power', back[0]), plan, inputs.engine, inputs.gearbox);
    if (plan.centre) {
      this.parent = this.place('centre', plan.centre.at[0]);
      if (plan.centre.kind === 'through') this.buildThrough(plan.centre);
      else this.buildCentre({ ...plan.centre, kind: plan.centre.kind, stub: !this.coupled });
      if (plan.centre.bevelBox) this.buildTransferGears(plan);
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
      if (axle.drive?.vectoring) for (const k of [2 * a, 2 * a + 1]) this.sideClutches[k] = this.metal('#b08d57', 0.8, 0.4);
      const [left, right] = [this.sideClutches[2 * a], this.sideClutches[2 * a + 1]];
      if (axle.drive) this.axles[a] = new AxleUnit(kit, on, axle, [this.halfMaterials[2 * a]!, this.halfMaterials[2 * a + 1]!], left && right ? [left, right] : undefined);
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
  private buildTransferGears({ front, centre }: DrivelinePlan): void {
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

  /**
   * One shaft to both axles, with nothing between them that slips: out of a transverse box through a bevel box, out of a
   * longitudinal one straight back through the housing the centre gears of another car would stand in, or through the
   * transfer case with its two ranges. The shaft is a plain round bar, so it needs no angle.
   */
  private buildThrough({ at, bevelBox, transfer }: CentrePlan): void {
    const { group } = this.along(at, [at[0] - 1, at[1], at[2]]);
    if (bevelBox) {
      this.shell(group, lathe([[0, -120], [70, -120], [80, -80], [70, 0], [0, 0]], 28), 'ptu', 160);
      return;
    }
    if (transfer) this.buildTransferCase(group);
    else this.shell(group, lathe([[0, -130], [96, -130], [88, 30], [60, 160], [0, 160]], 36), 'through-shaft', 260);
    // From inside the gearbox's case to the propshaft's first joint.
    const [from, to] = [-(transfer ? TRANSFER_AHEAD_MM : CENTRE_AHEAD_MM) - 10, 200];
    group.add(this.mesh(merge([zCylinder(20 * MM, (to - from) * MM, 24, 0, 0, ((from + to) / 2) * MM), zCylinder(34 * MM, 24 * MM, 24, 0, 0, 0)]), this.steel, 'through-shaft'));
  }

  /** Pulled apart, the units keep their order along the car and go apart from its middle. */
  private spreadUnits(): void {
    const order = [...this.units.values()].sort((a, b) => b.x - a.x);
    order.forEach(({ group }, k) => this.explode(group, new THREE.Vector3(0, 0, k - (order.length - 1) / 2), SPREAD));
  }

  private namePoints(): void {
    const { front, rear, centre, placed } = this.plan;
    this.points.engine = this.at(placed.packaging!.crankFront);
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
    });
    this.sideClutches.forEach((material, k) => {
      if (material) this.setGlow(material, Math.max(0, Math.min(1, frame.sideClutches?.[k] ?? 0)));
    });
    if (frame.angles.engine !== undefined) this.power.turn(frame.angles.engine);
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

  /** The device each driven axle shows. */
  axleDevices(): Array<string | null> {
    return this.axles.map((a) => a?.shownDevice ?? null);
  }

  /** A propshaft of the model, by the axle it drives. */
  shaftTo(axle: 'front' | 'rear'): ShaftUnit | null {
    return this.shafts[axle] ?? null;
  }
}
