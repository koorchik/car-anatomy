// The recorded runs of the beginner's route (src/vehicle/road-record.ts and route-runs.ts, stage H4) on its car, the M3
// E30: the record is the drive's own car whatever portions it was worked out in, and what steps 7 to 9 say of the tyre,
// the spring and the brake is what it holds. The figures are the model's; what each must be against another is physics.

import { describe, expect, it } from 'vitest';
import { synthConfig } from '../src/audio/synth.ts';
import { factoryBuild } from '../src/car-designer/build.ts';
import { driveOf } from '../src/car-designer/drive.ts';
import { ownForceShare } from '../src/data/brake-cars.ts';
import { stopRunOf } from '../src/data/brake-stops.ts';
import { Kmh } from '../src/brakes/units.ts';
import { LoadedCrank } from '../src/engine/loaded-crank.ts';
import { EngineSim } from '../src/engine/sim.ts';
import { kmhToMps, KmPerH, MetresPerS, mpsToKmh, Radians, Seconds } from '../src/shared/units.ts';
import { newRoadMoment, ROAD_SAMPLE_S, RoadRecorder, roadDuration, sampleRoad, type RoadMoment, type RoadRecord, type RoadRun } from '../src/vehicle/road-record.ts';
import { brakeRun, FLOORED_PEDAL, GENTLE_PEDAL, HUMP_AT, HUMP_LENGTH, humpRun, LAUNCH_S, launchRun, stoppingDistance } from '../src/vehicle/route-runs.ts';
import { PEDAL } from '../src/ui/how/road-steps.ts';
import { SURFACE_MU } from '../src/vehicle/surface.ts';
import { VehicleLoad } from '../src/vehicle/vehicle-load.ts';
import { FL, FR, RL, RR, WHEELS } from '../src/vehicle/wheel-bus.ts';

const d = driveOf(factoryBuild('bmw-m3-e30'));
const chassis = d.spec.chassis.kind === 'road' ? d.spec.chassis.core.chassis : null!;
const record = (run: RoadRun): RoadRecord => new RoadRecorder(d, run).finish();
const at = (r: RoadRecord, t: number): RoadMoment => sampleRoad(r, Seconds(t), newRoadMoment(r));
const kmh = (v: number): number => mpsToKmh(MetresPerS(v));
/** Speed of a wheel's rim, km/h. */
const rim = (r: RoadRecord, m: RoadMoment, wheel: number): number => kmh(m.omega[wheel]! * r.radius[wheel]!);
/** The way from the lowest to the highest of a figure between two moments. */
function swing(r: RoadRecord, from: number, to: number, read: (m: RoadMoment) => number): number {
  const m = newRoadMoment(r);
  let lo = Infinity;
  let hi = -Infinity;
  for (let t = from; t <= to; t += ROAD_SAMPLE_S) {
    const x = read(sampleRoad(r, Seconds(t), m));
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return hi - lo;
}

const floored = { dry: record(launchRun(FLOORED_PEDAL, 'dry')), snow: record(launchRun(FLOORED_PEDAL, 'snow')) };
const gentle = record(launchRun(GENTLE_PEDAL, 'snow'));
const damped = record(humpRun(true));
const undamped = record(humpRun(false));
const stopDry = record(brakeRun(1, 'dry'));
const stopSnow = record(brakeRun(1, 'snow'));
const stopIce = record(brakeRun(1, 'ice'));
/** Stops whose wheels keep rolling, and one with the pedal between. */
const rolling = [record(brakeRun(0.2, 'dry')), record(brakeRun(0.3, 'dry')), record(brakeRun(0.1, 'snow'))];
const half = record(brakeRun(0.5, 'dry'));

describe('the recorder', () => {
  it('gives the run of one pass, bit for bit, in whatever portions, with another run worked out between them', () => {
    const runs = [launchRun(FLOORED_PEDAL, 'snow'), humpRun(false), brakeRun(1, 'dry')].map((run) => new RoadRecorder(d, run));
    // A sample at a time, in turn; one of the runs in larger bites.
    for (let k = 0; runs.some((r) => !r.done); k++) runs.forEach((r, i) => r.advance(i === 1 && k % 7 === 0 ? 2 : 0));
    for (const [i, whole] of [floored.snow, undamped, stopDry].entries()) {
      const cut = runs[i]!.record;
      expect(cut.samples).toBe(whole.samples);
      expect(cut.data).toEqual(whole.data);
      expect(cut.stop).toEqual(whole.stop);
    }
  }, 30_000);

  it('is the car of the drive: the same engine and load stepped by hand end at the same speed, to the bit', () => {
    const sim = new EngineSim(synthConfig(d.engine).sim);
    const load = new VehicleLoad(d.spec);
    sim.attach(new LoadedCrank(d.map, load));
    sim.startImmediately();
    const mu = SURFACE_MU.snow;
    load.command({ kind: 'vehicle', action: 'road', gradeRad: Radians(0), surfaceMu: [mu, mu, mu, mu] });
    load.command({ kind: 'vehicle', action: 'gear', gear: '1' });
    sim.pedal = FLOORED_PEDAL;
    const every = Math.ceil(ROAD_SAMPLE_S / d.spec.maxStepS);
    for (let i = 0; i < Math.round(LAUNCH_S / ROAD_SAMPLE_S) * every; i++) sim.step(Seconds(ROAD_SAMPLE_S / every));
    const end = at(floored.snow, LAUNCH_S);
    expect(end.speed).toBe(load.chassis.v);
    expect(end.rpm).toBe(sim.rpm);
    expect(end.phi).toEqual(load.vehicle.solver.phi);
  });

  it('reads between two samples, holds the ends, takes the earlier gear, and writes into the moment it is given', () => {
    const r = floored.dry;
    const a = at(r, 2);
    const b = at(r, 2 + ROAD_SAMPLE_S);
    const m = newRoadMoment(r);
    const { travel, row } = m;
    expect(sampleRoad(r, Seconds(2 + ROAD_SAMPLE_S / 4), m)).toBe(m);
    expect(m.speed).toBeCloseTo(0.75 * a.speed + 0.25 * b.speed, 9);
    expect(m.angle[RL]).toBeCloseTo(0.75 * a.angle[RL]! + 0.25 * b.angle[RL]!, 9);
    expect(m.travel).toBe(travel);
    expect(m.row).toBe(row);
    expect(at(r, -1).row).toEqual(at(r, 0).row);
    expect(at(r, 99).row).toEqual(at(r, roadDuration(r)).row);
    expect(roadDuration(r)).toBeCloseTo(LAUNCH_S, 9);
    // First gear goes in once, and no moment stands between two gears.
    const gears = new Set<number>();
    for (let t = 0; t < 1; t += ROAD_SAMPLE_S / 3) gears.add(at(r, t).gear);
    expect([...gears]).toEqual([-1, r.gears.indexOf('1')]);
  });

  it('follows its script by time and by speed, one step after another', () => {
    const r = record({
      startMs: MetresPerS(0),
      surfaceMu: [1, 1, 1, 1],
      script: [
        { gear: '1', throttle: 0.6 },
        { when: { fromMs: kmhToMps(KmPerH(30)) }, throttle: 0, clutch: 1, gear: 'N' },
        // Its time comes long before the car is that fast: it waits for the step before it, then comes at once.
        { when: { atS: Seconds(0.1) }, brake: 0.4 },
        { when: { downToMs: kmhToMps(KmPerH(20)) }, brake: 0 },
      ],
      maxS: Seconds(6),
    });
    let top = 0;
    let braked = Number.NaN;
    for (let t = 0; t < 6; t += ROAD_SAMPLE_S) {
      const m = at(r, t);
      top = Math.max(top, m.speed);
      if (Number.isNaN(braked) && m.brake > 0) braked = kmh(m.speed);
    }
    expect(braked).toBeGreaterThan(29.9);
    expect(kmh(top)).toBeLessThan(31);
    const end = at(r, 6);
    expect(end.brake).toBe(0);
    expect(end.clutch).toBe(0);
    expect(end.gear).toBe(-1);
    // Rolling on from 20 km/h with nothing but the road load.
    expect(kmh(end.speed)).toBeGreaterThan(16);
    expect(kmh(end.speed)).toBeLessThan(20);
  });

  it('starts a rolling car without a jolt: it slows by its road load alone, no shaft pulls', () => {
    const before = 0.4;
    const m = at(damped, before);
    expect(kmh(at(damped, 0).speed)).toBeCloseTo(30, 6);
    const lost = (at(damped, 0).speed - m.speed) / before;
    expect(m.roadLoadJ / (chassis.massKg * at(damped, 0).speed * before)).toBeCloseTo(lost, 2);
    expect(swing(damped, 0, before, (x) => x.heave)).toBeLessThan(0.0005);
    // Idling, first gear would put over a hundred newton-metres on a hub.
    for (const w of [RL, RR]) expect(swing(damped, 0, before, (x) => x.driveNm[w]!)).toBeLessThan(10);
  });

  it('refuses a car that is not on the whole chassis, and dampers that push', () => {
    const lift = { ...d, spec: { ...d.spec, chassis: { kind: 'lift' as const, core: null! } } };
    expect(() => new RoadRecorder(lift, humpRun(true))).toThrow(/whole chassis/);
    expect(() => new RoadRecorder(d, { ...humpRun(true), damperShare: -1 })).toThrow(/dampers/);
  });

  it('works five seconds out in under 0.6 s of this thread on a desktop', () => {
    // As tests/drivetrain-perf.test.ts: the thread's own time, and slack on the shared runners of CI.
    const slack = process.env.CI ? 3 : 1;
    const cpu = (): number => {
      const u = typeof process.threadCpuUsage === 'function' ? process.threadCpuUsage() : process.cpuUsage();
      return (u.user + u.system) / 1e6;
    };
    const costs = [launchRun(FLOORED_PEDAL, 'dry'), launchRun(FLOORED_PEDAL, 'snow'), { ...humpRun(true), maxS: Seconds(5) }].map((run) => {
      const from = cpu();
      record(run);
      return cpu() - from;
    });
    console.log(`five seconds on the road, s of CPU: ${costs.map((c) => c.toFixed(3)).join(', ')}`);
    expect(Math.max(...costs)).toBeLessThan(0.6 * slack);
  });
});

describe('step 7, the tyre', () => {
  it('floored on snow spins the driven wheels and gets less far than a gentle foot', () => {
    const spun = at(floored.snow, LAUNCH_S);
    const calm = at(gentle, LAUNCH_S);
    // On the tyre the whole car brakes on: 15 km/h with the rims at 66, against 18 with a pedal of 0.32.
    for (const w of [RL, RR]) {
      expect(rim(floored.snow, spun, w)).toBeGreaterThan(4 * kmh(spun.speed));
      expect(rim(gentle, calm, w)).toBeLessThan(1.05 * kmh(calm.speed));
    }
    expect(calm.speed).toBeGreaterThan(1.15 * spun.speed);
    expect(calm.distance).toBeGreaterThan(spun.distance);
    expect(kmh(spun.speed)).toBeGreaterThan(13);
    expect(kmh(spun.speed)).toBeLessThan(17);
  });

  it('floored on a dry road goes several times faster, by what the tyres hold', () => {
    const dry = at(floored.dry, LAUNCH_S);
    expect(dry.speed / at(floored.snow, LAUNCH_S).speed).toBeGreaterThan(2.5);
    // On snow the force along the road is the sliding tyres': never more than snow's share of a dry tyre's load and grip.
    const m = newRoadMoment(floored.snow);
    for (let t = 1; t <= LAUNCH_S; t += 0.05) {
      sampleRoad(floored.snow, Seconds(t), m);
      for (const w of [RL, RR]) {
        expect(m.fx[w]!).toBeGreaterThan(0);
        expect(m.fx[w]!).toBeLessThan(1.3 * SURFACE_MU.snow * m.fz[w]!);
      }
    }
  });
});

describe('step 8, the spring and the damper', () => {
  /** The body above the front wheels, from its design height. */
  const front = (m: RoadMoment): number => m.heave - m.pitch * (chassis.axleX[0] - chassis.sprung.cgX);

  it('the hump comes under each axle where its event stands', () => {
    const m = newRoadMoment(damped);
    for (const [axle, wheel] of [[0, FL], [1, RL]] as const) {
      // The wheel is on the hump's middle: it has gone up against the body.
      const middle = HUMP_AT + HUMP_LENGTH / 2;
      let top = 0;
      let where = Number.NaN;
      for (let t = 0; t < 2; t += ROAD_SAMPLE_S) {
        sampleRoad(damped, Seconds(t), m);
        if (m.travel[wheel]! <= top) continue;
        top = m.travel[wheel]!;
        where = m.distance + damped.axleX[axle];
      }
      expect(top).toBeGreaterThan(0.02);
      expect(Math.abs(where - middle)).toBeLessThan(HUMP_LENGTH / 2);
    }
  });

  it('the wheel goes up and down several times more than the body', () => {
    const over = [0.4, 1.6] as const;
    const heave = swing(damped, ...over, (m) => m.heave);
    for (const w of [FL, FR, RL, RR]) expect(swing(damped, ...over, (m) => m.travel[w]!) / heave).toBeGreaterThan(4);
    expect(heave).toBeLessThan(0.02);
    // The body pitches too: right above a wheel it moves about twice what its centre of mass does, still far less than the wheel.
    for (const [axle, w] of [[0, FL], [1, RL]] as const) {
      const above = swing(damped, ...over, (m) => m.heave - m.pitch * (chassis.axleX[axle] - chassis.sprung.cgX));
      expect(swing(damped, ...over, (m) => m.travel[w]!) / above).toBeGreaterThan(2.5);
    }
  });

  it('three seconds later the body still swings without its dampers, and with them it stands', () => {
    // The hump is behind both axles by 1.2 s.
    const late = [4.2, 5.2] as const;
    expect(swing(undamped, ...late, front)).toBeGreaterThan(0.03);
    expect(swing(damped, ...late, front)).toBeLessThan(0.001);
    expect(undamped.overturned).toBe(false);
  });

  it('a car with no damper force at all rides it out: nothing blows up', () => {
    const r = record({ ...humpRun(false), damperShare: 0, maxS: Seconds(12) });
    expect(r.overturned).toBe(false);
    expect(r.data.every(Number.isFinite)).toBe(true);
    // Its springs give back no more than the hump gave them.
    expect(swing(r, 8, 12, front)).toBeLessThan(1.05 * swing(r, 1.2, 4, front));
  });
});

describe('step 9, the brake', () => {
  it('a floored pedal locks the front wheels, and on snow the stop is about three times longer', () => {
    const dry = stoppingDistance(stopDry)!;
    const snow = stoppingDistance(stopSnow)!;
    console.log(`from 50 km/h with the pedal floored: ${dry.toFixed(1)} m dry, ${snow.toFixed(1)} m on snow`);
    expect(snow / dry).toBeGreaterThan(2.8);
    expect(snow / dry).toBeLessThan(3.6);
    for (const r of [stopDry, stopSnow]) {
      const m = at(r, r.stop!.t / 2 + 0.5);
      expect(m.speed).toBeGreaterThan(2);
      expect([m.omega[FL], m.omega[FR]]).toEqual([0, 0]);
      expect(Math.abs(m.y)).toBeLessThan(0.05);
    }
  });

  it('is the stop of the brakes section: the same car, its foot down and no ABS, needs as far', () => {
    const section = (surface: 'dry' | 'snow', tyre?: 'winter'): number =>
      stopRunOf({ car: 'bmw-m3-e30', tyre, fromKmh: Kmh(50), surface, electronics: false }).finish().result.brakingM;
    // The section's foot takes a moment to go down; the route's pedal is there at once.
    expect(Math.abs(stoppingDistance(stopDry)! / section('dry') - 1)).toBeLessThan(0.03);
    // On snow the route's car is shod for the weather (SURFACE_MU): it needs less than on its own tyres, and no less than on winter ones.
    expect(stoppingDistance(stopSnow)!).toBeLessThan(section('snow'));
    expect(stoppingDistance(stopSnow)!).toBeGreaterThan(section('snow', 'winter'));
    const [fl, , rl] = d.spec.control.brakeNm;
    expect(fl! / (fl! + rl!)).toBeCloseTo(ownForceShare('bmw-m3-e30'), 9);
  });

  it('is shortest with a pedal under which the front wheels still turn, and past it every step of the slider costs metres', () => {
    const steps = Math.round((PEDAL.max - 0.5) / PEDAL.step);
    const stops = Array.from({ length: steps + 1 }, (_, i) => {
      const r = record(brakeRun(0.5 + i * PEDAL.step, 'dry'));
      const m = at(r, r.stop!.t / 2 + 0.3);
      return { metres: stoppingDistance(r)!, rolls: m.omega[FL]! > 0 };
    });
    const best = stops.reduce((a, b) => (b.metres < a.metres ? b : a));
    expect(best.rolls).toBe(true);
    const from = stops.indexOf(best);
    expect(from).toBeLessThan(steps);
    for (let i = from + 1; i < stops.length; i++) {
      expect(stops[i]!.rolls).toBe(false);
      expect(stops[i]!.metres).toBeGreaterThan(stops[i - 1]!.metres);
    }
    // A locked wheel holds less than one at its limit: the floor costs a tenth and more.
    expect(stops.at(-1)!.metres / best.metres).toBeGreaterThan(1.08);
  }, 30_000);

  it('stops on ice too before the record runs out, in about ten times the dry way less what the road load helps', () => {
    const ratio = stoppingDistance(stopIce)! / stoppingDistance(stopDry)!;
    expect(ratio).toBeGreaterThan(8);
    expect(ratio).toBeLessThan(SURFACE_MU.dry / SURFACE_MU.ice);
  });

  it('begins at 50 km/h, ends a second after the stop with the car standing', () => {
    const m = newRoadMoment(stopDry);
    let t = 0;
    while (sampleRoad(stopDry, Seconds(t), m).brake === 0) t += ROAD_SAMPLE_S;
    expect(kmh(m.speed)).toBeCloseTo(50, 0);
    expect(t).toBeGreaterThan(0.2);
    expect(t).toBeLessThan(0.8);
    expect(roadDuration(stopDry)).toBeCloseTo(stopDry.stop!.t + 1, 6);
    expect(Math.abs(at(stopDry, roadDuration(stopDry)).speed)).toBeLessThan(0.01);
  });

  it('a car that has not stopped has no stopping distance', () => {
    expect(stoppingDistance(floored.dry)).toBeNull();
    expect(stoppingDistance({ ...stopDry, stop: null })).toBeNull();
  });

  /** Energy the car had when the brake was touched and what has taken it by the end, as shares of it. */
  function balance(r: RoadRecord): { brakes: number; roadLoad: number; slide: number } {
    let i = 0;
    while (at(r, i * ROAD_SAMPLE_S).brake === 0) i++;
    const from = at(r, i * ROAD_SAMPLE_S);
    const to = at(r, roadDuration(r));
    let kinetic = (chassis.massKg * from.speed ** 2) / 2;
    for (let w = 0; w < WHEELS; w++) kinetic += (d.spec.wheelInertia[w]! * from.omega[w]! ** 2) / 2;
    return {
      brakes: to.brakeJ.reduce((sum, j) => sum + j, 0) / kinetic,
      roadLoad: (to.roadLoadJ - from.roadLoadJ) / kinetic,
      slide: (to.slideJ - from.slideJ) / kinetic,
    };
  }

  it('turns the motion into heat: the brakes and the road load take what the car had, within 3 %, while the wheels roll', () => {
    for (const r of rolling) {
      const b = balance(r);
      expect(Math.abs(b.brakes + b.roadLoad - 1)).toBeLessThan(0.03);
      expect(b.brakes).toBeGreaterThan(0.85);
    }
  });

  it('with the wheels locked the same energy goes into the sliding tyres, and nothing is lost', () => {
    for (const r of [stopDry, stopSnow, stopIce, half]) {
      const b = balance(r);
      expect(b.brakes + b.roadLoad + b.slide).toBeCloseTo(1, 2);
    }
    expect(balance(stopSnow).slide).toBeGreaterThan(0.8);
    expect(balance(stopSnow).brakes).toBeLessThan(0.1);
  });
});
