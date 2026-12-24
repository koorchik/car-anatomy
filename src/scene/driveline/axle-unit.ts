// A driven axle in 3D (stage V6a): the final drive (a bevel pair at the pinion's side of the axle, or a transverse box's
// own helical pair), the differential's case with the device of its kind inside (diff-gears.ts; a viscous coupling as
// the plate pack it is), and the halfshafts with a constant-velocity joint at each end. A beam axle has straight shafts
// inside its tubes instead and tilts whole when one of its wheels goes up. Hub reductions (hub-unit.ts) stand between the
// outer joints and the wheels; their mesh turns everything ahead of it but the pinion the other way. With a clutch for each
// wheel the case is the clutches' drum instead, or a shorter one between two superposition stages (vectoring-unit.ts).
// A halfshaft that a dog cuts (decoupler-unit.ts) turns with its wheel from the dog on, the differential's stub on its own.
//
// The case turns by the frame's angle and the pinion by the case's times the drawn teeth, so the teeth always mesh.
// Tooth counts of the final drive are the record's or the nearest to its ratio; the gears' size, the case and the
// joints are drawn to look right, not data.
//
// Local frame of the axle: scene axes at the middle of the differential's case, X to the car's right.

import * as THREE from 'three';
import type { AxleAngles } from '../../drive-layout/driveline-frame.ts';
import type { DiffDevice } from '../../drivetrain/diff-rig.ts';
import { meshPhase } from '../../drivetrain/gear-geometry.ts';
import type { Degrees, Millimetres, Radians } from '../../shared/units.ts';
import type { Vec3 } from '../../vehicle/car.ts';
import { acquireBevelGeometry, bevelSize, type BevelMeshSpec } from '../gearbox/bevel-mesh.ts';
import { CASE_HALF, CASE_R, DiffGears } from '../gearbox/diff-gears.ts';
import { acquireGearGeometry } from '../gearbox/gear-mesh.ts';
import { lathe } from '../gearbox/scene-base.ts';
import { merge, MM, zCylinder } from '../geometry.ts';
import { Decoupler } from './decoupler-unit.ts';
import { HUB_GEARS_IN, HubReducer } from './hub-unit.ts';
import type { AxlePlan, DrivePlan } from './plan.ts';
import { M, wrap, type TrainKit } from './train.ts';
import { STAGED_CASE_HALF, type VectoringPlan } from './vectoring-plan.ts';
import { buildSideClutches, STAGED_HOUSING, stagedCase, SuperpositionStages } from './vectoring-unit.ts';
import type { TrainPart } from '../part-keys.ts';

/** Crown wheel's outer pitch diameter as drawn, mm, and the width of its teeth: a passenger car's usual size. */
const CROWN_DIAMETER = 188;
const BEVEL_FACE = 26;
/** The housing's nose round the pinion starts this far from the axle's middle, mm. */
const NOSE_FROM = 50;
/** Halfshaft radius, mm. */
const SHAFT_R = 13;
/** How far a joint's cup reaches each side of its middle, mm. */
const CUP = 26;

interface Side {
  sign: -1 | 1;
  /** Shaft between the joints: held at the outer joint, reaching in, so a lifted wheel draws it out of the inner one. */
  holder: THREE.Group;
  spin: THREE.Group;
  outerCup: THREE.Group;
  /** Carries what stands still at the wheel's end of the shaft and rises with the wheel. */
  knuckle: THREE.Group;
  /** The two joints with the car level, in the axle's frame. */
  innerAt: THREE.Vector3;
  outerAt: THREE.Vector3;
}

const LOCAL_Z = new THREE.Vector3(0, 0, 1);

/** A cone of rubber bellows from the cup at 0 along local Z, mm. */
const boot = (z: number, dir: 1 | -1): THREE.BufferGeometry =>
  lathe(outward([[44, 14], [46, 20], [38, 32], [40, 38], [31, 50], [32, 55], [23, 66], [SHAFT_R + 2, 84]].map(([r, dz]) => [r!, z + dir * dz!])), 20);

/** A profile in the order of rising z, which turns a lathe's faces outward. */
function outward(profile: Array<[number, number]>): Array<[number, number]> {
  return profile[0]![1] <= profile.at(-1)![1] ? profile : [...profile].reverse();
}

/** Turns a geometry built round Z to lie along X. */
const alongX = (g: THREE.BufferGeometry): THREE.BufferGeometry => g.rotateY(Math.PI / 2);

export class AxleUnit {
  readonly carrier = new THREE.Group();
  /** Crown over pinion as drawn. */
  readonly ratio: number;
  /** +1 when the shaft that drives the axle turns with its angle about the way it runs, −1 for a front axle's. */
  readonly spinSign: 1 | -1;
  /** −1 when the halfshafts and the case turn against the wheels, ahead of hub reductions. */
  private readonly way: 1 | -1;
  /** Hub reductions, left and right; empty without them. */
  readonly hubs: HubReducer[] = [];
  private readonly kit: TrainKit;
  private readonly plan: DrivePlan;
  private readonly caseSpin = new THREE.Group();
  private readonly pinionSpin = new THREE.Group();
  private readonly sideSpins: [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()];
  /** Null where two clutches stand in place of the differential. */
  private readonly gears: DiffGears | null;
  private readonly stages: SuperpositionStages | null = null;
  /** The halfshafts' stubs start this far from the middle of the axle, mm. */
  private readonly stubFrom: number;
  private readonly sides: Side[] = [];
  /** The dog of the cut halfshaft and what turns with the wheel inboard of the joint; null on any other axle. */
  private cut: { side: 0 | 1; dog: Decoupler; spin: THREE.Group } | null = null;
  private readonly lifts: [number, number] = [0, 0];
  private readonly trackUnits: number;
  private readonly baseY: number;
  private readonly helical: boolean;
  private readonly reach = new THREE.Vector3();

  /**
   * `half` are the materials of the left and right halfshaft, which glow with their torque, and `clutches` those of the
   * clutch of each wheel, on an axle that has them.
   */
  constructor(kit: TrainKit, on: THREE.Object3D, axle: AxlePlan, half: readonly [THREE.Material, THREE.Material], clutches?: readonly [THREE.Material, THREE.Material]) {
    const plan = axle.drive;
    if (!plan) throw new Error(`the ${axle.which} axle is not driven`);
    this.kit = kit;
    this.plan = plan;
    const [zp, zc] = plan.final.teeth;
    this.ratio = zc / zp;
    this.helical = plan.final.kind === 'helical';
    this.spinSign = plan.pinionBehind ? -1 : 1;
    this.way = plan.hub ? -1 : 1;
    this.carrier.position.copy(kit.at(plan.centre));
    this.baseY = this.carrier.position.y;
    this.trackUnits = (axle.wheels[0][1] - axle.wheels[1][1]) * M;
    on.add(this.carrier);
    this.carrier.add(this.caseSpin, ...this.sideSpins);
    if (plan.final.kind === 'helical') this.buildHelical(plan.final);
    else this.buildBevel(zp, zc);
    const { vectoring } = plan;
    const twin = vectoring?.kind === 'twin-clutch';
    this.stubFrom = twin ? 10 : vectoring ? 26 : CASE_HALF - 24;
    // The case: a closed drum with the crown wheel's flange, glass in the X-ray.
    kit.drum(
      this.caseSpin,
      alongX(vectoring && !twin ? lathe(stagedCase(CASE_R, STAGED_CASE_HALF), 36) : lathe([[22, -CASE_HALF - 18], [30, -CASE_HALF - 18], [30, -CASE_HALF], [CASE_R, -CASE_HALF + 4], [CASE_R, CASE_HALF - 4], [30, CASE_HALF], [30, CASE_HALF + 18], [22, CASE_HALF + 18]], 36)),
      twin ? 'twin-drum' : 'diff-case',
    );
    this.gears = twin ? null : new DiffGears({
      maker: kit,
      quality: kit.quality,
      caseSpin: this.caseSpin,
      sides: this.sideSpins,
      steel: kit.steel,
      gearSteel: kit.gearSteel,
      darkSteel: kit.darkSteel,
      plate: kit.metal('#c9a04e', 0.9, 0.4),
      keys: { side: 'side-gear', spider: 'spider', plates: plan.viscous ? 'viscous' : 'plates', lock: 'diff-lock', helical: 'helical' },
      // Between two stages there is room for the open gears alone.
      built: (device) => !vectoring || device === 'open',
    });
    if (vectoring) {
      if (vectoring.kind === 'superposition') this.stages = new SuperpositionStages(kit, this.carrier, this.caseSpin, vectoring.stage);
      buildSideClutches(kit, vectoring.kind, this.carrier, this.stages?.drums ?? [this.caseSpin, this.caseSpin], this.sideSpins, clutches ?? [kit.darkSteel, kit.darkSteel]);
    }
    if (!plan.inBox) this.buildHousing(axle.which);
    if (plan.solid) this.buildBeam(axle, half);
    else [0, 1].forEach((s) => this.buildHalfshaft(s as 0 | 1, axle.wheels[s as 0 | 1], half[s]!));
    this.turn({ prop: 0 as Radians, pinion: 0 as Radians, diffCase: 0 as Radians, sides: [0 as Radians, 0 as Radians] });
  }

  // ---- Final drive ----

  /** The way from the axle to its pinion, in the scene. */
  private toPinion(): THREE.Vector3 {
    const { plan } = this;
    return new THREE.Vector3(0, 0, plan.pinionBehind ? 1 : -1);
  }

  private buildBevel(zp: number, zc: number): void {
    const { kit, plan } = this;
    const module = CROWN_DIAMETER / zc;
    const cone = (Math.atan2(zc, zp) * 180) / Math.PI;
    const crown: BevelMeshSpec = { teeth: zc, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone, boreRadius: CASE_R - 4 };
    const pinion: BevelMeshSpec = { teeth: zp, module, pressureAngle: 20, shift: 0, faceWidth: BEVEL_FACE, cone: 90 - cone, boreRadius: 0 };
    const crownGeom = kit.keep(acquireBevelGeometry(crown, kit.quality));
    const pinionGeom = kit.keep(acquireBevelGeometry(pinion, kit.quality));
    // Both gears have their own Z toward the common apex at the axle's middle and tooth 0 on their Y. The crown wheel
    // stands on the side that takes the pinion's turn forward: left of a pinion ahead of the axle, right of one behind,
    // and the other way round when hub reductions turn it back.
    const d = this.toPinion();
    const body = new THREE.Vector3(-this.spinSign * this.way, 0, 0);
    // A twin clutch's pair has its overspeed in its teeth, and a card of its own.
    const [crownPart, pinionPart] = plan.vectoring?.kind === 'twin-clutch' ? (['overdrive-crown', 'overdrive-pinion'] as const) : (['crown', 'pinion'] as const);
    const crownMesh = kit.mesh(crownGeom, kit.gearSteel, crownPart);
    this.orient(crownMesh, body.clone().negate(), d);
    // A gap of the crown wheel faces the pinion's tooth.
    crownMesh.rotateZ(Math.PI / zc);
    this.caseSpin.add(crownMesh);
    const frame = new THREE.Group();
    this.orient(frame, d.clone().negate(), body);
    this.carrier.add(frame);
    frame.add(this.pinionSpin);
    this.pinionSpin.add(kit.mesh(pinionGeom, kit.gearSteel, pinionPart));
    // Its shaft from the heel of its teeth to the flange, or on into the gearbox it is cut on.
    const heel = bevelSize(pinion).heelZ;
    const end = -(plan.flangeM === null ? 110 - heel : plan.flangeM * 1000);
    this.pinionSpin.add(kit.mesh(zCylinder(16 * MM, (heel - end) * MM, 20, 0, 0, ((heel + end) / 2) * MM), kit.steel, pinionPart));
  }

  /** Points an object's local Z along `z` and its Y along `y`. */
  private orient(object: THREE.Object3D, z: THREE.Vector3, y: THREE.Vector3): void {
    object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z));
  }

  /** A transverse box's final drive: the ring gear on the case and the output shaft's pinion, as its record cuts them. */
  private buildHelical(final: Extract<DrivePlan['final'], { kind: 'helical' }>): void {
    const { kit } = this;
    const [zp, zr] = final.teeth;
    const common = { module: final.module as Millimetres, pressureAngle: final.pressureAngle as Degrees, faceWidth: final.faceMm as Millimetres };
    const ring = kit.keep(acquireGearGeometry({ ...common, teeth: zr, helix: final.helix as Degrees, shift: final.shift[1], boreRadius: CASE_R - 4 }, kit.quality));
    const pinion = kit.keep(acquireGearGeometry({ ...common, teeth: zp, helix: (-final.helix) as Degrees, shift: final.shift[0], boreRadius: 0 }, kit.quality));
    // The gears are cut in the engine's frame, their Z toward its front: to the car's right for an engine whose front is
    // there, and forward is then a clockwise turn seen from it.
    const side = final.facesRight ? 1 : -1;
    const [ahead, up] = final.pinion;
    const at = new THREE.Vector3(-final.ringY * M, 0, 0);
    const holder = new THREE.Group();
    holder.rotation.y = (side * Math.PI) / 2;
    holder.position.copy(at);
    const ringMesh = kit.mesh(ring, kit.gearSteel, 'crown');
    holder.add(ringMesh);
    this.caseSpin.add(holder);
    const pinionHolder = new THREE.Group();
    pinionHolder.rotation.y = (side * Math.PI) / 2;
    pinionHolder.position.set(at.x, up * M, -ahead * M);
    this.carrier.add(pinionHolder);
    pinionHolder.add(this.pinionSpin);
    // Clockwise from up, seen from the gears' front: local X is forward for a front to the right.
    const phi = Math.atan2(side * ahead, up);
    const pinionMesh = kit.mesh(pinion, kit.gearSteel, 'pinion');
    pinionMesh.rotation.z = -meshPhase(0 as Radians, zr, zp, phi as Radians);
    this.pinionSpin.add(pinionMesh);
    // The output shaft it is cut on, on into the box, away from the engine.
    const [from, to] = final.shaftMm ?? [-310, 20];
    this.pinionSpin.add(kit.mesh(zCylinder(15 * MM, (to - from) * MM, 20, 0, 0, ((from + to) / 2) * MM), kit.steel, 'pinion'));
  }

  // ---- Housing, halfshafts ----

  private buildHousing(which: AxlePlan['which']): void {
    const { kit, plan } = this;
    const unit: Record<VectoringPlan['kind'], TrainPart> = { 'twin-clutch': 'twin-unit', superposition: 'sport-diff' };
    const staged = plan.vectoring?.kind === 'superposition';
    const parts = [alongX(staged ? lathe(STAGED_HOUSING, 40) : lathe([[0, -126], [66, -126], [108, -80], [117, -20], [112, 50], [70, 112], [0, 112]], 40))];
    if (plan.flangeM !== null && !plan.coupled) {
      const nose = lathe([[0, -plan.flangeM * 1000 + 12], [44, -plan.flangeM * 1000 + 12], [58, -plan.flangeM * 1000 + 46], [74, -NOSE_FROM], [0, -NOSE_FROM]], 32);
      if (plan.pinionBehind) nose.rotateY(Math.PI);
      parts.push(nose);
    }
    if (plan.solid) {
      // The beam: a tube each side out to the hub.
      const reach = this.trackUnits / 2 / MM - (plan.hub ? HUB_GEARS_IN + 18 : 90);
      for (const s of [-1, 1]) parts.push(alongX(zCylinder(42 * MM, (reach - 90) * MM, 24, 0, 0, (s * (reach + 90) * MM) / 2)));
    }
    kit.shell(this.carrier, merge(parts), plan.vectoring ? unit[plan.vectoring.kind] : which === 'front' ? 'front-diff' : 'rear-diff', plan.solid ? 0 : 170);
  }

  /** A beam axle's shafts: straight from the side gear to the hub, inside the tubes. */
  private buildBeam(axle: AxlePlan, half: readonly [THREE.Material, THREE.Material]): void {
    const { kit } = this;
    this.sideSpins.forEach((spin, s) => {
      const sign = s === 0 ? -1 : 1;
      const wheelX = Math.abs(axle.wheels[s as 0 | 1][1]) * 1000;
      const { hub, freewheel } = this.plan;
      if (hub) this.hubs.push(new HubReducer(kit, { shaft: spin, carrier: this.carrier, wheelX: sign * wheelX, out: sign }, hub, half[s]!, freewheel));
      const reach = wheelX - (hub ? HUB_GEARS_IN : 20);
      const from = this.stubFrom;
      spin.add(kit.mesh(alongX(zCylinder(17 * MM, (reach - from) * MM, 20, 0, 0, (sign * (reach + from) * MM) / 2)), half[s]!, 'halfshaft'));
    });
  }

  private buildHalfshaft(s: 0 | 1, wheel: Vec3, material: THREE.Material): void {
    const { kit, plan } = this;
    const sign = s === 0 ? -1 : 1;
    const centre = kit.at(plan.centre);
    const inner = kit.at(plan.inner[s]).sub(centre);
    const outer = kit.at(plan.outer[s]).sub(centre);
    // The side gear's stub out to the inner joint's cup: the Civic's right one crosses the car as a shaft of its own.
    const from = this.stubFrom;
    const to = Math.abs(inner.x) / MM;
    const shaft = (a: number, b: number): THREE.BufferGeometry => alongX(zCylinder(16 * MM, Math.max(10, b - a) * MM, 20, 0, 0, (sign * (b + a) * MM) / 2));
    const innerCup = alongX(cup(sign).translate(0, 0, inner.x));
    if (plan.cut === (s === 0 ? 'left' : 'right')) {
      const spin = new THREE.Group();
      this.carrier.add(spin);
      const dog = new Decoupler(kit, { carrier: this.carrier, stub: this.sideSpins[s], shaft: spin, sign, cupAt: to - CUP - 14 });
      this.sideSpins[s].add(kit.mesh(shaft(from, dog.stubTo), material, 'cv'));
      spin.add(kit.mesh(merge([shaft(dog.shaftFrom, to - 10), innerCup]), material, 'cv'));
      this.cut = { side: s, dog, spin };
    } else this.sideSpins[s].add(kit.mesh(merge([shaft(from, to - 10), innerCup]), material, 'cv'));
    const holder = new THREE.Group();
    this.carrier.add(holder);
    const spin = new THREE.Group();
    holder.add(spin);
    const length = outer.distanceTo(inner) / MM;
    spin.add(kit.mesh(merge([zCylinder(SHAFT_R * MM, length * MM, 16, 0, 0, (length / 2) * MM), zCylinder(24 * MM, 22 * MM, 12, 0, 0, 0), zCylinder(24 * MM, 22 * MM, 12, 0, 0, length * MM)]), material, 'halfshaft'));
    spin.add(kit.mesh(merge([boot(0, 1), boot(length, -1)]), kit.rubber, 'boot'));
    const outerCup = new THREE.Group();
    outerCup.position.copy(outer);
    // Its spin about its own axis first, then the heading of a steered wheel.
    outerCup.rotation.order = 'YXZ';
    const knuckle = new THREE.Group();
    // Out to the hub, whose middle is where the wheel's is; a reduction draws its own shafts.
    const wheelX = Math.abs(wheel[1] - plan.outer[s][1]) * 1000;
    const hub = wheelX - CUP;
    const joint = alongX(cup(-sign as 1 | -1));
    outerCup.add(kit.mesh(plan.hub ? joint : merge([joint, alongX(zCylinder(17 * MM, hub * MM, 20, 0, 0, sign * (CUP + hub / 2) * MM))]), material, 'cv'));
    if (plan.hub) this.hubs.push(new HubReducer(kit, { shaft: outerCup, carrier: knuckle, wheelX: sign * wheelX, out: sign as 1 | -1 }, plan.hub, material as THREE.MeshStandardMaterial, plan.freewheel));
    this.carrier.add(outerCup, knuckle);
    this.sides.push({ sign: sign as 1 | -1, holder, spin, outerCup, knuckle, innerAt: inner, outerAt: outer });
    this.pose(s);
  }

  /** Lays the shaft between its joints with the wheel where it stands now. */
  private pose(s: 0 | 1): void {
    const side = this.sides[s];
    if (!side) return;
    side.outerCup.position.copy(side.outerAt);
    side.outerCup.position.y += this.lifts[s] * M;
    side.knuckle.position.copy(side.outerCup.position);
    side.holder.position.copy(side.outerCup.position);
    side.holder.quaternion.setFromUnitVectors(LOCAL_Z, this.reach.subVectors(side.innerAt, side.holder.position).normalize());
  }

  // ---- Frame ----

  /** The wheel of side `s` stands `height` m up: the halfshaft follows it, or the beam tilts. Gives the axle's own rise, m. */
  lift(s: 0 | 1, height: number): number {
    this.lifts[s] = height;
    if (!this.plan.solid) {
      this.pose(s);
      return 0;
    }
    const [left, right] = this.lifts;
    this.carrier.position.y = this.baseY + ((left + right) / 2) * M;
    this.carrier.rotation.z = Math.atan2((right - left) * M, this.trackUnits);
    return (left + right) / 2;
  }

  /**
   * Turns the wheel's side of the halfshaft of side `s` with the wheel, rad about the scene's Y, about the outer joint,
   * which stands where the kingpin passes. Gives that point in the axle's parent; null on a beam, whose wheels stay straight.
   */
  steer(s: 0 | 1, heading: number): THREE.Vector3 | null {
    const side = this.sides[s];
    if (!side) return null;
    side.outerCup.rotation.y = side.knuckle.rotation.y = heading;
    return this.reach.addVectors(this.carrier.position, side.outerAt);
  }

  /** How far a beam axle tilts with its wheels at two heights, rad about the scene's Z; 0 for any other. */
  get roll(): number {
    return this.carrier.rotation.z;
  }

  /**
   * `device` is a comparison's in place of the axle's own. `leftWheel` and `rightWheel` are the angles of its two wheels: a
   * cut halfshaft turns with its wheel, and `apart` says that its dog is out.
   */
  turn(a: AxleAngles, device: DiffDevice | null = this.plan.device, leftWheel = a.sides[0], rightWheel = a.sides[1], apart = false): void {
    // The case and everything on it turn about −X when the car goes forward, about +X ahead of hub reductions.
    const { way } = this;
    const left = way * a.sides[0];
    const right = way * a.sides[1];
    this.caseSpin.rotation.x = -wrap(way * a.diffCase);
    this.sideSpins[0].rotation.x = -wrap(left);
    this.sideSpins[1].rotation.x = -wrap(right);
    this.pinionSpin.rotation.z = this.pinionAngle(a.diffCase);
    if (this.gears) {
      // A comparison's device takes the place of a differential, never of one between two stages.
      this.gears.show(this.stages || !device ? 'open' : device);
      this.gears.turn(left, right);
    }
    this.stages?.turn(way * a.diffCase);
    const cutWheel = this.cut?.side === 0 ? leftWheel : rightWheel;
    if (this.cut) {
      this.cut.spin.rotation.x = -wrap(cutWheel);
      this.cut.dog.set(!apart);
    }
    this.sides.forEach((side, s) => {
      const angle = s === this.cut?.side ? cutWheel : s === 0 ? left : right;
      side.spin.rotation.z = wrap(side.sign * angle);
      side.outerCup.rotation.x = -wrap(angle);
    });
    this.hubs.forEach((hub, s) => hub.turn(a.sides[s]!));
  }

  /** The pinion's angle in its own frame for the case's: a bevel's toward the axle, a helical one's against the ring. */
  private pinionAngle(diffCase: number): number {
    if (!this.helical) return wrap(this.spinSign * this.ratio * diffCase);
    const final = this.plan.final as Extract<DrivePlan['final'], { kind: 'helical' }>;
    return wrap((final.facesRight ? 1 : -1) * this.way * this.ratio * diffCase);
  }

  /** A side's shaft at the wheel, behind the hub reduction if there is one, forward positive, rad. */
  atWheel(s: 0 | 1, a: AxleAngles): number {
    return this.hubs[s]?.atWheel(a.sides[s]) ?? a.sides[s];
  }

  /** What turns with the pinion, its Z along the pinion's shaft: a motor's reduction hangs its first wheel on it. */
  get pinionShaft(): THREE.Group {
    return this.pinionSpin;
  }

  /** The case's angle as drawn, forward positive, rad. */
  caseAngle(): number {
    return -this.caseSpin.rotation.x;
  }

  get shownDevice(): DiffDevice | VectoringPlan['kind'] | null {
    return this.plan.vectoring?.kind ?? this.gears?.shown ?? null;
  }
}

/** A joint's cup round local Z with its open end toward `open`, its middle at the joint's. */
function cup(open: 1 | -1): THREE.BufferGeometry {
  const p: Array<[number, number]> = [[0, -CUP - 14], [20, -CUP - 14], [30, -CUP], [47, -CUP + 10], [48, CUP - 4], [42, CUP - 4], [40, 0], [0, -8]];
  return lathe(outward(p.map(([r, z]) => [r, open * z])), 28);
}
