// A dual-clutch box in a car (the 718 Cayman GT4 with its seven-speed PDK): the car on the crank in the AudioWorklet
// path (VehicleLoad with control/dct-car.ts over the manual control), the gearbox section's runs (runs.ts) and the
// car builder's drive. What is held is physics, not tuning:
// - the gears are Porsche's: each overall ratio is the published ratio times the total transmission ratio RA 3.62,
//   and in a gear that holds the road speed is the engine's speed over that ratio times the tyre's rolling radius;
// - an upshift at full load hands the torque from one clutch to the other: the drive at the wheels never breaks and the
//   car never stops gaining speed, where a manual box's shift opens its clutch and the drive falls to nothing;
// - the box picks its gears in D and holds them in M, shifts down as the car slows, refuses a downshift past the rev
//   limit and has no clutch pedal;
// - a snapshot taken during a swap goes on bit for bit on another copy (the worklet and the main thread).

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import type { CarDrive } from '../src/drivetrain/car-model.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { carVehicle } from '../src/drivetrain/car-model.ts';
import { dynamicRun, setRolling } from '../src/drivetrain/runs.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { fullLoadTorque } from '../src/drivetrain/engine-stub.ts';
import { CrankNm, CrankRadPerS, KmPerH, MetresPerS, RAD_S_PER_RPM, Seconds } from '../src/shared/units.ts';
import { tyreRadiiM } from '../src/vehicle/car.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { RL, RR } from '../src/vehicle/wheel-bus.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';

const ID = 'porsche-718-cayman-gt4';
const PDK = gearboxById('dct/porsche-718-cayman-gt4')!;
const RA = PDK.published.finalDrive!;
const DT = 1 / 1000;
const drive = driveOf(factoryBuild(ID));
const cd = buildCarDrive(ID);

/** The car on the straight with its engine running, standing in neutral. */
function onRoad(spec = drive.spec) {
  const sim = new EngineSim(synthConfig(drive.engine).sim);
  const load = new VehicleLoad(spec);
  sim.attach(new LoadedCrank(drive.map, load));
  sim.startImmediately();
  return { sim, load, dct: load.dct! };
}

const driveNm = (load: VehicleLoad): number => load.vehicle.bus.driveNm[RL]! + load.vehicle.bus.driveNm[RR]!;

describe('the PDK\'s gears in the car', () => {
  it('are Porsche\'s ratios times the total transmission ratio, in the catalogue\'s drive and in the builder\'s', () => {
    const published = PDK.published.ratios;
    expect(published).toEqual([3.91, 2.29, 1.65, 1.3, 1.08, 0.88, 0.71]);
    expect(RA).toBe(3.62);
    // The record's teeth give every figure to its published digit.
    cd.gears.forEach((g, k) => expect(g.ratio * cd.axle.ratio, g.name).toBeCloseTo(published[k]! * RA, 1));
    // The builder's copy picks the upper pairs at one centre distance: within one per cent.
    drive.cd.gears.forEach((g, k) => expect(Math.abs((g.ratio * (drive.cd as CarDrive).axle.ratio) / (published[k]! * RA) - 1), g.name).toBeLessThan(0.01));
    // The final drive sits in the box: nothing applies 3.62 a second time.
    expect(cd.axle.ratio).toBe(1);
    expect(cd.gears.map((g) => g.clutch)).toEqual(['K1', 'K2', 'K1', 'K2', 'K1', 'K2', 'K1']);
  });

  it('roll at the engine\'s speed over the overall ratio times the rolling radius in every gear', () => {
    const r = tyreRadiiM(cd.car).rear;
    for (const g of cd.gears) {
      const veh = carVehicle(cd);
      const v = 20;
      setRolling(cd, veh, MetresPerS(v), g);
      const s = veh.solver;
      const crank = s.core.members.indexOf('crank');
      const engine = s.memberSpeed(crank);
      expect((engine / (g.ratio * cd.axle.ratio)) * r, g.name).toBeCloseTo(v, 9);
      // And the whole core keeps it: a second at the torque that holds the road load, the gear holding.
      for (let t = 0; t < 1; t += DT) {
        s.memberTorque[crank] = 0;
        veh.step(DT);
      }
      const now = (s.memberSpeed(crank) / (g.ratio * cd.axle.ratio)) * r;
      expect(Math.abs(now / (veh.chassis as LongitudinalChassis).v - 1), g.name).toBeLessThan(0.01);
    }
  });
});

describe('the gearbox section\'s standing start', () => {
  it('upshifts without a break in the drive: the car gains speed through every swap', () => {
    let worst = Infinity;
    let swaps = 0;
    let was = '';
    dynamicRun(cd, {
      maxS: Seconds(12),
      observe: (veh, phase) => {
        if (phase === 'swap') worst = Math.min(worst, (veh.chassis as LongitudinalChassis).ax);
        if (phase === 'swap' && was !== 'swap') swaps++;
        was = phase;
      },
    });
    expect(swaps).toBeGreaterThanOrEqual(3);
    // Lower while the oncoming clutch pulls the engine down, but never a pause: well above nothing.
    expect(worst).toBeGreaterThan(2);
  });
});

describe('the car on the crank with its PDK', () => {
  it('crosses threads as plain data and has no clutch pedal', () => {
    const copy = createLoad(structuredClone(drive.spec)) as VehicleLoad;
    expect(copy.dct).not.toBeNull();
    copy.command({ kind: 'vehicle', action: 'autoClutch', on: false });
    copy.command({ kind: 'vehicle', action: 'clutch', pedal: 1 });
    expect(copy.control.autoClutch).toBe(true);
    expect(copy.control.pedal).toBe(0);
  });

  it('runs the straight\'s standing start through its gears with no break in the drive, the two clutches swapping', () => {
    const { sim, load, dct } = onRoad();
    for (let t = 0; t < 0.5; t += DT) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    const seen = new Set<string>();
    let swaps = 0;
    let swapping = false;
    let before = 0;
    let dip = Infinity;
    let worstAx = Infinity;
    let both = false;
    let cut = false;
    for (let t = 0; t < 12 && load.launch!.phase !== 'brake'; t += DT) {
      sim.step(Seconds(DT));
      const s = load.vehicle.solver;
      seen.add(load.control.gearIn(s));
      if (dct.active && !swapping) {
        swaps++;
        before = driveNm(load);
      }
      swapping = dct.active;
      if (!swapping) continue;
      dip = Math.min(dip, driveNm(load) / before);
      worstAx = Math.min(worstAx, load.chassis.ax);
      const [k1, k2] = dct.clutches;
      if (s.command[k1]! > 0.05 && s.command[k2]! > 0.05) both = true;
      if (load.engineRequest()?.maxNm !== undefined) cut = true;
    }
    expect(load.launch!.phase).toBe('brake');
    // Porsche's second runs past 100 km/h: one swap before the brakes.
    expect([...seen]).toEqual(expect.arrayContaining(['1', '2']));
    expect(swaps).toBeGreaterThanOrEqual(1);
    // Both clutches carried torque at once (the torque phase), and the engine's torque was cut in the inertia phase.
    expect(both).toBe(true);
    expect(cut).toBe(true);
    // The drive at the wheels never fell to nothing, and the car kept gaining speed through every swap.
    expect(dip).toBeGreaterThan(0.33);
    expect(worstAx).toBeGreaterThan(1);
    // 0–100 km/h by the straight's stopwatch: the builder's figure, which shifts with no pause either.
    expect(Math.abs(load.clock!.to100 / evaluateBuild(factoryBuild(ID)).zeroTo100S! - 1)).toBeLessThan(0.05);
  });

  it('keeps the next gear up waiting while the driver in the load is flat out and the visitor\'s own pedal rests', () => {
    const spec = structuredClone(drive.spec);
    spec.launch!.stopKmh = KmPerH(200);
    const { sim, load, dct } = onRoad(spec);
    for (let t = 0; t < 0.5; t += DT) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    const swapS: number[] = [];
    let swapping = false;
    for (let t = 0; t < 16 && load.launch!.phase !== 'brake'; t += DT) {
      sim.step(Seconds(DT));
      if (dct.active && !swapping) {
        expect(dct.tcu.waiting, `the gear for the swap out of ${dct.tcu.from + 1}`).toBe(dct.tcu.target);
        swapS.push(0);
      }
      swapping = dct.active;
      if (swapping) swapS[swapS.length - 1]! += DT;
    }
    // Through second and third to fourth: with the gear waiting no swap is longer than the unit's own phases
    // (0.05 + 0.1 + 0.2 + 0.08 s); a sleeve that had to go in first held the engine on its limiter for half a second.
    expect(swapS.length).toBe(3);
    for (const s of swapS) expect(s).toBeLessThan(0.5);
  });

  it('a manual box, by comparison, breaks the drive for its shift', () => {
    const manual = driveOf(factoryBuild('porsche-911-carrera-t-992'));
    let least = Infinity;
    dynamicRun(manual.cd as CarDrive, {
      maxS: Seconds(8),
      observe: (veh, phase) => {
        if (phase === 'shift') least = Math.min(least, (veh.chassis as LongitudinalChassis).ax);
      },
    });
    expect(least).toBeLessThan(0);
  });

  it('holds its gear in M up to the limiter, shifts down as the car slows and refuses a downshift past the limit', () => {
    const { sim, load, dct } = onRoad();
    load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    sim.pedal = 1;
    let maxRpm = 0;
    for (let t = 0; t < 4; t += DT) {
      sim.step(Seconds(DT));
      maxRpm = Math.max(maxRpm, sim.rpm);
    }
    // First held: at the limiter, never second.
    expect(load.control.gearIn(load.vehicle.solver)).toBe('1');
    expect(maxRpm).toBeGreaterThan(0.97 * drive.map.limitRpm);
    // Up to fourth with the paddles.
    for (const g of ['2', '3', '4']) {
      load.command({ kind: 'vehicle', action: 'gear', gear: g });
      for (let t = 0; t < 1.5; t += DT) sim.step(Seconds(DT));
      expect(load.control.gearIn(load.vehicle.solver)).toBe(g);
    }
    // Into first at this speed would take the engine far past its limit: refused, fourth stays.
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    for (let t = 0; t < 0.5; t += DT) sim.step(Seconds(DT));
    expect(load.control.gearIn(load.vehicle.solver)).toBe('4');
    expect(dct.active).toBe(false);
    // Off the pedal and on the brake: the box shifts down by itself before the engine lugs, and the car stops in a
    // low gear with the engine running.
    sim.pedal = 0;
    load.command({ kind: 'vehicle', action: 'brake', value: 0.6 });
    for (let t = 0; t < 8; t += DT) sim.step(Seconds(DT));
    expect(Math.abs(load.chassis.v)).toBeLessThan(0.3);
    expect(sim.state).toBe('running');
    expect(['1', '2', 'N']).toContain(load.control.gearIn(load.vehicle.solver));
  });

  it('blips the throttle for a downshift with the foot off', () => {
    const { sim, load, dct } = onRoad();
    load.command({ kind: 'vehicle', action: 'dctAuto', on: false });
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    for (let t = 0; t < 0.5; t += DT) sim.step(Seconds(DT));
    sim.pedal = 0.4;
    for (const g of ['1', '2', '3']) {
      load.command({ kind: 'vehicle', action: 'gear', gear: g });
      for (let t = 0; t < 1.5; t += DT) sim.step(Seconds(DT));
    }
    expect(load.control.gearIn(load.vehicle.solver)).toBe('3');
    // Slow enough for second (it runs to 112 km/h at the limit).
    expect(load.chassis.v * 3.6).toBeLessThan(90);
    sim.pedal = 0;
    for (let t = 0; t < 0.5; t += DT) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'gear', gear: '2' });
    let blipped = false;
    for (let t = 0; t < 1.5; t += DT) {
      sim.step(Seconds(DT));
      if (dct.blip > 0 && (load.engineRequest()?.throttle ?? 0) > 0.5) blipped = true;
    }
    expect(blipped).toBe(true);
    expect(load.control.gearIn(load.vehicle.solver)).toBe('2');
  });

  it('goes on bit for bit from a snapshot taken in the middle of a swap', () => {
    // Two copies of the car on one simple crank each: the full-load torque of the map, the load's torque against it.
    const a = new VehicleLoad(drive.spec);
    const b = new VehicleLoad(drive.spec);
    const J = drive.map.inertia;
    const crank = { omega: 2000 * RAD_S_PER_RPM };
    const input = (c: { omega: number }): CrankInput => ({ omega: CrankRadPerS(c.omega), pedal: 1, engineNm: fullLoadTorque(drive.map, CrankRadPerS(c.omega)), engineInertia: J, state: 'running' });
    const step = (load: VehicleLoad, c: { omega: number }): void => {
      const i = input(c);
      const tq = load.step(i, Seconds(DT));
      c.omega += ((i.engineNm - tq.torqueNm) / J) * DT;
    };
    a.engage({ omega: CrankRadPerS(crank.omega), engineNm: CrankNm(0), throttle: 0 });
    a.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    let k = 0;
    while (!(a.dct!.tcu.phase === 'inertia') && k++ < 20000) step(a, crank);
    expect(a.dct!.tcu.phase).toBe('inertia');
    b.restore(a.snapshot());
    const other = { omega: crank.omega };
    for (let i = 0; i < 800; i++) {
      step(a, crank);
      step(b, other);
    }
    expect(Array.from(b.snapshot().values)).toEqual(Array.from(a.snapshot().values));
    expect(other.omega).toBe(crank.omega);
  });
});
