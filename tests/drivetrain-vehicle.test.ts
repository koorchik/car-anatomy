// The car on its drivetrain (gearbox plan, tests/drivetrain-vehicle 1–8, stage K2b; the AWD cars 1–3, stage K16b): every car of DRIVE_CARS whose
// record has dynamics, the engine on the stub (the dyno's torque map), the longitudinal chassis, the site's tyre and
// road load. Tests named "calibration" check the calibration script, not the model. Test 7 also holds the gearbox
// designer's quasi-static model (stage K9a) to the whole model.
import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { buildCarDrive, buildPowerSplitDrive } from '../src/data/car-drive.ts';
import { hybridLoadSpec } from '../src/drivetrain/power-split-car.ts';
import { hybridRun } from '../src/drivetrain/power-split-runs.ts';
import { buildAwdDrive, buildCvtDrive } from '../src/data/car-drive.ts';
import { AWD_CARS } from '../src/data/awd-cars.ts';
import { overallRatio } from '../src/drivetrain/awd.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { cvtLoadSpec } from '../src/drivetrain/cvt-car.ts';
import { cvtRun } from '../src/drivetrain/cvt-runs.ts';
import { carVehicle, CLUTCH, CRANK, type CarDrive } from '../src/drivetrain/car-model.ts';
import { buildCore, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { nullSpace } from '../src/drivetrain/linalg.ts';
import { dynamicRun, dynamicTopSpeed, inputForForce, quasiStaticRun, setRolling, steadyTopSpeed } from '../src/drivetrain/runs.ts';
import { evaluateGearbox } from '../src/gearbox-designer/evaluate.ts';
import { designFromRecord } from '../src/gearbox-designer/presets.ts';
import { G, KMH_PER_MPS, Metres, MetresPerS, Newtons, NewtonSecondsPerMetre, Radians, RadPerS, Seconds, WheelRadPerS } from '../src/shared/units.ts';
import { vehicleSpec, type CarRecord } from '../src/vehicle/car.ts';
import type { ChassisPort } from '../src/vehicle/chassis-port.ts';
import { LongitudinalChassis, longitudinalSpec } from '../src/vehicle/longitudinal.ts';
import { nonEpaRule, roadLoadCoeffs, roadLoadN, roadLoadRule } from '../src/vehicle/road-load.ts';
import { longitudinalOf } from '../src/vehicle/tyre.ts';
import { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, newWheelBus, RL, RR, WHEELS, type WheelBus } from '../src/vehicle/wheel-bus.ts';
import { stepWheels } from '../src/vehicle/wheel.ts';
import { gripBoundS } from './grip-bound.ts';
import type { BodyCarId, CarId } from '../src/data/ids.ts';

const H = 1 / 3000;
const driven = Object.values(DRIVE_CARS).filter((d) => d.dynamics).map((d) => CARS[d.car as CarId]);
const models = Object.fromEntries(driven.map((car) => [car.id, buildCarDrive(car.id)])) as Record<string, CarDrive>;
const ids = driven.map((c) => c.id);
const chassisOf = (veh: VehicleStep) => veh.chassis as LongitudinalChassis;

it('drives at least the BMW M3 E30, the Civic Type R FK8 and the 911 Carrera T (stage K6a: the transaxles)', () => {
  expect(ids).toEqual(expect.arrayContaining(['bmw-m3-e30', 'civic-type-r-fk8', 'porsche-911-carrera-t-992'] as const));
});

describe('1. calibration of v_max', () => {
  const unlimited = driven.filter((c) => !c.roadLoad && !c.published.vmaxLimited);
  it.each(unlimited.map((c) => [c.id, c] as const))('%s: the whole model, at full load in its best gear, settles on the published v_max (±2 %)', (id, car) => {
    const cd = models[id]!;
    const steady = steadyTopSpeed(cd);
    const g = cd.gears.find((x) => x.name === steady.gear)!;
    const v0 = (0.98 * car.published.vmaxKmh) / KMH_PER_MPS;
    const { v, drift } = dynamicTopSpeed(cd, g, MetresPerS(v0), Seconds(60));
    expect(Math.abs(drift)).toBeLessThan(0.05);
    expect(Math.abs((v * KMH_PER_MPS) / car.published.vmaxKmh - 1)).toBeLessThan(0.02);
  });
});

describe('2. limited cars', () => {
  it('never solve C_dA from a top speed a limiter holds: a limited copy of each driven car falls under the brochure rule', () => {
    // No car of DRIVE_CARS is limited yet; the ones that are (Supra, M3 E46, …) come with later stages.
    for (const car of driven) {
      const limited: CarRecord = { ...car, published: { ...car.published, vmaxLimited: true } };
      expect(nonEpaRule(limited)).not.toBe('vmax');
    }
  });
});

describe('3. independent checks', () => {
  const timed = driven.filter((c) => c.published.zeroTo100S !== null);
  it.each(timed.map((c) => [c.id, c] as const))('%s: 0–100 km/h of the whole model is within ±15 % of the published time, which its tyres allow', (id, car) => {
    const run = dynamicRun(models[id]!);
    expect(car.published.zeroTo100S!).toBeGreaterThan(gripBoundS(car));
    expect(Math.abs(run.zeroTo100S! / car.published.zeroTo100S! - 1)).toBeLessThan(0.15);
  });

  // Decision 13: with an EPA coast-down the road load is the EPA's, and v_max is a check of the model, not a fit.
  const epa = driven.filter((c) => c.roadLoad && !c.published.vmaxLimited);
  it('has driven cars with an EPA row and no limiter: the Civic Type R and the 911 Carrera T', () => {
    expect(epa.map((c) => c.id)).toEqual(expect.arrayContaining(['civic-type-r-fk8', 'porsche-911-carrera-t-992'] as const));
  });
  it.each(epa.map((c) => [c.id, c] as const))('%s: with the EPA road load the whole model settles within ±7 % of the published v_max', (id, car) => {
    const cd = models[id]!;
    const steady = steadyTopSpeed(cd);
    expect(Math.abs((steady.v * KMH_PER_MPS) / car.published.vmaxKmh - 1)).toBeLessThan(0.07);
    // The whole model, rolling at full load in that gear, holds the quasi-static figure.
    const { v, drift } = dynamicTopSpeed(cd, cd.gears.find((x) => x.name === steady.gear)!, steady.v, Seconds(60));
    expect(Math.abs(drift)).toBeLessThan(0.05);
    expect(Math.abs(v / steady.v - 1)).toBeLessThan(0.01);
  });
});

describe('4. road load', () => {
  it.each(ids)('%s: the chassis pushes against the site\'s one road load, the lap\'s at every speed', (id) => {
    const car = CARS[id];
    expect(longitudinalSpec(car).roadLoad).toEqual(roadLoadCoeffs(car));
    for (const kmh of [50, 100, 200]) expect(roadLoadN(longitudinalSpec(car).roadLoad, MetresPerS(kmh / KMH_PER_MPS), Radians(0))).toBeCloseTo(roadLoadN(vehicleSpec(car).roadLoad, MetresPerS(kmh / KMH_PER_MPS), Radians(0)), 9);
  });
});

describe('5. the tyre at zero', () => {
  it.each(ids)('%s: a standing start runs without NaN', (id) => {
    let finite = true;
    dynamicRun(models[id]!, {
      maxS: Seconds(3),
      observe: (veh) => {
        const b = veh.bus;
        for (const a of [b.fx, b.fz, b.omega, b.driveNm, veh.solver.phiDot]) for (const x of a) if (!Number.isFinite(x)) finite = false;
      },
    });
    expect(finite).toBe(true);
  });

  it.each(ids)('%s: creeping up a 2 per cent slope at 0.5 m/s on its own wheels and chassis, the tyre force holds still to 1 per cent after 0.2 s', (id) => {
    // The wheels driven straight through the bus with the torque that balances the slope and the road load.
    const cd = models[id]!;
    const chassis = new LongitudinalChassis(longitudinalSpec(cd.car));
    chassis.gradeRad = Radians(Math.atan(0.02));
    chassis.v = MetresPerS(0.5);
    const bus = newWheelBus();
    const tyre = longitudinalOf(cd.tyre);
    const states = Array.from({ length: WHEELS }, () => ({ u: Metres(0) }));
    const out = { fx: Newtons(0), dFxdOmega: 0, dFxdV: NewtonSecondsPerMetre(0) };
    for (let i = 0; i < WHEELS; i++) bus.omega[i] = 0.5 / cd.radius[i]!;
    const rl = chassis.spec.roadLoad;
    const push = rl.massKg * G * Math.sin(chassis.gradeRad) + roadLoadN(rl, MetresPerS(0.5), Radians(0));
    const forces: number[] = [];
    for (let k = 0; k < 2 / H; k++) {
      chassis.preStep(bus);
      for (let i = 0; i < WHEELS; i++) {
        tyre.step(states[i]!, WheelRadPerS(bus.omega[i]!), Metres(bus.rEff[i]!), MetresPerS(bus.vx[i]!), Newtons(bus.fz[i]!), bus.surfaceMu[i]!, Seconds(H), out);
        bus.fx[i] = out.fx;
        bus.dFxdOmega[i] = out.dFxdOmega;
      }
      for (const i of cd.driven) bus.driveNm[i] = (push / 2) * cd.radius[i]!;
      stepWheels(bus, cd.wheelInertia, Seconds(H));
      chassis.postStep(bus, Seconds(H));
      if (k * H >= 0.2) forces.push(bus.fx[cd.driven[0]]! + bus.fx[cd.driven[1]]!);
    }
    const mean = forces.reduce((a, b) => a + b, 0) / forces.length;
    expect((Math.max(...forces) - Math.min(...forces)) / mean).toBeLessThan(0.01);
    expect(chassis.v).toBeCloseTo(0.5, 2);
  });
});

describe('6. weight transfer', () => {
  it.each(ids.filter((id) => CARS[id].drive === 'rwd'))('%s: accelerating at 0.3 g, the rear axle carries m·g·l_f/L + m·a·h/L', (id) => {
    const cd = models[id]!;
    const car = cd.car;
    const veh = carVehicle(cd);
    const ch = chassisOf(veh);
    const third = cd.gears[2]!;
    setRolling(cd, veh, MetresPerS(60 / KMH_PER_MPS), third);
    const s = veh.solver;
    const crank = memberIndex(s.core, CRANK);
    const m = ch.spec.roadLoad.massKg;
    const torque = inputForForce(cd, third, Newtons(0.3 * m * G + 900), RadPerS((60 / KMH_PER_MPS / cd.radius[RL]!) * third.ratio * cd.axle.ratio));
    let checked = 0;
    while (veh.time < 2) {
      s.memberTorque[crank] = torque;
      const ax = ch.ax;
      veh.step(H);
      if (veh.time > 1 && Math.abs(ax / G - 0.3) < 0.03) {
        const lf = car.body.wheelbaseM * (1 - car.body.frontShare);
        const rear = (m * G * lf) / car.body.wheelbaseM + (m * ax * ch.spec.cgHeightM) / car.body.wheelbaseM;
        expect(veh.bus.fz[RL]! + veh.bus.fz[RR]!).toBeCloseTo(rear, 6);
        expect(veh.bus.fz[FL]! + veh.bus.fz[FR]! + veh.bus.fz[RL]! + veh.bus.fz[RR]!).toBeCloseTo(m * G, 6);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});

describe('7. quasi-static against the whole model', () => {
  const whole = new Map<string, ReturnType<typeof dynamicRun>>();
  const dynamic = (id: BodyCarId) => whole.get(id) ?? whole.set(id, dynamicRun(models[id]!)).get(id)!;

  it.each(ids)('%s: 0–100 km/h and 0–400 m agree to 3 per cent', (id) => {
    const q = quasiStaticRun(models[id]!);
    const d = dynamic(id);
    expect(Math.abs(d.zeroTo100S! / q.zeroTo100S! - 1)).toBeLessThan(0.03);
    expect(Math.abs(d.zeroTo400mS! / q.zeroTo400mS! - 1)).toBeLessThan(0.03);
  });

  it.each(ids)('%s: the gearbox designer\'s copy of the car, with its synchronisers, agrees with the whole model to 3 per cent', (id) => {
    const q = evaluateGearbox(designFromRecord(gearboxById(DRIVE_CARS[id]!.gearbox)!));
    const d = dynamic(id);
    expect(Math.abs(d.zeroTo100S! / q.zeroTo100S! - 1)).toBeLessThan(0.03);
    expect(Math.abs(d.zeroTo400mS! / q.zeroTo400mS! - 1)).toBeLessThan(0.03);
  });
});

describe('8. the chassis port', () => {
  const cd = models['bmw-m3-e30']!;

  /** A chassis that only replays loads, speeds and radii recorded from another: the stand-in for ChassisSim. */
  class Replay implements ChassisPort {
    private k = 0;
    private readonly frames: Float64Array[];
    constructor(frames: Float64Array[]) {
      this.frames = frames;
    }
    preStep(bus: WheelBus): void {
      const f = this.frames[this.k++]!;
      for (let i = 0; i < WHEELS; i++) {
        bus.fz[i] = f[i]!;
        bus.vx[i] = f[4 + i]!;
        bus.rEff[i] = f[8 + i]!;
        bus.surfaceMu[i] = f[12 + i]!;
        bus.vy[i] = 0;
        bus.camber[i] = 0;
      }
    }
    postStep(): void {}
    carry(): void {}
  }

  it('longitudinal.ts and another chassis writing the same port give the drivetrain the same wheel speeds to 1e-9', () => {
    const drive = (chassis?: ChassisPort) => {
      const veh = chassis ? new VehicleStep({ core: cd.core, chassis, tyres: Array(4).fill(longitudinalOf(cd.tyre)), wheelInertia: cd.wheelInertia, propshaft: cd.core.springs.ids.indexOf('propshaft') }) : carVehicle(cd);
      const g = cd.gears[1]!;
      setRolling(cd, veh, MetresPerS(30 / KMH_PER_MPS), g);
      if (chassis) for (let i = 0; i < WHEELS; i++) veh.bus.omega[i] = 30 / KMH_PER_MPS / cd.radius[i]!;
      const crank = memberIndex(veh.solver.core, CRANK);
      const frames: Float64Array[] = [];
      const omegas: number[][] = [];
      for (let k = 0; k < 1 / H; k++) {
        veh.solver.memberTorque[crank] = k < 0.3 / H ? 60 : 160;
        veh.step(H);
        const b = veh.bus;
        frames.push(Float64Array.from([...b.fz, ...b.vx, ...b.rEff, ...b.surfaceMu]));
        omegas.push([...b.omega]);
      }
      return { frames, omegas };
    };
    const a = drive();
    const b = drive(new Replay(a.frames));
    a.omegas.forEach((w, k) => w.forEach((x, i) => expect(Math.abs(x - b.omegas[k]![i]!)).toBeLessThan(1e-9)));
  });

  it('keeps the momentum crossing the halfshafts: with nothing outside, the rigid-mode momentum of drivetrain and wheels stays', () => {
    // No spin loss, no losses, no road: the car on a lift, first gear, the shafts wound up and let go.
    const core = buildCore({ ...cd.draft, drag: null, losses: [], diffs: [] });
    const lift: ChassisPort = {
      preStep: (bus) => {
        bus.fz.fill(0);
        bus.vx.fill(0);
        bus.rEff.set(cd.radius);
      },
      postStep: () => {},
      carry: () => {},
    };
    const veh = new VehicleStep({ core, chassis: lift, tyres: Array(4).fill(longitudinalOf(cd.tyre)), wheelInertia: cd.wheelInertia, propshaft: core.springs.ids.indexOf('propshaft') });
    const s = veh.solver;
    s.command[elementIndex(core, CLUTCH)] = 1;
    s.command[elementIndex(core, cd.gears[0]!.element)] = 600;
    veh.bus.angle[RL] = 0.05;
    veh.bus.angle[RR] = -0.02;
    veh.bus.omega[RL] = 3;
    s.phi[core.coords.indexOf(CRANK)] = 0.3;
    // The rigid motion: locks closed, the springs between members rigid, the two sides together; per unit side speed.
    const { n, P } = core;
    const rows = [
      ...[CLUTCH, cd.gears[0]!.element].map((id) => Array.from(core.elements.rows.subarray(elementIndex(core, id) * n, (elementIndex(core, id) + 1) * n))),
      ...core.springs.ids.flatMap((_, j) => (core.springs.anchor[j]! >= 0 ? [] : [Array.from(core.springs.rows.subarray(j * n, (j + 1) * n))])),
      Array.from({ length: n }, (_, k) => P[memberIndex(core, 'side-left') * n + k]! - P[memberIndex(core, 'side-right') * n + k]!),
    ];
    const basis = nullSpace(rows, n).basis.map((r) => r[0]!);
    const unit = basis.reduce((a, v, k) => a + P[memberIndex(core, 'side-left') * n + k]! * v, 0);
    const rigid = core.members.map((_, i) => basis.reduce((a, v, k) => a + P[i * n + k]! * v, 0) / unit);
    const momentum = () =>
      core.members.reduce((a, _, i) => a + core.inertia[i]! * s.memberSpeed(i) * rigid[i]!, 0) +
      cd.driven.reduce((a, w) => a + cd.wheelInertia[w]! * veh.bus.omega[w]!, 0);
    const p0 = momentum();
    let swing = 0;
    for (let k = 0; k < 1 / H; k++) {
      veh.step(H);
      swing = Math.max(swing, Math.abs(veh.bus.driveNm[RL]!));
      expect(Math.abs(momentum() - p0)).toBeLessThan(1e-9 * Math.max(1, Math.abs(p0)));
    }
    expect(swing).toBeGreaterThan(100);
  });
});

// Whole runs with the real engine at 1 ms: two minutes of road in test 2 take several seconds on a busy machine.
describe('2–4. the Prius on its power-split box', () => {
  const car = CARS['toyota-prius-xw30'];
  const pd = buildPowerSplitDrive(car.id);

  it('2. limited: without the cap it passes the published 180 km/h, with it it stands there (±1 km/h); C_dA is not solved from it', () => {
    expect(car.published.vmaxLimited).toBe(true);
    expect(roadLoadRule(car)).toBe('epa');
    expect(nonEpaRule(car)).not.toBe('vmax');
    const free = hybridRun(pd, { cap: false, seconds: Seconds(60) });
    expect(free.endKmh).toBeGreaterThanOrEqual(car.published.vmaxKmh);
    const capped = hybridRun(pd, { cap: true, seconds: Seconds(60) });
    expect(Math.abs(capped.endKmh - car.published.vmaxKmh)).toBeLessThan(1);
    expect(Math.abs(capped.driftKmh)).toBeLessThan(0.5);
  }, 120_000);

  it('3. 0–100 km/h within ±25 % of the published 10.4 s (its top speed is limited, so the ±7 % check of v_max does not apply)', () => {
    const run = hybridRun(pd, { seconds: Seconds(15) });
    expect(Math.abs(run.zeroTo100S! / car.published.zeroTo100S! - 1)).toBeLessThan(0.25);
  }, 60_000);

  it('4. the chassis pushes against the EPA row of vehicle 10-ZW1H: 20.234 + 0.01993·v + 0.01874·v² lbf, ±1 N at 100 km/h', () => {
    const rl = hybridLoadSpec(pd).chassis.core.roadLoad;
    expect(rl).toEqual(roadLoadCoeffs(car));
    const mph = 100 / 1.609344;
    const epaN = (20.234 + 0.01993 * mph + 0.01874 * mph * mph) * 4.4482216152605;
    expect(Math.abs(roadLoadN(rl, MetresPerS(100 / KMH_PER_MPS), Radians(0)) - epaN)).toBeLessThan(1);
  });
});

// Stage K14: the Forester SJ 2.5i on its Lineartronic TR580, the real engine at 1 ms. Two minutes of road take several
// seconds on a busy machine.
describe('1–3. the Forester on its CVT', () => {
  const car = CARS['subaru-forester-sj'];
  const cd = buildCvtDrive(car.id);

  it('1. takes the EPA row (decision 13, the first rule): C_dA is never solved from its top speed', () => {
    expect(roadLoadRule(car)).toBe('epa');
    expect(cvtLoadSpec(cd).chassis.core.roadLoad).toEqual(roadLoadCoeffs(car));
    // Vehicle EBF-RE15: 34.26 + 0.129·v + 0.02487·v² lbf, ±1 N at 100 km/h.
    const mph = 100 / 1.609344;
    const epaN = (34.26 + 0.129 * mph + 0.02487 * mph * mph) * 4.4482216152605;
    expect(Math.abs(roadLoadN(roadLoadCoeffs(car), MetresPerS(100 / KMH_PER_MPS), Radians(0)) - epaN)).toBeLessThan(1);
  });

  it('2. is not limited: the limited-car rule does not apply, and a limited copy would not be solved from v_max either', () => {
    expect(car.published.vmaxLimited).toBe(false);
    expect(nonEpaRule({ ...car, published: { ...car.published, vmaxLimited: true } })).not.toBe('vmax');
  });

  it('3. 0–100 km/h within ±25 % of the published 9.9 s, and the top speed within ±7 % of the published 196 km/h', () => {
    const run = cvtRun(cd, { mode: 'sport', seconds: Seconds(110), every: Seconds(0.5) });
    expect(Math.abs(run.zeroTo100S! / car.published.zeroTo100S! - 1)).toBeLessThan(0.25);
    const end = run.samples[run.samples.length - 1]!;
    const before = run.samples.find((x) => x.t >= end.t - 10)!;
    // Settled: less than 1 km/h gained over the last 10 s, the engine still at its peak power.
    expect(end.kmh - before.kmh).toBeLessThan(1);
    expect(Math.abs(end.kmh / car.published.vmaxKmh - 1)).toBeLessThan(0.07);
    expect(Math.abs(end.rpm - end.targetRpm)).toBeLessThan(150);
  }, 120_000);
});

// Stage K16b: the cars of the four-wheel-drive page on their AWD drive (awd-runs.ts), the whole core at its stable
// step. Two minutes of road take several seconds on a busy machine.
describe('1–3. the four-wheel-drive cars', () => {
  const awdCars = AWD_CARS.map((a) => CARS[a.car as CarId]);

  it('drives the WRX STI, the GR Yaris and the Land Cruiser 100', () => {
    expect(awdCars.map((c) => c.id)).toEqual(expect.arrayContaining(['subaru-wrx-sti-va', 'toyota-gr-yaris', 'toyota-land-cruiser-100'] as const));
  });

  it('1. none is calibrated on its top speed: the STI and the Land Cruiser have EPA rows, the GR Yaris is limited', () => {
    for (const car of awdCars) expect(roadLoadRule(car), car.id).not.toBe('vmax');
    expect(roadLoadRule(CARS['toyota-gr-yaris'])).toBe('brochure');
  });

  it('2. the GR Yaris, limited: without the cap it passes the published 230 km/h, with it it stands there (±1 km/h)', () => {
    const car = CARS['toyota-gr-yaris'];
    expect(car.published.vmaxLimited).toBe(true);
    expect(nonEpaRule(car)).not.toBe('vmax');
    const ad = buildAwdDrive(car.id);
    const free = awdDynamicRun(ad, { maxS: Seconds(100), sampleS: Seconds(1) });
    expect(free.endKmh).toBeGreaterThanOrEqual(car.published.vmaxKmh);
    const capped = awdDynamicRun(ad, { maxS: Seconds(90), sampleS: Seconds(1), limitKmh: car.published.vmaxKmh });
    expect(Math.abs(capped.endKmh - car.published.vmaxKmh)).toBeLessThan(1);
    expect(Math.abs(capped.driftKmh)).toBeLessThan(0.5);
  }, 180_000);

  const timed = awdCars.filter((c) => c.published.zeroTo100S !== null);
  it('3. has a published 0–100 km/h to check: the GR Yaris', () => expect(timed.map((c) => c.id)).toContain('toyota-gr-yaris'));
  it.each(timed.map((c) => [c.id, c] as const))('3. %s: 0–100 km/h of the whole model within ±25 % of the published time', (id, car) => {
    const run = awdDynamicRun(buildAwdDrive(id));
    expect(Math.abs(run.zeroTo100S! / car.published.zeroTo100S! - 1)).toBeLessThan(0.25);
  }, 60_000);

  it('3. the WRX STI, EPA row and no limiter: the whole model settles within ±7 % of the published 255 km/h', () => {
    const car = CARS['subaru-wrx-sti-va'];
    const run = awdDynamicRun(buildAwdDrive(car.id), { maxS: Seconds(120), sampleS: Seconds(1) });
    expect(Math.abs(run.driftKmh)).toBeLessThan(0.5);
    expect(Math.abs(run.endKmh / car.published.vmaxKmh - 1)).toBeLessThan(0.07);
  }, 180_000);

  it('3. the Land Cruiser 100, the documented exception: its EPA row is the V8\'s, and the model is held by the rev limit in fifth', () => {
    // docs/vehicle-model.md: the coast-down of the same body with the 2UZ-FE, since the diesel manual was not sold in
    // the US; solved from 160 km/h instead the drag would be no car's. The model ends at the rev cut, about +10 %.
    const car = CARS['toyota-land-cruiser-100'];
    const ad = buildAwdDrive(car.id);
    const run = awdDynamicRun(ad, { maxS: Seconds(120), sampleS: Seconds(1) });
    expect(run.gear).toBe('5');
    const rpm = ((run.endKmh / KMH_PER_MPS / ad.radius[RL]!) * overallRatio(ad, '5') * 30) / Math.PI;
    expect(rpm).toBeGreaterThan(0.97 * ad.map.limitRpm);
    expect(run.endKmh).toBeGreaterThan(car.published.vmaxKmh);
    expect(run.endKmh / car.published.vmaxKmh - 1).toBeLessThan(0.12);
  }, 180_000);
});
