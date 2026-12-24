// The free car (suspensions plan, the free car; stage P12a): ChassisSim's body and wheels plus the motion on the road
// plane, with the tyres' own forces instead of prescribed ones. Fourteen degrees of freedom: the seven of chassis-sim.ts,
// the speeds u (along the car), v (across it) and the yaw rate r, the position and heading on the plane, and the four
// wheels' spin. Corners FL, FR, RL, RR; x forward, y left, the heading ψ anticlockwise seen from above.
//
//   m·(u̇ − v·r) = Σ F_X,i + F_drag
//   m·(v̇ + u·r) = Σ F_Y,i
//   I_z·ṙ       = Σ (x_i·F_Y,i − y_i·F_X,i + M_z,i)
//   J_w·ω̇_i     = T_drive,i − T_brake,i − F_x,i·r_e                  (src/vehicle/wheel.ts)
//
// F_X, F_Y are each tyre's force turned from its wheel's heading into the car's frame by the wheel's steer
//   δ_i = δ_driver(axle) ∓ toe_i(q) + δ_compliance,i
// (toe from the axle's table at the wheel's travel, so bump and roll steer come with the geometry; toe-in turns the left
// wheel to the right). m and I_z are the whole car's (chassis.ts); the roll-yaw product of inertia is left out.
//
// One step follows the order of the plan's chain of force over the WheelBus (src/vehicle/wheel-bus.ts): preStep writes
// the loads, the wheel-centre velocities in each wheel's heading and the camber to the road from the state the step
// starts from; the tyre pass (src/vehicle/tyre.ts, with relaxation) makes the forces; wheel.ts spins the wheels; postStep
// turns the forces into the car's frame, gives them to ChassisSim with a_x and a_y as they add up, and
// moves the car on the plane. The loads come from the chassis's previous evaluation: an explicit coupling one step late,
// which the step convergence test bounds (1/3000 against 1/1000 s).
//
// Compliance (suspensions plan, decision 12): a lateral-force steer per axle, linear, held at what a wheel's side force
// of 0.4 of its static load gives, where linear compliance stops being a fair account. Without measured bush rates the
// numbers are illustrative (COMPLIANCE_ILLUSTRATIVE): the front wheels turn out of the turn, toward understeer, by
// 0.55°/kN, the rear none. The figure is fitted (stage P12b) so that the compliance's share of the understeer of the
// macpherson page's typical car, a front-driven car on struts, is the share GM do Brasil measured for its vehicle 1
// (Vilela & Barbosa 2011, Table 3: 1.95 of 3.92°/g; understeer-breakdown.ts). It stands for the steering's compliance
// as much as the bushes': RACE Software gives 0.1–0.2°/kN for the bushes of most production cars
// (docs/suspension-research/kinematics_geometry.md, section 4), and GM do Brasil's term takes both together.
//
// The linear limit (LinearTyres) replaces the Magic Formula by a constant cornering stiffness per tyre and turns off
// the camber, the bump and roll steer, the compliance and the aligning moments, so the car is the bicycle model with a
// body that rolls on top: the test sets its understeer gradient and yaw response beside the closed forms.
//
// The understeer breakdown (stage P12b, understeer-breakdown.ts) turns single terms off (FreeCarTerms): the camber on
// roll holds each wheel's camber to the road at its value at rest, the roll steer holds its toe at rest, and the
// aligning moments leave the yaw equation; the compliance is turned off by giving none.
//
// The drive is the plan's stub for pages without a drivetrain: an acceleration asked of the car becomes equal torques
// m·a·r/n on the n driven hubs (an open differential) or brake torques by the brake balance. With a drivetrain the
// driveline writes driveNm itself (C6a) and FreeCar is its ChassisPort.
//
// Off the flat (drivetrains plan, stage V2d): with road profiles under the wheel paths (FreeCarOptions.paths) each wheel
// takes the height and the slope θ of the road where it stands, both enveloped by its tyre (road.ts). The body stays the
// small-angle body over a level datum, so only the tyre leans: F_z is the vertical force of the patch, the wheel runs
// along the slope 1/cos θ faster than the car does over the plane, and what the patch gives the car along the plane is
//   F_x/cos θ − F_z·tan θ
// (the tangential force T and the normal force N of a slope with F_z = N·cos θ + T·sin θ in place of N). The second term
// is the climb's resistance; it passes through the wheel centre, so the links take it there (the rolling part below),
// and it follows the road's own direction, not the wheel's steer. The profiles run along the plane's x axis.
//
// No DOM, no allocation in a step (a road segment is computed into its slot when a wheel reaches it): the same code may
// run in the worklet.

import {
  G, RAD_PER_DEG, type Metres, type MetresPerS, type NewtonMetres, type Newtons, type Radians, type Seconds, type WheelRadPerS,
} from '../shared/units.ts';
import type { Chassis } from './chassis.ts';
import { ChassisSim, CHASSIS_DOF } from './chassis-sim.ts';
import { RoadBuffer, type WheelPaths } from './road.ts';
import { CarHeat, type CarHeatSpec } from '../tyres/car-heat.ts';
import { onBothAxles, type AxleTyres } from '../vehicle/car-tyre.ts';
import type { ChassisPort } from '../vehicle/chassis-port.ts';
import { aeroDragN, roadLoadN } from '../vehicle/road-load.ts';
import { patchLengthM } from '../vehicle/patch-length.ts';
import { inclinationOf, newTyreForces, newTyreState, stepTyre, type Tyre, type TyreState } from '../vehicle/tyre.ts';
import { stepWheels } from '../vehicle/wheel.ts';
import { newWheelBus, WHEELS, type WheelBus } from '../vehicle/wheel-bus.ts';

/** One wheel with its tyre, hub and disc, kg·m² [estimate: the gearbox plan's 16-inch wheel, WHEEL_INERTIA_ESTIMATE].
 *  @source suspension/free-car */
export const WHEEL_SPIN_INERTIA = 0.9;

/** Lateral-force compliance steer per axle, rad per N of the wheel's side force: positive toward understeer (the front
 *  wheels turn out of the turn, the rear ones into it). `limitG`: the side force it stops growing at, as a share of the
 *  wheel's static load. */
export interface Compliance {
  steerPerN: readonly [number, number];
  limitG: number;
}

/** The illustrative compliance of the header: 0.55°/kN in front, none at the rear, up to 0.4 g.
 *  @source suspension/compliance */
export const COMPLIANCE_ILLUSTRATIVE: Compliance = Object.freeze({ steerPerN: [(0.55 * RAD_PER_DEG) / 1000, 0] as const, limitG: 0.4 });

/** The linear limit's tyres: cornering stiffness of one tyre on each axle, N/rad, and the longitudinal slip stiffness,
 *  N per unit slip. */
export interface LinearTyres {
  cornering: readonly [number, number];
  longitudinal: number;
}

/** The terms of the car's understeer that the breakdown turns off one by one; all on by default. */
export interface FreeCarTerms {
  /** Camber to the road changing with travel and body roll (off: held at rest). */
  camberOnRoll: boolean;
  /** Toe changing with travel, bump and roll steer (off: held at rest). */
  rollSteer: boolean;
  /** The tyres' aligning moments in the yaw equation. */
  aligning: boolean;
}

export const ALL_TERMS: FreeCarTerms = Object.freeze({ camberOnRoll: true, rollSteer: true, aligning: true });

export interface FreeCarOptions {
  /** The Magic Formula tyre, one or a pair front and rear; the chassis's own by default (freeCarOf, own-tyres.ts). */
  tyre?: Tyre | AxleTyres;
  /** The linear limit instead (see the header). */
  linear?: LinearTyres | null;
  /** Compliance steer; COMPLIANCE_ILLUSTRATIVE by default, null for none. */
  compliance?: Compliance | null;
  /** The rear road wheels' steer as a share of the front's (active rear steer: negative turns them the other way). */
  rearSteerShare?: number;
  wheelInertia?: number;
  /** Each wheel's rolling radius, m, FL, FR, RL, RR: a drivetrain's (stage C6a), so its gears give the speeds they do on
   *  the gearbox pages. The loaded radius at rest by default. */
  radius?: ArrayLike<number>;
  /** The wheels' bus to share: a drivetrain's (VehicleStep), so the chassis and the wheel step read one set of arrays. */
  bus?: WheelBus;
  /** Terms turned off for the understeer breakdown (FreeCarTerms); all on by default. */
  terms?: Partial<FreeCarTerms>;
  /** The tyres' temperature, pressure and wear (src/tyres/car-heat.ts); tyres of one friction by default. */
  heat?: CarHeatSpec | null;
  /** The road under the left and the right wheels along the plane's x axis (see the header); a flat road by default. */
  paths?: WheelPaths | null;
}

/** Below this speed the slips of the linear tyres are taken at it, m/s (the linear limit runs at speed only). */
const LINEAR_VMIN = 1;

/** @source suspension/free-car */
export class FreeCar implements ChassisPort {
  readonly chassis: Chassis;
  readonly sim: ChassisSim;
  readonly bus: WheelBus;
  readonly tyres: AxleTyres;
  readonly linear: LinearTyres | null;
  readonly compliance: Compliance | null;
  readonly rearSteerShare: number;
  readonly terms: FreeCarTerms;
  /** Position of the centre of mass on the plane, m, heading, rad, and the speeds in the car's frame: u along, v across
   *  (m/s), r the yaw rate (rad/s). */
  x = 0;
  y = 0;
  yaw = 0;
  u = 0;
  v = 0;
  r = 0;
  t = 0;
  /** The driver's road-wheel steer of the front wheels, rad, positive to the left. */
  steer = 0;
  /** Acceleration asked of the stub drive, m/s² (negative brakes); setDrive turns it into hub torques. */
  accel = 0;
  /** What the step's forces added up to: the acceleration along and across the car, m/s², and the yaw acceleration. */
  ax = 0;
  ay = 0;
  yawAcc = 0;
  /** Each wheel's steer as the tyre saw it in the last step, rad, its slip angle and the compliance part. */
  readonly delta = new Float64Array(WHEELS);
  readonly alpha = new Float64Array(WHEELS);
  readonly complianceSteer = new Float64Array(WHEELS);
  readonly wheelInertia: Float64Array;
  /** The road under each wheel in the last step: its slope along the plane's x axis, tan θ, and how much longer the way
   *  along the wheel's heading is than on the flat, 1/cos θ (0 and 1 on a flat road). Its height and the slope along
   *  the car are `sim.road` and `sim.slope`. */
  readonly tanSlope = new Float64Array(WHEELS);
  readonly alongSlope = new Float64Array(WHEELS).fill(1);
  /** The enveloped profile under each wheel; null everywhere on a flat road. */
  private ground: readonly (RoadBuffer | null)[] | null = null;
  /** The tyres' heat and wear, which ask for it (FreeCarOptions.heat). */
  readonly heat: CarHeat | null;
  /** What each wheel ploughs up when it slides, over its load: SURFACE_PLOUGH of a loose road, nothing on a hard one. */
  readonly plough = new Float64Array(WHEELS);
  private readonly states: TyreState[] = Array.from({ length: WHEELS }, newTyreState);
  private readonly force = newTyreForces();
  private readonly rEff = new Float64Array(WHEELS);
  private readonly staticN = new Float64Array(WHEELS);
  private readonly driveShare: readonly [number, number];
  private readonly drivenWheels: number;
  private readonly diffOnAxle: readonly [boolean, boolean];
  /** Each wheel's toe and camber to the road at rest, rad: what a term turned off holds. */
  private readonly restToe = new Float64Array(WHEELS);
  private readonly restCamber = new Float64Array(WHEELS);

  /** The tyres have to be named here, for the audio thread, which is sent them, has no need of the tables they come from. */
  constructor(chassis: Chassis, options: FreeCarOptions & Required<Pick<FreeCarOptions, 'tyre'>>) {
    this.chassis = chassis;
    this.sim = new ChassisSim(chassis, null);
    this.bus = options.bus ?? newWheelBus();
    this.tyres = onBothAxles(options.tyre);
    this.linear = options.linear ?? null;
    this.heat = options.heat ? new CarHeat(options.heat, this.tyres) : null;
    this.compliance = this.linear ? null : options.compliance === undefined ? COMPLIANCE_ILLUSTRATIVE : options.compliance;
    this.rearSteerShare = options.rearSteerShare ?? 0;
    this.terms = { ...ALL_TERMS, ...options.terms };
    this.wheelInertia = new Float64Array(WHEELS).fill(options.wheelInertia ?? WHEEL_SPIN_INERTIA);
    const spec = chassis.spec;
    const driven = [spec.front.axle.driven, spec.rear.axle.driven] as const;
    const front = driven[0] && driven[1] ? spec.longitudinal.driveFront : driven[0] ? 1 : 0;
    this.driveShare = [driven[0] ? front : 0, driven[1] ? 1 - front : 0];
    this.drivenWheels = (driven[0] ? 2 : 0) + (driven[1] ? 2 : 0);
    this.diffOnAxle = [spec.front.axle.diff === 'axle', spec.rear.axle.diff === 'axle'];
    for (let i = 0; i < WHEELS; i++) {
      const c = chassis.corners[i]!;
      // The loaded radius at rest: the wheel rolls on it (the tyre's own rolling radius is a little larger).
      this.rEff[i] = options.radius ? options.radius[i]! : c.restWheelZM;
      this.staticN[i] = c.staticN;
    }
    this.place(0, 0, 0, 0, 0);
    this.restToe.set(this.sim.out.toe);
    this.restCamber.set(this.sim.out.camberRoad);
    const paths = options.paths;
    if (paths && (paths.left || paths.right)) {
      this.ground = chassis.corners.map((c) => {
        const profile = paths[c.side];
        const r = c.tyre.freeRadiusM;
        return profile ? new RoadBuffer(profile, r, patchLengthM(r, r - c.restWheelZM)) : null;
      });
      this.place(0, 0, 0, 0, 0);
    }
  }

  /** The road under each wheel where the car stands now: height and its rate into the body's model, slope for the tyres. */
  private readGround(): void {
    const g = this.ground;
    if (!g) return;
    const c = this.chassis.corners;
    const cs = Math.cos(this.yaw);
    const sn = Math.sin(this.yaw);
    for (let i = 0; i < WHEELS; i++) {
      const road = g[i];
      if (!road) continue;
      const k = c[i]!;
      const x = this.x + k.x * cs - k.y * sn;
      const slope = road.slopeAt(x);
      this.sim.road[i] = road.heightAt(x);
      this.sim.roadRate[i] = slope * (this.u * cs - this.v * sn - this.r * (k.x * sn + k.y * cs));
      this.tanSlope[i] = slope;
      this.sim.slope[i] = slope * cs;
    }
  }

  /**
   * Puts the car at rest on its wheels at (x, y) heading `yaw`, moving at `u` m/s with yaw rate `r`, the wheels rolling
   * with it and the tyres undeflected. The steer and the drive stay. Off the flat the wheels stand on the road and the
   * body at the mean height of the four, level; it settles from there.
   */
  place(x: number, y: number, yaw: number, u: number, r: number): void {
    this.sim.reset();
    this.x = x;
    this.y = y;
    this.yaw = yaw;
    this.u = u;
    this.v = 0;
    this.r = r;
    this.t = 0;
    this.ax = 0;
    this.ay = u * r;
    this.yawAcc = 0;
    const c = this.chassis.corners;
    for (let i = 0; i < WHEELS; i++) {
      this.states[i]!.ux = 0 as Metres;
      this.states[i]!.uy = 0 as Metres;
      this.bus.omega[i] = (u - r * c[i]!.y) / this.rEff[i]!;
      this.bus.angle[i] = 0;
      this.bus.fx[i] = this.bus.fy[i] = this.bus.mz[i] = 0;
    }
    if (this.ground) {
      this.readGround();
      for (let i = 0; i < WHEELS; i++) {
        this.sim.pos[3 + i]! += this.sim.road[i]!;
        this.sim.pos[0]! += this.sim.road[i]! / WHEELS;
        this.bus.omega[i]! *= Math.hypot(1, this.sim.slope[i]!);
      }
    }
    this.sim.ay = this.ay;
    this.sim.v = u;
    this.sim.observe();
  }

  /** The stub drive: acceleration `a` (m/s²) asked of the car as torques on the driven hubs or on the brakes. */
  setDrive(a: number): void {
    this.accel = a;
    const m = this.chassis.massKg;
    const lon = this.chassis.spec.longitudinal;
    for (let i = 0; i < WHEELS; i++) {
      const k = this.chassis.corners[i]!.axle;
      const r = this.rEff[i]!;
      if (a >= 0) {
        this.bus.driveNm[i] = this.drivenWheels > 0 ? (m * a * r * this.driveShare[k]) / 2 : 0;
        this.bus.brakeNm[i] = 0;
      } else {
        this.bus.driveNm[i] = 0;
        this.bus.brakeNm[i] = (m * -a * r * (k === 0 ? lon.brakeFront : 1 - lon.brakeFront)) / 2;
      }
    }
  }

  /** Steer of wheel i: the driver's, the toe at its travel and the compliance from its last side force. */
  private steerOf(i: number): number {
    const c = this.chassis.corners[i]!;
    const o = this.sim.out;
    const k = c.axle;
    const driver = k === 0 ? this.steer : this.steer * this.rearSteerShare;
    // The linear limit holds the design toe: no bump or roll steer.
    const toe = this.linear ? 0 : this.terms.rollSteer ? o.toe[i]! : this.restToe[i]!;
    let comp = 0;
    const cm = this.compliance;
    if (cm) {
      const cap = cm.limitG * this.staticN[i]!;
      const fy = Math.max(-cap, Math.min(cap, this.bus.fy[i]!));
      comp = (k === 0 ? -1 : 1) * cm.steerPerN[k] * fy;
    }
    this.complianceSteer[i] = comp;
    return driver + (c.side === 'left' ? -toe : toe) + comp;
  }

  /** ChassisPort: loads, wheel-centre velocities in each wheel's heading, camber to the road, radii, surfaces. */
  preStep(bus: WheelBus): void {
    const o = this.sim.out;
    const c = this.chassis.corners;
    this.readGround();
    for (let i = 0; i < WHEELS; i++) {
      const k = c[i]!;
      const d = this.steerOf(i);
      this.delta[i] = d;
      const vx = this.u - this.r * k.y;
      const vy = this.v + this.r * k.x;
      const cs = Math.cos(d);
      const sn = Math.sin(d);
      if (this.ground) {
        const tan = this.tanSlope[i]! * Math.cos(this.yaw + d);
        this.alongSlope[i] = Math.sqrt(1 + tan * tan);
      }
      bus.vx[i] = (vx * cs + vy * sn) * this.alongSlope[i]!;
      bus.vy[i] = -vx * sn + vy * cs;
      bus.fz[i] = o.fz[i]!;
      bus.camber[i] = this.linear ? 0 : this.terms.camberOnRoll ? o.camberRoad[i]! : this.restCamber[i]!;
      bus.rEff[i] = this.rEff[i]!;
      bus.surfaceMu[i] = this.sim.surfaceMu[i]!;
    }
    this.heat?.onRoad(bus);
  }

  /**
   * The tyre pass: each wheel's forces from its spin and velocity at the start of the step, on `bus`. A drivetrain's
   * VehicleStep calls it in place of its own longitudinal pass (ChassisPort.tyrePass), so the tyres turn the car too.
   */
  tyrePass(bus: WheelBus, dt: number): void {
    const c = this.chassis.corners;
    const lin = this.linear;
    for (let i = 0; i < WHEELS; i++) {
      if (lin) {
        const vref = Math.max(LINEAR_VMIN, Math.abs(bus.vx[i]!));
        const on = bus.fz[i]! > 0 ? 1 : 0;
        const r = bus.rEff[i]!;
        bus.fx[i] = (on * lin.longitudinal * (bus.omega[i]! * r - bus.vx[i]!)) / vref;
        bus.dFxdOmega[i] = (on * lin.longitudinal * r) / vref;
        bus.fy[i] = -on * lin.cornering[c[i]!.axle] * (bus.vy[i]! / vref);
        bus.mz[i] = 0;
        this.alpha[i] = Math.atan2(bus.vy[i]!, vref);
        continue;
      }
      const side = c[i]!.side;
      const f = this.force;
      stepTyre(this.heat ? this.heat.tyre(i) : this.tyres[i < 2 ? 0 : 1], side, this.states[i]!, bus.omega[i]! as WheelRadPerS, bus.rEff[i]! as Metres, bus.vx[i]! as MetresPerS, bus.vy[i]! as MetresPerS, bus.fz[i]! as Newtons, inclinationOf(side, bus.camber[i]! as Radians), bus.surfaceMu[i]!, dt as Seconds, f, this.plough[i]);
      bus.fx[i] = f.fx;
      bus.fy[i] = f.fy;
      bus.mz[i] = f.mz;
      bus.dFxdOmega[i] = f.dFxdOmega;
      this.alpha[i] = f.alpha;
    }
  }

  /** ChassisPort: the forces into the car's frame, the body through ChassisSim, the car along the plane. */
  postStep(bus: WheelBus, dt: number): void {
    const ch = this.chassis;
    const c = ch.corners;
    const sim = this.sim;
    const o = sim.out;
    const m = ch.massKg;
    const rl = ch.spec.longitudinal.roadLoad;
    const u = this.u;
    const dir = u > 0 ? 1 : u < 0 ? -1 : 0;
    // Rolling resistance in the patches, shared by load along each wheel's heading; the drag on the body (as
    // wheel-forces.ts shares the road load).
    const rolling = dir === 0 ? 0 : -dir * (roadLoadN(rl, u as MetresPerS, 0 as Radians) - aeroDragN(rl, u as MetresPerS));
    let load = 0;
    for (let i = 0; i < WHEELS; i++) load += bus.fz[i]!;
    let sumX = 0;
    let sumY = 0;
    let moment = 0;
    o.axlePropNm[0] = 0;
    o.axlePropNm[1] = 0;
    const cosYaw = Math.cos(this.yaw);
    const sinYaw = Math.sin(this.yaw);
    for (let i = 0; i < WHEELS; i++) {
      const k = c[i]!;
      const d = this.delta[i]!;
      const cs = Math.cos(d);
      const sn = Math.sin(d);
      const roll = load > 0 ? (rolling * bus.fz[i]!) / load : 0;
      const fx = bus.fx[i]! + roll;
      const fy = bus.fy[i]!;
      const along = this.alongSlope[i]!;
      // The normal force leaning back along the road, down the slope.
      const lean = this.tanSlope[i]! * bus.fz[i]!;
      const FX = fx * along * cs - fy * sn - lean * cosYaw;
      const FY = fx * along * sn + fy * cs + lean * sinYaw;
      o.fx[i] = FX;
      o.fy[i] = FY;
      // For the anti-geometry, each part of the force along the wheel through the point that holds its torque: the
      // drive as its differential holds it, the brake as the calliper holds it (the whole brake torque while the wheel
      // turns, what holds it while the brake stands it still), and the rest, the rolling resistance and what spins the
      // wheel up or down, at the wheel centre, since the hub's bearing passes no torque.
      const r = bus.rEff[i]!;
      const w = bus.omega[i]!;
      const residual = (fx - bus.driveNm[i]! / r) * along * cs;
      const brake = (bus.brakeNm[i]! / r) * along;
      o.driveN[i] = (bus.driveNm[i]! / r) * along * cs;
      o.brakeN[i] = w !== 0 ? -Math.sign(w) * brake * cs : Math.max(-brake, Math.min(brake, residual));
      o.rollingN[i] = FX - o.driveN[i]! - o.brakeN[i]!;
      if (this.diffOnAxle[k.axle]) o.axlePropNm[k.axle]! += bus.driveNm[i]! / ch.spec.longitudinal.finalDrive;
      sumX += FX;
      sumY += FY;
      moment += k.x * FY - k.y * FX + (this.linear || !this.terms.aligning ? 0 : bus.mz[i]!);
    }
    const drag = -dir * aeroDragN(rl, u as MetresPerS);
    o.dragN = drag as Newtons;
    o.propNm = (o.axlePropNm[0] + o.axlePropNm[1]) as NewtonMetres;
    this.ax = (sumX + drag) / m;
    this.ay = sumY / m;
    this.yawAcc = moment / ch.inertia.izz;
    sim.ax = this.ax;
    sim.ay = this.ay;
    sim.v = u;
    sim.step(dt);
    // The plane, semi-implicit as the body: speeds first, then the position with the new ones.
    const du = this.ax + this.v * this.r;
    const dv = this.ay - this.u * this.r;
    this.u += dt * du;
    this.v += dt * dv;
    this.r += dt * this.yawAcc;
    this.yaw += dt * this.r;
    const cy = Math.cos(this.yaw);
    const sy = Math.sin(this.yaw);
    this.x += dt * (this.u * cy - this.v * sy);
    this.y += dt * (this.u * sy + this.v * cy);
    this.t += dt;
    this.heat?.after(bus, dt);
  }

  /** One whole step of `dt` seconds with the stub drive: chassis, tyres, wheels, body and plane. */
  step(dt: number): void {
    if (this.sim.rolledOver) return;
    const bus = this.bus;
    this.preStep(bus);
    this.tyrePass(bus, dt);
    stepWheels(bus, this.wheelInertia, dt as Seconds);
    this.postStep(bus, dt);
  }

  /** Side slip of the centre of mass, rad (positive: the velocity points left of the heading). */
  get sideSlip(): number {
    return Math.atan2(this.v, Math.abs(this.u));
  }

  /** Planar state, the body's positions and velocities, the wheels' spin, the tyres' deflections and their heat. */
  snapshotSize(): number {
    return 7 + 2 * CHASSIS_DOF + 4 * WHEELS + (this.heat?.snapshotSize() ?? 0);
  }

  snapshot(out: Float64Array, offset: number): void {
    const s = [this.x, this.y, this.yaw, this.u, this.v, this.r, this.t];
    for (let k = 0; k < 7; k++) out[offset + k] = s[k]!;
    out.set(this.sim.pos, offset + 7);
    out.set(this.sim.vel, offset + 7 + CHASSIS_DOF);
    const w = offset + 7 + 2 * CHASSIS_DOF;
    for (let i = 0; i < WHEELS; i++) {
      out[w + i] = this.bus.omega[i]!;
      out[w + WHEELS + i] = this.bus.angle[i]!;
      out[w + 2 * WHEELS + i] = this.states[i]!.ux;
      out[w + 3 * WHEELS + i] = this.states[i]!.uy;
    }
    this.heat?.snapshot(out, w + 4 * WHEELS);
  }

  restore(from: Float64Array, offset: number): void {
    [this.x, this.y, this.yaw, this.u, this.v, this.r, this.t] = Array.from(from.subarray(offset, offset + 7)) as [number, number, number, number, number, number, number];
    this.sim.pos.set(from.subarray(offset + 7, offset + 7 + CHASSIS_DOF));
    this.sim.vel.set(from.subarray(offset + 7 + CHASSIS_DOF, offset + 7 + 2 * CHASSIS_DOF));
    const w = offset + 7 + 2 * CHASSIS_DOF;
    for (let i = 0; i < WHEELS; i++) {
      this.bus.omega[i] = from[w + i]!;
      this.bus.angle[i] = from[w + WHEELS + i]!;
      this.states[i]!.ux = from[w + 2 * WHEELS + i]! as Metres;
      this.states[i]!.uy = from[w + 3 * WHEELS + i]! as Metres;
    }
    this.heat?.restore(from, w + 4 * WHEELS);
    this.readGround();
    this.sim.observe();
  }
}

/** The bicycle model of a chassis with constant cornering stiffness per tyre (the linear limit's closed forms). */
export interface BicycleModel {
  /** Understeer gradient W_f/C_f − W_r/C_r, rad per g (axle weights in N, axle stiffnesses in N/rad). */
  gradient: number;
  /** Characteristic polynomial s² + B·s + C of the yaw rate at speed u (Allen et al., SAE 2003-01-0966), its natural
   *  frequency, rad/s, and damping ratio. */
  B: number;
  C: number;
  omegaN: number;
  zeta: number;
  /** Steady yaw rate per radian of steer at u, 1/s. */
  yawGain: number;
}

export function bicycleModel(chassis: Chassis, tyres: LinearTyres, u: number): BicycleModel {
  const m = chassis.massKg;
  const iz = chassis.inertia.izz;
  const { a, b, wheelbaseM: L } = chassis;
  const cf = 2 * tyres.cornering[0];
  const cr = 2 * tyres.cornering[1];
  const wf = (m * G * b) / L;
  const wr = (m * G * a) / L;
  const gradient = wf / cf - wr / cr;
  const B = (cf + cr) / (m * u) + (a * a * cf + b * b * cr) / (iz * u);
  const C = (cf * cr * L * L) / (m * iz * u * u) + (b * cr - a * cf) / iz;
  const omegaN = Math.sqrt(C);
  return { gradient, B, C, omegaN, zeta: B / (2 * omegaN), yawGain: u / (L + (gradient * u * u) / G) };
}
