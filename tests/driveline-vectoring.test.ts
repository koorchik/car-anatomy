// Axles with a clutch for each wheel (stage V1c; drivetrains plan, «Тести» 8): where a turn lets the outer clutch push
// its wheel, by the formula (vectoring-limits.ts) and by the core on a kinematic turn; what the two units do to the
// wheels' torques; and the control that asks for a yaw moment. The figures come from the drivetrains research, §4.2, §6.7
// and §11. The car under the devices is the WRX STI, so that both units are compared on one car; the Focus RS drives with
// its own record (stage V4d) where the turn's signs are checked.
import { describe, expect, it } from 'vitest';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { fourWheelDrive } from '../src/data/driveline-drive.ts';
import { carById } from '../src/data/cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { superpositionMinRadius, twinClutchMargin, twinClutchNoDrive, withFrontSlip, type TwinClutchGeometry } from '../src/drive-layout/vectoring-limits.ts';
import { awdDriveOf, awdVehicle, FRONT, REAR, REAR_HALFSHAFTS, REAR_SHAFT } from '../src/drivetrain/awd.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import {
  SHARE_PER_G, targetShare, targetYawNm, VectoringControl, vectoringBodyOf, YAW_PER_TURN, type VectoringInput,
} from '../src/drivetrain/control/vectoring.ts';
import { carDriveOf } from '../src/drivetrain/car-model.ts';
import { CLUTCH, CRANK, DISC, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { TurningChassis } from '../src/drivetrain/diff-rig.ts';
import {
  awdCarOf, driveCarOf, drivelineDrive, drivelineOfAwdCar, drivelineOfDriveCar, THROUGH_SHAFT, twoAxleDrive, type AxleDevice, type Driveline, type DrivelineRecords, type TwoAxleDrive,
} from '../src/drivetrain/driveline.ts';
import { DIFF_CASE, SIDE_LEFT, SIDE_RIGHT } from '../src/drivetrain/final-drive.ts';
import { setSideClutches, type SuperpositionDef, type TwinClutchDef } from '../src/drivetrain/vectoring-axle.ts';
import { setState, stateOf } from '../src/shared/state.ts';
import { G, Metres, MetresPerS, MetresPerS2, NewtonMetres, PerMetre, Radians, Seconds } from '../src/shared/units.ts';
import { longitudinalSpec } from '../src/vehicle/longitudinal.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';

const H = 1 / 3000;
/** The Focus RS by its records: 1.8 % [secondary], and Ford's rear track and wheelbase [primary]. */
const RS = carById('ford-focus-rs-mk3')!.body;
const TWIN = drivelineById('ford-focus-rs-mk3')!.rear!.device as TwinClutchDef;
const FOCUS: TwinClutchGeometry = { overspeed: TWIN.overspeed, trackM: RS.trackRearM, wheelbaseM: RS.wheelbaseM };
/** Audi's sport differential: 10 % faster than the case, 1800 N·m between the wheels [primary]. */
const SPORT: SuperpositionDef = { kind: 'superposition', ratio: 0.1, maxDeltaNm: NewtonMetres(1800) };

const records = (change: Partial<Driveline> = {}): DrivelineRecords => {
  const { car, awd, gearbox, map } = buildAwdDrive('subaru-wrx-sti-va');
  return { car, driveline: { ...drivelineOfAwdCar(awd), ...change }, gearbox, map };
};
const on = (device: AxleDevice): TwoAxleDrive => {
  const own = records().driveline;
  return twoAxleDrive(records({ link: THROUGH_SHAFT, front: { ...own.front!, device: { kind: 'open' } }, rear: { ...own.rear!, device } }));
};
const DRIVES = { twin: on(TWIN), sport: on(SPORT) };
/** The same two clutches on the front axle, driven from the rear one. */
const FRONT_TWIN = twoAxleDrive(records({ link: THROUGH_SHAFT, front: { ...records().driveline.front!, device: TWIN }, rear: { ...records().driveline.rear!, device: { kind: 'open' } } }));

/** The car on a left turn of radius R through the middle of its rear axle, on the Focus RS's track and wheelbase. */
class Turn {
  readonly radius: number;
  /** Mean yaw moment of the rear tyres' own forces over the last mean(), (F_right − F_left)·t/2, N·m. */
  yawNm = 0;
  readonly veh: VehicleStep;
  readonly chassis: TurningChassis;
  readonly springs: [number, number];

  constructor(drive: TwoAxleDrive, radius: number) {
    this.radius = radius;
    this.chassis = new TurningChassis({ ...longitudinalSpec(drive.car), wheelbaseM: FOCUS.wheelbaseM }, FOCUS.trackM, FOCUS.trackM);
    this.chassis.frontAhead = true;
    this.chassis.curvature = PerMetre(1 / radius);
    this.veh = awdVehicle(drive, this.chassis);
    this.springs = REAR_HALFSHAFTS.map((id) => drive.core.springs.ids.indexOf(id)) as [number, number];
  }

  /** Mean torque each rear halfshaft gave its wheel over `seconds`, inner and outer, N·m. */
  mean(seconds: number, before?: () => void): [number, number] {
    const n = Math.round(seconds / H);
    const sum: [number, number] = [0, 0];
    this.yawNm = 0;
    const { fx } = this.veh.bus;
    for (let i = 0; i < n; i++) {
      before?.();
      this.veh.step(H);
      this.yawNm += ((fx[RR]! - fx[RL]!) * FOCUS.trackM) / 2 / n;
      for (const k of [0, 1] as const) sum[k] += this.veh.solver.springApplied[this.springs[k]]! / n;
    }
    return sum;
  }

  /** Already rolling at v with the drivetrain at the wheels' speed, in neutral. */
  roll(v: number): this {
    this.chassis.v = MetresPerS(v);
    this.chassis.preStep(this.veh.bus);
    const { bus, solver } = this.veh;
    for (const i of [FL, FR, RL, RR] as const) bus.omega[i] = bus.vx[i]! / bus.rEff[i]!;
    const mean = (bus.omega[FL]! + bus.omega[FR]!) / 2;
    const { core } = solver;
    // Rigid on the front wheels: the through shaft, the housing and the sides go with them until the tyres say otherwise.
    core.coords.forEach((id, k) => {
      solver.phiDot[k] = id === CRANK || id === DISC ? 0 : id.includes('shaft') || id.includes('prop') || id.includes('pinion') ? mean * 3.9 : mean;
    });
    return this;
  }

  /** The launch of the rigs: the engine held at 2000 rpm in first, the clutch closing over 1.5 s; then until the surge has died down. */
  drive(gears: TwoAxleDrive['gears']): this {
    const s = this.veh.solver;
    const w = (2000 * Math.PI) / 30;
    s.drive[memberIndex(s.core, CRANK)] = w;
    s.core.coords.forEach((id, k) => {
      if (id === CRANK || id === DISC) s.phiDot[k] = w;
    });
    s.command[elementIndex(s.core, gears[0]!.element)] = 600;
    const clutch = elementIndex(s.core, CLUTCH);
    this.mean(4, () => (s.command[clutch] = Math.min(1, this.veh.time / 1.5)));
    return this;
  }
}

describe('the limits of a turn (vectoring-limits.ts)', () => {
  it.each([
    // Research §11, item 2: overspeed, track, wheelbase, and the interval in which the outer clutch cannot drive.
    [0.027, 1.6, 2.8, 6.0, 23.2],
    [0.017, 1.6, 2.8, 5.3, 41],
    [0.018, 1.556, 2.648, 4.8, 38],
    [0.02, 1.556, 2.648, 4.9, 33.6],
    // The Focus RS on Ford's own rear track and wheelbase, by the figure of its record and by the second one in print.
    [0.018, 1.539, 2.647, 4.9, 37.5],
    [0.02, 1.539, 2.647, 5.01, 33.1],
  ])('overspeed %f, track %f m, wheelbase %f m: no drive from %f to %f m', (overspeed, trackM, wheelbaseM, from, to) => {
    const g = { overspeed, trackM: Metres(trackM), wheelbaseM: Metres(wheelbaseM) };
    const gap = twinClutchNoDrive(g)!;
    expect(Math.abs(gap.from - from)).toBeLessThan(0.05);
    expect(Math.abs(gap.to / to - 1)).toBeLessThan(0.01);
    // They are the roots of f itself, not only of its square, and f changes sign at each.
    for (const root of [gap.from, gap.to]) expect(Math.abs(twinClutchMargin(g, root))).toBeLessThan(1e-9);
    expect([0.9 * gap.from, 1.1 * gap.from, 0.9 * gap.to, 1.1 * gap.to].map((R) => Math.sign(twinClutchMargin(g, Metres(R))))).toEqual([1, -1, -1, 1]);
  });

  it('without overspeed there is no upper end; with enough of it no gap at all', () => {
    const level = twinClutchNoDrive({ ...FOCUS, overspeed: 0 })!;
    // √(R² + L²) = R + t/2 at R = (L² − t²/4)/t.
    expect(level.from).toBeCloseTo((FOCUS.wheelbaseM ** 2 - FOCUS.trackM ** 2 / 4) / FOCUS.trackM, 9);
    expect(level.to).toBe(Number.POSITIVE_INFINITY);
    expect(twinClutchNoDrive({ ...FOCUS, overspeed: 0.05 })).toBeNull();
    for (let R = 1; R < 200; R += 0.5) expect(twinClutchMargin({ ...FOCUS, overspeed: 0.05 }, Metres(R))).toBeGreaterThan(0);
  });

  it('front tyres that pull shrink the interval from both ends', () => {
    const [own, slipping] = [twinClutchNoDrive(FOCUS)!, twinClutchNoDrive(withFrontSlip(FOCUS, 0.01))!];
    expect(slipping.from).toBeGreaterThan(own.from);
    expect(slipping.to).toBeLessThan(own.to);
  });

  it('a stage 10 % faster than the case drives the outer wheel in any turn wider than five tracks', () => {
    expect(superpositionMinRadius(0.1, Metres(1.55))).toBeCloseTo(7.75, 9);
  });
});

describe('a kinematic turn with the front axle on its own path', () => {
  it('turns the front wheels at √(R² + L²) in the mean, the rear ones at R', () => {
    const turn = new Turn(DRIVES.twin, 6);
    turn.chassis.v = MetresPerS(6);
    const bus = turn.veh.bus;
    turn.chassis.preStep(bus);
    expect((bus.vx[FL]! + bus.vx[FR]!) / 2).toBeCloseTo(Math.hypot(6, FOCUS.wheelbaseM), 9);
    expect([bus.vx[RL]!, bus.vx[RR]!]).toEqual([6 - FOCUS.trackM / 2, 6 + FOCUS.trackM / 2].map((x) => expect.closeTo(x, 9)));
    // The yaw rate is 1 rad/s, so along the steered wheels it adds ±(t/2)·cos δ.
    expect(bus.vx[FR]! - bus.vx[FL]!).toBeCloseTo((FOCUS.trackM * 6) / Math.hypot(6, FOCUS.wheelbaseM), 9);
  });
});

describe('two clutches with a faster housing', () => {
  /**
   * Outer halfshaft torque with the car rolling in neutral and 10 N·m in the clutch: some 30 N at the tyre, whose slip
   * then moves the roots by far less than 2 %.
   */
  const light = (radius: number): number => {
    const turn = new Turn(DRIVES.twin, radius).roll(8);
    setSideClutches(turn.veh.solver, TWIN, NewtonMetres(0), NewtonMetres(10), REAR);
    turn.mean(1);
    return turn.mean(0.3)[1];
  };

  it.each([['lower', 0], ['upper', 1]] as const)('the outer clutch changes from driving to braking at the %s root', (_, which) => {
    const gap = twinClutchNoDrive(FOCUS)!;
    const root = which === 0 ? gap.from : gap.to;
    const inside = which === 0 ? 1 : -1;
    expect(light(root * (1 + 0.02 * inside))).toBeLessThan(0);
    expect(light(root * (1 - 0.02 * inside))).toBeGreaterThan(0);
  });

  it.each([[50, 1], [15, -1], [4, 1]])('pulling away at R = %i m, the outer clutch turns its wheel the way of %i', (radius, sign) => {
    const turn = new Turn(DRIVES.twin, radius);
    setSideClutches(turn.veh.solver, TWIN, NewtonMetres(0), NewtonMetres(150), REAR);
    turn.drive(DRIVES.twin.gears);
    const [inner, outer] = turn.mean(0.5);
    expect(turn.chassis.v).toBeGreaterThan(1);
    expect(Math.sign(outer)).toBe(sign);
    expect(Math.abs(outer)).toBeGreaterThan(20);
    expect(Math.abs(inner)).toBeLessThan(5);
    // The moment on the car, from the tyres' own forces: into the turn or against it.
    expect(Math.sign(turn.yawNm)).toBe(sign);
    expect(Math.abs(turn.yawNm)).toBeGreaterThan(50);
  });

  it.each([[50, 1], [15, -1], [4, 1]])('the Focus RS itself pulls away at R = %i m the same way, %i', (radius, sign) => {
    const drive = fourWheelDrive('ford-focus-rs-mk3') as TwoAxleDrive;
    const turn = new Turn(drive, radius);
    setSideClutches(turn.veh.solver, TWIN, NewtonMetres(0), NewtonMetres(150), REAR);
    turn.drive(drive.gears);
    const outer = turn.mean(0.5)[1];
    expect(Math.sign(outer)).toBe(sign);
    expect(Math.abs(outer)).toBeGreaterThan(20);
    expect(Math.sign(turn.yawNm)).toBe(sign);
  });

  it('a slipping clutch gives its wheel its capacity, whatever the other one holds', () => {
    const turn = new Turn(DRIVES.twin, 200);
    setSideClutches(turn.veh.solver, TWIN, NewtonMetres(60), NewtonMetres(140), REAR);
    turn.drive(DRIVES.twin.gears);
    const [inner, outer] = turn.mean(0.5);
    // Both still slip: 1.8 % less the 0.39 % by which the outer wheel's path is the longer.
    expect(inner).toBeCloseTo(60, 0);
    expect(outer).toBeCloseTo(140, 0);
  });

  it('with both clutches open the axle only rolls', () => {
    const turn = new Turn(DRIVES.twin, 50);
    turn.drive(DRIVES.twin.gears);
    for (const t of turn.mean(0.5)) expect(Math.abs(t)).toBeLessThan(2);
    expect(turn.chassis.v).toBeGreaterThan(1);
  });
});

describe('a differential with superposition stages', () => {
  it.each([[10, 1], [6, -1]])('at R = %i m the outer clutch turns its wheel the way of %i: the limit is t/(2·0.1) = 7.8 m', (radius, sign) => {
    const turn = new Turn(DRIVES.sport, radius);
    setSideClutches(turn.veh.solver, SPORT, NewtonMetres(0), NewtonMetres(200), REAR);
    turn.drive(DRIVES.sport.gears);
    const [inner, outer] = turn.mean(0.5);
    expect(Math.sign(outer - inner)).toBe(sign);
    expect(Math.abs(Math.abs(outer - inner) - 200)).toBeLessThan(2);
  });

  it('takes the stage\'s extra 10 % off the case: T_l + T_r = T_case − 0.1·T_c', () => {
    const turn = new Turn(DRIVES.sport, 20);
    const s = turn.veh.solver;
    setSideClutches(s, SPORT, NewtonMetres(0), NewtonMetres(400), REAR);
    turn.drive(DRIVES.sport.gears);
    const shaft = s.core.springs.ids.indexOf(REAR_SHAFT);
    let [tCase, n] = [0, 0];
    const [inner, outer] = turn.mean(0.5, () => {
      // The final drive's loss is counted on the halfshafts' torque.
      const half = Math.abs(s.springApplied[turn.springs[0]]! + s.springApplied[turn.springs[1]]!);
      const { ratio, efficiency } = DRIVES.sport.rear;
      tCase += s.springApplied[shaft]! * ratio - ((1 - efficiency) / efficiency) * half;
      n++;
    });
    expect(Math.abs(inner + outer - (tCase / n - 0.1 * 400))).toBeLessThan(3);
  });

  it('with both clutches open is an open differential', () => {
    const turn = new Turn(DRIVES.sport, 10);
    turn.drive(DRIVES.sport.gears);
    const [inner, outer] = turn.mean(0.5);
    expect(Math.abs(outer - inner)).toBeLessThan(1);
  });

  it('never lets the wheels differ by more than its limit, however much moment is asked and wherever the clutch locks', () => {
    for (const radius of [6, 7.9, 12, 60]) {
      const turn = new Turn(DRIVES.sport, radius);
      const s = turn.veh.solver;
      const control = new VectoringControl(s, SPORT, vectoringBodyOf(DRIVES.sport.car), REAR);
      const input: VectoringInput = { v: MetresPerS(0), ax: MetresPerS2(0), ay: MetresPerS2(0), steerRad: Radians(0), driveNm: NewtonMetres(0) };
      let worst = 0;
      let highest = 0;
      const step = (): void => {
        input.v = MetresPerS(Math.max(1, turn.chassis.v));
        input.ay = MetresPerS2(3 * G);
        control.step(s, Seconds(H), input);
        highest = Math.max(highest, s.command[elementIndex(s.core, `${REAR}side-clutch-right`)]!);
        worst = Math.max(worst, Math.abs(s.springApplied[turn.springs[1]]! - s.springApplied[turn.springs[0]]!));
      };
      const w = (2000 * Math.PI) / 30;
      s.drive[memberIndex(s.core, CRANK)] = w;
      s.command[elementIndex(s.core, DRIVES.sport.gears[0]!.element)] = 600;
      turn.mean(2.5, () => {
        s.command[elementIndex(s.core, CLUTCH)] = Math.min(1, turn.veh.time / 1.5);
        step();
      });
      expect(highest, `R ${radius}`).toBeLessThanOrEqual(SPORT.maxDeltaNm);
      expect(worst, `R ${radius}`).toBeLessThanOrEqual(1.005 * SPORT.maxDeltaNm);
      if (radius >= 12) expect(worst, `R ${radius}`).toBeGreaterThan(0.9 * SPORT.maxDeltaNm);
    }
  });

  it('works on the one driven axle of a DriveCar too, a transaxle\'s included', () => {
    for (const id of ['bmw-m3-e30', 'civic-type-r-fk8'] as const) {
      const { car, drive, gearbox, map } = buildCarDrive(id);
      const line = drivelineOfDriveCar(drive);
      const axle = line.driven as 'front' | 'rear';
      const cd = drivelineDrive({ car, gearbox, map, driveline: { ...line, [axle]: { ...line[axle]!, device: SPORT } } });
      expect(cd.core.elements.ids).toEqual(expect.arrayContaining(['side-clutch-left', 'side-clutch-right']));
      expect(cd.core.n, id).toBe(buildCarDrive(id, { differential: { kind: 'open' } }).core.n);
    }
  });
});

describe('the control', () => {
  const body = vectoringBodyOf(DRIVES.twin.car);
  const at = (o: Partial<VectoringInput>): VectoringInput => ({ v: MetresPerS(20), ax: MetresPerS2(0), ay: MetresPerS2(0), steerRad: Radians(0), driveNm: NewtonMetres(0), ...o });
  /** The steer angle at which a neutral car makes this turn. */
  const neutral = (ay: number, v = 20): number => (ay * body.wheelbaseM) / v ** 2;

  it('asks for a moment into the turn, more when the car runs wide, the other way when the driver steers against it', () => {
    const ay = 0.6 * G;
    const asSteered = targetYawNm(body, at({ ay: MetresPerS2(ay), steerRad: Radians(neutral(ay)) }));
    expect(asSteered).toBeCloseTo(body.massKg * body.wheelbaseM * YAW_PER_TURN * ay, 6);
    expect(targetYawNm(body, at({ ay: MetresPerS2(ay), steerRad: Radians(1.3 * neutral(ay)) }))).toBeGreaterThan(asSteered);
    expect(targetYawNm(body, at({ ay: MetresPerS2(ay), steerRad: Radians(-neutral(ay)) }))).toBeLessThan(0);
    // Left and right alike, and nothing on the straight or in reverse.
    expect(targetYawNm(body, at({ ay: MetresPerS2(-ay), steerRad: Radians(-neutral(ay)) }))).toBeCloseTo(-asSteered, 9);
    expect(targetYawNm(body, at({}))).toBe(0);
    expect(targetYawNm(body, at({ v: MetresPerS(-5), ay: MetresPerS2(ay) }))).toBe(0);
  });

  it('gives the rear axle its share of the weight and no more than 70 % of the drive', () => {
    expect(targetShare(body, at({}))).toBeCloseTo(1 - DRIVES.twin.car.body.frontShare, 9);
    expect(targetShare(body, at({ ay: G })) - targetShare(body, at({}))).toBeCloseTo(SHARE_PER_G, 9);
    expect(targetShare(body, at({ ax: G, ay: G }))).toBeLessThanOrEqual(0.7);
    expect(targetShare(body, at({ ax: MetresPerS2(5 * G) }))).toBe(0.7);
  });

  const settled = (unit: TwinClutchDef | SuperpositionDef, input: VectoringInput): VectoringControl => {
    // Inputs well ahead of the road at both wheels, so the law alone shows.
    const s = awdVehicle(unit.kind === 'twin-clutch' ? DRIVES.twin : DRIVES.sport).solver;
    const control = new VectoringControl(s, unit, body, REAR);
    s.core.coords.forEach((_, k) => (s.phiDot[k] = s.core.P[memberIndex(s.core, REAR + DIFF_CASE) * s.core.n + k]! === 0 ? 0 : 1));
    const spin = 1.1 * (input.v / body.radiusM) / s.memberSpeed(memberIndex(s.core, REAR + DIFF_CASE));
    s.phiDot.forEach((x, k) => (s.phiDot[k] = x * spin));
    for (let i = 0; i < 6000; i++) control.step(s, Seconds(H), input);
    return control;
  };

  it('splits the twin clutch\'s share so that the difference is the moment asked, up to all of it on the outer wheel', () => {
    const input = at({ ay: MetresPerS2(0.3 * G), steerRad: Radians(neutral(0.3 * G)), driveNm: NewtonMetres(3000) });
    const c = settled(TWIN, input);
    expect(c.left + c.right).toBeCloseTo(c.share * 3000, 6);
    expect(((c.right - c.left) / body.radiusM) * (body.trackM / 2)).toBeCloseTo(c.yawNm, 6);
    const hard = settled(TWIN, at({ ay: G, steerRad: Radians(2 * neutral(G)), driveNm: NewtonMetres(1500) }));
    expect(hard.left).toBeCloseTo(0, 9);
    expect(hard.right).toBeCloseTo(hard.share * 1500, 6);
    // The overrun leaves nothing to share, and the clutches' own capacity is the limit of a hard pull.
    expect(settled(TWIN, at({ ay: G, driveNm: NewtonMetres(-500) })).right).toBe(0);
    expect(settled(TWIN, at({ ay: G, driveNm: NewtonMetres(20000) })).right).toBeCloseTo(TWIN.maxNm, 6);
  });

  it('pushes one side of the superposition unit alone, the outer one of either turn, with or without drive', () => {
    for (const driveNm of [2000, -500]) {
      const left = settled(SPORT, at({ ay: MetresPerS2(0.4 * G), steerRad: Radians(neutral(0.4 * G)), driveNm: NewtonMetres(driveNm) }));
      const right = settled(SPORT, at({ ay: MetresPerS2(-0.4 * G), steerRad: Radians(-neutral(0.4 * G)), driveNm: NewtonMetres(driveNm) }));
      expect(left.left).toBe(0);
      expect((left.right / body.radiusM) * (body.trackM / 2)).toBeCloseTo(left.yawNm, 6);
      expect([right.left, right.right]).toEqual([expect.closeTo(left.right, 9), 0]);
    }
  });

  it('comes 63 % of the way in the unit\'s lag, whatever the step', () => {
    for (const h of [H, 1 / 1000]) {
      const s = awdVehicle(DRIVES.twin).solver;
      const c = new VectoringControl(s, TWIN, body, REAR);
      for (let i = 0; i < Math.round(TWIN.lagS / h); i++) c.step(s, Seconds(h), at({ v: MetresPerS(0), driveNm: NewtonMetres(1000) }));
      expect(c.right / ((c.share * 1000) / 2)).toBeCloseTo(1 - Math.exp(-1), 6);
    }
  });

  it('lets the outer clutch go where the road under its wheel outruns the housing, instead of braking the wheel', () => {
    /** The car pulled round at 10 m/s in third, the control on what the car feels; torques of the rear wheels, N·m. */
    const round = (radius: number): { inner: number; outer: number; right: number } => {
      const turn = new Turn(DRIVES.twin, radius).roll(10);
      const s = turn.veh.solver;
      const control = new VectoringControl(s, TWIN, { ...body, trackM: FOCUS.trackM, wheelbaseM: FOCUS.wheelbaseM }, REAR);
      const input = at({ driveNm: NewtonMetres(400) });
      const third = DRIVES.twin.gears[2]!;
      s.command[elementIndex(s.core, third.element)] = 600;
      s.command[elementIndex(s.core, CLUTCH)] = 1;
      s.drive[memberIndex(s.core, CRANK)] = (10 / DRIVES.twin.radius[FL]!) * third.ratio * DRIVES.twin.awd.front.finalDrive.ratio;
      const step = (): void => {
        input.v = turn.chassis.v;
        input.ay = MetresPerS2(turn.chassis.v ** 2 / radius);
        input.steerRad = Radians(Math.atan(FOCUS.wheelbaseM / radius));
        control.step(s, Seconds(H), input);
      };
      turn.mean(3, step);
      const [inner, outer] = turn.mean(1, step);
      return { inner, outer, right: control.right };
    };
    const wide = round(80);
    expect(wide.outer).toBeGreaterThan(1.5 * wide.inner);
    expect(wide.inner).toBeGreaterThan(5);
    for (const radius of [8, 12, 20, 30]) {
      const middle = round(radius);
      expect(middle.right, `R ${radius}`).toBeLessThan(0.02 * wide.right);
      expect(middle.outer, `R ${radius}`).toBeGreaterThan(-0.02 * wide.outer);
    }
  });

  it('never turns the car out of the bend: the inner wheel gets no more than the outer one, at any radius', () => {
    // At 6 m/s the moment asked is small and the axle's share large, so the inner clutch has plenty to hold by itself
    // where the outer one lets go, or is locked with less in it than it could hold.
    const third = DRIVES.twin.gears[2]!;
    const inNm = 1200 / (third.ratio * DRIVES.twin.awd.front.finalDrive.ratio);
    for (const radius of [10, 15, 20, 30, 50, 200]) {
      const turn = new Turn(DRIVES.twin, radius).roll(6);
      const s = turn.veh.solver;
      const control = new VectoringControl(s, TWIN, { ...body, trackM: FOCUS.trackM, wheelbaseM: FOCUS.wheelbaseM }, REAR);
      const input = at({ v: MetresPerS(6), ay: MetresPerS2(36 / radius), steerRad: Radians(Math.atan(FOCUS.wheelbaseM / radius)) });
      s.command[elementIndex(s.core, third.element)] = 600;
      s.command[elementIndex(s.core, CLUTCH)] = 1;
      const step = (): void => {
        // A brake elsewhere keeps the speed: the turn is what is tested, not the pull.
        turn.chassis.v = MetresPerS(6);
        const ramp = Math.min(1, turn.veh.time / 1.5);
        input.driveNm = NewtonMetres(1200 * ramp);
        s.memberTorque[memberIndex(s.core, CRANK)] = inNm * ramp;
        control.step(s, Seconds(H), input);
      };
      turn.mean(3.5, step);
      const [inner, outer] = turn.mean(0.5, step);
      expect(control.yawNm, `R ${radius}`).toBeGreaterThan(0);
      expect(inner, `R ${radius}`).toBeGreaterThan(-1);
      expect(outer - inner, `R ${radius}`).toBeGreaterThan(-1);
      if (radius >= 50) expect(outer - inner, `R ${radius}`).toBeGreaterThan(10);
    }
  });

  /** A control on housings that turn `speed` m/s fast at the tyre, after its lag has died down. */
  const onHousing = (speed: number, input: VectoringInput, axle: 'front' | 'rear' = 'rear'): VectoringControl => {
    const drive = axle === 'rear' ? DRIVES.twin : FRONT_TWIN;
    const prefix = axle === 'rear' ? REAR : FRONT;
    const s = awdVehicle(drive).solver;
    const control = new VectoringControl(s, TWIN, vectoringBodyOf(drive.car, axle), prefix);
    const housing = memberIndex(s.core, prefix + DIFF_CASE);
    s.core.coords.forEach((_, k) => (s.phiDot[k] = s.core.P[housing * s.core.n + k]! === 0 ? 0 : 1));
    const spin = speed / control.body.radiusM / s.memberSpeed(housing);
    s.phiDot.forEach((x, k) => (s.phiDot[k] = x * spin));
    for (let i = 0; i < 6000; i++) control.step(s, Seconds(H), input);
    return control;
  };

  it('drives a car that rolls back on a hill with its front wheels spinning, and one that backs away, but not the overrun', () => {
    const half = (c: VectoringControl): number => (c.share * 1000) / 2;
    const rolling = onHousing(2, at({ v: MetresPerS(-0.3), driveNm: NewtonMetres(1000) }));
    expect(rolling.left).toBeCloseTo(0.9 * half(rolling), 6);
    for (const v of [0, -0.5, -5]) {
      const back = onHousing(v - 1, at({ v: MetresPerS(v), driveNm: NewtonMetres(-1000) }));
      expect(back.right, `v ${v}`).toBeCloseTo(half(back), 6);
    }
    expect(onHousing(10.2, at({ v: MetresPerS(10), driveNm: NewtonMetres(-1000) })).left).toBe(0);
    expect(onHousing(-10.2, at({ v: MetresPerS(-10), driveNm: NewtonMetres(1000) })).left).toBe(0);
  });

  it('on a front axle counts the longer way its wheels go', () => {
    // R = 6 m: the front axle's middle goes 9 % further than the rear one's, so a housing 5 % ahead of v outruns no wheel but the inner.
    const input = at({ v: MetresPerS(6), ay: MetresPerS2(6), steerRad: Radians(neutral(6, 6)), driveNm: NewtonMetres(1000) });
    expect(onHousing(1.05 * 6, input, 'front').right).toBe(0);
    expect(onHousing(1.4 * 6, input, 'front').right).toBeGreaterThan(100);
  });

  it('hands its state over: a restored control goes on bit for bit', () => {
    const s = awdVehicle(DRIVES.twin).solver;
    const [a, b] = [new VectoringControl(s, TWIN, body, REAR), new VectoringControl(s, TWIN, body, REAR)];
    const input = at({ ay: MetresPerS2(3), driveNm: NewtonMetres(1200) });
    for (let i = 0; i < 100; i++) a.step(s, Seconds(H), input);
    setState(b, stateOf(a));
    for (const c of [a, b]) c.step(s, Seconds(H), input);
    expect([b.left, b.right]).toEqual([a.left, a.right]);
  });

  it('drives the rear axle in the site\'s standing start, which a twin clutch left alone would not', () => {
    const run = awdDynamicRun(DRIVES.twin, { maxS: Seconds(3) });
    const { front } = records().driveline;
    const open = twoAxleDrive(records({ link: THROUGH_SHAFT, front: front!, rear: { ...records().driveline.rear!, device: { ...TWIN, maxShare: 0 } } }));
    expect(run.speeds.at(-1)!).toBeGreaterThan(1.1 * awdDynamicRun(open, { maxS: Seconds(3) }).speeds.at(-1)!);
  });
});

describe('what the record refuses', () => {
  const own = records().driveline;
  const axle = (device: AxleDevice) => ({ ...own.rear!, device });

  it('two clutches without a through shaft, on both axles or on the only one', () => {
    expect(() => twoAxleDrive(records({ rear: axle(TWIN) }))).toThrow(/through shaft/);
    expect(() => twoAxleDrive(records({ link: THROUGH_SHAFT, front: { ...own.front!, device: TWIN }, rear: axle(TWIN) }))).toThrow(/both axles/);
    const { car, drive, gearbox, map } = buildCarDrive('bmw-m3-e30');
    const line = drivelineOfDriveCar(drive);
    expect(() => drivelineDrive({ car, gearbox, map, driveline: { ...line, rear: { ...line.rear!, device: TWIN } } })).toThrow(/another driven axle/);
  });

  it('a unit without capacity, or slower than its wheels', () => {
    expect(() => on({ ...TWIN, maxNm: NewtonMetres(0) })).toThrow(/capacity/);
    expect(() => on({ ...TWIN, overspeed: -0.01 })).toThrow(/slower/);
    expect(() => on({ ...SPORT, ratio: 0 })).toThrow(/slower/);
    expect(() => on({ ...SPORT, lagS: Seconds(0) })).toThrow(/lag/);
    expect(() => on({ ...TWIN, maxShare: 1.2 })).toThrow(/between 0 and 1/);
  });

  it('the same from an AwdCar of its own, and a unit beside a differential that locks', () => {
    const { car, awd, gearbox, map } = buildAwdDrive('subaru-wrx-sti-va');
    const twin = { ...awd, rear: { ...awd.rear, differential: { kind: 'open' as const }, vectoring: TWIN } };
    expect(() => awdDriveOf({ car, awd: twin, gearbox, map })).toThrow(/through shaft/);
    // A slipping centre put in the through shaft's place is refused too; an open rear differential in the clutches' is not.
    expect(() => twoAxleDrive({ ...records(), driveline: DRIVES.twin.driveline }, { centre: { device: { kind: 'open' } } })).toThrow(/through shaft/);
    expect(() => awdDriveOf({ car, awd: twin, gearbox, map }, { rearDifferential: { kind: 'open' } })).not.toThrow();
    const both = { ...awd, rear: { ...awd.rear, differential: { kind: 'plate' as const, lockDrive: 0.4, lockCoast: 0.2 }, vectoring: SPORT } };
    expect(() => awdDriveOf({ car, awd: both, gearbox, map })).toThrow(/beside it/);
    expect(() => drivelineOfAwdCar(both)).toThrow(/beside it/);
  });

  it('keeps an unconfirmed figure of the unit pointing at it, both ways', () => {
    const awd = { ...DRIVES.twin.awd, unverified: ['rear.vectoring.overspeed', 'front.differential'] };
    const line = drivelineOfAwdCar(awd);
    expect(line.unverified).toEqual(['rear.device.overspeed', 'front.device']);
    expect(awdCarOf(line).unverified).toEqual(awd.unverified);
    const { drive } = buildCarDrive('bmw-m3-e30');
    const sport = drivelineOfDriveCar({ ...drive, differential: { kind: 'open' }, vectoring: SPORT, unverified: ['vectoring.lagS'] });
    expect(sport.unverified).toEqual(['rear.device.lagS']);
    expect(driveCarOf(sport).unverified).toEqual(['vectoring.lagS']);
  });

  it('gives the records\' own builders the same core', () => {
    for (const drive of Object.values(DRIVES)) {
      const { car, awd, gearbox, map } = drive;
      expect(awdDriveOf({ car, awd, gearbox, map }).core).toEqual(drive.core);
    }
    const { car, drive, gearbox, map } = buildCarDrive('bmw-m3-e30');
    const sport = { ...drive, differential: { kind: 'open' as const }, vectoring: SPORT };
    expect(carDriveOf({ car, drive: sport, gearbox, map }).core).toEqual(drivelineDrive({ car, driveline: drivelineOfDriveCar(sport), gearbox, map }).core);
  });

  it('loses nothing on the way through the AwdCar, and another differential replaces the whole unit', () => {
    for (const drive of Object.values(DRIVES)) {
      expect(drivelineOfAwdCar(drive.awd).rear).toEqual(drive.driveline.rear);
      const plain = twoAxleDrive({ ...records(), driveline: drive.driveline }, { rearDifferential: { kind: 'open' } });
      expect(plain.core.elements.ids.filter((id) => id.includes('side-clutch'))).toEqual([]);
      expect(plain.core.members).toEqual(expect.arrayContaining(([DIFF_CASE, SIDE_LEFT, SIDE_RIGHT] as const).flatMap((id) => [FRONT + id, REAR + id])));
    }
  });
});
