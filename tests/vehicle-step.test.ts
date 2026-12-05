// The car as a load on the crank (whole-car plan, tests/vehicle-step; stage K2c): the real engine on LoadedCrank
// drives the BMW M3 E30 through VehicleLoad. The same manoeuvre at 1/3000 and 1/1000 s gives the same speeds to 1 %;
// a load restored from a snapshot goes on bit for bit; the scripted drive pulls away and shifts up four times, each
// drop landing where the gear ratios put it. drivetrain-dynamics 13 and 16 test the stall and the hand-over. On the
// lift (stage C2) the Civic's wheels hang: the steady wheel speed, the open and the helical differential with one wheel
// braked, the energy, and the hand-over on mute.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { carById } from '../src/data/cars.ts';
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
import { CRANK_SLOT, VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { driveCarById } from '../src/data/drive-cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { carDriveOf } from '../src/drivetrain/car-model.ts';
import { HALFSHAFT_LEFT, HALFSHAFT_RIGHT, HELICAL_TBR_ESTIMATE, lockOfTbr } from '../src/drivetrain/final-drive.ts';
import { liftLoadSpec, overallRatio } from '../src/drivetrain/lift-load.ts';
import type { DifferentialDef } from '../src/drivetrain/spec.ts';
import { wheelEnergy } from '../src/vehicle/wheel.ts';

const cd = buildCarDrive('bmw-m3-e30');
const spec = vehicleLoadSpec(cd);
const params = synthConfig(buildEngine(engineById(carById('bmw-m3-e30')!.engine)!)).sim;

/** The E30's engine on its drivetrain, standing in neutral with the engine off. */
function rig(): { sim: EngineSim; load: VehicleLoad } {
  const sim = new EngineSim(params);
  const load = new VehicleLoad(spec);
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
    runStory(story, dt, 14, () => {
      if (story.time >= next * 0.1 - 1e-9) {
        speeds.push(load.chassis.v);
        next++;
      }
    });
    return { speeds, story };
  };
  const ref = drive(1 / 3000);

  it('drives through two upshifts in 14 s at h = 1/3000 s', () => {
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
    runStory(story, 1 / 3000, 9.3);
    expect(load.control.gearIn(load.vehicle.solver)).toBe('2');
    // A road set by a command: the car's commands are not replayed on the other thread, so it travels in the state.
    load.command({ kind: 'vehicle', action: 'road', gradeRad: 0.04, surfaceMu: [1, 1, 1, 0.5] });
    const copy = new VehicleLoad(spec);
    copy.restore(structuredClone(load.snapshot()));
    const input: CrankInput = { omega: 0, pedal: 0.8, engineNm: 150, engineInertia: cd.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) {
      input.omega = load.crankSpeed + 0.5 * Math.sin(i / 50);
      if (i === 1000) for (const l of [load, copy]) l.command({ kind: 'vehicle', action: 'gear', gear: '3' });
      const a = load.step(input, 1 / 3000);
      const b = copy.step(input, 1 / 3000);
      expect(b.torqueNm).toBe(a.torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  });

  it('a step of no time (a frame of dt = 0) moves nothing and leaves no NaN behind', () => {
    const { sim, load } = rig();
    const story = new DriveStory(cd, load, sim);
    runStory(story, 1 / 1000, 5);
    const before = load.snapshot().values;
    sim.step(0);
    expect(load.snapshot().values).toEqual(before);
    for (let i = 0; i < 100; i++) sim.step(1 / 1000);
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
  runStory(story, 1 / 3000, 90, () => {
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
    const input: CrankInput = { omega: OMEGA, pedal: 0.3, engineNm: 120, engineInertia: lcd.map.inertia, state: 'running' };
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
      load.step(input, H);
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
    const plain = lift({ kind: 'helical', tbr: 1, preloadNm: P }, 24, 5).mean;
    expect(plain.wl).toBe(0);
    expect(Math.abs(plain.tl - plain.tr - P)).toBeLessThan(0.05);
    const biased = lift({ kind: 'helical', tbr: 2.5, preloadNm: P }, 24, 5);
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
    const input: CrankInput = { omega: 0, pedal: 0, engineNm: 0, engineInertia: lcd.map.inertia, state: 'off' };
    let last = Number.POSITIVE_INFINITY;
    for (let k = 0; k < 400; k++) {
      // A tenth of a second's mean of the wheels' energy: the halfshafts trade a little with them inside it.
      let e = 0;
      for (let i = 0; i < 200; i++) {
        load.step(input, H);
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
    const input: CrankInput = { omega: OMEGA, pedal: 0.3, engineNm: 120, engineInertia: lcd.map.inertia, state: 'running' };
    for (let i = 0; i < 2000; i++) {
      input.omega = OMEGA + 3 * Math.sin(i / 40);
      expect(copy.step(input, H).torqueNm).toBe(load.step(input, H).torqueNm);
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
      for (let i = 0, n = Math.round(seconds / H); i < n; i++) sim.step(H);
    };
    run(a.sim, 3);
    a.load.command({ kind: 'vehicle', action: 'wheelBrake', wheel: lcd.driven[0], value: 1 });
    run(a.sim, 1);
    const [, right] = lcd.driven;
    expect(a.load.vehicle.bus.omega[right]).toBeGreaterThan(50);
    const b = onLift();
    b.sim.start();
    b.sim.pedal = a.sim.pedal;
    b.load.restore(structuredClone(a.load.snapshot()));
    b.sim.adopt(a.sim.state, a.sim.rpm);
    // At the hand-over the wheels are where they were, to the bit.
    expect(b.load.vehicle.bus.omega[right]).toBe(a.load.vehicle.bus.omega[right]);
    expect(b.load.vehicle.bus.angle[right]).toBe(a.load.vehicle.bus.angle[right]);
    run(a.sim, 1);
    run(b.sim, 1);
    expect(b.load.vehicle.bus.omega[lcd.driven[0]]).toBe(0);
    expect(Math.abs(b.load.vehicle.bus.omega[right]! / a.load.vehicle.bus.omega[right]! - 1)).toBeLessThan(0.02);
  });
});
