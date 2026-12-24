// The centre lock set in levels (stage V3b): the WRX STI's DCCD on the lift and in the drive. Its clutch between the open
// centre and the lock, what the dash reads of the axles, and the words of its state.
import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { buildAnyDrive, buildAwdDrive } from '../src/data/car-drive.ts';
import { centreLevelOptions, centreLevelsOf } from '../src/data/centre-levels.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { CENTRE_CLUTCH, overallRatio, type AwdDrive } from '../src/drivetrain/awd.ts';
import { centreCommand, clampLevel, levelNm } from '../src/drivetrain/control/centre-level.ts';
import { elementIndex } from '../src/drivetrain/core.ts';
import { liftLoadSpec } from '../src/drivetrain/lift-load.ts';
import { SLIP } from '../src/drivetrain/solver.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { NewtonMetres, Seconds } from '../src/shared/units.ts';
import { centreState } from '../src/ui/car/centre-dash.ts';
import { CentreMeter, shareOf, whole, type CentreReadings } from '../src/ui/car/centre-readings.ts';
import { VehicleLoad, type VehicleCommand, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { RL } from '../src/vehicle/wheel-bus.ts';

const STI = 'subaru-wrx-sti-va';
const H = 1 / 3000;
const levels = centreLevelsOf(STI)!;
const drive = driveOf(factoryBuild(STI));
const cd = drive.cd as AwdDrive;
const ICE = 0.1;

/** The STI's engine with the load of `spec` on its crank, and the dash's figures read thirty times a second. */
function rig(spec: VehicleLoadSpec) {
  const sim = new EngineSim(synthConfig(drive.engine).sim);
  const load = new VehicleLoad(structuredClone(spec));
  sim.attach(new LoadedCrank(drive.map, load));
  sim.startImmediately();
  const meter = new CentreMeter(cd);
  let shown: CentreReadings | null = null;
  const run = (seconds: number, each?: (r: CentreReadings) => void): CentreReadings => {
    for (let i = 1, n = Math.round(seconds / H); i <= n; i++) {
      sim.step(Seconds(H));
      if (i % 100) continue;
      shown = meter.step(load.frame());
      each?.(shown!);
    }
    return shown!;
  };
  const send = (cmd: Record<string, unknown>): void => load.command({ kind: 'vehicle', ...cmd } as unknown as VehicleCommand);
  const level = (n: number): void => {
    const c = centreCommand(levels, n);
    send({ action: 'centreClutch', level: c.clutch });
    send({ action: 'centreLock', locked: c.locked });
  };
  return { sim, load, run, send, level };
}

describe('the levels', () => {
  it('are the clutch at a share of its capacity, and the lock at the top', () => {
    expect(centreCommand(levels, 0)).toEqual({ clutch: 0, locked: false });
    expect(centreCommand(levels, 3)).toEqual({ clutch: 0.5, locked: false });
    expect(centreCommand(levels, 6)).toEqual({ clutch: 1, locked: true });
    expect([-1, 2.4, 9].map((n) => clampLevel(levels, n))).toEqual([0, 2, 6]);
    expect(levelNm(levels, 3)).toBe(levels.clutchNm / 2);
    expect(centreLevelsOf('civic-type-r-fk8')).toBeNull();
    expect(centreLevelOptions('toyota-gr-yaris')).toEqual({});
  });

  it('put a clutch in the drive and on the lift that changes nothing while it is open: one 0–100 of the car on the site', () => {
    expect(drive.spec.driveline!.clutch).toBeGreaterThanOrEqual(0);
    expect(liftLoadSpec(buildAnyDrive(STI)).driveline!.clutch).toBeGreaterThanOrEqual(0);
    expect(awdDynamicRun(cd).zeroTo100S).toBe(awdDynamicRun(buildAwdDrive(STI)).zeroTo100S);
  });
});

describe('on the road', () => {
  it('splits 41:59 with the centre open; with the front on ice a level moves its own torque back, and the top one ties the axles', () => {
    const r = rig(drive.spec);
    r.send({ action: 'gear', gear: '1' });
    r.run(0.5);
    r.sim.pedal = 0.4;
    r.run(2);
    const open: number[] = [];
    r.run(0.5, (a) => open.push(a.frontShare!));
    expect(open.reduce((s, x) => s + x, 0) / open.length).toBeCloseTo(0.41, 2);
    r.send({ action: 'road', gradeRad: 0, surfaceMu: [ICE, ICE, 1, 1] });
    const apart = r.run(1.5);
    expect(apart.held).toBe(false);
    expect(apart.frontRpm).toBeGreaterThan(1.5 * apart.rearRpm);
    // Level 1: the clutch slips at a sixth of its capacity, all of it to the slower rear axle.
    r.level(1);
    const some = r.run(0.3);
    const s = r.load.vehicle.solver;
    const e = elementIndex(s.core, CENTRE_CLUTCH);
    expect(s.state[e]).toBe(SLIP);
    expect(Math.abs(s.torque[e]!)).toBeCloseTo(levelNm(levels, 1), 6);
    expect(some.frontShare!).toBeLessThan(0.41);
    const shareAt1 = some.frontShare!;
    // The top level: the axles turn as one, and the front keeps only what the ice bears.
    r.level(6);
    const locked = r.run(1);
    expect(r.load.frame().driveline).toMatchObject({ lock: true, lockHeld: true });
    expect(locked.held).toBe(true);
    expect(locked.frontRpm / locked.rearRpm).toBeCloseTo(1, 1);
    expect(locked.frontShare!).toBeLessThan(shareAt1);
  });

  it('a clutch strong enough holds: the frame says so, and the held level survives the hand-over', () => {
    const r = rig(drive.spec);
    r.send({ action: 'gear', gear: '1' });
    r.run(0.5);
    r.sim.pedal = 0.3;
    r.level(4);
    expect(r.run(2).held).toBe(true);
    const state = { clutchLevel: 4 / 6, clutchHeld: true, lockHeld: false };
    expect(r.load.frame().driveline).toMatchObject(state);
    const copy = new VehicleLoad(structuredClone(drive.spec));
    copy.restore(structuredClone(r.load.snapshot()));
    expect(copy.frame().driveline).toMatchObject(state);
  });
});

describe('the standing start with the driver in the load', () => {
  it('holds the engine to the weaker axle while the clutch is open, and uses both axles\' grip once a level is set', () => {
    const to100 = (n: number): number => {
      const r = rig(drive.spec);
      r.level(n);
      r.send({ action: 'launch', on: true });
      for (let t = 0; t < 12 && !r.load.frame().straight?.to100; t += 0.1) r.run(0.1);
      return r.load.frame().straight!.to100!;
    };
    const open = to100(0);
    expect(Math.abs(open / drive.perf.zeroTo100S! - 1)).toBeLessThan(0.05);
    for (const n of [1, 6]) expect(to100(n), `level ${n}`).toBeLessThan(open - 0.01);
  }, 60_000);
});

describe('on the lift', () => {
  it('one wheel braked: the open centre parts the axles about their weighted mean, and a level ties them again', () => {
    const r = rig(liftLoadSpec(buildAnyDrive(STI)));
    r.send({ action: 'gear', gear: '1' });
    r.run(0.5);
    r.sim.pedal = 0.3;
    r.run(3);
    r.send({ action: 'wheelBrake', wheel: RL, value: 0.3 });
    const open = { ...r.run(3) };
    expect(open.held).toBe(false);
    expect(open.frontRpm).toBeGreaterThan(1.2 * open.rearRpm);
    expect(r.load.frame().wheelOmega[RL]).toBeCloseTo(0, 1);
    // The gears hold the axles' mean, weighted by the shares, to the crank over the gear.
    const crank = r.sim.rpm / overallRatio(cd, '1');
    expect((0.41 * open.frontRpm + 0.59 * open.rearRpm) / crank).toBeCloseTo(1, 1);
    r.level(2);
    const tied = r.run(3);
    expect(tied.held).toBe(true);
    expect(tied.frontRpm / tied.rearRpm).toBeCloseTo(1, 1);
    r.level(0);
    expect(r.run(1).held).toBe(false);
  });
});

describe('the dash', () => {
  it('gives an axle that drags none of the torque, and no split where there is next to none', () => {
    expect(shareOf(410, 590)).toBeCloseTo(0.41, 12);
    expect(shareOf(-410, -590)).toBeCloseTo(0.41, 12);
    expect(shareOf(-100, 900)).toBe(0);
    expect(shareOf(900, -100)).toBe(1);
    expect(shareOf(5, 5)).toBeNull();
  });

  it('starts from the figures of the first frame, and has none for a car without a centre', () => {
    const f = structuredClone(rig(drive.spec).load.frame());
    f.driveline!.frontNm = NewtonMetres(100);
    f.driveline!.rearNm = NewtonMetres(300);
    f.driveline!.lockHeld = true;
    expect(new CentreMeter(cd).step(f)).toMatchObject({ frontNm: 100 * cd.awd.front.finalDrive.ratio, frontShare: 0.25, held: true });
    delete (f as { driveline?: unknown }).driveline;
    expect(new CentreMeter(cd).step(f)).toBeNull();
  });

  it('reads 0 for an axle that all but stands and creeps back, not −0', () => {
    expect([-0.3, 0.4, -18.4].map(whole)).toEqual([0, 0, -18]);
  });

  it('says whether the axles turn as one', () => {
    expect(centreState(levels, 0, false, 0.41)).toBe('Відкритий: момент ділять шестерні, 41:59');
    expect(centreState(levels, 3, false, 0.41)).toBe('Муфта ковзає й переносить 250 Н·м (оцінка)');
    expect(centreState(levels, 3, true, 0.41)).toBe('Муфта тримає: осі крутяться разом');
    expect(centreState(levels, 6, true, 0.41)).toBe('Заблоковано: осі крутяться разом');
  });
});
