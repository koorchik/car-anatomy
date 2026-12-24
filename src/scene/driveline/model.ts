// The driveline of any car the core drives today, in its body (stage V6a, the drivetrain section's scene): the engine as
// a plain block where the record puts it, the gearbox's case, the propshafts with their joints and centre bearing, the
// centre unit, the dog or the coupling with the transfer case, each driven axle with its final drive and the differential of its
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
import type { CentreBody, DrivelineFrame } from '../../drive-layout/driveline-frame.ts';
import type { CentreMode } from '../../drivetrain/awd-rig.ts';
import type { Millimetres } from '../../shared/units.ts';
import type { MeshQuality } from '../gearbox/gear-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import type { SceneModel, ViewMode } from '../model-types.ts';
import { MOTOR_POWER } from '../palette.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { gearboxToCar } from '../../vehicle/gearbox-place.ts';
import { AxleUnit } from './axle-unit.ts';
import { drivelineBody, leanBody, type DrivelineBody } from './car-body.ts';
import { buildCentreBody, type CentreTurn, type CentreUnitBody } from './centre-bodies.ts';
import { isElectric, planElectric, type ElectricInputs } from './electric-plan.ts';
import { GearboxCoupling } from './gearbox-coupling.ts';
import { FreewheelHub } from './hub-unit.ts';
import { MotorUnit, type MotorMaterials } from './motor-unit.ts';
import { planDriveline, type CarPlan, type CentrePlan, type DrivelineInputs } from './plan.ts';
import { PowerUnit } from './power-unit.ts';
import type { TorqueStep, UnitName } from './torque-path.ts';
import { ShaftUnit } from './shaft-unit.ts';
import { SideGears } from './side-gears.ts';
import { CENTRE_AHEAD_MM, DrivelineTrain, TRANSFER_AHEAD_MM, type TrainKit } from './train.ts';
import type { PartKey, TrainPart } from '../part-keys.ts';

export interface DrivelineModelOptions {
  quality?: MeshQuality;
  /** Without the body: a scene that has its own, or none. */
  body?: boolean;
  /** Bodies between the axles to build besides the car's own, for a page that puts them in its place (DrivelineFrame.centre). */
  centres?: readonly CentreBody[];
}

/** How far apart the units go when the car is pulled apart, mm, and how high the gearbox's case is lifted. */
const SPREAD = 460;
/** A motor's glow: drawing, and giving back; stronger than a shaft's, which is seen from its whole length. */
const DRIVE_GLOW = new THREE.Color(MOTOR_POWER.drive).multiplyScalar(2.5);
const REGEN_GLOW = new THREE.Color(MOTOR_POWER.regen).multiplyScalar(2.5);
/** The body draws after everything inside it. */
const BODY_ORDER = 60;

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
  /** Holds the body, so it can lean over its wheels (setBodyPose). */
  private readonly sprung = new THREE.Group();
  private readonly units = new Map<UnitName, { group: THREE.Group; x: number }>();
  private readonly lockable: boolean;
  private readonly coupled: boolean;
  /** The coupling hangs on the nose of its axle, at the end of a shaft that turns with the other one. */
  private readonly atAxle: boolean;
  /** The coupling behind the gearbox, and the gears of a shaft beside it. */
  private pack: GearboxCoupling | null = null;
  private sideGears: SideGears | null = null;
  /** One per wheel with a clutch of its own (FL, FR, RL, RR): its steel plates glow with the clamp. */
  private readonly sideClutches: Array<THREE.MeshStandardMaterial | null> = [null, null, null, null];
  private readonly bodies = new Map<CentreBody, CentreUnitBody>();
  private shown: CentreBody | null | undefined;
  /** Written anew each frame. */
  private readonly centreTurn: CentreTurn = { drive: 0, front: 0, rear: 0 };
  /** Heading of each front wheel as drawn, and where it stands straight ahead. */
  private readonly headings: [number, number] = [0, 0];
  private readonly straight: Array<{ x: number; z: number }> = [];
  private readonly headAt = { x: 0, z: 0 };
  private readonly freewheels: Array<{ hub: FreewheelHub; axle: 0 | 1; side: 0 | 1 }> = [];

  constructor(inputs: DrivelineInputs | ElectricInputs, options: DrivelineModelOptions = {}) {
    const plan = isElectric(inputs) ? planElectric(inputs) : planDriveline(inputs);
    super(plan.midX, 'drv.', options.quality ?? 'high');
    this.plan = plan;
    this.lockable = plan.centre?.lock ?? false;
    this.coupled = plan.centre?.kind === 'coupling';
    this.atAxle = this.coupled && !plan.centre?.atGearbox;
    const kit = this.kit();
    // The engine and the gearbox, by the crankshaft's front end of the record or of the plan.
    if ('placed' in plan && 'engine' in inputs) {
      const back = gearboxToCar(plan.placed, inputs.engine, 0 as Millimetres)([0, 0, 0]);
      this.power = new PowerUnit(kit, this.place('power', back[0]), plan, inputs.engine, inputs.gearbox);
      this.points.engine = this.at(plan.placed.packaging!.crankFront);
    }
    if (plan.centre) {
      this.parent = this.place('centre', plan.centre.at[0]);
      if (plan.centre.kind === 'through') this.buildThrough(plan.centre);
      else if (plan.centre.atGearbox) this.pack = this.buildPack(kit, plan.centre, 'coupling');
      else this.buildCentre({ ...plan.centre, kind: plan.centre.kind, stub: !this.coupled, toFront: plan.centre.hung === 'front', ...(plan.centre.body === 'dog' ? { slim: 'dog-housing' } : {}) });
      if (plan.centre.bevelBox) this.buildTransferGears(plan);
    }
    if (plan.centre && plan.centre.kind !== 'through') this.buildBodies(kit, plan.centre, options.centres ?? []);
    else if (options.centres?.length) throw new Error(`${inputs.driveline.car}: ${plan.centre ? 'one shaft to both axles' : 'motors' in plan ? 'a car with motors' : 'one driven axle'} has nothing between the axles`);
    for (const { axle, chain, radiusMm, forward } of plan.shafts) {
      const name = `prop-${axle}` as const;
      const on = this.place(name, (chain.start[0] + chain.end[0]) / 2);
      this.shafts[axle] = new ShaftUnit(kit, on, chain, radiusMm, forward ? `front-${forward}` : name, this.propMaterials[axle], this.lockMaterial);
      const way = plan.centre?.forward;
      if (forward && way?.kind === 'side') this.sideGears = new SideGears(kit, on, way, this.propMaterials[axle]);
    }
    const alloy = this.alloy();
    const marker = this.marker();
    const both = [plan.front, plan.rear] as const;
    both.forEach((axle, a) => {
      const on = this.place(axle.which, axle.wheels[0][0]);
      if (axle.drive?.vectoring) for (const k of [2 * a, 2 * a + 1]) this.sideClutches[k] = this.metal('#b08d57', 0.8, 0.4);
      const [left, right] = [this.sideClutches[2 * a], this.sideClutches[2 * a + 1]];
      if (axle.drive) this.axles[a] = new AxleUnit(kit, on, axle, [this.halfMaterials[2 * a]!, this.halfMaterials[2 * a + 1]!], left && right ? [left, right] : undefined);
      const motor = 'motors' in plan ? plan.motors[a] : null;
      if (motor) {
        const materials = { winding: this.metal('#b87333', 0.8, 0.4), rotor: this.metal('#8b939b', 0.8, 0.42) };
        this.motorMaterials[a] = materials;
        this.motors[a] = new MotorUnit(kit, on, motor, this.axles[a]!.pinionShaft, materials);
        this.points[`motor-${axle.which}`] = this.at([motor.centre[0] + motor.rotor[0] / 1000, 0, motor.centre[2] + motor.rotor[1] / 1000]);
      }
      axle.wheels.forEach((at, s) => {
        const k = 2 * a + s;
        this.buildWheel(k, { at, ...axle.tyre, rimWidthMm: Math.max(140, axle.tyre.widthMm * 0.86), disc: true }, alloy, marker, on);
        if (!axle.drive?.freewheel) return;
        const hub = new FreewheelHub(kit, this.wheelHolders[k]!.holder, this.wheelSpins[k]!, this.halfMaterials[k]!, axle.drive.hub === null);
        this.freewheels.push({ hub, axle: a as 0 | 1, side: s as 0 | 1 });
      });
    });
    this.buildRoads(both.flatMap((axle) => axle.wheels.map(([x, y]): [number, number, number] => [x, y, 0])), true, (k) => this.units.get(k < 2 ? 'front' : 'rear')!.group);
    this.body = options.body === false ? null : drivelineBody(plan);
    if (this.body) {
      this.sprung.add(this.body.group);
      this.group.add(this.sprung);
      this.body.setRenderBand(BODY_ORDER);
    }
    this.spreadUnits();
    this.namePoints();
    this.setView('xray');
  }

  /** Here the glow is what the picture is about, on thin shafts seen through the body's glass: it must name its colour at a third of the full power. */
  protected override get glowGain(): number {
    return 2;
  }

  /** The record has no dimensions: the body drawn is a stand-in for the page to caption. */
  get simplifiedBody(): boolean {
    return this.body?.simplified ?? false;
  }

  /**
   * Leans the body from its rest: `pitch` with the nose down and `roll` with the left side up, rad, about `cg` of the car's frame, and `heaveM` up. The
   * driveline stays where it is: its angles are small here, and the drawn shafts have no joints to follow the engine.
   */
  setBodyPose(heaveM: number, pitch: number, cg: Vec3, roll = 0): void {
    leanBody(this.sprung, this.at(cg), heaveM, pitch, roll);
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

  /** The car's own body between the axles and those the page asked for: behind the gearbox, or on the nose of the hung axle. */
  private buildBodies(kit: TrainKit, centre: CentrePlan, extra: readonly CentreBody[]): void {
    const wanted = new Set([...(centre.body ? [centre.body] : []), ...extra]);
    if (!wanted.size) return;
    const { at, coupling, frontOutput: out } = centre;
    const from = coupling ?? at;
    const { group } = this.along(from, [from[0] + (centre.hung === 'front' ? 1 : -1), from[1], from[2]]);
    for (const body of wanted) {
      if (coupling && body !== 'viscous') throw new Error(`a ${body} centre stands behind the gearbox, not on the nose of an axle`);
      if (centre.atGearbox) {
        this.bodies.set(body, this.buildPack(kit, centre, 'viscous'));
        continue;
      }
      const frontOutput = out && ([(at[1] - out[1]) * 1000, (out[2] - at[2]) * 1000, (at[0] - out[0]) * 1000] as const);
      this.bodies.set(body, buildCentreBody(body, kit, group, { hung: coupling !== null, frontOutput, beside: centre.forward?.kind === 'side' }));
    }
  }

  /** The unit that brings in the second axle right behind the gearbox, the car's own or a viscous one in its place. */
  private buildPack(kit: TrainKit, centre: CentrePlan, body: 'coupling' | 'viscous'): GearboxCoupling {
    const { at, hung, forward } = centre;
    const pack = new GearboxCoupling(kit, { hung: hung!, forward: forward!.kind, body });
    pack.group.visible = body === 'coupling';
    this.along(at, [at[0] - 1, at[1], at[2]]).group.add(pack.group);
    return pack;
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
    const { front, rear, centre } = this.plan;
    front.wheels.forEach((p, s) => (this.points[`wheel-${s === 0 ? 'fl' : 'fr'}`] = this.at(p)));
    rear.wheels.forEach((p, s) => (this.points[`wheel-${s === 0 ? 'rl' : 'rr'}`] = this.at(p)));
    if (front.drive) this.points['diff-front'] = this.at(front.drive.centre);
    if (rear.drive) this.points['diff-rear'] = this.at(rear.drive.centre);
    if (centre) this.points.centre = this.at(centre.at);
    if (centre?.coupling) this.points.coupling = this.at(centre.coupling);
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

  /** The body the frame shows in place of the parts of CentreMode; a comparison with one of those leaves the car's own out. */
  private bodyOf(frame: DrivelineFrame): CentreBody | null {
    if (frame.centre) {
      if (!this.bodies.has(frame.centre)) throw new Error(`the model was built without a ${frame.centre} centre`);
      return frame.centre;
    }
    return frame.mode === 'torsen' || frame.mode === 'coupling' ? null : (this.plan.centre?.body ?? null);
  }

  /** Whether a body works beside the centre gears: a viscous unit that does not hang an axle by itself. */
  private besideGears(body: CentreBody): boolean {
    return body === 'viscous' && !this.coupled;
  }

  protected override centreMode(frame: DrivelineFrame): CentreMode | null {
    const body = this.bodyOf(frame);
    return body && !this.besideGears(body) ? null : super.centreMode(frame);
  }

  private turnCentre(frame: DrivelineFrame): void {
    const shown = this.bodyOf(frame);
    if (shown !== this.shown) this.showBody(shown, frame);
    const body = shown ? this.bodies.get(shown) : this.pack;
    if (!body) return;
    // A viscous unit beside the gears stands where the driver's lock of the car's own centre would.
    if (this.lockCollar) this.lockCollar.visible = false;
    const { axles, centreCase } = frame.angles;
    const hung = this.plan.centre!.hung;
    const turn = this.centreTurn;
    if (this.plan.centre!.atGearbox) {
      // Every shaft here turns with the pinion it goes to, by the drawn teeth, so that they stay in step with the axles.
      turn.front = this.axles[0]!.ratio * axles[0]!.diffCase;
      turn.rear = this.axles[1]!.ratio * axles[1]!.diffCase;
      turn.drive = hung === 'rear' ? turn.front : turn.rear;
    } else if (hung) {
      // Seen along the way the shaft runs, like the shaft itself (spinSign).
      const a = hung === 'front' ? 0 : 1;
      const { spinSign, ratio } = this.axles[a]!;
      turn.drive = spinSign * axles[a]!.prop;
      turn.front = turn.rear = spinSign * ratio * axles[a]!.diffCase;
    } else {
      turn.drive = centreCase;
      turn.front = axles[0]!.prop;
      turn.rear = axles[1]!.prop;
    }
    body.turn(turn);
    body.state(frame.locked, frame.coupling);
  }

  private showBody(shown: CentreBody | null, frame: DrivelineFrame): void {
    this.shown = shown;
    for (const [name, body] of this.bodies) body.group.visible = name === shown;
    if (this.pack) this.pack.group.visible = shown === null;
    if (this.couplingShell) this.couplingShell.userData.part = this.key(shown === 'viscous' ? 'viscous-housing' : 'coupling');
    if (this.lockCollar && !shown) this.lockCollar.visible = ['open', 'locked'].includes(this.centreMode(frame) ?? '');
  }

  override update(frame: DrivelineFrame): void {
    super.update(frame);
    this.steer(frame.steer);
    // After the wheels: a closed hub's ring turns with its wheel.
    for (const { hub, axle, side } of this.freewheels) hub.turn(this.axles[axle]!.atWheel(side, frame.angles.axles[axle]!), side === 0, frame.locked);
  }

  /** Turns the front wheels about their outer joints: of a driven axle on halfshafts alone, the only one a scene steers. */
  private steer(asked: DrivelineFrame['steer']): void {
    const axle = this.axles[0];
    if (!axle) return;
    for (const s of [0, 1] as const) {
      const heading = asked?.[s] ?? 0;
      if (heading === this.headings[s]) continue;
      const pivot = axle.steer(s, heading);
      if (!pivot) return;
      this.headings[s] = heading;
      const { position } = this.wheelHolders[s]!.holder;
      const at = (this.straight[s] ??= { x: position.x, z: position.z });
      const [dx, dz] = [at.x - pivot.x, at.z - pivot.z];
      const [c, n] = [Math.cos(heading), Math.sin(heading)];
      this.headAt.x = pivot.x + dx * c + dz * n;
      this.headAt.z = pivot.z - dx * n + dz * c;
      this.headWheel(s, this.headAt, heading);
    }
  }

  protected turnShafts(frame: DrivelineFrame): void {
    const { axles } = frame.angles;
    this.turnCentre(frame);
    this.axles.forEach((axle, a) => {
      const { wheels } = frame.angles;
      if (axle) axle.turn(axles[a]!, frame.devices?.[a] ?? undefined, wheels[2 * a]!, wheels[2 * a + 1]!, frame.decoupled);
      this.motors[a]?.turn(axles[a]!.diffCase);
      const materials = this.motorMaterials[a];
      if (!materials) return;
      const share = frame.motors?.[a as 0 | 1] ?? 0;
      const color = share < 0 ? REGEN_GLOW : DRIVE_GLOW;
      this.setGlow(materials.winding, Math.min(1, Math.abs(share)), color);
      this.setGlow(materials.rotor, 0.4 * Math.min(1, Math.abs(share)), color);
    });
    this.sideClutches.forEach((material, k) => {
      if (material) this.setGlow(material, Math.max(0, Math.min(1, frame.sideClutches?.[k] ?? 0)));
    });
    if (frame.angles.engine !== undefined) this.power?.turn(frame.angles.engine);
    for (const which of ['front', 'rear'] as const) {
      const shaft = this.shafts[which];
      if (!shaft) continue;
      const a = which === 'front' ? 0 : 1;
      const unit = this.axles[a]!;
      // The shaft turns with the pinion it drives, by the drawn teeth; ahead of a coupling it has a speed of its own.
      const angle = this.atAxle ? axles[a]!.prop : unit.ratio * axles[a]!.diffCase;
      // Its gears turn a shaft beside the gearbox the other way.
      const aside = which === 'front' && this.sideGears !== null;
      shaft.turn(unit.spinSign * (aside ? -angle : angle));
      if (aside) this.sideGears!.turn(angle);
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

  /** The meshes of a step of torquePath(this.plan) that show now: its parts in its unit, on its side of the car. */
  stepMeshes({ unit, parts, side }: TorqueStep): THREE.Mesh[] {
    const found: THREE.Mesh[] = [];
    this.group.updateWorldMatrix(true, true);
    const keys = new Set(parts.map((part) => this.key(part as TrainPart)));
    const box = new THREE.Box3();
    this.units.get(unit)?.group.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !keys.has(mesh.userData.part as PartKey)) return;
      // The car's right is +X of its own frame: the car may stand beside another one.
      if (side && this.group.worldToLocal(box.setFromObject(mesh).getCenter(new THREE.Vector3())).x > 0 !== (side === 'right')) return;
      found.push(mesh);
    });
    return found;
  }

  // ---- What the tests read ----

  /** Each driven axle's case angle as drawn, forward positive, rad; null on an axle that is not driven. */
  caseAngles(): Array<number | null> {
    return this.axles.map((a) => a?.caseAngle() ?? null);
  }

  /** The body between the axles that shows in place of the parts of CentreMode, null when they do. */
  shownCentre(): CentreBody | null {
    return this.shown ?? null;
  }

  /** Heading of the left and the right front wheel as drawn, rad. */
  wheelHeadings(): [number, number] {
    return [...this.headings];
  }

  /** Whether each freewheeling hub ties its wheel to the halfshaft as drawn; empty without them. */
  hubsLocked(): boolean[] {
    return this.freewheels.map(({ hub }) => hub.locked);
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
