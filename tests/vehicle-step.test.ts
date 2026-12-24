// The car as a load on the crank (whole-car plan, tests/vehicle-step; stage K2c): the real engine on LoadedCrank
// drives the BMW M3 E30 through VehicleLoad. The same manoeuvre at 1/3000 and 1/1000 s gives the same speeds to 1 %;
// a load restored from a snapshot goes on bit for bit; the scripted drive pulls away and shifts up four times, each
// drop landing where the gear ratios put it. drivetrain-dynamics 13 and 16 test the stall and the hand-over. On the
// lift (stage C2) the Civic's wheels hang: the steady wheel speed, the open and the helical differential with one wheel
// braked, the energy, and the hand-over on mute. On the whole chassis (stage C6a) the car of a build drives the straight:
// the chassis crosses threads as plain data and runs as before, the step does not matter, a step costs few
// microseconds, a snapshot goes on bit for bit, the straight's run gives the quasi-static 0–100 km/h, and a mute
// mid-launch goes on from the same speed.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { carById } from '../src/data/cars.ts';
import { driveModesOfCar } from '../src/data/drive-modes.ts';
import { k2Build } from '../src/data/k2-car.ts';
import { withModes } from '../src/drivetrain/control/drive-mode.ts';
import { engineById } from '../src/data/engines.ts';
import { vehicleLoadSpec } from '../src/drivetrain/car-load.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { LAUNCH_RPM } from '../src/drivetrain/control/manual.ts';
import { anchorCrank, buildCore, CRANK } from '../src/drivetrain/core.ts';
import { DriveStory, runStory } from '../src/drivetrain/drive-story.ts';
import { LOCKED } from '../src/drivetrain/solver.ts';
import { buildEngine } from '../src/engine/kinematics.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { StraightClock } from '../src/vehicle/straight-clock.ts';
import { CRANK_SLOT, VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { carDriveOf } from '../src/drivetrain/car-model.ts';
import { HALFSHAFT_LEFT, HALFSHAFT_RIGHT, HELICAL_TBR_ESTIMATE, lockOfTbr } from '../src/drivetrain/final-drive.ts';
import { liftLoadSpec, overallRatio } from '../src/drivetrain/lift-load.ts';
import type { DifferentialDef } from '../src/drivetrain/spec.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { withTyreHeat } from '../src/car-designer/drive-tyres.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { chassisCore, chassisFromCore } from '../src/suspension/chassis-core.ts';
import { freeCarOf } from '../src/suspension/own-tyres.ts';
import { BarGauge, Celsius, CrankNm, CrankRadPerS, Metres, MetresPerS, Millimetres, NewtonMetres, Radians, Seconds } from '../src/shared/units.ts';
import type { CarHeatSpec } from '../src/tyres/car-heat.ts';
import { rubberOf } from '../src/tyres/rubber.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { vehicleFrame } from '../src/vehicle/vehicle-frame.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';

const cd = buildCarDrive('bmw-m3-e30');
const spec = vehicleLoadSpec(cd);
const params = synthConfig(buildEngine(engineById(carById('bmw-m3-e30')!.engine)!)).sim;

/** The E30's engine on its drivetrain, standing in neutral with the engine off. */
function rig(heat?: CarHeatSpec): { sim: EngineSim; load: VehicleLoad } {
  const sim = new EngineSim(params);
  const load = new VehicleLoad({ ...spec, heat });
  sim.attach(new LoadedCrank(cd.map, load));
  return { sim, load };
}

describe('the load', () => {
  it('takes the crank out of the drivetrain: the damper ends on the crank slot and the stable step stays', () => {
    expect(spec.drivetrain.members).not.toContain(CRANK);
    expect(spec.drivetrain.anchorSlots).toBe(CRANK_SLOT + 1);
    expect(spec.drivetrain.springs.anchor[spec.drivetrain.springs.ids.indexOf('damper')]).toBe(CRANK_SLOT);
    expect(spec.maxStepS).toBeGreaterThan(0.0005);
    expect(spec.maxStepS).toBeLessThanOrEqual(0.001);
    expect(() => buildCore(anchorCrank(anchorCrank(cd.draft, CRANK_SLOT), CRANK_SLOT))).toThrow();
  });

  it('is built from plain data on either thread, and createLoad makes it', () => {
    const copy = structuredClone(spec);
    expect(createLoad(copy)).toBeInstanceOf(VehicleLoad);
  });

  it('reports no inertia of its own and is always active: only the damper spring touches the crank', () => {
    const load = new VehicleLoad(spec);
    expect(load.inertia()).toBe(0);
    expect(load.active()).toBe(true);
    expect(load.maxStepS()).toBe(spec.maxStepS);
  });
});

describe('the step does not matter', () => {
  // The scripted drive with the real engine until third is in: start, idle, the auto clutch's pull-away, 1→2, 2→3.
  const drive = (dt: number) => {
    const { sim, load } = rig();
    const story = new DriveStory(cd, load, sim);
    const speeds: number[] = [];
    let next = 0;
    runStory(story, Seconds(dt), 12, () => {
      if (story.time >= next * 0.1 - 1e-9) {
        speeds.push(load.chassis.v);
        next++;
      }
    });
    return { speeds, story };
  };
  const ref = drive(1 / 3000);

  it('drives through two upshifts in 12 s at h = 1/3000 s', () => {
    expect(ref.story.shifts.length).toBe(2);
    expect(Math.max(...ref.speeds)).toBeGreaterThan(80 / 3.6);
  });

  it('gives the speed curve of h = 1/3000 s to 1 % at h = 0.001 s, LoadedCrank and VehicleLoad together', () => {
    const run = drive(0.001);
    expect(run.story.shifts.length).toBe(ref.story.shifts.length);
    const n = Math.min(run.speeds.length, ref.speeds.length);
    for (let i = 0; i < n; i++) {
      // A hundredth of a metre per second covers the instants when the speed itself is near zero.
      expect(Math.abs(run.speeds[i]! - ref.speeds[i]!), `t = ${(i * 0.1).toFixed(1)} s`).toBeLessThan(0.01 * ref.speeds[i]! + 0.01);
    }
  });
});

describe('snapshot and restore', () => {
  it('a load restored from a snapshot goes on bit for bit, with the controls, the clutch heat, the tyres and the road', () => {
    const { sim, load } = rig();
    const story = new DriveStory(cd, load, sim);
    // Into second gear at full throttle: a clutch that has slipped and heated, sleeves moved, tyres deflected.
    runStory(story, Seconds(1 / 3000), 9.3);
    expect(load.control.gearIn(load.vehicle.solver)).toBe('2');
    // A road set by a command: the car's commands are not replayed on the other thread, so it travels in the state.
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0.04), surfaceMu: [1, 1, 1, 0.5] });
    const copy = new VehicleLoad(spec);
    copy.restore(structuredClone(load.snapshot()));
    const input: CrankInput = { omega: CrankRadPerS(0), pedal: 0.8, engineNm: CrankNm(150), engineInertia: cd.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      if (i === 1000) for (const l of [load, copy]) l.command({ kind: 'vehicle', action: 'gear', gear: '3' });
      const a = load.step(input, Seconds(1 / 3000));
      const b = copy.step(input, Seconds(1 / 3000));
      expect(b.torqueNm).toBe(a.torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  });

  it('carries the drive mode: a copy that starts in the first one goes on bit for bit in the one that was asked for', () => {
    const { load: built, map } = k2Build({ car: 'porsche-macan-95b', lane: 'own' }).car;
    const moded = withModes(built, driveModesOfCar('porsche-macan-95b')!.modes);
    const load = new VehicleLoad(moded);
    const input: CrankInput = { omega: CrankRadPerS(150), pedal: 0.4, engineNm: CrankNm(0), engineInertia: map.inertia, state: 'running' };
    load.engage({ omega: CrankRadPerS(150), engineNm: CrankNm(0), throttle: 0 });
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    load.command({ kind: 'vehicle', action: 'driveMode', mode: 'sport-plus' });
    for (let i = 0; i < 3000; i++) {
      input.omega = CrankRadPerS(150 + i / 30);
      input.engineNm = CrankNm(120);
      load.step(input, Seconds(1 / 3000));
    }
    const copy = new VehicleLoad(moded);
    expect(copy.mode!.id).toBe('normal');
    copy.restore(structuredClone(load.snapshot()));
    expect(copy.mode!.id).toBe('sport-plus');
    // The engine reads the request before the first step: the mode's pedal and idle are in it.
    expect(copy.engineRequest()).toEqual(load.engineRequest());
    expect(copy.engineRequest()!.throttle).toBeGreaterThan(input.pedal);
    for (let i = 0; i < 3000; i++) {
      const omega = load.crankSpeed + 0.5 * Math.sin(i / 50);
      input.omega = CrankRadPerS(omega);
      const a = load.step(input, Seconds(1 / 3000)).torqueNm;
      const b = copy.step(input, Seconds(1 / 3000)).torqueNm;
      expect(b).toBe(a);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  });

  it('a step of no time (a frame of dt = 0) moves nothing and leaves no NaN behind', () => {
    const { sim, load } = rig();
    const story = new DriveStory(cd, load, sim);
    runStory(story, Seconds(1 / 1000), 5);
    const before = load.snapshot().values;
    sim.step(Seconds(0));
    expect(load.snapshot().values).toEqual(before);
    for (let i = 0; i < 100; i++) sim.step(Seconds(1 / 1000));
    expect(Number.isFinite(sim.rpm)).toBe(true);
    // The speed holds of free members are NaN by design; everything finite before stays finite.
    const after = load.snapshot().values;
    expect(before.every((x, i) => !Number.isFinite(x) || Number.isFinite(after[i]!))).toBe(true);
  });

  it('ignores a snapshot of another size', () => {
    const load = new VehicleLoad(spec);
    load.restore({ kind: 'vehicle', values: new Float64Array(3) });
    expect(load.chassis.v).toBe(0);
  });
});

describe('the scripted drive (stage K2c acceptance)', () => {
  const { sim, load } = rig();
  const story = new DriveStory(cd, load, sim);
  const ratio = (name: string) => cd.gears.find((g) => g.name === name)!.ratio;
  let launchMin = Number.POSITIVE_INFINITY;
  let launchMax = 0;
  let reached = false;
  let ran = false;
  let stalled = false;
  runStory(story, Seconds(1 / 3000), 90, () => {
    ran ||= sim.state === 'running';
    if (ran && sim.state !== 'running') stalled = true;
    // From the moment the engine first reaches the band until the clutch locks.
    const slipping = load.control.phase === 'launch' && story.phase === 'pull' && load.vehicle.solver.state[load.control.spec.clutch] !== LOCKED;
    reached ||= slipping && sim.rpm >= LAUNCH_RPM[0];
    if (reached && slipping) {
      launchMin = Math.min(launchMin, sim.rpm);
      launchMax = Math.max(launchMax, sim.rpm);
    }
  });

  it('starts, idles, pulls away, shifts up four times, brakes to a stop and idles in neutral without stalling', () => {
    expect(story.done).toBe(true);
    expect(stalled).toBe(false);
    expect(story.shifts.map((s) => `${s.from}→${s.to}`)).toEqual(['1→2', '2→3', '3→4', '4→5']);
    expect(load.chassis.v).toBeLessThan(0.05);
    expect(load.control.gearIn(load.vehicle.solver)).toBe('N');
    expect(Math.abs(sim.rpm - cd.map.idleRpm)).toBeLessThan(50);
    expect(story.topSpeed * 3.6).toBeGreaterThan(170);
  });

  it('the auto clutch holds the engine in its pull-away band while it slips', () => {
    expect(launchMin).toBeGreaterThan(LAUNCH_RPM[0] - 150);
    expect(launchMax).toBeLessThan(LAUNCH_RPM[1] + 150);
  });

  it('every upshift drops the engine to its new gear: the classic drop to 8 %, the drop with the car\'s speed change to 6 %', () => {
    for (const s of story.shifts) {
      expect(s.rpmLocked, `${s.from}→${s.to}`).not.toBeNull();
      expect(s.rpmDrop).toBeCloseTo((s.rpmBefore * ratio(s.to)) / ratio(s.from), 6);
      // Above them by the driven tyres' slip under the new gear's pull, which the car's speed does not show.
      expect(Math.abs(s.rpmLocked! / s.rpmDrop - 1), `${s.from}→${s.to}`).toBeLessThan(0.08);
      expect(Math.abs(s.rpmLocked! / s.rpmAtLock! - 1), `${s.from}→${s.to}`).toBeLessThan(0.06);
      expect(s.tLocked! - s.t).toBeLessThan(0.7);
    }
  });

  it('as the clutch locks the engine turns at the driven wheels\' speed through the gear and the final drive (to 3 %: the shafts wind up)', () => {
    for (const s of story.shifts) expect(Math.abs(s.rpmLocked! / s.rpmWheels! - 1), `${s.from}→${s.to}`).toBeLessThan(0.03);
  });
});

describe('on the lift (stage C2)', () => {
  // The Civic hanging on the lift (lift.ts): its tyres carry nothing, and the wheels turn against their hubs' drag.
  // The crank turns at a fixed 2500 rpm, a stiff engine, so the steady state is the drivetrain's own; the real engine
  // and the hand-over come last.
  const civic = 'civic-type-r-fk8';
  const civicRecord = carById(civic)!;
  const civicDrive = driveCarById(civic)!;
  const civicOf = (differential: DifferentialDef) =>
    carDriveOf({ car: civicRecord, drive: { ...civicDrive, differential }, gearbox: gearboxById(civicDrive.gearbox)!, map: catalogueTorqueMap(engineById(civicRecord.engine)!) });
  const H = 1 / 2000;
  const OMEGA = (2500 * Math.PI) / 30;

  /** The car on the lift in fifth at the fixed crank speed for `seconds`, the left wheel braked from `brakeAt` on. */
  function lift(differential: DifferentialDef, seconds: number, brakeAt = Number.POSITIVE_INFINITY) {
    const lcd = civicOf(differential);
    const lspec = liftLoadSpec(lcd);
    const load = new VehicleLoad(lspec);
    const input: CrankInput = { omega: CrankRadPerS(OMEGA), pedal: 0.3, engineNm: CrankNm(120), engineInertia: lcd.map.inertia, state: 'running' };
    load.command({ kind: 'vehicle', action: 'gear', gear: '5' });
    const [left, right] = lcd.driven;
    const s = load.vehicle.solver;
    const springs = s.core.springs.ids;
    const hl = springs.indexOf(HALFSHAFT_LEFT);
    const hr = springs.indexOf(HALFSHAFT_RIGHT);
    // The last second's means: the halfshafts swing on the hanging wheels, which only their own damping calms.
    const mean = { wl: 0, wr: 0, tl: 0, tr: 0 };
    const steps = Math.round(seconds / H);
    const tail = Math.round(1 / H);
    for (let i = 0; i < steps; i++) {
      if (i === Math.round(brakeAt / H)) load.command({ kind: 'vehicle', action: 'wheelBrake', wheel: left, value: 1 });
      load.step(input, Seconds(H));
      if (i >= steps - tail) {
        mean.wl += load.vehicle.bus.omega[left]! / tail;
        mean.wr += load.vehicle.bus.omega[right]! / tail;
        mean.tl += s.springApplied[hl]! / tail;
        mean.tr += s.springApplied[hr]! / tail;
      }
    }
    return { load, lcd, lspec, mean, caseOmega: OMEGA / overallRatio(lcd, lspec, '5')! };
  }

  it('the tyres carry nothing and give no force; the speedometer reads the driven wheels\' rim speed', () => {
    const { load, lcd, mean } = lift({ kind: 'open' }, 6);
    const bus = load.vehicle.bus;
    for (let i = 0; i < 4; i++) {
      expect(bus.fz[i]).toBe(0);
      expect(bus.fx[i]).toBe(0);
    }
    expect(load.chassis.v).toBeCloseTo(((mean.wl + mean.wr) / 2) * lcd.radius[lcd.driven[0]]!, 1);
  });

  it('steady in fifth, the wheels turn at n/(i·i_fd)', () => {
    const { load, lcd, lspec, mean, caseOmega } = lift(civicDrive.differential, 6);
    expect(load.control.gearIn(load.vehicle.solver)).toBe('5');
    // Fifth times the final drive, both in the Civic's transaxle: 0.911 × 4.111 as published, the teeth's own to 0.02 %.
    expect(overallRatio(lcd, lspec, '5')).toBeCloseTo(0.911 * 4.111, 2);
    expect(Math.abs(mean.wl / caseOmega - 1)).toBeLessThan(0.002);
    expect(Math.abs(mean.wr / caseOmega - 1)).toBeLessThan(0.002);
  });

  it('an open differential with the left wheel braked: ω_l + ω_r = 2·ω_case, so the right wheel turns twice as fast', () => {
    const { mean, caseOmega } = lift({ kind: 'open' }, 14, 5);
    expect(mean.wl).toBe(0);
    expect(Math.abs((mean.wl + mean.wr) / (2 * caseOmega) - 1)).toBeLessThan(0.002);
    // Equal torques both sides: the free wheel's drag is all the braked one gets.
    expect(Math.abs(mean.tl - mean.tr)).toBeLessThan(0.05);
    expect(mean.tr).toBeLessThan(1.5);
  });

  it('the Civic\'s helical differential without preload behaves as open (TBR × 0 = 0): the braked wheel gets only TBR × the free one\'s drag', () => {
    const { mean, caseOmega } = lift(civicDrive.differential, 24, 5);
    expect(mean.wl).toBe(0);
    expect(Math.abs(mean.wr / (2 * caseOmega) - 1)).toBeLessThan(0.002);
    expect(mean.tr).toBeLessThan(1.5);
    expect(Math.abs(mean.tl / mean.tr - HELICAL_TBR_ESTIMATE)).toBeLessThan(0.1);
  });

  it('with a preload it passes exactly the preload to the braked wheel (TBR 1); with a bias ratio the preload plus S·T_case', () => {
    const P = 40;
    const plain = lift({ kind: 'helical', tbr: 1, preloadNm: NewtonMetres(P) }, 24, 5).mean;
    expect(plain.wl).toBe(0);
    expect(Math.abs(plain.tl - plain.tr - P)).toBeLessThan(0.05);
    const biased = lift({ kind: 'helical', tbr: 2.5, preloadNm: NewtonMetres(P) }, 24, 5);
    const m = biased.mean;
    const S = lockOfTbr(2.5);
    expect(m.wl).toBe(0);
    expect(Math.abs(m.wr / (2 * biased.caseOmega) - 1)).toBeLessThan(0.002);
    // The model's law, T_braked − T_free = T_pre + S·|T_case|: with a free wheel the braked one gets T_pre/(1 − S).
    expect(Math.abs(m.tl - m.tr - (P + S * (m.tl + m.tr)))).toBeLessThan(0.3);
    expect(m.tl).toBeGreaterThan(P / (1 - S));
  });

  it('no energy from nothing: in neutral with the engine off, the hanging wheels only slow down, and stop', () => {
    const { load, lcd } = lift({ kind: 'open' }, 6);
    load.command({ kind: 'vehicle', action: 'gear', gear: 'N' });
    const input: CrankInput = { omega: CrankRadPerS(0), pedal: 0, engineNm: CrankNm(0), engineInertia: lcd.map.inertia, state: 'off' };
    let last = Number.POSITIVE_INFINITY;
    for (let k = 0; k < 400; k++) {
      // A tenth of a second's mean of the wheels' energy: the halfshafts trade a little with them inside it.
      let e = 0;
      for (let i = 0; i < 200; i++) {
        load.step(input, Seconds(H));
        e += wheelEnergy(load.vehicle.bus, load.vehicle.wheelInertia) / 200;
      }
      expect(e).toBeLessThanOrEqual(last + 1e-9);
      last = e;
    }
    expect(Math.max(...load.vehicle.bus.omega)).toBe(0);
  });

  it('a snapshot taken mid-scenario goes on bit for bit, the wheel brake with it', () => {
    const { load, lspec, lcd } = lift({ kind: 'open' }, 6, 4);
    const copy = new VehicleLoad(lspec);
    copy.restore(structuredClone(load.snapshot()));
    expect(copy.wheelBrake[lcd.driven[0]]).toBe(1);
    const input: CrankInput = { omega: CrankRadPerS(OMEGA), pedal: 0.3, engineNm: CrankNm(120), engineInertia: lcd.map.inertia, state: 'running' };
    for (let i = 0; i < 2000; i++) {
      input.omega = CrankRadPerS(OMEGA + 3 * Math.sin(i / 40));
      expect(copy.step(input, Seconds(H)).torqueNm).toBe(load.step(input, Seconds(H)).torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  });

  it('mute and unmute: the real engine and the car hand over, and the wheels go on without a jump', () => {
    // As Drive does it: the other thread's copy restores the car and adopts the engine's state and speed.
    const lcd = civicOf(civicDrive.differential);
    const lspec = liftLoadSpec(lcd);
    const civicParams = synthConfig(buildEngine(engineById(civicRecord.engine)!)).sim;
    const onLift = () => {
      const sim = new EngineSim(civicParams);
      const load = new VehicleLoad(lspec);
      sim.attach(new LoadedCrank(lcd.map, load));
      return { sim, load };
    };
    const a = onLift();
    a.sim.startImmediately();
    a.sim.pedal = 0.18;
    a.load.command({ kind: 'vehicle', action: 'gear', gear: '3' });
    const run = (sim: EngineSim, seconds: number) => {
      for (let i = 0, n = Math.round(seconds / H); i < n; i++) sim.step(Seconds(H));
    };
    run(a.sim, 3);
    a.load.command({ kind: 'vehicle', action: 'wheelBrake', wheel: lcd.driven[0], value: 1 });
    run(a.sim, 1);
    const [, right] = lcd.driven;
    expect(a.load.vehicle.bus.omega[right]).toBeGreaterThan(50);
    const b = onLift();
    b.sim.start();
    b.sim.pedal = a.sim.pedal;
    b.sim.restore(structuredClone(a.sim.snapshot()));
    // At the hand-over the wheels are where they were, to the bit.
    expect(b.load.vehicle.bus.omega[right]).toBe(a.load.vehicle.bus.omega[right]);
    expect(b.load.vehicle.bus.angle[right]).toBe(a.load.vehicle.bus.angle[right]);
    run(a.sim, 1);
    run(b.sim, 1);
    expect(b.load.vehicle.bus.omega[lcd.driven[0]]).toBe(0);
    expect(b.load.vehicle.bus.omega[right]).toBe(a.load.vehicle.bus.omega[right]);
  });
});

describe('on the whole chassis (stage C6a)', () => {
  // The car builder's factory builds on the free car of the suspensions (road-chassis.ts), with the straight's run.
  const drives = Object.fromEntries((['civic-type-r-fk8', 'porsche-911-carrera-t-992'] as const).map((id) => [id, driveOf(factoryBuild(id))]));
  const civicRun = drives['civic-type-r-fk8']!;
  const onRoad = (d = civicRun) => {
    const sim = new EngineSim(synthConfig(d.engine).sim);
    const load = new VehicleLoad(d.spec);
    sim.attach(new LoadedCrank(d.map, load));
    return { sim, load };
  };
  /**
   * The straight's run from the engine idling: speeds every 0.1 s from the launch, when the brakes came on and the
   * speeds every 0.1 s from then, and the times it gave.
   */
  const launch = (d = civicRun, dt = 1 / 3000, seconds = 10) => {
    const { sim, load } = onRoad(d);
    sim.startImmediately();
    for (let i = 0, n = Math.round(1 / dt); i < n; i++) sim.step(Seconds(dt));
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    const speeds: number[] = [];
    let t = 0;
    let moved = -1;
    let to100 = -1;
    const every = Math.round(0.1 / dt);
    const stop: number[] = [];
    let brakeStep = -1;
    for (let i = 0, n = Math.round(seconds / dt); i < n; i++) {
      if (i % every === 0) speeds.push(load.chassis.v);
      if (brakeStep < 0 && load.launch!.phase === 'brake') brakeStep = i;
      if (brakeStep >= 0 && (i - brakeStep) % every === 0) stop.push(load.chassis.v);
      sim.step(Seconds(dt));
      t += dt;
      if (moved < 0 && load.chassis.v > 0.15) moved = t;
      if (to100 < 0 && load.chassis.v >= 100 / 3.6) to100 = t - moved;
    }
    return { sim, load, speeds, to100, brakeS: brakeStep * dt, stop };
  };
  const ref = launch();

  it('crosses threads as plain data: the chassis from chassisCore runs the free car as the one built here', () => {
    const chassis = buildChassis(catalogueChassis(civicRun.perf.chassisDesign!));
    const a = freeCarOf(chassis);
    const b = freeCarOf(chassisFromCore(structuredClone(chassisCore(chassis))));
    for (const car of [a, b]) {
      car.place(0, 0, 0, 15, 0);
      car.steer = 0.05;
      car.setDrive(1);
    }
    for (let i = 0; i < 2000; i++) {
      a.step(0.001);
      b.step(0.001);
    }
    expect(b.yaw).toBe(a.yaw);
    expect(Array.from(b.sim.pos)).toEqual(Array.from(a.sim.pos));
    expect(createLoad(structuredClone(civicRun.spec))).toBeInstanceOf(VehicleLoad);
  });

  it('stands on its wheels at rest: the loads add up to the weight, and the body does not move', () => {
    const { sim, load } = onRoad();
    sim.startImmediately();
    for (let i = 0; i < 3000; i++) sim.step(Seconds(1 / 1000));
    const fz = load.vehicle.bus.fz;
    expect(fz.reduce((s, x) => s + x, 0)).toBeCloseTo(civicRun.perf.massKg * 9.81, -1);
    expect(Math.abs(load.chassis.v)).toBeLessThan(1e-3);
  });

  it('drives the straight\'s run: launch, upshifts, the brakes from 105 km/h to a stop, the automatic driver on the line', () => {
    const { load } = launch(civicRun, 1 / 1000, 14);
    const road = load.chassis as RoadChassis;
    expect(load.launch!.phase).toBe('off');
    expect(Math.abs(load.chassis.v)).toBeLessThan(0.1);
    expect(road.x).toBeGreaterThan(140);
    expect(Math.abs(road.car.y)).toBeLessThan(0.05);
    expect(Math.abs(road.car.yaw)).toBeLessThan(0.005);
  });

  it('gives the speed curve of h = 1/3000 s to 1 % at h = 1/1000 s over 10 s, the whole chassis on the real engine', () => {
    const run = launch(civicRun, 1 / 1000);
    expect(Math.max(...ref.speeds)).toBeGreaterThan(100 / 3.6);
    // While the car creeps at millimetres per second, before the clutch bites, the error of the 1 ms step is the whole
    // figure: 11 mm/s at t = 0.2 s, 3 mm/s at half the step. Up to 2 m/s the start itself is late by the steps on which
    // the gear, the revs and the clutch are caught, some 5 ms. Once it moves, a hundredth of a metre per second.
    const close = (a: number, b: number, at: string) =>
      expect(Math.abs(a - b), at).toBeLessThan(0.01 * b + (b < 0.05 ? 0.015 : b < 2 ? 0.02 : 0.01));
    // The stop is compared on its own clock: brakes that come on a few milliseconds apart leave a constant difference of
    // speed, which against a speed falling to zero would pass any share of it however well the two runs agree.
    expect(ref.brakeS).toBeGreaterThan(0);
    expect(Math.abs(run.brakeS / ref.brakeS - 1)).toBeLessThan(0.01);
    const n = Math.ceil(Math.min(run.brakeS, ref.brakeS) / 0.1);
    for (let i = 0; i < n; i++) close(run.speeds[i]!, ref.speeds[i]!, `t = ${(i * 0.1).toFixed(1)} s`);
    const m = Math.min(run.stop.length, ref.stop.length);
    expect(m).toBeGreaterThan(20);
    for (let i = 0; i < m; i++) close(run.stop[i]!, ref.stop[i]!, `${(i * 0.1).toFixed(1)} s into the stop`);
  });

  it.each(Object.keys(drives))('the straight\'s 0–100 km/h of %s lands within 5 % of the builder\'s quasi-static figure', (id) => {
    const d = drives[id]!;
    const run = id === 'civic-type-r-fk8' ? ref : launch(d);
    expect(run.to100).toBeGreaterThan(0);
    expect(Math.abs(run.to100 / d.perf.zeroTo100S! - 1)).toBeLessThan(0.05);
  });

  it('steps within the plan\'s budget: the car on the crank, its drivetrain, four tyres and the free car', () => {
    // Whole-car plan, the real-time budget: the drivetrain to 10 µs and the wheels, tyres and ChassisSim to 8 µs a step;
    // in Node with the margin the drivetrain's own test keeps (tests/drivetrain-perf).
    const { load } = launch(civicRun, 1 / 3000, 3);
    const input: CrankInput = { omega: load.crankSpeed, pedal: 1, engineNm: CrankNm(300), engineInertia: civicRun.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) load.step(input, Seconds(1 / 3000));
    const n = 30000;
    const t0 = performance.now();
    for (let i = 0; i < n; i++) load.step(input, Seconds(1 / 3000));
    const us = ((performance.now() - t0) / n) * 1000;
    expect(us).toBeLessThan(40);
  });

  it('a snapshot taken mid-launch goes on bit for bit, the chassis, the driver and the run with it', () => {
    const { load } = launch(civicRun, 1 / 3000, 2.5);
    expect(load.launch!.phase).not.toBe('off');
    const copy = new VehicleLoad(civicRun.spec);
    copy.restore(structuredClone(load.snapshot()));
    const input: CrankInput = { omega: load.crankSpeed, pedal: 1, engineNm: CrankNm(250), engineInertia: civicRun.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      const a = load.step(input, Seconds(1 / 3000));
      const b = copy.step(input, Seconds(1 / 3000));
      expect(b.torqueNm).toBe(a.torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  });

  it('hot, worn tyres go on bit for bit too, on the whole chassis and on the longitudinal one', () => {
    const heated = (type: TyreId, widthMm: number) => ({ rubber: rubberOf(type), width: Millimetres(widthMm), radius: Metres(0.33), pressure: BarGauge(2.3) });
    const heat: CarHeatSpec = { front: heated('semi', 245), rear: heated('semi', 245), air: Celsius(5), road: Celsius(8), surface: ['dry', 'wet', 'dry', 'dry'], water: Millimetres(1) };
    const story = rig(heat);
    runStory(new DriveStory(cd, story.load, story.sim), Seconds(1 / 3000), 9.3);
    const straight = { ...civicRun, spec: { ...civicRun.spec, heat } };
    const cases = [
      [story.load, new VehicleLoad(structuredClone({ ...spec, heat }))],
      [launch(straight, 1 / 3000, 2.5).load, new VehicleLoad(structuredClone(straight.spec))],
    ] as const;
    for (const [load, copy] of cases) {
      const own = load.vehicle.heat ?? (load.chassis as RoadChassis).car.heat!;
      expect(Math.max(...own.heat.surface)).toBeGreaterThan(heat.air + 2);
      expect(Math.min(...own.tread)).toBeLessThan(TYRE_TYPES.semi.tread.value);
      copy.restore(structuredClone(load.snapshot()));
      const input: CrankInput = { omega: load.crankSpeed, pedal: 1, engineNm: CrankNm(250), engineInertia: civicRun.map.inertia, state: 'running' };
      for (let i = 0; i < 3000; i++) {
        input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
        expect(copy.step(input, Seconds(1 / 3000)).torqueNm).toBe(load.step(input, Seconds(1 / 3000)).torqueNm);
      }
      expect(copy.snapshot().values).toEqual(load.snapshot().values);
    }
  });

  it('tyres that can warm but are switched off change no bit, and the switch and its weather go over to the copy', () => {
    const heated = withTyreHeat(civicRun);
    const plain = launch(civicRun, 1 / 3000, 2.5).load;
    const off = launch(heated, 1 / 3000, 2.5).load;
    expect(off.chassis.v).toBe(plain.chassis.v);
    expect(Array.from(off.vehicle.bus.omega)).toEqual(Array.from(plain.vehicle.bus.omega));
    expect(vehicleFrame(off).tyres).toMatchObject({ on: false, share: new Float64Array(4).fill(1) });
    expect(vehicleFrame(plain).tyres).toBeUndefined();

    // Switched on under way, on a road of another warmth than the air: the copy of the other thread has heard of none of it.
    const { sim, load } = onRoad(heated);
    sim.startImmediately();
    load.command({ kind: 'vehicle', action: 'tyreHeat', on: true, air: Celsius(4), road: Celsius(9) });
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    for (let i = 0; i < 9000; i++) sim.step(Seconds(1 / 3000));
    const { tread } = vehicleFrame(load).tyres!;
    expect(Math.max(...tread)).toBeGreaterThan(5);
    const copy = new VehicleLoad(structuredClone(heated.spec));
    copy.restore(structuredClone(load.snapshot()));
    expect(vehicleFrame(copy).tyres).toEqual(vehicleFrame(load).tyres);
    const input: CrankInput = { omega: load.crankSpeed, pedal: 1, engineNm: CrankNm(250), engineInertia: civicRun.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      expect(copy.step(input, Seconds(1 / 3000)).torqueNm).toBe(load.step(input, Seconds(1 / 3000)).torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  });

  it('a warmer road leaves the tyres as warm as they are; other air, or the switch, brings cold new ones', () => {
    const { sim, load } = onRoad(withTyreHeat(civicRun));
    const weather = (on: boolean, air: number, road: number): void => load.command({ kind: 'vehicle', action: 'tyreHeat', on, air: Celsius(air), road: Celsius(road) });
    sim.startImmediately();
    weather(true, 20, 20);
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    for (let i = 0; i < 9000; i++) sim.step(Seconds(1 / 3000));
    const warm = Array.from(vehicleFrame(load).tyres!.tread);
    expect(warm[0]).toBeGreaterThan(21);
    weather(true, 20, 40);
    expect(Array.from(vehicleFrame(load).tyres!.tread)).toEqual(warm);
    weather(true, 5, 40);
    expect(Array.from(vehicleFrame(load).tyres!.tread)).toEqual([5, 5, 5, 5]);
  });

  it('a burnout heats the tyres that spin, and leaves the other two as they were', () => {
    const gt4 = withTyreHeat(driveOf(factoryBuild('porsche-718-cayman-gt4')));
    const { sim, load } = onRoad(gt4);
    sim.startImmediately();
    load.command({ kind: 'vehicle', action: 'tyreHeat', on: true, air: Celsius(20), road: Celsius(20) });
    for (let i = 0; i < 3000; i++) sim.step(Seconds(1 / 3000));
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    // The rear wheels stand on a painted line.
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [1, 1, 0.3, 0.3] });
    sim.pedal = 1;
    for (let i = 0; i < 9000; i++) sim.step(Seconds(1 / 3000));
    const [fl, fr, rl, rr] = vehicleFrame(load).tyres!.tread as unknown as [number, number, number, number];
    expect(Math.min(rl, rr)).toBeGreaterThan(25);
    expect(Math.max(Math.abs(fl - 20), Math.abs(fr - 20))).toBeLessThan(1);
  });

  it('mute mid-launch: the other thread\'s copy goes on from the same speed and keeps driving the run', () => {
    // As Drive does it: the copy takes the whole engine, the car on its crank with it.
    const a = launch(civicRun, 1 / 3000, 2.5);
    const b = onRoad();
    b.sim.start();
    b.sim.pedal = a.sim.pedal;
    b.sim.restore(structuredClone(a.sim.snapshot()));
    expect(b.load.chassis.v).toBe(a.load.chassis.v);
    expect(b.load.launch!.phase).toBe(a.load.launch!.phase);
    for (let i = 0; i < 3000; i++) {
      a.sim.step(Seconds(1 / 3000));
      b.sim.step(Seconds(1 / 3000));
    }
    expect(b.load.chassis.v).toBe(a.load.chassis.v);
  });

  it('the stopwatch in the load times 0–100 and 100–0 by the clock, the same as the speeds the test reads', () => {
    const { load, to100 } = launch(civicRun, 1 / 1000, 14);
    const clock = load.clock!;
    expect(Math.abs(clock.to100 - to100)).toBeLessThan(0.002);
    expect(clock.stopS).toBeGreaterThan(2);
    expect(clock.stopS).toBeLessThan(5);
    // From 100 km/h with the ideal ABS limit: about v²/(2·a) with a little more than 1 g on the street tyre.
    // The builder's figure is every tyre at its peak from the first metre; the driver keeps a twentieth of it in hand and
    // the foot takes a moment, on the same tyre.
    expect(clock.stopM / civicRun.perf.chassis!.brakingM).toBeGreaterThan(1.03);
    expect(clock.stopM / civicRun.perf.chassis!.brakingM).toBeLessThan(1.15);
    expect(load.frame().straight!.to100).toBe(clock.to100);
  });

  it('the stopwatch keeps the last 0–100 while the car rocks back from a hard stop, and drops it at the next start', () => {
    const clock = new StraightClock();
    let t = 0;
    let x = 0;
    const go = (speeds: number[], brake: number): void => {
      for (const v of speeds) clock.step((t = Seconds(t + 0.1)), MetresPerS(v), (x = Metres(x + 0.1 * v)), brake);
    };
    const ramp = Array.from({ length: 61 }, (_, i) => i / 2);
    go(ramp, 0);
    const run = clock.to100;
    expect(run).toBeGreaterThan(5);
    // The springs throw the car back at 0.3 m/s as its brakes stop it.
    go([...[...ramp].reverse(), -0.18, -0.3, -0.1, 0, 0], 1);
    expect(clock.stopS).toBeGreaterThan(4);
    expect(clock.to100).toBe(run);
    go([0.1, 0.5, 2, 4], 0);
    expect(clock.to100).toBeNaN();
    go([15, 28], 0);
    expect(clock.to100).toBeGreaterThan(0);
  });

  it('a copy that drove elsewhere takes the snapshot and goes on bit for bit: nothing of its own past stays', () => {
    const a = launch(civicRun, 1 / 3000, 2.5);
    const b = onRoad();
    b.sim.startImmediately();
    b.load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    b.load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [0.5, 0.6, 0.7, 0.8] });
    b.load.command({ kind: 'vehicle', action: 'brake', value: 0.6 });
    for (let i = 0; i < 6000; i++) b.sim.step(Seconds(1 / 3000));
    b.load.restore(structuredClone(a.load.snapshot()));
    const input: CrankInput = { omega: a.load.crankSpeed, pedal: 1, engineNm: CrankNm(250), engineInertia: civicRun.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) {
      input.omega = CrankRadPerS(a.load.crankSpeed + 0.5 * Math.sin(i / 50));
      expect(b.load.step(input, Seconds(1 / 3000)).torqueNm).toBe(a.load.step(input, Seconds(1 / 3000)).torqueNm);
    }
    expect(b.load.snapshot().values).toEqual(a.load.snapshot().values);
  });

  it('the M3 E30 as made, behind its propshaft and live rear axle, drives the straight\'s run to a stop on the line', () => {
    const { load } = launch(driveOf(factoryBuild('bmw-m3-e30')), 1 / 1000, 20);
    const road = load.chassis as RoadChassis;
    expect(load.launch!.phase).toBe('off');
    expect(Math.abs(load.chassis.v)).toBeLessThan(0.1);
    expect(road.x).toBeGreaterThan(150);
    expect(Math.abs(road.car.y)).toBeLessThan(0.05);
  });

  it('a build that never reaches 105 km/h brakes from its own top speed, and the run ends', () => {
    // The single-cylinder in the Civic on its longest final drive: the builder gives it 91 km/h and no 0–100.
    const slow = driveOf(resolveBuild({ donor: 'civic-type-r-fk8', engine: { catalogue: 'i1' }, finalDrive: 2 }));
    expect(slow.perf.zeroTo100S).toBeNull();
    const { load } = launch(slow, 1 / 1000, 120);
    expect(load.launch!.phase).toBe('off');
    expect(Math.abs(load.chassis.v)).toBeLessThan(0.1);
  });

  it('an engine switched off mid-run ends the run: the pedal is the visitor\'s again', () => {
    const { sim, load } = launch(civicRun, 1 / 1000, 3);
    expect(load.launch!.phase).not.toBe('off');
    sim.stop();
    for (let i = 0; i < 100; i++) sim.step(Seconds(1 / 1000));
    expect(load.launch!.on).toBe(false);
    expect(load.engineRequest()).toBeNull();
    expect(load.control.autoClutch).toBe(true);
  });

  it('the visitor\'s lever ends the run and gives the car back with the auto clutch', () => {
    const { load } = launch(civicRun, 1 / 1000, 2);
    expect(load.launch!.on).toBe(true);
    load.command({ kind: 'vehicle', action: 'gear', gear: 'N' });
    expect(load.launch!.on).toBe(false);
    expect(load.control.autoClutch).toBe(true);
  });
});
