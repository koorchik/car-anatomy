// The lap with weight transfer (src/suspension/lap.ts, level L2): since stage C3a it is the site's canonical lap and the
// oil page's, the point lap (L1) stays what it was bit for bit, the L2 lap keeps every axle inside its friction
// ellipse, and its tyre is fitted so that the whole car holds the lap's μ on a skidpad and braking straight.

import { describe, expect, it } from 'vitest';
import { CARS } from '../src/data/cars.ts';
import { engineById, engineFacts } from '../src/data/engines.ts';
import { SUMP_CARS, type SumpCar } from '../src/data/sump-cars.ts';
import { designFromSpec } from '../src/designer/presets.ts';
import { lapFor, lapPowertrain, pointLapFor, testTrack } from '../src/lubrication/scenario.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import {
  axleGripLimit, axleUsage, ESTIMATED_FRONT_TRANSFER_EXTRA, gripChassisFor, gripChassisOf, gripModel, steadyLimits, traceUsage, transferLap,
  wheelLoads, type GripChassis,
} from '../src/suspension/lap.ts';
import { traceWheelUsage } from '../src/suspension/lap-wheels.ts';
import { settle } from '../src/suspension/statics.ts';
import { typicalChassis, type TypicalCar } from '../src/suspension/templates/typical-chassis.ts';
import { CANONICAL_LAP_LEVEL, newLapSample, sampleLap, simulateLap, timeAtDistance, type LapTrace } from '../src/vehicle/lap.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import { buildTrack, TEST_CIRCUIT, type TrackDef } from '../src/vehicle/track.ts';
import { lateralPeakN } from '../src/vehicle/tyre.ts';
import { G, Hertz, Kilograms, Metres, MetresPerS, MetresPerS2, Millimetres, Newtons, Radians } from '../src/shared/units.ts';
import { TRACK_TYRE_IDS, TYRES, type TyreId } from '../src/vehicle/vehicle.ts';

const recordOf = (c: SumpCar) => {
  const r = CARS[c.car!];
  if (!r) throw new Error(`${c.engineId} has no car record`);
  return r;
};
const designOf = (c: SumpCar) => designFromSpec(engineById(c.engineId)!);
const publishedOf = (c: SumpCar) => engineFacts(c.engineId) ?? null;

const laps = new Map<string, { point: LapTrace; l2: LapTrace; gc: GripChassis }>();
/** The point lap and the L2 lap of the same car, engine and tyres. */
function pair(c: SumpCar, tyre: TyreId): { point: LapTrace; l2: LapTrace; gc: GripChassis } {
  const key = `${c.car}/${tyre}`;
  let p = laps.get(key);
  if (!p) {
    const point = pointLapFor(designOf(c), publishedOf(c), c.vehicle, tyre);
    const gc = gripChassisFor(recordOf(c), TYRES[tyre]);
    const l2 = transferLap(testTrack(), c.vehicle, TYRES[tyre], lapPowertrain(designOf(c), publishedOf(c), c.vehicle), gc);
    p = { point, l2, gc };
    laps.set(key, p);
  }
  return p;
}

const maxOf = (a: ArrayLike<number>): number => {
  let m = -Infinity;
  for (let i = 0; i < a.length; i++) m = Math.max(m, a[i]!);
  return m;
};

/** A rear-drive sedan on double wishbones, as in the chassis tests (every number typical). */
const SEDAN: TypicalCar = {
  id: 'sedan', massKg: Kilograms(1500), frontShare: 0.55, cgHeightM: Metres(0.55), wheelbaseM: Metres(2.7), trackM: [Metres(1.52), Metres(1.54)],
  front: 'double-wishbone', rear: 'double-wishbone', drive: 'rwd', barsMm: [Millimetres(22), Millimetres(14)], unsprungKg: [Kilograms(45), Kilograms(45)], rideHz: [Hertz(1.3), Hertz(1.45)],
};

describe('the point lap', () => {
  it('is simulateLap without a grip model, the trace bit for bit', () => {
    for (const c of SUMP_CARS) {
      const point = pointLapFor(designOf(c), publishedOf(c), c.vehicle, 'street');
      const pt = lapPowertrain(designOf(c), publishedOf(c), c.vehicle);
      const plain = simulateLap(testTrack(), c.vehicle, TYRES.street, pt, { grip: undefined });
      expect(plain.lapTime).toBe(point.lapTime);
      expect(plain.v).toEqual(point.v);
      expect(plain.axF).toEqual(point.axF);
      expect(pair(c, 'street').point.lapTime).toBe(point.lapTime);
    }
  });

  it('is no longer the canonical lap: L2 is, since stage C3a, and the oil page laps it', () => {
    expect(CANONICAL_LAP_LEVEL).toBe('L2');
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const page = lapFor(designOf(c), publishedOf(c), c.vehicle, tyre);
        const { l2 } = pair(c, tyre);
        expect(page.lapTime, `${c.car} ${tyre}`).toBe(l2.lapTime);
        expect(page.v).toEqual(l2.v);
        expect(page.axF).toEqual(l2.axF);
      }
    }
  });

  it('asks the loaded wheels for more than their tyres have in the limit corners', () => {
    // Its flat μ asks each wheel for force in proportion to its load (lap-wheels.ts, the point lap's split).
    for (const c of SUMP_CARS) {
      const { point, gc } = pair(c, 'street');
      expect(maxOf(traceWheelUsage(gc, point, 'load').worst), c.car).toBeGreaterThan(1.03);
    }
  });
});

describe('the lap with weight transfer', () => {
  it('never overfills the limiting axle\'s friction ellipse', () => {
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const { l2, gc } = pair(c, tyre);
        expect(maxOf(traceUsage(gc, l2)), `${c.car} ${tyre}`).toBeLessThanOrEqual(1.01);
      }
    }
  });

  it('holds the lap\'s μ on a steady skidpad and braking straight, as the whole cars the μ comes from do', () => {
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const held = steadyLimits(pair(c, tyre).gc);
        expect(held.skidpad / (TYRES[tyre].mu * G), `${c.car} ${tyre}`).toBeCloseTo(1, 6);
        expect(held.braking / (TYRES[tyre].mu * G), `${c.car} ${tyre}`).toBeCloseTo(1, 6);
      }
    }
  });

  it('differs from the point lap by what the transfer does beyond those: the driven wheels\' load on the way out', () => {
    for (const c of SUMP_CARS) {
      const times = TRACK_TYRE_IDS.map((tyre) => pair(c, tyre).l2.lapTime);
      // Within a few per cent of the point lap, and the same car on better tyres is still faster.
      TRACK_TYRE_IDS.forEach((tyre, k) => expect(Math.abs(times[k]! / pair(c, tyre).point.lapTime - 1), `${c.car} ${tyre}`).toBeLessThan(0.03));
      expect(times[1]!).toBeLessThan(times[0]!);
      expect(times[2]!).toBeLessThan(times[1]!);
    }
    // Accelerating moves weight off the front: the front-driven Civic loses time, the rear-driven Camaro gains it.
    const civic = SUMP_CARS.find((c) => c.car === 'civic-type-r-fk8')!;
    const camaro = SUMP_CARS.find((c) => c.car === 'chevrolet-camaro-ss-gen6')!;
    expect(pair(civic, 'street').l2.lapTime).toBeGreaterThan(pair(civic, 'street').point.lapTime);
    expect(pair(camaro, 'street').l2.lapTime).toBeLessThan(pair(camaro, 'street').point.lapTime);
  });

  it('runs at the limit: somewhere the limiting axle is on its ellipse', () => {
    for (const c of SUMP_CARS) {
      const { l2, gc } = pair(c, 'street');
      expect(maxOf(traceUsage(gc, l2)), c.car).toBeGreaterThan(0.995);
    }
  });

  it('carries the weight it loads: the four wheel loads sum to m·(g + a_v) at every sample', () => {
    const { l2, gc } = pair(SUMP_CARS[0]!, 'street');
    const fz = [0, 0, 0, 0];
    for (let i = 0; i < l2.t.length; i++) {
      wheelLoads(gc, MetresPerS(l2.v[i]!), MetresPerS2(l2.ax[i]!), MetresPerS2(l2.ay[i]!), MetresPerS2(G + l2.av[i]!), fz);
      const sum = fz[0]! + fz[1]! + fz[2]! + fz[3]!;
      expect(Math.abs(sum / (gc.massKg * (G + l2.av[i]!)) - 1)).toBeLessThan(0.01);
    }
  });

  it('loads the front axle beyond its static load braking into the hairpin', () => {
    const { l2, gc } = pair(SUMP_CARS[0]!, 'street');
    const track = l2.track;
    const hairpin = track.sectors.findIndex((s) => s.id === 'hairpin');
    const start = track.sector.indexOf(hairpin);
    const fz = [0, 0, 0, 0];
    let most = 0;
    for (let i = Math.max(0, start - 150); i < start; i++) {
      if (!(l2.brake[i]! > 0.5)) continue;
      wheelLoads(gc, MetresPerS(l2.v[i]!), MetresPerS2(l2.ax[i]!), MetresPerS2(l2.ay[i]!), MetresPerS2(G + l2.av[i]!), fz);
      most = Math.max(most, (fz[0]! + fz[1]!) / (gc.massKg * G * gc.frontShare));
    }
    expect(most).toBeGreaterThan(1.15);
  });

  it('keeps the tyres on the road over a crest, as the point lap does', () => {
    // The test circuit's crest, sharpened to R_v 100 m: the car leaves the road above √(g·R) ≈ 31 m/s.
    const radius = 100;
    const def: TrackDef = {
      ...TEST_CIRCUIT,
      id: 'sharp-crest',
      pieces: TEST_CIRCUIT.pieces.map((p) => (p.kind === 'straight' && p.crest ? { ...p, crest: { ...p.crest, radius } } : p)),
    };
    const track = buildTrack(def, 1);
    const c = SUMP_CARS[0]!;
    const pt = lapPowertrain(designOf(c), publishedOf(c), c.vehicle);
    const l2 = transferLap(track, c.vehicle, TYRES.street, pt, gripChassisFor(recordOf(c)));
    let crest = 0;
    for (let i = 0; i < track.n; i++) {
      expect(G + l2.av[i]!, `sample ${i}`).toBeGreaterThan(0);
      if (track.kappaV[i]! < 0) crest = Math.max(crest, l2.v[i]!);
    }
    expect(crest).toBeLessThanOrEqual(Math.sqrt(G * radius) + 1e-6);
  });

  it('refuses a chassis fitted to other tyres or another mass', () => {
    const c = SUMP_CARS[0]!;
    const pt = lapPowertrain(designOf(c), publishedOf(c), c.vehicle);
    const street = gripChassisFor(recordOf(c), TYRES.street);
    expect(() => transferLap(testTrack(), c.vehicle, TYRES.slick, pt, street)).toThrow(/street/);
    expect(() => transferLap(testTrack(), c.vehicle, TYRES.street, pt, { ...street, massKg: Kilograms(street.massKg + 100) })).toThrow(/kg/);
  });

  it('is computed in a fraction of a second', () => {
    const c = SUMP_CARS[0]!;
    const pt = lapPowertrain(designOf(c), publishedOf(c), c.vehicle);
    const gc = gripChassisFor(recordOf(c));
    const t0 = performance.now();
    transferLap(testTrack(), c.vehicle, TYRES.street, pt, gc);
    expect(performance.now() - t0).toBeLessThan(600);
  });
});

describe('friction circles and axle limits', () => {
  it('are the fitted tyre\'s peak at rest: each wheel within its convexity, the four together 0–2 % under it times m·g', () => {
    for (const c of SUMP_CARS) {
      for (const tyre of TRACK_TYRE_IDS) {
        const gc = gripChassisFor(recordOf(c), TYRES[tyre]);
        // Raised over the lap's μ by the fit (lapFitted): the whole car holds μ, each tyre at rest more.
        const mu = gc.tyres[0].mu;
        expect(mu, `${c.car} ${tyre}`).toBeGreaterThanOrEqual(TYRES[tyre].mu);
        const fz = [0, 0, 0, 0];
        wheelLoads(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0), G, fz);
        // A wheel at the mean static load is the tyre's fit exactly.
        expect(lateralPeakN(gc.tyres[0].set, Newtons((gc.massKg * G) / 4)) / ((gc.massKg * G) / 4)).toBeCloseTo(mu, 9);
        for (const f of fz) expect(Math.abs(lateralPeakN(gc.tyres[0].set, Newtons(f)) / f / mu - 1), `${c.car} ${tyre}`).toBeLessThan(tyre === 'slick' ? 0.09 : 0.05);
        const rest = axleGripLimit(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0));
        const ratio = (rest.lateralN[0] + rest.lateralN[1]) / (mu * gc.massKg * G);
        expect(ratio, `${c.car} ${tyre}`).toBeLessThanOrEqual(1 + 1e-12);
        expect(ratio, `${c.car} ${tyre}`).toBeGreaterThan(tyre === 'street' ? 0.989 : 0.979);
      }
    }
  });

  it('shrink with lateral acceleration: weight transfer costs the axle grip', () => {
    for (const c of SUMP_CARS) {
      const gc = gripChassisFor(recordOf(c));
      const rest = axleGripLimit(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0));
      const turning = axleGripLimit(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0.8 * G));
      for (const k of [0, 1] as const) expect(turning.lateralN[k]).toBeLessThan(rest.lateralN[k]);
      const model = gripModel(gc);
      const lim = { ayMax: MetresPerS2(0), brakeMax: MetresPerS2(0), driveMax: MetresPerS2(0) };
      model.limit(MetresPerS(0), MetresPerS2(0), MetresPerS2(0), G, lim);
      const atRest = lim.ayMax;
      model.limit(MetresPerS(0), MetresPerS2(0), MetresPerS2(0.9 * G), G, lim);
      expect(lim.ayMax).toBeLessThan(atRest);
    }
  });

  it('read the same at rest whether the transfer comes from a record or a chassis', () => {
    const chassis = buildChassis(typicalChassis(SEDAN));
    const gc = gripChassisOf(chassis);
    expect(gc.transferFrom).toBe('roll-model');
    const rest = axleGripLimit(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(0));
    expect((rest.lateralN[0] + rest.lateralN[1]) / (gc.tyres[0].mu * gc.massKg * G)).toBeGreaterThan(0.99);
    expect(steadyLimits(gc).skidpad / (TYRES.street.mu * G)).toBeCloseTo(1, 6);
  });

  it('take a chassis\' transfer from its roll model: the steady wheel loads of ChassisSim', () => {
    const chassis = buildChassis(typicalChassis(SEDAN));
    const gc = gripChassisOf(chassis);
    // The whole car's overturning moment m·a_y·h, plus the body's weight swung out by its roll (a few per cent).
    const moment = gc.transferPerAy[0] * gc.tracks[0] + gc.transferPerAy[1] * gc.tracks[1];
    expect(moment / (gc.massKg * gc.cgHeightM)).toBeGreaterThan(1);
    expect(moment / (gc.massKg * gc.cgHeightM)).toBeLessThan(1.1);
    const ay = 0.3 * G;
    const steady = settle(chassis, MetresPerS2(ay));
    const fz = [0, 0, 0, 0];
    wheelLoads(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(ay), G, fz);
    for (let i = 0; i < 4; i++) expect(Math.abs(fz[i]! - steady.fz[i]!) / steady.fz[i]!).toBeLessThan(0.03);
  });

  it('estimate a record\'s split by the baseline: the front takes its weight share plus 5 %', () => {
    const c = SUMP_CARS[0]!;
    const gc = gripChassisFor(recordOf(c));
    expect(gc.transferFrom).toBe('estimate');
    const front = gc.transferPerAy[0] * gc.tracks[0];
    const total = front + gc.transferPerAy[1] * gc.tracks[1];
    expect(total).toBeCloseTo(gc.massKg * gc.cgHeightM, 6);
    expect(front / total).toBeCloseTo(gc.frontShare + ESTIMATED_FRONT_TRANSFER_EXTRA, 9);
  });

  it('share braking between the axles and driving on the driven ones', () => {
    const c = SUMP_CARS[0]!; // Camaro: rear drive
    const gc = gripChassisFor(recordOf(c));
    const braking = axleUsage(gc, MetresPerS(30), MetresPerS2(-8), MetresPerS2(0));
    expect(braking.fx[0]).toBeLessThan(0);
    expect(braking.fx[1]).toBeLessThan(0);
    expect(braking.usage[0]).toBeCloseTo(braking.usage[1], 6);
    const driving = axleUsage(gc, MetresPerS(30), MetresPerS2(3), MetresPerS2(0));
    expect(driving.fx[0]).toBe(0);
    expect(driving.fx[1]).toBeGreaterThan(0);
    expect(driving.fx[1] / (gc.massKg * 3 + roadLoadN(gc.roadLoad, MetresPerS(30), Radians(0)))).toBeCloseTo(1, 9);
  });
});

describe('wheel loads and axle usage at the limits', () => {
  it('hand the moment of a lifted inner wheel to the other axle: the whole car still carries m·h·a_y', () => {
    for (const c of SUMP_CARS) {
      const gc = gripChassisFor(recordOf(c));
      const fz = [0, 0, 0, 0];
      // Static rollover sits at a_y = g·t/(2h); just below it one axle has lifted its inner wheel.
      const ay = 0.97 * G * Math.min(gc.tracks[0], gc.tracks[1]) / (2 * gc.cgHeightM);
      wheelLoads(gc, MetresPerS(0), MetresPerS2(0), MetresPerS2(ay), G, fz);
      expect(Math.min(fz[0]!, fz[2]!), c.car).toBe(0);
      const moment = ((fz[1]! - fz[0]!) / 2) * gc.tracks[0] + ((fz[3]! - fz[2]!) / 2) * gc.tracks[1];
      expect(moment / (gc.massKg * gc.cgHeightM * ay), c.car).toBeCloseTo(1, 9);
      for (const f of fz) expect(f).toBeGreaterThanOrEqual(0);
    }
  });

  it('report each axle by its own ellipse, and their forces add up to what the lap asks', () => {
    const c = SUMP_CARS.find((s) => recordOf(s).drive === 'rwd')!;
    const gc = gripChassisFor(recordOf(c));
    const lim = { ayMax: MetresPerS2(0), brakeMax: MetresPerS2(0), driveMax: MetresPerS2(0) };
    for (const [v, ax, ayShare] of [[20, 0.5, 0.9], [25, -2, 0.7], [30, 1.5, 0.5], [15, -6, 0.3], [35, 0.2, 0.95]] as const) {
      gripModel(gc).limit(MetresPerS(v), MetresPerS2(ax), MetresPerS2(0), G, lim);
      const ay = ayShare * lim.ayMax;
      const u = axleUsage(gc, MetresPerS(v), MetresPerS2(ax), MetresPerS2(ay), G);
      const g = axleGripLimit(gc, MetresPerS(v), MetresPerS2(ax), MetresPerS2(ay), G);
      for (const k of [0, 1] as const) {
        const own = Math.hypot(u.fx[k] / g.longitudinalN[k], u.fy[k] / g.lateralN[k]);
        expect(u.usage[k], `${v} ${ax} ${ayShare} axle ${k}`).toBeCloseTo(own, 6);
      }
      const force = gc.massKg * ax + roadLoadN(gc.roadLoad, MetresPerS(v), Radians(0));
      expect(u.fx[0] + u.fx[1]).toBeCloseTo(force, 3);
    }
    // Light throttle in a fast corner: the front only corners, the rear corners and pushes against the drag.
    gripModel(gc).limit(MetresPerS(30), MetresPerS2(0), MetresPerS2(0), G, lim);
    const u = axleUsage(gc, MetresPerS(30), MetresPerS2(0), MetresPerS2(0.9 * lim.ayMax), G);
    const g = axleGripLimit(gc, MetresPerS(30), MetresPerS2(0), MetresPerS2(0.9 * lim.ayMax), G);
    expect(u.fx[0]).toBe(0);
    expect(u.usage[1]).toBeGreaterThan(u.fy[1] / g.lateralN[1]);
    expect(u.worst).toBe(Math.max(u.usage[0], u.usage[1]));
  });
});

describe('time at distance', () => {
  it('gives the time each sample starts at and lands where it says on the track', () => {
    const { point, l2 } = pair(SUMP_CARS[0]!, 'street');
    const ds = point.track.ds;
    const length = point.t.length * ds;
    const s = newLapSample();
    for (const trace of [point, l2]) {
      expect(timeAtDistance(trace, Metres(0))).toBe(0);
      expect(timeAtDistance(trace, Metres(100 * ds))).toBeCloseTo(trace.t[100]!, 9);
      expect(timeAtDistance(trace, Metres(length + 100 * ds))).toBeCloseTo(trace.t[100]!, 9);
      expect(timeAtDistance(trace, Metres(length - 1e-6))).toBeCloseTo(trace.lapTime, 4);
      let last = -1;
      for (let d = 0; d < length; d += 37.3) {
        const t = timeAtDistance(trace, Metres(d));
        expect(t).toBeGreaterThan(last);
        last = t;
        sampleLap(trace, t, s);
        expect(s.s).toBeCloseTo(d, 6);
      }
    }
    // The two levels reach the same point of the track at different times: that is why pages pass ls=, not a time.
    expect(Math.abs(timeAtDistance(l2, Metres(length / 2)) - timeAtDistance(point, Metres(length / 2)))).toBeGreaterThan(0.1);
  });
});
