// The hot brakes of the live car (brakes plan, stage B7a): the pedal through the car's own hydraulics onto its own
// discs, which heat by whatever brakes them. A car without them is what it was; a cold one stops as it did; a row of
// stops heats the discs as the brakes section's own run has it; and the lap's driver learns by feel alone. Then the stability and the
// traction control behind their switch (stage BE4): off, or asleep under a driver's own run, the car is the one without them.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import type { Ms, Ms2 } from '../src/brakes/units.ts';
import { factoryBrakes } from '../src/brake-designer/defaults.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { roadShare } from '../src/brakes/grip.ts';
import { withOwnBrakes } from '../src/car-designer/drive-brakes.ts';
import { withStability } from '../src/car-designer/drive-stability.ts';
import { onTyres } from '../src/car-designer/drive-tyres.ts';
import { driveOf, type DriveBuild } from '../src/car-designer/drive.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { heatCarOf, heatRunOf } from '../src/data/brake-heat.ts';
import { buildCarDrive } from '../src/data/car-drive.ts';
import { brakeControlSpec } from '../src/drivetrain/control/brakes.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { stateSize } from '../src/shared/state.ts';
import { Radians, Seconds } from '../src/shared/units.ts';
import { steadyLimits } from '../src/suspension/lap.ts';
import { BRAKE_GRIP, STOP_KMH } from '../src/vehicle/launch-driver.ts';
import type { SurfaceId } from '../src/vehicle/surface.ts';
import { vehicleFrame } from '../src/vehicle/vehicle-frame.ts';
import { VehicleLoad, type VehicleLoadSpec } from '../src/vehicle/vehicle-load.ts';
import { FL, RL } from '../src/vehicle/wheel-bus.ts';

const GT4 = 'porsche-718-cayman-gt4';
const E30 = 'bmw-m3-e30';
const CARS = [GT4, E30] as const;
const DT = 1 / 1000;
/** A straight's run is some 13 s of 1 ms steps, a lap 80 s: on a busy machine more than the default five seconds. */
const RUNS_MS = 60_000;
const LAPS_MS = 180_000;

const drives = Object.fromEntries(CARS.map((id) => [id, driveOf(factoryBuild(id))])) as Record<(typeof CARS)[number], DriveBuild>;

function onCrank(d: DriveBuild, spec: VehicleLoadSpec = d.spec) {
  const sim = new EngineSim(synthConfig(d.engine).sim);
  const load = createLoad(structuredClone(spec)) as VehicleLoad;
  sim.attach(new LoadedCrank(d.map, load));
  sim.startImmediately();
  return { sim, load };
}
type Run = ReturnType<typeof onCrank>;

/** 0–100–0 as the page's button has it, until the run gives the car back; from the end of the last one it goes on. */
function straight({ sim, load }: Run, each?: () => void): void {
  load.command({ kind: 'vehicle', action: 'launch', on: true });
  sim.step(Seconds(DT));
  for (let t = 0; t < 40 && load.launch!.phase !== 'off'; t += DT) {
    sim.step(Seconds(DT));
    each?.();
  }
  expect(load.launch!.phase).toBe('off');
  expect(Math.abs(load.chassis.v)).toBeLessThan(0.5);
}

describe('a car without its own brakes in the spec', () => {
  it('has none, and one with them is the same car to the bit until somebody brakes', () => {
    const d = drives[E30];
    const [plain, own] = [onCrank(d), onCrank(d, withOwnBrakes(d).spec)];
    expect(plain.load.brakes).toBeNull();
    expect(vehicleFrame(plain.load).brakes).toBeUndefined();
    expect(own.load.snapshot().values.length - plain.load.snapshot().values.length).toBe(stateSize(own.load.brakes!));
    // The switch means nothing to it.
    plain.load.command({ kind: 'vehicle', action: 'brakesCold', on: true });
    for (const { load } of [plain, own]) load.command({ kind: 'vehicle', action: 'launch', on: true });
    while (plain.load.launch!.phase !== 'brake') {
      plain.sim.step(Seconds(DT));
      own.sim.step(Seconds(DT));
      if (own.load.chassis.v !== plain.load.chassis.v) throw new Error(`at ${plain.load.chassis.v} m/s the car with its own brakes parts from the other`);
    }
    expect(own.load.vehicle.bus.omega).toEqual(plain.load.vehicle.bus.omega);
    expect(own.sim.rpm).toBe(plain.sim.rpm);
  }, RUNS_MS);

  it('is every car nobody has written the brakes of', () => {
    const civic = driveOf(factoryBuild('civic-type-r-fk8'));
    expect(withOwnBrakes(civic)).toBe(civic);
  });
});

describe.each(CARS)('the brakes of the %s', (id) => {
  const d = drives[id];
  const own = withOwnBrakes(d);

  it('cold, stop it as the brakes that never heated did, within 2 %', () => {
    const [was, now] = [onCrank(d), onCrank(own)];
    now.load.command({ kind: 'vehicle', action: 'brakesCold', on: true });
    for (const run of [was, now]) straight(run);
    expect(now.load.clock!.stopM / was.load.clock!.stopM - 1).toBeLessThan(0.02);
    // The plain ones end at BRAKE_FLOORED_G, and the semi-slicks of the GT4 hold more than that: its own brakes reach it.
    expect(now.load.clock!.stopM / was.load.clock!.stopM - 1).toBeGreaterThan(id === GT4 ? -0.1 : -0.02);
    // «Cold for ever» stays cold.
    expect([...vehicleFrame(now.load).brakes!.discC]).toEqual([20, 20, 20, 20]);
  }, RUNS_MS);

  it("ten runs and stops heat the discs as the brakes section's own ten stops do, within 15 %", () => {
    const run = onCrank(own);
    // The section's run brakes as the straight's driver does: from the same speed, and as hard.
    const decel = (BRAKE_GRIP * steadyLimits(heatCarOf(id).grip).braking) as Ms2;
    const model = heatRunOf({ car: id, run: { kind: 'stops', stops: 10, from: (STOP_KMH / 3.6) as Ms, decel } });
    const { stops } = model.finish().result;
    for (let i = 0; i < 10; i++) {
      straight(run);
      const { discC } = vehicleFrame(run.load).brakes!;
      const after = stops[i]!.after;
      for (const [w, axle] of [[FL, 0], [RL, 1]] as const) {
        const [mine, theirs] = [discC[w]! - 20, after[axle]! - 20];
        expect(Math.abs(mine / theirs - 1), `stop ${i + 1}, ${w === FL ? 'front' : 'rear'}: ${mine.toFixed(0)} K against ${theirs.toFixed(0)}`).toBeLessThan(0.15);
      }
    }
  }, RUNS_MS);

  it('switched to cold they are cold at once, and switched back they heat from there', () => {
    const run = onCrank(own);
    straight(run);
    const hot = vehicleFrame(run.load).brakes!.discC[FL]!;
    expect(hot).toBeGreaterThan(50);
    run.load.command({ kind: 'vehicle', action: 'brakesCold', on: true });
    expect(vehicleFrame(run.load).brakes).toMatchObject({ coldOnly: true, fade: 0, fluidC: 20 });
    straight(run);
    expect(vehicleFrame(run.load).brakes!.discC[FL]).toBe(20);
    run.load.command({ kind: 'vehicle', action: 'brakesCold', on: false });
    straight(run);
    expect(Math.abs(vehicleFrame(run.load).brakes!.discC[FL]! - hot)).toBeLessThan(2);
  }, RUNS_MS);
});

describe("the visitor's own foot on the straight", () => {
  /** From 100 km/h with the pedal held where it is: the way, m, and how long the anti-lock works and is told of, ms. */
  const stop = (d: DriveBuild, pedal: number) => {
    const { sim, load } = onCrank(d);
    load.command({ kind: 'vehicle', action: 'launch', on: true });
    while (load.chassis.v < 100 / 3.6) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'launch', on: false });
    load.command({ kind: 'vehicle', action: 'brake', value: pedal });
    const from = load.chassis.x;
    let [works, held] = [0, 0];
    while (load.chassis.v > 0.1) {
      sim.step(Seconds(DT));
      if (!load.brakes) continue;
      if (load.brakes.frame().antiLock) works++;
      else if (load.brakes.system.pressure[RL]! < load.brakes.system.foot.pressure[RL]!) held++;
    }
    return { metres: load.chassis.x - from, works, held };
  };

  it('all the way down has the anti-lock at work, and stops the car in less than brakes that lock', () => {
    const d = drives[GT4];
    const [locked, own] = [stop(d, 1), stop(withOwnBrakes(d), 1)];
    expect(own.metres).toBeLessThan(0.9 * locked.metres);
    expect(own.works).toBeGreaterThan(1500);
  }, RUNS_MS);

  it('a light one has it asleep, though the unit holds the rear axle back a little', () => {
    const own = stop(withOwnBrakes(drives[GT4]), 0.1);
    expect(own.works).toBe(0);
    expect(own.held).toBeGreaterThan(100);
  }, RUNS_MS);
});

describe('the hand-over between threads', () => {
  it('goes on bit for bit from the middle of a braking, on a copy that had other brakes before included', () => {
    const d = withOwnBrakes(drives[GT4]);
    const spec = lapDriveSpec(d, 1);
    const { sim, load } = onCrank(d, spec);
    const braking = (): boolean => load.vehicle.bus.brakeNm[FL]! > 300 && load.chassis.v > 25 && load.brakes!.frame().discC[FL]! > 150;
    for (let t = 0; t < 60 && !braking(); t += DT) sim.step(Seconds(DT));
    expect(braking()).toBe(true);
    const fresh = onCrank(d, spec);
    const elsewhere = onCrank(d, spec);
    for (let t = 0; t < 12; t += DT) elsewhere.sim.step(Seconds(DT));
    elsewhere.load.command({ kind: 'vehicle', action: 'brakesCold', on: true });
    const copies = [fresh, elsewhere];
    const input = { t: 0, dt: DT, omega: sim.rpm * (Math.PI / 30), theta: 0, throttle: 0, fuelCut: false, state: 'running' as const, engineJ: 0.15, engineNm: 40 };
    for (const copy of copies) copy.load.restore(structuredClone(load.snapshot()));
    for (let i = 0; i < 4000; i++) {
      input.theta += input.omega * DT;
      const t = load.step(input as never, Seconds(DT)).torqueNm;
      for (const copy of copies) if (copy.load.step(input as never, Seconds(DT)).torqueNm !== t) throw new Error(`step ${i}: the copy's torque differs`);
    }
    for (const copy of copies) expect(copy.load.snapshot().values).toEqual(load.snapshot().values);
  }, RUNS_MS);
});

describe('whoever brakes a wheel heats its disc', () => {
  it('the EDL of a car with its left wheels on ice, whose driver has not touched the pedal', () => {
    const d = withOwnBrakes(drives[E30]);
    const brake = brakeControlSpec(buildCarDrive(E30).car, { edl: true, vectoring: false });
    const { sim, load } = onCrank(d, { ...lapDriveSpec(d), driveline: { brake } as VehicleLoadSpec['driveline'] });
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [0.1, 1, 0.1, 1] });
    sim.pedal = 0.7;
    for (let t = 0; t < 3; t += DT) sim.step(Seconds(DT));
    const { system, pedalNm } = load.brakes!;
    expect(pedalNm[RL]).toBe(0);
    const edlJ = load.driveline!.brakes!.heatJ[RL]!;
    expect(edlJ).toBeGreaterThan(5000);
    // What the wheel's own bookkeeping of the EDL says, over the same steps.
    expect(Math.abs(system.heatJ[RL]! / edlJ - 1)).toBeLessThan(0.03);
    expect(system.heatJ[RL + 1]).toBe(0);
    expect(load.brakes!.frame().discC[RL]! - 20).toBeGreaterThan(1.5);
  }, RUNS_MS);
});

describe("the lap's driver on brakes that give less", () => {
  const d = withOwnBrakes(drives[GT4]);
  /** Two laps at full pace: the second, once the driver knows the brakes. */
  const secondLap = (change: (load: VehicleLoad) => void) => {
    const { sim, load } = onCrank(d, lapDriveSpec(d, 1));
    change(load);
    const lap = load.lap!;
    let widest = 0;
    let pedal = 0;
    for (let t = 0; t < 230 && lap.laps < 2; t += DT) {
      sim.step(Seconds(DT));
      if (lap.laps === 0) continue;
      widest = Math.max(widest, Math.abs(lap.offset));
      pedal = Math.max(pedal, load.control.brake);
    }
    expect(lap.laps).toBe(2);
    const [shift, offLimit, chassis] = lap.split.last;
    expect(Math.abs(shift! + offLimit! + chassis! - (lap.lastLap - lap.spec.lapTimeS))).toBeLessThan(0.05);
    return { effort: lap.feel!.effort, counted: lap.counted, frame: vehicleFrame(load).lap!, widest, pedal, plan: lap.planLapS, last: lap.lastLap };
  };

  it('presses harder and brakes earlier when even the whole pedal is too little, and gets round as wide as ever', () => {
    const cold = secondLap((load) => load.command({ kind: 'vehicle', action: 'brakesCold', on: true }));
    expect(cold.counted).toBe(1);
    expect(cold.effort).toBeLessThan(1.15);
    // A servo that failed: a fault that only the foot tells of, and leaves a third of the pressure.
    const weak = secondLap((load) => (load.brakes!.system.faults.boosterFailed = true));
    expect(weak.pedal).toBeGreaterThan(cold.pedal);
    expect(weak.effort).toBeGreaterThan(2);
    expect(weak.counted).toBeLessThan(0.85);
    expect(weak.frame.braking).toBe(weak.counted);
    // Earlier on the brakes is a slower plan, and a slower lap.
    expect(weak.plan).toBeGreaterThan(cold.plan + 1);
    expect(weak.last).toBeGreaterThan(cold.last + 0.5);
    expect(weak.widest).toBeLessThan(cold.widest + 0.5);
  }, LAPS_MS);

  it('stays on the circuit from the first lap on drums far too small for the car', () => {
    // The LuAZ's under the Civic: cold, the whole pedal gives half of what the plan asks, and hot a quarter.
    const drums = withOwnBrakes(driveOf(resolveBuild({ ...factoryBuild('civic-type-r-fk8'), brakes: { design: factoryBrakes('luaz-969m') } })));
    const { sim, load } = onCrank(drums, lapDriveSpec(drums, 1));
    const lap = load.lap!;
    expect(lap.counted).toBeLessThan(0.6);
    let widest = 0;
    for (let t = 0; t < 230 && lap.laps < 2; t += DT) {
      sim.step(Seconds(DT));
      widest = Math.max(widest, Math.abs(lap.offset));
    }
    expect(lap.laps).toBe(2);
    expect(lap.counted).toBeLessThan(0.35);
    // Half the road is 6 m wide; it was 44 m off it while the last light touch before a bend undid what the driver had learnt.
    expect(widest).toBeLessThan(4);
  }, LAPS_MS);
});

describe('the stability and the traction control in the drive', () => {
  const own = withOwnBrakes(drives[GT4]);
  const d = withStability(own);
  const road = (load: VehicleLoad, surface: SurfaceId, tyre = d.perf.car.tyre.id): void => {
    const mu = roadShare(tyre, surface);
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [mu, mu, mu, mu] });
  };
  const esp = (load: VehicleLoad, on: boolean): void => load.command({ kind: 'vehicle', action: 'esp', on });
  const aids = (load: VehicleLoad) => vehicleFrame(load).brakes!.aids!;
  /** The lap's driver at `pace` on a road, until the car has gone `laps` round: the last one's time and what they did in it, s with a wheel braked too. */
  const lap = (pace: number, on: boolean, surface: SurfaceId = 'dry', laps = 2, of = d) => {
    const { sim, load } = onCrank(of, lapDriveSpec(of, pace));
    esp(load, on);
    road(load, surface, of.perf.car.tyre.id);
    let before = 0;
    let braked = 0;
    let widest = 0;
    for (let t = 0; t < 400 && load.lap!.laps < laps; t += DT) {
      sim.step(Seconds(DT));
      const frame = load.brakes!.aids!.frame();
      if (load.lap!.laps < laps - 1) before = frame.count;
      else if (frame.braked.some((since) => since === 0)) braked += DT;
      widest = Math.max(widest, Math.abs(load.lap!.offset));
    }
    return { laps: load.lap!.laps, time: load.lap!.lastLap, count: aids(load).count - before, braked, widest };
  };

  it('are only on a car whose record says it had them, and the figures of the builder are without', () => {
    expect(own.spec.brakes!.stability).toBeUndefined();
    expect(vehicleFrame(onCrank(own).load).brakes!.aids).toBeUndefined();
    // The E30 came with an anti-lock and no more, and nobody has written the Civic's brakes down.
    const e30 = withOwnBrakes(drives[E30]);
    expect(withStability(e30)).toBe(e30);
    const civic = driveOf(factoryBuild('civic-type-r-fk8'));
    expect(withStability(civic)).toBe(civic);
    // The unit knows this chassis: the speed at which it answers the steering the most is a road car's.
    const { frontM, rearM, frontSlip, rearSlip } = d.spec.brakes!.stability!.handling;
    const characteristic = Math.sqrt((frontM + rearM) / (frontSlip - rearSlip));
    expect(characteristic * 3.6).toBeGreaterThan(60);
    expect(characteristic * 3.6).toBeLessThan(130);
    // The rear axle's device is the one the car has: none of its torque goes unspent by the brake.
    expect(d.spec.brakes!.traction!.axles.map(({ wheels }) => wheels)).toEqual([[RL, RL + 1]]);
  });

  it('switched off, the car is the one without them to the bit, where they would have worked too', () => {
    const [without, off, on] = [own, d, d].map((of) => onCrank(of, lapDriveSpec(of, 1)));
    esp(off!.load, false);
    // The switch means nothing to a car without them.
    esp(without!.load, true);
    for (const { load } of [without!, off!, on!]) road(load, 'snow');
    for (let t = 0; t < 40; t += DT) {
      for (const { sim } of [without!, off!, on!]) sim.step(Seconds(DT));
      if (off!.load.chassis.v !== without!.load.chassis.v || off!.sim.rpm !== without!.sim.rpm) throw new Error(`the cars part at ${t} s`);
    }
    expect(off!.load.vehicle.bus.omega).toEqual(without!.load.vehicle.bus.omega);
    expect(off!.load.brakes!.system.heatJ).toEqual(without!.load.brakes!.system.heatJ);
    expect(aids(off!.load)).toMatchObject({ on: false, count: 0, cut: Infinity });
    expect(aids(on!.load).count).toBeGreaterThan(0);
    // The driver minds his own foot on snow, so he is as far without them.
    expect(on!.load.lap!.s).toBeGreaterThan(0.99 * off!.load.lap!.s);
  }, RUNS_MS);

  it.each(['dry', 'snow'] as const)('sleep through the run 0–100–0, %s', (surface) => {
    const [without, on] = [onCrank(own), onCrank(d)];
    for (const { load } of [without, on]) {
      road(load, surface);
      load.command({ kind: 'vehicle', action: 'launch', on: true });
    }
    for (let t = 0; t < (surface === 'dry' ? 5 : 12); t += DT) {
      without.sim.step(Seconds(DT));
      on.sim.step(Seconds(DT));
      if (on.load.chassis.v !== without.load.chassis.v) throw new Error(`the cars part at ${t} s`);
    }
    expect(aids(on.load)).toMatchObject({ on: true, asleep: true, count: 0 });
    // The visitor has the car back, and them with it.
    on.load.command({ kind: 'vehicle', action: 'launch', on: false });
    on.sim.step(Seconds(DT));
    expect(aids(on.load).asleep).toBe(false);
  }, RUNS_MS);

  it('the gas floored on snow: the engine is held back, and the wheels roll instead of spinning', () => {
    const [off, on] = [false, true].map((works) => {
      const run = onCrank(d);
      road(run.load, 'snow');
      esp(run.load, works);
      run.load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
      run.sim.pedal = 1;
      // The flywheel's speed goes into the snow, which holds a semi-slick with 0.1 g: 12 s until the wheels are back.
      for (let t = 0; t < 14; t += DT) run.sim.step(Seconds(DT));
      return run.load;
    });
    const spin = ({ vehicle: { bus }, chassis }: VehicleLoad): number => (bus.omega[RL]! * bus.rEff[RL]!) / chassis.v;
    expect(spin(off!)).toBeGreaterThan(3);
    expect(spin(on!)).toBeLessThan(1.3);
    // A sliding tyre holds nearly as much as a rolling one on this road, so straight ahead the way gained is small.
    expect(on!.chassis.v).toBeGreaterThan(off!.chassis.v);
    expect(aids(on!).count).toBeGreaterThan(0);
    expect(aids(on!).cut).toBeLessThan(1);
    expect(aids(off!).cut).toBe(Infinity);
  }, RUNS_MS);

  it('go on bit for bit on the other thread from the middle of their work, and the switch goes with them', () => {
    const spec = lapDriveSpec(d, 1);
    const { sim, load } = onCrank(d, spec);
    const wheelBraked = (): boolean => load.chassis.v > 15 && aids(load).braked.some((since) => since === 0);
    let t = 0;
    for (; t < 60 && !wheelBraked(); t += DT) sim.step(Seconds(DT));
    expect(wheelBraked()).toBe(true);
    const copy = onCrank(d, spec).load;
    esp(copy, false);
    copy.restore(structuredClone(load.snapshot()));
    expect(aids(copy)).toEqual(aids(load));
    const input = { t: 0, dt: DT, omega: sim.rpm * (Math.PI / 30), theta: 0, throttle: 0.6, fuelCut: false, state: 'running' as const, engineJ: 0.15, engineNm: 200 };
    for (let i = 0; i < 4000; i++) {
      input.theta += input.omega * DT;
      if (copy.step(input as never, Seconds(DT)).torqueNm !== load.step(input as never, Seconds(DT)).torqueNm) throw new Error(`step ${i}: the copy's torque differs`);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
    esp(load, false);
    copy.restore(structuredClone(load.snapshot()));
    expect(aids(copy).on).toBe(false);
  }, RUNS_MS);

  it("leave the lap's driver alone below his limit", () => {
    expect(lap(0.7, true).count).toBe(0);
  }, LAPS_MS);

  // Clean laps at the full pace: the control hears the car a few times in the bends that the driver takes at the limit, and
  // brakes a wheel for half a second to a second and a half of them, 0.0 to 0.2 s of the lap's time (docs/brake-model.md).
  it.each(['semi', 'street', 'slick'] as const)("at the limit of a dry road cost the lap's driver next to nothing, on %s", (tyre) => {
    const of = tyre === d.perf.car.tyre.id ? d : withStability(withOwnBrakes(driveOf(onTyres(factoryBuild(GT4), { id: tyre }))));
    expect(of.perf.car.tyre.id).toBe(tyre);
    const [off, on] = [lap(1, false, 'dry', 2, of), lap(1, true, 'dry', 2, of)];
    expect(off.braked).toBe(0);
    expect(on.braked).toBeLessThan(2);
    expect(on.time - off.time).toBeLessThan(0.4);
    expect(on.widest).toBeLessThan(off.widest + 0.5);
  }, LAPS_MS);

  it("bring the lap's driver round on ice sooner and closer to his line than his own care does", () => {
    // 257 s against 272, and 0.8 m off the line against 3.7.
    const of = withStability(withOwnBrakes(driveOf(onTyres(factoryBuild(GT4), { id: 'winter' }))));
    const [off, on] = [lap(1, false, 'ice', 1, of), lap(1, true, 'ice', 1, of)];
    expect([off.laps, on.laps]).toEqual([1, 1]);
    expect(on.time).toBeLessThan(0.97 * off.time);
    expect(on.widest).toBeLessThan(1.5);
    expect(on.widest).toBeLessThan(off.widest);
  }, LAPS_MS);

  it("let the lap's driver round on snow, who plans for the road he is on", () => {
    const { load } = onCrank(d, lapDriveSpec(d, 1));
    const dry = load.lap!.planLapS;
    const { laps, time } = lap(1, true, 'snow', 1);
    expect(laps).toBe(1);
    expect(time).toBeGreaterThan(1.5 * dry);
  }, LAPS_MS);
});
