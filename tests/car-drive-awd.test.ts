// The drive and the lift of a ready car with both axles driven (stage V3a1; drivetrains plan, the gap of the WRX STI's
// drive): the factory build of the STI on the road, one car with the all-wheel-drive page's (its AwdCar through its
// Driveline), and the lift that turns its four wheels.
import { describe, expect, it } from 'vitest';
import { Drive } from '../src/audio/drive.ts';
import { synthConfig } from '../src/audio/synth.ts';
import { DONORS, factoryBuild } from '../src/car-designer/build.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { buildAnyDrive, buildAwdDrive, buildCarDrive } from '../src/data/car-drive.ts';
import { carById } from '../src/data/cars.ts';
import { centreLevelOptions } from '../src/data/centre-levels.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { CENTRE_LOCK, overallRatio, type AwdDrive } from '../src/drivetrain/awd.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { DrivePose } from '../src/drivetrain/drive-pose.ts';
import { liftLoadSpec, liftSpec, outsideRatio, overallRatio as liftRatio } from '../src/drivetrain/lift-load.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { lapFor } from '../src/lubrication/scenario.ts';
import { CrankNm, CrankRadPerS, Seconds } from '../src/shared/units.ts';
import { liftReadings } from '../src/ui/car/lift-readings.ts';
import { hasDrive, hasLift } from '../src/ui/car/overview-cars.ts';
import { drivingMassKg, vehicleSpec } from '../src/vehicle/car.ts';
import { drivable } from '../src/vehicle/drivable.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { roadLoadCoeffs } from '../src/vehicle/road-load.ts';
import { VehicleLoad, type VehicleCommand, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';

const STI = 'subaru-wrx-sti-va';
const H = 1 / 3000;
const car = carById(STI)!;
const drive = driveOf(factoryBuild(STI));
const page = buildAwdDrive(STI);
/** The page's car with the clutch of the DCCD's levels, which the page leaves out (src/data/centre-levels.ts). */
const levelled = buildAwdDrive(STI, centreLevelOptions(STI));
const cd = drive.cd as AwdDrive;

/** The car's engine running with the load of `spec` on its crank. */
function onCrank(spec: VehicleLoadSpec) {
  const sim = new EngineSim(synthConfig(drive.engine).sim);
  const load = new VehicleLoad(structuredClone(spec));
  sim.attach(new LoadedCrank(drive.map, load));
  sim.startImmediately();
  const run = (seconds: number, each?: () => void): void => {
    for (let i = 0, n = Math.round(seconds / H); i < n; i++) {
      sim.step(Seconds(H));
      each?.();
    }
  };
  const send = (cmd: Record<string, unknown>): void => load.command({ kind: 'vehicle', ...cmd } as unknown as VehicleCommand);
  return { sim, load, run, send };
}

/** The crank's speed, rad/s. */
const omegaOf = (sim: EngineSim): number => (sim.rpm * Math.PI) / 30;
/** What a load's copy is stepped by beside the original. */
const inputAt = (sim: EngineSim): CrankInput => ({ omega: CrankRadPerS(omegaOf(sim)), engineNm: CrankNm(150), engineInertia: drive.map.inertia, pedal: 0.4, state: 'running' });

describe('which cars the site drives', () => {
  it('asks for a driveline, whichever record holds it: every car of the gearbox section with dynamics, and the four-wheel-drive ones', () => {
    for (const d of Object.values(DRIVE_CARS)) expect(drivable(drivelineById(d.car)), d.car).toBe(!!d.dynamics);
    expect(hasLift(STI)).toBe(true);
    expect(hasDrive(STI)).toBe(true);
    expect(drivable(undefined)).toBe(false);
  });

  it('leaves out what the load cannot step yet, motors on the axles, and takes a clutch for each wheel', () => {
    const d = drivelineById(STI)!;
    expect(drivable({ ...d, power: { motors: {} } } as unknown as typeof d)).toBe(false);
    expect(drivable({ ...d, rear: { ...d.rear!, device: { kind: 'twin-clutch' } } } as unknown as typeof d)).toBe(true);
    expect(drivable({ ...d, front: { ...d.front!, device: { kind: 'superposition' } } } as unknown as typeof d)).toBe(true);
  });
});

describe('the drive of the WRX STI as made', () => {
  it('is the STI\'s own factory build, a donor of the car builder as any other', () => {
    expect(factoryBuild(STI).donor).toBe(STI);
    expect(DONORS.map((d) => d.id)).toContain(STI);
    expect(drive.perf.donor).toBe(car);
    // A car the site has no body for falls back as before.
    expect(factoryBuild('toyota-gr-yaris').donor).toBe('civic-type-r-fk8');
  });

  it('carries the car\'s mass, its axle split and its road load', () => {
    const chassis = (new VehicleLoad(drive.spec).chassis as RoadChassis).car.sim.chassis;
    expect(drive.perf.massKg).toBe(drivingMassKg(car));
    expect(chassis.massKg).toBeCloseTo(drivingMassKg(car), 6);
    expect(chassis.frontShare).toBeCloseTo(car.body.frontShare, 6);
    expect(chassis.spec.longitudinal.roadLoad).toEqual(roadLoadCoeffs(car));
  });

  it('has the all-wheel-drive page\'s gears, torque and drivetrain, with the control of its centre in the load', () => {
    expect(cd.gears).toEqual(page.gears);
    for (const g of page.gears) expect(overallRatio(cd, g.name)).toBe(overallRatio(page, g.name));
    expect(drive.map).toEqual(page.map);
    const own = vehicleLoadSpec(levelled);
    expect(drive.spec.drivetrain).toEqual(own.drivetrain);
    expect(drive.spec.control).toEqual(own.control);
    expect(drive.spec.driveline).toEqual(own.driveline);
    expect(drive.spec.driveline!.lock).toBe(own.drivetrain.elements.ids.indexOf(CENTRE_LOCK));
    expect(drive.spec.chassis.kind).toBe('road');
  });

  it('shows the site\'s one 0–100 of the car and its canonical lap', () => {
    // The builder's figure is the gearbox designer's quasi-static model of the run awd-runs.ts steps.
    expect(Math.abs(drive.perf.zeroTo100S! / awdDynamicRun(page).zeroTo100S! - 1)).toBeLessThan(0.01);
    // As written, to a tenth, the two may round to neighbours.
    expect(Math.abs(Number(drive.perf.zeroTo100S!.toFixed(1)) - Number(awdDynamicRun(page).zeroTo100S!.toFixed(1)))).toBeLessThan(0.11);
    const lap = lapFor(designFromSpec(engineById(car.engine)!), drive.perf.engine.published, vehicleSpec(car), car.tyre.id);
    expect(drive.perf.lapTimeS).toBe(lap.lapTime);
  });

  it('launches on all four tyres, close to the model\'s 0–100, and stops', () => {
    const r = onCrank(drive.spec);
    r.run(1);
    r.send({ action: 'launch', on: true });
    const phases = new Set<string>();
    let drivenLeast = Infinity;
    for (let t = 0; t < 25 && r.load.frame().launch !== 'off'; t += 0.05) {
      r.run(0.05, () => {
        const f = r.load.frame();
        phases.add(f.launch!);
        if (f.launch === 'drive' && f.speed > 5 && f.speed < 10) drivenLeast = Math.min(drivenLeast, ...[FL, FR, RL, RR].map((i) => r.load.vehicle.bus.driveNm[i]!));
      });
    }
    expect([...phases]).toEqual(expect.arrayContaining(['launch', 'drive', 'lift', 'shift', 'brake', 'off']));
    // Every wheel pulls.
    expect(drivenLeast).toBeGreaterThan(100);
    const { to100, stopM } = r.load.frame().straight!;
    expect(Math.abs(to100 / drive.perf.zeroTo100S! - 1)).toBeLessThan(0.05);
    expect(stopM).toBeGreaterThan(30);
    expect(stopM).toBeLessThan(50);
    expect(r.sim.state).toBe('running');
  });

  it('goes on bit for bit from a snapshot: on the straight mid-launch and on the lap', () => {
    const lap = lapDriveSpec(drive);
    expect(lap.lap!.driven).toEqual([RL, RR, FL, FR]);
    expect(lap.lap!.shares!.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    expect(lap.lap!.shares![2]).toBeCloseTo(awdCarById(STI)!.centre.frontShare / 2, 12);
    for (const spec of [drive.spec, lap]) {
      const a = onCrank(spec);
      a.run(0.5);
      if (spec.launch) a.send({ action: 'launch', on: true });
      a.send({ action: 'centreLock', locked: true });
      a.run(3);
      expect(a.load.chassis.v).toBeGreaterThan(5);
      const b = new VehicleLoad(structuredClone(spec));
      b.restore(structuredClone(a.load.snapshot()));
      expect(b.snapshot()).toEqual(a.load.snapshot());
      const input = inputAt(a.sim);
      for (let i = 0; i < 3000; i++) {
        expect(b.step(input, Seconds(H)).torqueNm).toBe(a.load.step(input, Seconds(H)).torqueNm);
      }
      expect(b.snapshot()).toEqual(a.load.snapshot());
    }
  });
});

describe('the frame the page shows', () => {
  it('takes every field of a new report: the audio thread sends a new object each time', () => {
    const r = onCrank(drive.spec);
    // Only the method: the whole Drive wants a page and its audio.
    const shownBy = Object.create(Drive.prototype) as { continueFrame(at: unknown, age: number, dt: number): void; shownFrame: Record<string, unknown> };
    shownBy.continueFrame(structuredClone(r.load.frame()), 0, 0);
    r.run(0.5);
    r.send({ action: 'launch', on: true });
    r.send({ action: 'centreLock', locked: true });
    r.run(2);
    const next = structuredClone(r.load.frame()) as unknown as Record<string, unknown>;
    shownBy.continueFrame(next, 0, 0);
    // The angles run on with the picture instead (continueAngles).
    for (const key of Object.keys(next)) if (key !== 'phi' && key !== 'wheelAngle') expect(shownBy.shownFrame[key], key).toEqual(next[key]);
    expect((shownBy.shownFrame.driveline as { lock: boolean }).lock).toBe(true);
  });
});

describe('the WRX STI on the lift', () => {
  const spec = liftLoadSpec(cd);
  /** 0.41·ω_f + 0.59·ω_r over the crank's speed through first, over half a second: the hanging drivetrain swings on its shafts. */
  const centreShare = (r: ReturnType<typeof onCrank>): number => {
    const { omega } = r.load.vehicle.bus;
    let wheels = 0;
    let crank = 0;
    r.run(0.5, () => {
      wheels += 0.41 * ((omega[FL]! + omega[FR]!) / 2) + 0.59 * ((omega[RL]! + omega[RR]!) / 2);
      crank += omegaOf(r.sim) / overallRatio(cd, '1');
    });
    return wheels / crank;
  };

  it('is built from the same drive, and a car with one driven axle keeps its own', () => {
    expect(buildAnyDrive(STI)).toHaveProperty('awd');
    expect(buildAnyDrive('civic-type-r-fk8')).toEqual(buildCarDrive('civic-type-r-fk8'));
    expect(liftSpec(cd)).toEqual({ radiusFront: cd.radius[FL], radiusRear: cd.radius[RL], driven: [RL, RR], frontShare: 0.41 });
    expect(liftSpec(buildCarDrive('civic-type-r-fk8'))).not.toHaveProperty('frontShare');
  });

  it('counts the overall ratio forward positive and reverse negative, though its box turns against the crank', () => {
    for (const g of cd.gears) expect(liftRatio(cd, spec, g.name)).toBeCloseTo(overallRatio(cd, g.name), 12);
    expect(liftRatio(cd, spec, 'R')).toBeLessThan(-10);
    expect(liftRatio(cd, spec, 'N')).toBeNull();
    expect(Math.abs(outsideRatio(cd, spec))).toBeCloseTo(3.9, 12);
  });

  it('turns all four wheels in gear at the crank\'s speed over the gear, and the brake stops them', () => {
    const r = onCrank(spec);
    r.send({ action: 'gear', gear: '1' });
    r.run(0.5);
    r.sim.pedal = 0.3;
    r.run(4);
    const { omega } = r.load.vehicle.bus;
    expect(centreShare(r)).toBeCloseTo(1, 2);
    const wheel = omegaOf(r.sim) / overallRatio(cd, '1');
    const mean = 0.41 * ((omega[FL]! + omega[FR]!) / 2) + 0.59 * ((omega[RL]! + omega[RR]!) / 2);
    for (const i of [FL, FR, RL, RR]) expect(omega[i]! / wheel, `wheel ${i}`).toBeGreaterThan(0.5);
    // The speedometer: what the shaft into the centre device turns at, on the tyres.
    expect(r.load.chassis.v).toBeCloseTo(mean * cd.radius[RL]!, 1);
    r.sim.pedal = 0;
    r.send({ action: 'brake', value: 1 });
    r.run(3);
    for (const i of [FL, FR, RL, RR]) expect(Math.abs(omega[i]!), `wheel ${i}`).toBeLessThan(0.5);
    expect(r.sim.state).toBe('running');
  });

  it('one wheel held: its axle\'s other wheel and the front ones go on, and the locked centre ties the axles', () => {
    const r = onCrank(spec);
    r.send({ action: 'gear', gear: '1' });
    r.run(0.5);
    r.sim.pedal = 0.3;
    r.run(3);
    // Hard enough that the shafts' swing under the locked centre never drags the wheel round.
    r.send({ action: 'wheelBrake', wheel: RL, value: 0.7 });
    r.run(3);
    const { omega } = r.load.vehicle.bus;
    const axle = (l: number, right: number): number => (omega[l]! + omega[right]!) / 2;
    expect(Math.abs(omega[RL]!)).toBeLessThan(0.5);
    expect(omega[RR]!).toBeGreaterThan(5);
    // 0.41·ω_f + 0.59·ω_r stays the engine's over the gear, however the axles share it.
    expect(centreShare(r)).toBeCloseTo(1, 2);
    r.send({ action: 'centreLock', locked: true });
    r.run(3);
    // Over half a second again, for the shafts' swing: the lock turns both axles as one.
    let [front, rear] = [0, 0];
    r.run(0.5, () => {
      front += axle(FL, FR);
      rear += axle(RL, RR);
    });
    expect(front / rear).toBeCloseTo(1, 2);
    const at = liftReadings({ rpm: r.sim.rpm, state: r.sim.state, vehicle: r.load.frame() } as never, liftSpec(cd).driven, true)!;
    expect(at.stage).toBe('wheel-braked');
    expect(at.leftRpm).toBe(0);
  });

  it('goes on bit for bit from a snapshot with the wheels apart', () => {
    const a = onCrank(spec);
    a.send({ action: 'gear', gear: '2' });
    a.run(0.5);
    a.sim.pedal = 0.4;
    a.run(2);
    a.send({ action: 'wheelBrake', wheel: FL, value: 0.3 });
    a.run(0.5);
    const b = new VehicleLoad(structuredClone(spec));
    b.restore(structuredClone(a.load.snapshot()));
    const input = inputAt(a.sim);
    for (let i = 0; i < 1500; i++) {
      expect(b.step(input, Seconds(H)).torqueNm).toBe(a.load.step(input, Seconds(H)).torqueNm);
    }
    expect(b.snapshot()).toEqual(a.load.snapshot());
  });

  it('poses the whole transaxle the 3D draws: the front final drive\'s case in mesh with the output shaft', () => {
    const drawn = buildGearbox(gearboxSpec(gearboxById(cd.gearbox.id)!));
    const pose = new DrivePose(drawn, spec.drivetrain, cd.box);
    const r = onCrank(spec);
    r.send({ action: 'gear', gear: '1' });
    r.run(0.5);
    r.sim.pedal = 0.3;
    r.run(1);
    const first = drawn.states.find((s) => s.name === '1')!;
    const turned = (id: string, from: number[], to: number[]): number => to[drawn.members.indexOf(id)]! - from[drawn.members.indexOf(id)]!;
    const before = [...pose.update(r.load.frame(), Seconds(H)).angles];
    r.run(0.5);
    const p = pose.update(r.load.frame(), Seconds(H));
    expect(p.angles).toHaveLength(drawn.members.length);
    const input = turned(drawn.spec.input, before, p.angles);
    expect(input).toBeGreaterThan(10);
    // First holds: the case turns by the box's own overall ratio, the way the wheels turn.
    expect(input / turned(drawn.spec.output, before, p.angles)).toBeCloseTo(first.ratio!, 6);
    expect(p.meshPower.some((x) => x > 0)).toBe(true);
  });
});
