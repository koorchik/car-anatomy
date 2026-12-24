// What the brakes do for the driveline (stage V2b; drivetrains plan, «Тести» 9), on the rigs of one road dimension: the
// EDL on an open axle with a wheel on ice and on the GR Yaris lifted across a diagonal (VW SSP 333), the brake vectoring
// on a kinematic turn, the heat both put into the brakes, and the control in the car's load. The yaw moment on a car
// that really turns belongs to stage V8c, where the circle is.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import { buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { AWD_RIG_STEP, AwdRig } from '../src/drivetrain/awd-rig.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import {
  BRAKE_YAW_PER_TURN, BrakeControl, brakeControlSpec, brakeYawNm, EDL_THRESHOLD, GRIP_SLIP, YAW_SLIP,
} from '../src/drivetrain/control/brakes.ts';
import { NOTHING_BETWEEN } from '../src/drivetrain/control/driveline.ts';
import { DiffRig, RIG_STEP } from '../src/drivetrain/diff-rig.ts';
import { drivelineOfAwdCar, drivelineOfDriveCar, oneAxleDrive, twoAxleDrive, type BrakeControlDef } from '../src/drivetrain/driveline.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { CrankNm, CrankRadPerS, G, KilogramSquareMetres, Metres, MetresPerS, Radians, Seconds } from '../src/shared/units.ts';
import { drivingMassKg } from '../src/vehicle/car.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { VehicleLoad, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { FL, FR, newWheelBus, RL, RR, type WheelBus } from '../src/vehicle/wheel-bus.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';
import { awdDrive, onWholeChassis, STI, YARIS } from './awd-load.ts';

const M3 = 'bmw-m3-e30';
const EDL: BrakeControlDef = { edl: true, vectoring: false };
const VECTORING: BrakeControlDef = { edl: false, vectoring: true };
const BOTH: BrakeControlDef = { edl: true, vectoring: true };
const H = 1 / 3000;

/** The M3's axle with open gears. */
function openAxle(brake: BrakeControlDef | null): DiffRig {
  const rig = new DiffRig({ build: (differential) => buildCarDrive(M3, { differential }), factory: driveCarById(M3)!.differential });
  rig.setDevice('open');
  rig.setBrakeControl(brake);
  return rig;
}

/** Means over `seconds` of what `read` gives after each step. */
function mean<K extends string>(rig: DiffRig | AwdRig, seconds: number, read: () => Record<K, number>): Record<K, number> {
  const n = Math.round(seconds / RIG_STEP);
  const sum = {} as Record<K, number>;
  for (let i = 0; i < n; i++) {
    rig.step();
    const now = read();
    for (const k in now) sum[k] = (sum[k] ?? 0) + now[k] / n;
  }
  return sum;
}

describe('the EDL on an open axle with one wheel on ice', () => {
  /** The left wheel on ice, from the clutch on; the bus's own figures over half a second in the middle of the pull. */
  const pull = (brake: BrakeControlDef | null) => {
    const rig = openAxle(brake);
    rig.setGround(0, 'ice');
    rig.go(true);
    rig.advance(Seconds(1.5));
    const { bus } = rig.veh;
    const m = mean(rig, 0.5, () => ({ dry: bus.driveNm[RR]!, ice: bus.fx[RL]! * bus.rEff[RL]!, brake: bus.brakeNm[RL]!, dryBrake: bus.brakeNm[RR]!, ax: rig.chassis.ax }));
    return { ...m, v: rig.chassis.v };
  };

  it("gives the dry wheel, on top of what the ice holds, the brake's torque to 3 %, and the car gathers speed", () => {
    const without = pull(null);
    const edl = pull(EDL);
    // Without it the dry wheel gets what the ice wheel gets.
    expect(Math.abs(without.dry / without.ice - 1)).toBeLessThan(0.03);
    expect(edl.brake).toBeGreaterThan(500);
    expect(Math.abs((edl.dry - edl.ice) / edl.brake - 1)).toBeLessThan(0.03);
    expect(edl.dryBrake).toBe(0);
    // The same torque moves the car: T_b/r more at the road.
    const mass = drivingMassKg(buildCarDrive(M3).car);
    expect(edl.ax).toBeGreaterThan(without.ax + (0.85 * edl.brake) / 0.3 / mass);
    expect(edl.v).toBeGreaterThan(3 * without.v);
  });

  it('lets go once the wheels turn alike, and the car rolls on', () => {
    const rig = openAxle(EDL);
    rig.setGround(0, 'ice');
    rig.go(true);
    rig.advance(Seconds(5));
    expect(Array.from(rig.brakes!.torque)).toEqual([0, 0, 0, 0]);
    expect(rig.chassis.v).toBeGreaterThan(4);
  });

  it('switched off, or with no wheel spinning, it changes nothing to the last bit', () => {
    for (const [brake, ground] of [[{ edl: false, vectoring: false }, 'ice'], [EDL, 'dry']] as const) {
      const [a, b] = [openAxle(null), openAxle(brake)];
      for (const rig of [a, b]) {
        rig.setGround(0, ground);
        rig.go(true);
        rig.advance(Seconds(2));
      }
      expect(b.chassis.v).toBe(a.chassis.v);
      expect(Array.from(b.veh.bus.omega)).toEqual(Array.from(a.veh.bus.omega));
    }
  });

  it('survives a change of the device, and waits while the car is held on a hill', () => {
    const rig = openAxle(EDL);
    rig.setGround(0, 'ice');
    rig.setGrade(0.05);
    rig.go(true);
    rig.advance(Seconds(2.5));
    // The wheel spins while the front brakes hold the car, and the control leaves it alone.
    expect(rig.veh.bus.omega[RL]! - rig.veh.bus.omega[RR]!).toBeGreaterThan(20);
    expect(rig.veh.bus.brakeNm[RL]).toBe(0);
    rig.advance(Seconds(1.5));
    expect(rig.brakes!.torque[RL]).toBeGreaterThan(300);
    expect(rig.chassis.v).toBeGreaterThan(0.3);
    rig.setDevice('plate');
    expect(rig.brakes!.edl).toBe(true);
    expect(rig.brakes!.heatJ[RL]).toBe(0);
  });
});

describe('the diagonal lift of VW SSP 333', () => {
  /** The GR Yaris, its axle differentials open as built, the front left and the rear right wheel in the air. */
  const diagonal = (brake: BrakeControlDef | null): AwdRig => {
    const rig = new AwdRig({ build: (o) => buildAwdDrive(YARIS, o) });
    expect(rig.ad.front.differential.kind).toBe('open');
    expect(rig.ad.rear.differential.kind).toBe('open');
    rig.setBrakeControl(brake);
    rig.setGround(FL, 'air');
    rig.setGround(RR, 'air');
    rig.go(true);
    return rig;
  };

  it('stands without the EDL, its coupling clamped, two wheels spinning', () => {
    const rig = diagonal(null);
    rig.advance(Seconds(2.5));
    const x = rig.chassis.x;
    rig.advance(Seconds(1));
    expect(rig.readings().couplingNm).toBeGreaterThan(1200);
    expect(Math.abs(rig.chassis.x - x)).toBeLessThan(0.005);
    expect(Math.abs(rig.chassis.v)).toBeLessThan(0.01);
    for (const i of [FL, RR]) expect(rig.veh.bus.omega[i]).toBeGreaterThan(25);
  });

  it('moves with it: each axle hands its brake torque across to the wheel on the ground', () => {
    const rig = diagonal(EDL);
    rig.advance(Seconds(1));
    const { bus } = rig.veh;
    const m = mean(rig, 0.5, () => ({ fr: bus.driveNm[FR]!, rl: bus.driveNm[RL]!, bfl: bus.brakeNm[FL]!, brr: bus.brakeNm[RR]!, others: bus.brakeNm[FR]! + bus.brakeNm[RL]! }));
    expect(Math.abs(m.fr / m.bfl - 1)).toBeLessThan(0.03);
    expect(Math.abs(m.rl / m.brr - 1)).toBeLessThan(0.03);
    expect(m.others).toBe(0);
    expect(rig.chassis.v).toBeGreaterThan(3);
  });
});

describe('the heat in the brakes', () => {
  it('is ∫T·ω of the braked wheel, and the energy its halfshaft brought that neither the tyre nor the spin took', () => {
    const rig = openAxle(EDL);
    rig.setGround(0, 'ice');
    rig.go(true);
    const { bus, wheelInertia } = rig.veh;
    const only = Float64Array.of(0, 0, wheelInertia[RL]!, 0);
    const start = wheelEnergy(bus, only);
    let work = 0;
    let left = 0;
    for (let i = 0; i < 9000; i++) {
      const w0 = bus.omega[RL]!;
      rig.step();
      const w1 = bus.omega[RL]!;
      const w = (w0 + w1) / 2;
      work += bus.brakeNm[RL]! * w * RIG_STEP;
      // The tyre's force moved along its slope within the step, as wheel.ts integrates it.
      const tyre = (bus.fx[RL]! + bus.dFxdOmega[RL]! * (w1 - w0)) * bus.rEff[RL]!;
      left += (bus.driveNm[RL]! - tyre) * w * RIG_STEP;
    }
    const heat = rig.brakes!.heatJ[RL]!;
    expect(heat).toBeGreaterThan(20000);
    expect(heat).toBeCloseTo(work, 6);
    expect(Math.abs((left - (wheelEnergy(bus, only) - start)) / heat - 1)).toBeLessThan(0.001);
    for (const i of [FL, FR, RR]) expect(rig.brakes!.heatJ[i]).toBe(0);
  });

  it("counts the driver's pedal too, and nothing on a wheel that stands", () => {
    const spec = brakeControlSpec(buildCarDrive(M3).car, EDL);
    const c = new BrakeControl(spec);
    const bus = rolling(10);
    bus.brakeNm.fill(400);
    c.step(bus, Seconds(H), MetresPerS(10), Radians(0), 0.5);
    c.afterStep(bus, Seconds(H));
    expect(c.powerW[FL]).toBeCloseTo(400 * bus.omega[FL]!, 9);
    expect(c.heatJ[FL]).toBeCloseTo(400 * bus.omega[FL]! * H, 9);
    bus.omega.fill(0);
    const before = c.heatJ[FL]!;
    c.step(bus, Seconds(H), MetresPerS(0), Radians(0), 0.5);
    c.afterStep(bus, Seconds(H));
    expect(c.heatJ[FL]).toBe(before);
  });
});

/** A bus of the M3's wheels all rolling at v. */
function rolling(v: number): WheelBus {
  const bus = newWheelBus();
  const [axle] = brakeControlSpec(buildCarDrive(M3).car, EDL).axles;
  bus.rEff.fill(axle!.radiusM);
  bus.vx.fill(v);
  bus.omega.fill(v / axle!.radiusM);
  return bus;
}

describe('the law of the EDL', () => {
  const spec = brakeControlSpec(buildCarDrive(M3).car, EDL);
  const [axle] = spec.axles;
  /** The torque on each wheel after a second of these spins and wheel speeds, the driver's pedal at `brake`. */
  const settled = (set: (bus: WheelBus) => void, v: number, brake = 0): number[] => {
    const c = new BrakeControl(spec);
    const bus = rolling(v);
    set(bus);
    c.afterStep(bus, Seconds(H));
    for (let i = 0; i < 3000; i++) {
      bus.brakeNm.fill(0);
      c.step(bus, Seconds(H), MetresPerS(v), Radians(0), brake);
      c.afterStep(bus, Seconds(H));
    }
    return Array.from(c.torque);
  };

  it('brakes only a driven wheel past the threshold, up to its limit, in reverse as well', () => {
    expect(axle!.wheels).toEqual([RL, RR]);
    expect(settled((b) => (b.omega[RL]! += 2 * EDL_THRESHOLD - 0.1), 3)).toEqual([0, 0, 0, 0]);
    const spun = settled((b) => (b.omega[RL]! += 2 * EDL_THRESHOLD + 40), 3);
    expect(spun[RL]).toBeCloseTo(axle!.maxNm, 3);
    expect(spun[RR]).toBe(0);
    expect(settled((b) => (b.omega[RR]! -= 2 * EDL_THRESHOLD + 40), -3)[RR]).toBeCloseTo(axle!.maxNm, 3);
    // An undriven wheel is none of its business.
    expect(settled((b) => (b.omega[FL]! += 40), 3)).toEqual([0, 0, 0, 0]);
  });

  it('leaves a turn alone: the outer wheel runs ahead of the mean and still rolls', () => {
    expect(settled((b) => {
      for (const [i, k] of [[RL, 0.7], [RR, 1.3]] as const) {
        b.vx[i]! *= k;
        b.omega[i]! *= k;
      }
    }, 15)).toEqual([0, 0, 0, 0]);
  });

  it('has nothing to pass on when the other wheel spins too, and lets go for the driver\'s pedal', () => {
    const both = (b: WheelBus) => {
      b.omega[RL]! += 40;
      b.omega[RR]! += (2.1 * GRIP_SLIP * 3) / axle!.radiusM;
    };
    expect(settled(both, 1)).toEqual([0, 0, 0, 0]);
    expect(settled((b) => (b.omega[RL]! += 40), 1, 0.3)).toEqual([0, 0, 0, 0]);
  });
});

describe('the brake vectoring', () => {
  it('asks for a moment in proportion to the turn of a neutral car, within the grip', () => {
    const spec = brakeControlSpec(buildCarDrive(M3).car, VECTORING);
    const perTurn = spec.massKg * spec.wheelbaseM * BRAKE_YAW_PER_TURN;
    // 10 m/s round 25 m: 4 m/s² to the left.
    const steer = spec.wheelbaseM / 25;
    expect(brakeYawNm(spec, MetresPerS(10), Radians(steer))).toBeCloseTo(4 * perTurn, 9);
    expect(brakeYawNm(spec, MetresPerS(10), Radians(-steer))).toBeCloseTo(-4 * perTurn, 9);
    expect(brakeYawNm(spec, MetresPerS(40), Radians(steer))).toBeCloseTo(G * perTurn, 9);
    expect(brakeYawNm(spec, MetresPerS(-5), Radians(steer))).toBe(0);
  });

  it('keeps its own limit whatever the device between the wheels leaves the EDL', () => {
    const { car } = buildCarDrive(M3);
    const [open] = brakeControlSpec(car, VECTORING).axles;
    for (const bias of [2.5, Number.POSITIVE_INFINITY]) {
      const [axle] = brakeControlSpec(car, { ...VECTORING, bias }).axles;
      expect(axle!.maxNm).toBe(open!.maxNm);
      expect(axle!.edlNm).toBeCloseTo(open!.maxNm / bias, 9);
    }
  });

  it('holds the inner wheel less as it nears lock', () => {
    const spec = brakeControlSpec(buildCarDrive(M3).car, VECTORING);
    const held = (slip: number): number => {
      const c = new BrakeControl(spec);
      const bus = rolling(20);
      bus.omega[RL]! *= 1 - slip;
      c.afterStep(bus, Seconds(H));
      for (let i = 0; i < 3000; i++) c.step(bus, Seconds(H), MetresPerS(20), Radians(0.02), 0);
      return c.torque[RL]!;
    };
    expect(held(YAW_SLIP / 2)).toBeCloseTo(held(0), 9);
    expect(held(0)).toBeGreaterThan(100);
    expect(held(1.5 * YAW_SLIP)).toBeCloseTo(held(0) / 2, 6);
    expect(held(2 * YAW_SLIP)).toBeCloseTo(0, 9);
  });

  it.each([10, -10])('on a kinematic turn of %i m: the inner wheel is braked, and the open differential gives the outer one that torque more', (radius) => {
    const settle = (brake: BrakeControlDef | null) => {
      const rig = openAxle(brake);
      rig.setTurn(Metres(radius));
      rig.go(true);
      rig.advance(Seconds(6));
      const { bus } = rig.veh;
      const [inner, outer] = radius > 0 ? [RL, RR] : [RR, RL];
      const m = mean(rig, 0.5, () => ({
        brake: bus.brakeNm[inner]!, outerBrake: bus.brakeNm[outer]!, innerShaft: bus.driveNm[inner]!, outerShaft: bus.driveNm[outer]!,
        innerNm: bus.fx[inner]! * bus.rEff[inner]!, outerNm: bus.fx[outer]! * bus.rEff[outer]!,
      }));
      const track = rig.cd.car.body.trackRearM;
      return { ...m, rig, yawNm: ((m.outerNm - m.innerNm) / bus.rEff[outer]!) * (track / 2) };
    };
    const without = settle(null);
    const on = settle(VECTORING);
    expect(on.brake).toBeGreaterThan(50);
    expect(on.outerBrake).toBe(0);
    // Equal halfshafts, so the whole brake torque is the difference at the road: the outer wheel's push over the inner's.
    expect(Math.abs(on.innerShaft / on.outerShaft - 1)).toBeLessThan(0.01);
    expect(Math.abs((on.outerNm - on.innerNm) / on.brake - 1)).toBeLessThan(0.03);
    // The engine keeps the speed, so it brings the brake's torque: half through each halfshaft, and the outer wheel puts its half down.
    expect(Math.abs((on.outerNm - without.outerNm) / (on.brake / 2) - 1)).toBeLessThan(0.03);
    // The moment asked for is the one the tyres give, into the turn.
    expect(Math.sign(on.rig.brakes!.yawNm)).toBe(Math.sign(radius));
    expect(Math.abs(on.yawNm / Math.abs(on.rig.brakes!.yawNm) - 1)).toBeLessThan(0.03);
    expect(Math.abs(without.yawNm)).toBeLessThan(5);
  });

  it('takes the rear axle of a car that drives both, the driven one of any other', () => {
    const yaw = (car: Parameters<typeof brakeControlSpec>[0]) => {
      const s = brakeControlSpec(car, VECTORING);
      return s.axles[s.yawAxle]!.wheels;
    };
    expect(yaw(buildAwdDrive(YARIS).car)).toEqual([RL, RR]);
    expect(yaw(buildCarDrive(M3).car)).toEqual([RL, RR]);
    expect(yaw(buildCarDrive('civic-type-r-fk8').car)).toEqual([FL, FR]);
  });
});

describe("the brakes' control in the car's load", () => {
  const yaris = (brake: BrakeControlDef | null) => {
    const { car, awd, gearbox, map } = buildAwdDrive(YARIS);
    return twoAxleDrive({ car, driveline: { ...drivelineOfAwdCar(awd), brake }, gearbox, map });
  };
  const m3 = (brake: BrakeControlDef | null) => {
    const { car, drive, gearbox, map } = buildCarDrive(M3);
    return oneAxleDrive({ car, driveline: { ...drivelineOfDriveCar(drive), brake }, gearbox, map });
  };
  const input = (load: VehicleLoad): CrankInput => ({ omega: load.crankSpeed, pedal: 0.6, engineNm: CrankNm(200), engineInertia: KilogramSquareMetres(0.2), state: 'running' });
  /** The car pulling away in first on a crank held at 2000 rpm, the wheels of one side on ice. */
  function pulling(spec: VehicleLoadSpec, seconds: number): VehicleLoad {
    const load = createLoad(structuredClone(spec)) as VehicleLoad;
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [0.1, 1, 0.1, 1] });
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    const held = { ...input(load), omega: CrankRadPerS((2000 * Math.PI) / 30) };
    for (let i = 0; i < seconds / H; i++) load.step(held, Seconds(H));
    return load;
  }

  it('comes with the record: none without it, and on one driven axle a control of the brakes alone', () => {
    expect(vehicleLoadSpec(yaris(null))).toEqual(vehicleLoadSpec(awdDrive(YARIS)));
    expect(vehicleLoadSpec(yaris(null)).driveline).not.toHaveProperty('brake');
    expect(vehicleLoadSpec(m3(null))).not.toHaveProperty('driveline');
    expect(vehicleLoadSpec(m3(EDL)).driveline).toMatchObject({ coupling: null, lock: -1, shafts: [-1, -1], brake: { def: EDL, axles: [{ wheels: [RL, RR] }] } });
    expect(vehicleLoadSpec(yaris(EDL)).driveline!.brake!.axles.map((a) => a.wheels)).toEqual([[FL, FR], [RL, RR]]);
  });

  it.each([['the M3', m3], ['the GR Yaris', yaris]] as const)('%s with a side on ice: the EDL holds the ice wheels, and the car is ahead of one without', (_name, drive) => {
    const with_ = pulling(vehicleLoadSpec(drive(EDL)), 2.5);
    const without = pulling(vehicleLoadSpec(drive(null)), 2.5);
    expect(with_.chassis.v).toBeGreaterThan(1.5 * without.chassis.v);
    const f = with_.frame().driveline!.brake!;
    expect(f).toMatchObject({ edl: true, vectoring: false });
    expect(f.heatJ[RL]).toBeGreaterThan(5000);
    expect(f.heatJ[RR]).toBe(0);
    // A car without the control has no such figures and ignores the switch.
    without.command({ kind: 'vehicle', action: 'brakeControl', edl: true, vectoring: true });
    expect(without.frame().driveline?.brake).toBeUndefined();
  });

  it("under the visitor's gas on the lap: the limit the lap's driver keeps its pedal to does not cut the EDL", () => {
    const d = driveOf(factoryBuild(M3));
    const pullAway = (edl: boolean) => {
      const brake = brakeControlSpec(buildCarDrive(M3).car, { edl, vectoring: false });
      const load = new VehicleLoad({ ...lapDriveSpec(d), driveline: { ...NOTHING_BETWEEN, brake } });
      const sim = new EngineSim(synthConfig(d.engine).sim);
      sim.attach(new LoadedCrank(d.map, load));
      sim.startImmediately();
      load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [0.1, 1, 0.1, 1] });
      sim.pedal = 0.7;
      for (let t = 0; t < 3; t += 0.001) sim.step(Seconds(0.001));
      return load;
    };
    const [edl, without] = [pullAway(true), pullAway(false)];
    const { bus } = edl.vehicle;
    // The tyre on ice holds some 60 N·m, and the brake much more: the rest is the drive's torque, which goes across.
    expect(bus.brakeNm[RL]).toBeGreaterThan(2.5 * 0.1 * bus.fz[RL]! * bus.rEff[RL]!);
    expect(bus.brakeNm[RL]).toBe(edl.driveline!.brakes!.torque[RL]);
    expect(edl.chassis.v).toBeGreaterThan(2.5 * without.chassis.v);
  });

  it('the switch takes it off', () => {
    const load = pulling(vehicleLoadSpec(m3(EDL)), 1);
    expect(load.vehicle.bus.brakeNm[RL]).toBeGreaterThan(100);
    load.command({ kind: 'vehicle', action: 'brakeControl', edl: false, vectoring: false });
    for (let i = 0; i < 1500; i++) load.step({ ...input(load), omega: CrankRadPerS(200) }, Seconds(H));
    expect(load.vehicle.bus.brakeNm[RL]).toBe(0);
  });

  it('on the whole chassis the vectoring reads the steer of the front wheels', () => {
    const { car: record, awd, gearbox, map } = buildAwdDrive(STI);
    const sti = twoAxleDrive({ car: record, driveline: { ...drivelineOfAwdCar(awd), brake: VECTORING }, gearbox, map });
    const load = createLoad(structuredClone(onWholeChassis(sti))) as VehicleLoad;
    const { car } = load.chassis as RoadChassis;
    car.u = 15;
    car.steer = -0.03;
    load.step(input(load), Seconds(H));
    expect(load.driveline!.brakes!.yawNm).toBeLessThan(-100);
  });

  it('a copy goes on bit for bit from the middle of the braking, one switched otherwise before included', () => {
    const spec = vehicleLoadSpec(yaris(BOTH));
    const load = pulling(spec, 0.6);
    const { torque } = load.driveline!.brakes!;
    expect(torque[RL]).toBeGreaterThan(50);
    expect(torque[RL]).toBeLessThan(spec.driveline!.brake!.axles[1]!.maxNm);
    const fresh = createLoad(structuredClone(spec)) as VehicleLoad;
    const elsewhere = pulling(spec, 1.2);
    elsewhere.command({ kind: 'vehicle', action: 'brakeControl', edl: false, vectoring: false });
    const copies = [fresh, elsewhere];
    for (const copy of copies) copy.restore(structuredClone(load.snapshot()));
    const now = input(load);
    for (let i = 0; i < 4500; i++) {
      now.omega = CrankRadPerS(200 + 5 * Math.sin(i / 50));
      if (i === 3000) for (const l of [load, ...copies]) l.command({ kind: 'vehicle', action: 'brake', value: 0.2 });
      const t = load.step(now, Seconds(H)).torqueNm;
      for (const copy of copies) if (copy.step(now, Seconds(H)).torqueNm !== t) throw new Error(`step ${i}: the copy's torque differs`);
    }
    for (const copy of copies) {
      expect(copy.snapshot().values).toEqual(load.snapshot().values);
      expect(copy.frame()).toEqual(load.frame());
    }
  });
});

it('both rigs step the control at the same step', () => expect(AWD_RIG_STEP).toBe(RIG_STEP));
