// The driver on the lap (stage C6b; whole-car plan, «the drive live»): the car of a build on the whole chassis round
// the test circuit, the automatic driver steering and driving toward the canonical lap times the pace. At 90 % the
// driver laps every overview car without leaving the track; the visitor's pedals and lever go over the driver's; a
// snapshot mid-lap goes on bit for bit; and the body's roll in a long left turn is to the right, a few degrees, the
// small correction the live oil adds to gravity.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { roadShare } from '../src/brakes/grip.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf, type DriveBuild } from '../src/car-designer/drive.ts';
import { onTyres, withTyreHeat } from '../src/car-designer/drive-tyres.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { lapDriveSpec } from '../src/car-designer/drive-lap.ts';
import type { CrankInput } from '../src/engine/load.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { createLoad } from '../src/engine/loads.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { bodyFelt } from '../src/lubrication/live.ts';
import { OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { carById } from '../src/data/cars.ts';
import { awdCarById } from '../src/data/awd-cars.ts';
import { DEFAULT_PACE, PACE_RANGE } from '../src/vehicle/lap-driver.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { LAP_TRACK_WIDTH_M, TrackPath } from '../src/vehicle/track-path.ts';
import { Celsius, CrankNm, CrankRadPerS, KilogramSquareMetres, Metres, MetresPerS2, Radians, Seconds } from '../src/shared/units.ts';
import { vehicleFrame } from '../src/vehicle/vehicle-frame.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import type { CarId } from '../src/data/ids.ts';

const DT = 1 / 1000;
/** Two laps of a four-wheel-drive car are some 500 thousand steps of a bigger core: more than the default five seconds. */
const LAP_TIMEOUT = (id: CarId): number | undefined => (awdCarById(id) ? 300_000 : undefined);
const drives = new Map<string, DriveBuild>();
const driveFor = (id: CarId): DriveBuild => {
  let d = drives.get(id);
  if (!d) drives.set(id, (d = driveOf(factoryBuild(id))));
  return d;
};

/** The car on the lap with its engine running, before it moves. */
function onLap(d: DriveBuild, pace = DEFAULT_PACE) {
  const spec = lapDriveSpec(d, pace);
  const sim = new EngineSim(synthConfig(d.engine).sim);
  const load = new VehicleLoad(spec);
  sim.attach(new LoadedCrank(d.map, load));
  sim.startImmediately();
  return { sim, load, spec, road: load.chassis as RoadChassis, lap: load.lap! };
}

describe.each(OVERVIEW_CARS)('the lap driver in the %s', (id) => {
  it('laps at 90 % twice, the standing lap and a flying one, without leaving the track', () => {
    const { sim, lap, spec } = onLap(driveFor(id));
    const halfWidth = carById(id)!.dimensions!.widthM / 2;
    let widest = 0;
    // A drivetrain with both axles driven steps shorter than a millisecond (VehicleLoadSpec.maxStepS).
    const dt = spec.driveline ? spec.maxStepS : DT;
    for (let t = 0; t < 260 && lap.laps < 2; t += dt) {
      sim.step(Seconds(dt));
      widest = Math.max(widest, Math.abs(lap.offset));
    }
    expect(lap.laps).toBe(2);
    // Off the track once a side of the car is past the edge.
    expect(widest + halfWidth).toBeLessThan(LAP_TRACK_WIDTH_M / 2);
    // The flying lap: no faster than the driver's plan, and not far behind it.
    expect(lap.lastLap).toBeGreaterThan(lap.planLapS * 0.98);
    expect(lap.lastLap).toBeLessThan(lap.planLapS * 1.15);
    // The plan is the canonical lap times the pace, held in the corners to what the car holds: never faster.
    expect(lap.planLapS).toBeGreaterThanOrEqual(spec.lap!.lapTimeS / DEFAULT_PACE - 1e-6);
  }, LAP_TIMEOUT(id));
});

// The careful driver: he plans for what the shod car holds, brakes with something in hand, shifts up before the engine's drag can
// slide the driven wheels, and eases his foot as they spin. Without any of the car's aids.
describe('the lap driver on snow', () => {
  it.each([['porsche-718-cayman-gt4', 'winter'], ['porsche-718-cayman-gt4', 'street'], ['bmw-m3-e30', 'winter'], ['civic-type-r-fk8', 'winter']] as const)('drives a careful lap: %s on %s tyres stays within a metre and a half of his line', (id, tyre) => {
    const { sim, load, lap } = onLap(driveOf(onTyres(factoryBuild(id), { id: tyre })));
    const mu = roadShare(tyre, 'snow');
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [mu, mu, mu, mu] });
    let widest = 0;
    for (let t = 0; t < 400 && lap.laps < 1; t += DT) {
      sim.step(Seconds(DT));
      widest = Math.max(widest, Math.abs(lap.offset));
    }
    expect(lap.laps).toBe(1);
    expect(widest).toBeLessThan(1.5);
    // From standing still, against a plan that flies over the line.
    expect(lap.lastLap).toBeLessThan(lap.planLapS * 1.25);
  }, 300_000);
});

describe('the lap driver', () => {
  const d = driveFor('civic-type-r-fk8');

  it('crosses threads as plain data, with the track and the profile', () => {
    const spec = lapDriveSpec(d);
    expect(createLoad(structuredClone(spec))).toBeInstanceOf(VehicleLoad);
    expect(spec.launch).toBeUndefined();
    expect(spec.chassis.kind === 'road' && spec.chassis.core.track!.x.length).toBe(spec.lap!.v.length);
  });

  it('plans slower laps at a lower pace, and holds the pace to 70–100 %', () => {
    const { load, lap } = onLap(d, 1);
    const fast = lap.planLapS;
    load.command({ kind: 'vehicle', action: 'pace', value: 0.7 });
    expect(lap.pace).toBe(0.7);
    expect(lap.planLapS).toBeGreaterThan(fast * 1.2);
    load.command({ kind: 'vehicle', action: 'pace', value: 0.2 });
    expect(lap.pace).toBe(PACE_RANGE[0]);
  });

  it('gives way to the visitor: the brake slows the car, a gear takes the lever until it is given back', () => {
    const { sim, load, road, lap } = onLap(d);
    for (let t = 0; t < 8; t += DT) sim.step(Seconds(DT));
    const v = road.v;
    expect(v).toBeGreaterThan(20);
    load.command({ kind: 'vehicle', action: 'brake', value: 1 });
    for (let t = 0; t < 1; t += DT) sim.step(Seconds(DT));
    expect(lap.phase).toBe('visitor');
    expect(road.v).toBeLessThan(v - 5);
    load.command({ kind: 'vehicle', action: 'brake', value: 0 });
    load.command({ kind: 'vehicle', action: 'gear', gear: '2' });
    expect(lap.ownGears).toBe(false);
    for (let t = 0; t < 4; t += DT) sim.step(Seconds(DT));
    expect(load.control.gearIn(load.vehicle.solver)).toBe('2');
    load.command({ kind: 'vehicle', action: 'lapGears', driver: true });
    expect(lap.ownGears).toBe(true);
    for (let t = 0; t < 4; t += DT) sim.step(Seconds(DT));
    expect(lap.phase).toBe('drive');
  });

  it('holds the wheels short of a lock under a full brake in gear, the engine dragging the driven ones', () => {
    // A V12 in the Civic: its drag and inertia through the halfshafts on top of a brake held at the tyres' limit locked
    // the front wheels, and a locked tyre slides at less than its peak, so the car went on into the hairpin.
    const swap = driveOf(resolveBuild({ ...factoryBuild('civic-type-r-fk8'), engine: { catalogue: 'v12' } }));
    const { sim, load, road } = onLap(swap);
    for (let t = 0; t < 8; t += DT) sim.step(Seconds(DT));
    expect(road.v).toBeGreaterThan(25);
    load.command({ kind: 'vehicle', action: 'brake', value: 1 });
    const bus = road.bus;
    let worst = 0;
    for (let t = 0; t < 1.5; t += DT) {
      sim.step(Seconds(DT));
      for (let i = 0; i < 4; i++) if (bus.vx[i]! > 3) worst = Math.min(worst, (bus.omega[i]! * bus.rEff[i]!) / bus.vx[i]! - 1);
    }
    expect(worst).toBeGreaterThan(-0.3);
  });

  it('takes the lever back from neutral at speed in a gear that suits it, and from reverse forward again', () => {
    const { sim, load, road, lap } = onLap(d);
    for (let t = 0; t < 8; t += DT) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'gear', gear: 'N' });
    for (let t = 0; t < 0.5; t += DT) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'lapGears', driver: true });
    for (let t = 0; t < 1; t += DT) sim.step(Seconds(DT));
    const k = load.lap!.spec.gears.findIndex((g) => g.index === load.control.target);
    expect(k).toBeGreaterThan(0);
    expect(load.crankSpeed).toBeLessThan(load.lap!.spec.gears[k]!.upOmega * 1.05);
    // Stopped, in reverse and backing up, then the lever back to the driver: it stops and drives on forward.
    load.command({ kind: 'vehicle', action: 'brake', value: 1 });
    for (let t = 0; t < 6 && road.v > 0.1; t += DT) sim.step(Seconds(DT));
    load.command({ kind: 'vehicle', action: 'gear', gear: 'R' });
    load.command({ kind: 'vehicle', action: 'brake', value: 0 });
    for (let t = 0; t < 3; t += DT) sim.step(Seconds(DT));
    expect(road.v).toBeLessThan(-1);
    load.command({ kind: 'vehicle', action: 'lapGears', driver: true });
    for (let t = 0; t < 8; t += DT) sim.step(Seconds(DT));
    expect(road.v).toBeGreaterThan(5);
    expect(lap.phase).toBe('drive');
  });

  it('counts a lap only once the car has been round: backing over the line and on again is none', () => {
    const { sim, road, lap } = onLap(d);
    for (let t = 0; t < 2; t += DT) sim.step(Seconds(DT));
    const path = road.track!;
    const L = path.spec.length;
    const at = new Float64Array(2);
    const put = (s: number): void => {
      path.point(Metres(s), at);
      road.car.place(at[0]!, at[1]!, path.heading(Metres(s)), 10, 0);
      // A jump, as a restore is: the path searches the whole loop.
      path.forget();
      sim.step(Seconds(DT));
    };
    // Over the line backwards, then forwards again: no lap.
    put(5);
    put(L - 5);
    put(5);
    expect(lap.laps).toBe(0);
    // Round by the middle of the lap: a lap.
    put(L / 2);
    put(L - 5);
    put(5);
    expect(lap.laps).toBe(1);
  });

  it('a snapshot taken mid-lap goes on bit for bit, the driver and its clock with it', () => {
    const { sim, load, spec } = onLap(d);
    for (let t = 0; t < 22; t += DT) sim.step(Seconds(DT));
    const copy = new VehicleLoad(spec);
    copy.restore(structuredClone(load.snapshot()));
    const input: CrankInput = { omega: load.crankSpeed, pedal: 0, engineNm: CrankNm(150), engineInertia: d.map.inertia, state: 'running' };
    for (let i = 0; i < 3000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      expect(copy.step(input, Seconds(DT)).torqueNm).toBe(load.step(input, Seconds(DT)).torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
    expect(copy.lap!.s).toBe(load.lap!.s);
  });

  it('a copy that drove elsewhere finds the car again on restore, not the edge of where it was', () => {
    // The main-thread copy keeps the place it last drove; the car on the audio thread has gone on since. The nearest
    // segment within the window round that stale place would be its edge, short of the car.
    const a = onLap(d);
    const b = onLap(d);
    for (let t = 0; t < 6; t += DT) {
      a.sim.step(Seconds(DT));
      b.sim.step(Seconds(DT));
    }
    const stale = b.lap.s;
    while (a.lap.s < stale + 70) a.sim.step(Seconds(DT));
    b.load.restore(structuredClone(a.load.snapshot()));
    const input: CrankInput = { omega: a.load.crankSpeed, pedal: 0, engineNm: CrankNm(150), engineInertia: d.map.inertia, state: 'running' };
    for (let i = 0; i < 200; i++) {
      expect(b.load.step(input, Seconds(DT)).torqueNm).toBe(a.load.step(input, Seconds(DT)).torqueNm);
      expect(b.lap.s).toBe(a.lap.s);
      expect(b.lap.offset).toBe(a.lap.offset);
    }
    expect(b.load.snapshot().values).toEqual(a.load.snapshot().values);
  });

  it('rolls the body out of the carousel, a few degrees, and the oil feels about that much more of the turn', () => {
    const { sim, road, lap, spec } = onLap(d);
    const track = spec.chassis.kind === 'road' ? spec.chassis.core.track! : null;
    const carousel = d.perf.lap.track.sectors.find((x) => x.id === 'carousel')!;
    let roll = 0;
    let ay = 0;
    let n = 0;
    for (let t = 0; t < 150 && lap.laps < 1; t += DT) {
      sim.step(Seconds(DT));
      const mid = (carousel.s0 + carousel.s1) / 2;
      if (track && Math.abs(lap.s - mid) < 30) {
        roll += road.car.sim.pos[1]!;
        ay += road.car.ay;
        n++;
      }
    }
    expect(n).toBeGreaterThan(100);
    roll /= n;
    ay /= n;
    // A left turn: the acceleration to the left, the body's left side up.
    expect(ay).toBeGreaterThan(4);
    expect(roll).toBeGreaterThan(0);
    expect((roll * 180) / Math.PI).toBeLessThan(5);
    const felt = bodyFelt(MetresPerS2(0), MetresPerS2(ay), MetresPerS2(0), Radians(roll), Radians(0), { ax: MetresPerS2(0), ay: MetresPerS2(0), av: MetresPerS2(0) });
    const turn = Math.atan2(felt.ay, 9.81 + felt.av) - Math.atan2(ay, 9.81);
    expect(turn).toBeCloseTo(roll, 6);
  });
});

describe('the circuit as a path', () => {
  const d = driveOf(factoryBuild('civic-type-r-fk8'));
  const spec = lapDriveSpec(d);
  const track = spec.chassis.kind === 'road' ? spec.chassis.core.track! : null!;

  it('keeps a car far off the line beside the stretch it was on, not on one that passes closer', () => {
    // The hairpin's two legs run about 40 m apart: a car 30 m off one leg toward the other is nearer the other.
    const path = new TrackPath(track);
    const out = { s: 0, offset: 0 };
    const at = new Float64Array(2);
    const s0 = 515;
    path.point(Metres(s0), at);
    const h = path.heading(Metres(s0));
    path.locate(Metres(at[0]!), Metres(at[1]!), out);
    let side = 0;
    for (const sign of [1, -1]) {
      const probe = new TrackPath(track);
      probe.locate(Metres(at[0]! - sign * 30 * Math.sin(h)), Metres(at[1]! + sign * 30 * Math.cos(h)), out);
      if (Math.abs(out.s - s0) > 50) side = sign;
    }
    expect(side).not.toBe(0);
    // Walked out there sideways a metre at a time, the path keeps the leg it started on.
    for (let k = 1; k <= 30; k++) path.locate(Metres(at[0]! - side * k * Math.sin(h)), Metres(at[1]! + side * k * Math.cos(h)), out);
    expect(Math.abs(out.s - s0)).toBeLessThan(2);
    expect(Math.abs(out.offset)).toBeCloseTo(30, 0);
    // Forgotten, it finds the nearest stretch on the whole loop.
    path.forget();
    path.locate(Metres(at[0]! - side * 30 * Math.sin(h)), Metres(at[1]! + side * 30 * Math.cos(h)), out);
    expect(Math.abs(out.s - s0)).toBeGreaterThan(50);
  });
});

describe('the lap driver on tyres that warm (tyres plan, stage T5a)', () => {
  const gt4 = 'porsche-718-cayman-gt4';
  const on = (type: 'semi' | 'slick', at: number, pace: number) => {
    const car = onLap(withTyreHeat(driveOf(onTyres(factoryBuild(gt4), { id: type }))), pace);
    car.load.command({ kind: 'vehicle', action: 'tyreHeat', on: true, air: Celsius(at), road: Celsius(at) });
    return car;
  };

  it('warms a semi-slick lap by lap, and the pressure and the friction rise with it', () => {
    const { sim, load, lap } = on('semi', 20, DEFAULT_PACE);
    const after: Array<{ tread: number; bar: number; share: number }> = [];
    for (let t = 0; t < 400 && lap.laps < 3; t += DT) {
      const laps = lap.laps;
      sim.step(Seconds(DT));
      if (lap.laps === laps) continue;
      const { tread, pressure, share } = vehicleFrame(load).tyres!;
      after.push({ tread: Math.min(...tread), bar: Math.min(...pressure), share: Math.min(...share) });
    }
    expect(after).toHaveLength(3);
    expect(after[0]!.tread).toBeGreaterThan(25);
    for (const key of ['tread', 'bar', 'share'] as const) {
      expect(after[1]![key]).toBeGreaterThan(after[0]![key]);
      expect(after[2]![key]).toBeGreaterThan(after[1]![key]);
    }
  }, 60_000);

  it('changes no bit of the lap while the heat is off', () => {
    const drive = driveFor(gt4);
    const [plain, off] = [onLap(drive), onLap(withTyreHeat(drive))];
    for (let t = 0; t < 12; t += DT) {
      plain.sim.step(Seconds(DT));
      off.sim.step(Seconds(DT));
    }
    expect(plain.road.v).toBeGreaterThan(5);
    expect(off.road.v).toBe(plain.road.v);
    expect([off.lap.s, off.lap.offset, off.lap.planLapS]).toEqual([plain.lap.s, plain.lap.offset, plain.lap.planLapS]);
    expect(Array.from(off.load.vehicle.bus.omega)).toEqual(Array.from(plain.load.vehicle.bus.omega));
  }, 60_000);

  it('a copy taken mid-lap on cold tyres goes on bit for bit, what the driver counts on with it', () => {
    const { sim, load, spec, lap } = on('semi', -5, 1);
    for (let t = 0; t < 22; t += DT) sim.step(Seconds(DT));
    expect(lap.tyres).toBeLessThan(0.9);
    // This thread's copy was never told of the weather, and its driver planned for tyres that hold it all.
    const copy = new VehicleLoad(structuredClone(spec));
    copy.restore(structuredClone(load.snapshot()));
    expect(copy.lap!.tyres).toBe(lap.tyres);
    expect(Array.from(copy.lap!.plan)).toEqual(Array.from(lap.plan));
    const input: CrankInput = { omega: load.crankSpeed, pedal: 0, engineNm: CrankNm(150), engineInertia: KilogramSquareMetres(0.15), state: 'running' };
    for (let i = 0; i < 6000; i++) {
      input.omega = CrankRadPerS(load.crankSpeed + 0.5 * Math.sin(i / 50));
      expect(copy.step(input, Seconds(DT)).torqueNm).toBe(load.step(input, Seconds(DT)).torqueNm);
    }
    expect(copy.snapshot().values).toEqual(load.snapshot().values);
  }, 60_000);

  it('stays on the road on a cold slick at full pace, for the driver counts on what the tyres hold', () => {
    const { sim, load, lap } = on('slick', 0, 1);
    const halfWidth = carById(gt4)!.dimensions!.widthM / 2;
    const { plan: warm } = vehicleFrame(load).lap!;
    let widest = 0;
    for (let t = 0; t < 130 && lap.laps < 1; t += DT) {
      sim.step(Seconds(DT));
      widest = Math.max(widest, Math.abs(lap.offset));
    }
    expect(lap.laps).toBe(1);
    expect(widest + halfWidth).toBeLessThan(LAP_TRACK_WIDTH_M / 2);
    const { tyres, plan } = vehicleFrame(load).lap!;
    expect(tyres).toBeLessThan(0.8);
    expect(plan).toBeGreaterThan(warm);
  }, 60_000);
});
