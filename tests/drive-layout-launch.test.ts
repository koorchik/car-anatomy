// The K2 launch (drivetrains plan, tests 2–4; stage V2c1): the whole free car with its whole drivetrain against the
// closed traction bound on the same tyres (launch-bound.ts), against the site's own 0–100 km/h, and the lanes that give
// a car another drive. The best split of a free centre is found on K1, the gearbox section's straight run.

import { describe, expect, it } from 'vitest';
import { awdCarById } from '../src/data/awd-cars.ts';
import { carById } from '../src/data/cars.ts';
import { layoutOfCar } from '../src/data/drive-layouts.ts';
import { engineById } from '../src/data/engines.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { hasK2Car, k2Build, k2RunOf, ownDriveline, type K2Request } from '../src/data/k2-car.ts';
import { catalogueTorqueMap } from '../src/designer/torque-map.ts';
import { laneDriveline, type K2Lane } from '../src/drive-layout/k2-lanes.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../src/drive-layout/k2-record.ts';
import { idealFrontShare, launch, laneLimit, LAUNCH_LANES, type LaunchCar, type LaunchLane } from '../src/drive-layout/launch-bound.ts';
import { launchCarOf } from '../src/drive-layout/launch-car.ts';
import { awdDynamicRun } from '../src/drivetrain/awd-runs.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { drivelineOfAwdCar, twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { awdRunMasses, drivenWheels } from '../src/drivetrain/launch-spec.ts';
import { lapZeroTo100 } from '../src/lubrication/scenario.ts';
import { cgHeightM, drivingMassKg, tyreRadiiM, vehicleSpec } from '../src/vehicle/car.ts';
import type { RoadChassis } from '../src/vehicle/road-chassis.ts';
import { SURFACE_MU, type RoadSurfaceId } from '../src/vehicle/surface.ts';
import { k2RaceRequests } from '../src/ui/drivetrains/k2-race.ts';
import { k2Key, K2Runner } from '../src/ui/drivetrains/k2-runner.ts';
import { COMPARE_CARS, raceOf } from '../src/ui/drivetrains/race.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { KmPerH, Metres, MetricHp, Seconds } from '../src/shared/units.ts';

const CIVIC = 'civic-type-r-fk8';
const E30 = 'bmw-m3-e30';
const GT4 = 'porsche-718-cayman-gt4';
const CARRERA = 'porsche-911-carrera-t-992';
const STI = 'subaru-wrx-sti-va';
/** Tall, heavy and soft, so a wheel of its open axles goes light first: the hardest car for the driver's foot. */
const LC = 'toyota-land-cruiser-100';
const ONE_AXLE = [CIVIC, E30, GT4, CARRERA] as const;
const CARS = [...ONE_AXLE, STI];
const DRIVEN: Record<'fwd' | 'rwd' | 'split' | 'ideal', number[]> = { fwd: [0, 1], rwd: [2, 3], split: [0, 1, 2, 3], ideal: [0, 1, 2, 3] };

const all = (surface: RoadSurfaceId): [number, number, number, number] => {
  const mu = SURFACE_MU[surface];
  return [mu, mu, mu, mu];
};
const request = (car: string, lane: K2Lane, surface: RoadSurfaceId = 'dry', run: K2Request['run'] = {}): K2Request => ({ car: car as BodyCarId, lane, surfaceMu: all(surface), run });

/** The bound's car with the mass, the weight split and the height of the centre of mass its chassis has. */
const boundCar = (id: string, surface: RoadSurfaceId): LaunchCar => {
  const car = carById(id)!;
  return launchCarOf(car, MetricHp(layoutOfCar(id as BodyCarId)!.powerHp), { surface, massKg: drivingMassKg(car), frontShare: car.body.frontShare, cgHeightM: cgHeightM(car), splitFront: 0.5 });
};

/** Seconds after which the shock of the clutch taking up has died away and the car sits on its loads. */
const SETTLED_S = 0.7;

/** Mean thrust of the driven tyres over the bound's, while they and not the engine hold it, in first gear; null if they never do. */
function onLimit(r: K2Record, driven: number[], thrustN: number): number | null {
  const m = newK2Moment();
  let sum = 0;
  let n = 0;
  for (let i = Math.ceil(SETTLED_S / r.sampleS); i < r.samples; i++) {
    sampleK2(r, Seconds(i * r.sampleS), m);
    if (m.gear !== 0) break;
    if (!m.onLimit) continue;
    sum += driven.reduce((s, w) => s + m.fx[w]!, 0);
    n++;
  }
  return n > 20 ? sum / n / thrustN : null;
}

describe('the traction limit', () => {
  it.each(CARS.flatMap((car) => (['dry', 'snow'] as const).map((surface) => [car, surface] as const)))('%s on %s: one axle within 5 % of the bound, a locked centre within 3 %', (car, surface) => {
    const bound = boundCar(car, surface);
    for (const lane of ['fwd', 'rwd', 'ideal'] as const) {
      const r = k2RunOf(request(car, lane, surface, { maxS: Seconds(2.5) })).finish();
      const share = onLimit(r, DRIVEN[lane], laneLimit(bound, lane, 0.5).thrustN);
      if (lane === 'ideal' && surface === 'dry') {
        // No car here can reach what four of its tyres hold on a dry road, once the clutch has taken up: the engine is
        // the limit, the 420 hp of the 718 included.
        expect(share).toBeNull();
        continue;
      }
      expect(share, `${lane} tyre-limited`).not.toBeNull();
      expect(share!, lane).toBeLessThan(1.01);
      expect(share!, lane).toBeGreaterThan(lane === 'ideal' ? 0.97 : 0.95);
    }
  });

  it.each(['dry', 'snow'] as const)('a free centre on %s gives what its weaker axle takes, and the driver does not spin that axle for more', (surface) => {
    // On a dry road the E30's and the STI's engines do not reach even that.
    for (const car of surface === 'dry' ? CARS.filter((c) => c !== E30 && c !== STI) : CARS) {
      const r = k2RunOf(request(car, 'split', surface, { maxS: Seconds(2.5) })).finish();
      const share = onLimit(r, DRIVEN.split, laneLimit(boundCar(car, surface), 'split', 0.5).thrustN);
      if (car === LC && surface === 'dry') {
        // Two and a half tonnes on a dry road: its engine cannot reach what the weaker of its axles holds.
        expect(share).toBeNull();
        continue;
      }
      expect(share, car).not.toBeNull();
      expect(share!, car).toBeLessThan(1.01);
      expect(share!, car).toBeGreaterThan(0.96);
    }
  });

  it('puts the lanes in the order of the bound', () => {
    const strip = (car: BodyCarId, lane: K2Lane, surface: RoadSurfaceId): number => k2RunOf(request(car, lane, surface, { toKmh: KmPerH(0), toM: Metres(12) })).finish().samples;
    for (const surface of ['dry', 'snow'] as const) {
      expect(strip(GT4, 'ideal', surface)).toBeLessThan(strip(GT4, 'rwd', surface));
      expect(strip(GT4, 'rwd', surface)).toBeLessThan(strip(GT4, 'fwd', surface));
      expect(strip(CIVIC, 'ideal', surface)).toBeLessThan(strip(CIVIC, 'fwd', surface));
      expect(strip(CIVIC, 'fwd', surface)).toBeLessThan(strip(CIVIC, 'rwd', surface));
    }
  }, 30_000);
});

// Every race a visitor can start on the comparison page as it opens, on snow, where the tyres hold the cars longest: the
// picture must not contradict the traction limit it stands beside.
describe('a race on snow', () => {
  /** How far a run is from straight and even: its largest yaw, and the time a wheel of a gear's drive spends past the peak. */
  const swing = (r: K2Record): { yaw: number; spinS: number } => {
    const m = newK2Moment();
    let yaw = 0;
    let spinS = 0;
    for (let i = 0; i < r.samples; i++) {
      sampleK2(r, Seconds(i * r.sampleS), m);
      yaw = Math.max(yaw, Math.abs(m.yaw));
      // Four times the slip of the tyre's peak on this snow, and past the first second, whose slip is over a crawl.
      if (i * r.sampleS > 1 && m.kappa.some((k) => k > 0.25)) spinS += r.sampleS;
    }
    return { yaw, spinS };
  };

  it.each(COMPARE_CARS.map((car) => [car]))('%s: over the strip its lanes finish in the order of the bound, each near its own', (car) => {
    const race = raceOf(car, { surface: 'snow' });
    const time = new Map<LaunchLane, number>();
    k2RaceRequests(race).slice(0, LAUNCH_LANES.length).forEach((r, i) => {
      const lane = i === 0 ? race.own : LAUNCH_LANES.filter((l) => l !== race.own)[i - 1]!;
      time.set(lane, k2RunOf({ ...r, run: { toKmh: KmPerH(0) } }).finish().to100MS!);
    });
    const bound = new Map(race.lanes.map((l) => [l.lane, launch(race.car, l.lane, race.setup.splitFront).toDistanceS!]));
    for (const lane of LAUNCH_LANES) {
      expect(time.get(lane)! / bound.get(lane)!, `${lane} over its bound`).toBeGreaterThan(1);
      // A driver at 98 % of the grip who lifts at a shift is this near; one whose wheels swing about their peak is not.
      // The Land Cruiser takes two shifts over the strip, and in third its engine and not the snow holds it.
      expect(time.get(lane)! / bound.get(lane)!, `${lane} over its bound`).toBeLessThan(car === LC ? 1.1 : 1.07);
      for (const other of LAUNCH_LANES)
        if (bound.get(lane)! < 0.95 * bound.get(other)!) expect(time.get(lane)!, `${lane} before ${other}`).toBeLessThan(time.get(other)!);
    }
  }, 240_000);

  it.each([...[0.2, 0.35, 0.5, 0.65, 0.8].map((front) => [LC, front] as const), ...[0.2, 0.5, 0.8].map((front) => [GT4, front] as const)])(
    '%s with its free centre at a front share of %s goes straight to 100 km/h and spins no wheel on the way',
    (car, splitFront) => {
      const race = raceOf(car, { surface: 'snow', splitFront });
      const r = k2RunOf(k2RaceRequests(race).find((x) => x.lane === 'split')!).finish();
      expect(r.spun).toBe(false);
      // Third gear of the Land Cruiser is under the grip all the way, where the bound has its whole power at any speed.
      expect(r.to100KmhS! / launch(race.car, 'split', splitFront).toSpeedS!).toBeLessThan(1.2);
      const { yaw, spinS } = swing(r);
      expect(yaw).toBeLessThan(0.05);
      expect(spinS).toBeLessThan(0.5);
    },
    240_000,
  );

  it('stops the record of a car that turns round, and says it spun', () => {
    // Turned by hand: the driver lets it happen only at the ends of the page's sliders, half a minute into a run.
    const run = k2RunOf(request(GT4, 'rwd', 'snow', { maxS: Seconds(6) }));
    const { car } = (run as unknown as { chassis: RoadChassis }).chassis;
    while (car.u < 3) run.advance(50);
    car.v = 1.5 * car.u;
    run.advance(400);
    expect(run.done).toBe(true);
    expect(run.record.spun).toBe(true);
    expect(run.record.to100KmhS).toBeNull();
    expect(k2RunOf(request(GT4, 'rwd', 'snow', { maxS: Seconds(1) })).finish().spun).toBe(false);
  });
});

describe('0–100 km/h', () => {
  const known = new Map<string, number>();
  const to100 = (car: BodyCarId, stepS = 0): number => {
    const key = `${car} ${stepS}`;
    if (!known.has(key)) known.set(key, k2RunOf(request(car, 'own', 'dry', { toM: Metres(0) }), stepS || undefined).finish().to100KmhS!);
    return known.get(key)!;
  };

  it.each(ONE_AXLE)('%s on its own drive is within 3 % of the site’s figure', (car) => {
    const site = lapZeroTo100(vehicleSpec(carById(car)!))!;
    expect(Math.abs(to100(car) / site - 1)).toBeLessThan(0.03);
  });

  it('the WRX STI’s is within 3 % of the awd page’s run', () => {
    const site = awdDynamicRun(twoAxleDrive(stiRecords)).zeroTo100S!;
    expect(Math.abs(to100(STI) / site - 1)).toBeLessThan(0.03);
  });

  it('the Civic is no faster than its tyres and power allow', () => {
    const floor = launch(boundCar(CIVIC, 'dry'), 'fwd', 0.5).toSpeedS!;
    expect(to100(CIVIC)).toBeGreaterThan(floor);
    // The bound itself, a perfect driver with a perfect gearbox, is some way under Honda's figure.
    expect(floor / 5.7).toBeGreaterThan(0.85);
    expect(floor).toBeLessThan(5.7);
  });

  // The site's own Civic takes 6.2 s, 9 % over Honda's figure, and the free car here 6.4 s, 12 %: the protocol's driver
  // keeps to 98 % of the grip and lifts for a quarter of a second at each of two shifts (docs/vehicle-model.md, the
  // donors' table). When this starts to pass, make it a plain test.
  it.fails('the Civic is within 10 % of Honda’s 5.7 s', () => {
    expect(Math.abs(to100(CIVIC) / 5.7 - 1)).toBeLessThan(0.1);
  });

  it.each(['own', 'ideal'] as const)('the GT4’s PDK has third waiting when it leaves second (%s): the swap is over in its own time, not on the rev limiter', (lane) => {
    const r = k2RunOf(request(GT4, lane, 'dry', { toM: Metres(160) })).finish();
    const m = newK2Moment();
    const limitRpm = engineById(carById(GT4)!.engine)!.redlineRpm;
    let near = 0;
    let third = false;
    for (let i = 0; i < r.samples; i++) {
      sampleK2(r, Seconds(i * r.sampleS), m);
      if (m.gear === 1 && m.rpm > 0.97 * limitRpm) near += r.sampleS;
      third ||= m.gear === 2;
    }
    expect(third).toBe(true);
    // Its clutches change over in 0.15 s (DCT_TUNING); taking first out and synchronising third first takes half a second.
    expect(near).toBeLessThan(0.3);
  });

  it('a step three times longer moves it by less than 1 %', () => {
    for (const car of [CIVIC, E30] as const) expect(Math.abs(to100(car, 1 / 1000) / to100(car, 1 / 3000) - 1)).toBeLessThan(0.01);
  });
});

const stiRecords = {
  car: carById(STI)!, driveline: drivelineOfAwdCar(awdCarById(STI)!), gearbox: gearboxById(awdCarById(STI)!.gearbox)!, map: catalogueTorqueMap(engineById(carById(STI)!.engine)!),
};

describe('the best split of a free centre (K1)', () => {
  /** The STI's speed after a second with its centre free and holding front share `s`. */
  const speed = (s: number, surface: RoadSurfaceId): number =>
    awdDynamicRun(twoAxleDrive(stiRecords, { centre: { frontShare: s, device: { kind: 'open' } } }), { maxS: Seconds(1.1), sampleS: Seconds(0.5), surfaceMu: SURFACE_MU[surface] }).speeds[2]!;

  // On a dry road the STI's engine and not its tyres holds it past the first half second, so the split decides little.
  it.each(['wet', 'snow'] as const)('peaks on %s where the bound says', (surface) => {
    const best = idealFrontShare(boundCar(STI, surface));
    const splits = Array.from({ length: 13 }, (_, i) => best - 0.06 + i * 0.01);
    const v = splits.map((s) => speed(s, surface));
    expect(Math.abs(splits[v.indexOf(Math.max(...v))]! - best)).toBeLessThan(0.021);
    expect(v[0]!).toBeLessThan(0.99 * Math.max(...v));
    expect(v[12]!).toBeLessThan(0.99 * Math.max(...v));
  });

  it('on snow 50:50 beats the factory 41:59, on a dry road it loses to it', () => {
    expect(speed(0.5, 'snow')).toBeGreaterThan(1.05 * speed(0.41, 'snow'));
    expect(speed(0.5, 'dry')).toBeLessThan(0.995 * speed(0.41, 'dry'));
  });
});

describe('one protocol', () => {
  it('on snow the free car and the awd page’s run agree on the WRX STI as they do on a dry road', () => {
    const k1 = awdDynamicRun(twoAxleDrive(stiRecords), { surfaceMu: SURFACE_MU.snow }).zeroTo100S!;
    const k2 = k2RunOf(request(STI, 'own', 'snow', { toM: Metres(0) })).finish().to100KmhS!;
    expect(Math.abs(k2 / k1 - 1)).toBeLessThan(0.03);
  });

  it('a part-time drive’s driver counts the wheels its dog drives, and the shafts its hubs let stand spin up nothing', () => {
    const partTime = (engaged: boolean) => {
      const { driveline: d } = stiRecords;
      const drive = twoAxleDrive({ ...stiRecords, driveline: { ...d, link: { kind: 'dog', primary: 'rear', engaged, freewheelHubs: true } } });
      return { drivenWheels: drivenWheels(drive), masses: awdRunMasses(drive) };
    };
    const [open, closed] = [partTime(false), partTime(true)];
    expect(open.drivenWheels).toEqual([2, 3]);
    expect(closed.drivenWheels).toEqual([2, 3, 0, 1]);
    const spin = closed.masses.locked[0]! - open.masses.locked[0]!;
    expect(spin).toBeGreaterThan(0);
    expect(spin).toBeLessThan(20);
  });
});

describe('the lanes', () => {
  it('every car with a chassis and a driveline has them', () => {
    for (const car of CARS) expect(hasK2Car(car)).toBe(true);
    expect(hasK2Car('bmw-m3-e46')).toBe(false);
    expect(() => k2Build({ car: 'bmw-m3-e46', lane: 'fwd' })).toThrow(/no K2 car/);
  });

  it('change only the axles, and leave the car’s own driveline as it was', () => {
    for (const id of CARS) {
      const own = ownDriveline(id)!;
      const before = JSON.stringify(own);
      const car = carById(id)!;
      const box = gearboxSpec(gearboxById((own.power as { gearbox: string }).gearbox)!);
      expect(laneDriveline(own, 'own', { car, box })).toBe(own);
      for (const lane of ['fwd', 'rwd', 'split', 'ideal'] as const) {
        const d = laneDriveline(own, lane, { car, box }, 0.4);
        expect(d.driven).toBe(lane === 'fwd' ? 'front' : lane === 'rwd' ? 'rear' : 'both');
        expect([d.power, d.clutch, d.wheelInertia]).toEqual([own.power, own.clutch, own.wheelInertia]);
        if (d.link) expect(d.link).toMatchObject({ kind: 'centre', centre: { frontShare: 0.4, device: { kind: 'open' }, lock: true } });
      }
      expect(JSON.stringify(own)).toBe(before);
    }
  });

  it('keep the car’s road speed per engine speed, but for a final drive that moves in the gearbox’s case', () => {
    for (const id of CARS) {
      const kmh = (lane: K2Lane): number => {
        const { drive, car } = k2Build({ car: id as BodyCarId, lane });
        const { driven, axleRatio } = car.load.launch!;
        return drive.radius[driven[0]!]! / (drive.gears[0]!.ratio * axleRatio);
      };
      const { front, rear } = tyreRadiiM(carById(id)!);
      // The two Porsches' boxes hold the final drive, so on the front axle they turn the smaller front tyres with it.
      expect(kmh('fwd') / kmh('own'), `${id} fwd`).toBeCloseTo(id === GT4 || id === CARRERA ? front / rear : 1, 3);
      expect(kmh('rwd') / kmh('own'), `${id} rwd`).toBeCloseTo(1, 3);
      // Behind the 911's gears the centre has a final drive of its own, at the published ratio and not the teeth's.
      expect(kmh('ideal') / kmh('own'), `${id} ideal`).toBeCloseTo(1, 2);
    }
  });

  it('the visitor’s figures reach the body: its weight, the share of it and what moves back at a launch', () => {
    const figures = { massKg: 1700, frontShare: 0.5, cgHeightM: 0.7 };
    const r = k2RunOf({ ...request(GT4, 'own', 'dry', { maxS: Seconds(2.2) }), figures }).finish();
    const m = sampleK2(r, Seconds(0), newK2Moment());
    const front = (): number => m.fz[0]! + m.fz[1]!;
    const weight = figures.massKg * 9.80665;
    expect(front() / weight).toBeCloseTo(0.5, 2);
    expect((m.fz[2]! + m.fz[3]!) / weight).toBeCloseTo(0.5, 2);
    // m·a·h/L over a swing of the body on its springs, and a little more from the wheels that spin up.
    let moved = 0;
    let load = 0;
    for (let t = 1.3; t < 2.2; t += r.sampleS) {
      sampleK2(r, Seconds(t), m);
      moved += (figures.massKg * m.ax * figures.cgHeightM) / carById(GT4)!.body.wheelbaseM;
      load += 0.5 * weight - front();
    }
    expect(load / moved).toBeGreaterThan(1);
    expect(load / moved).toBeLessThan(1.12);
  });
});

describe('the record', () => {
  it('is the same however the run is cut into portions', () => {
    const r = request(GT4, 'own', 'dry', { maxS: Seconds(0.8) });
    const whole = k2RunOf(r).finish();
    const cut = k2RunOf(r);
    let n = 0;
    while (!cut.advance([1, 37, 250][n++ % 3])) expect(n).toBeLessThan(1e4);
    expect(cut.record).toEqual(whole);
  });

  it('starts with the clutch, stands on its weight and gives a moment between two samples', () => {
    const r = k2RunOf(request(E30, 'own', 'dry', { maxS: Seconds(1) })).finish();
    const m = newK2Moment();
    expect(k2Duration(r)).toBeCloseTo(1, 6);
    sampleK2(r, Seconds(-1), m);
    expect([m.x, m.gear, m.onLimit]).toEqual([0, 0, 0]);
    expect(Math.abs(m.v)).toBeLessThan(0.01);
    expect(m.fz.reduce((a, b) => a + b, 0) / (drivingMassKg(carById(E30)!) * 9.80665)).toBeCloseTo(1, 2);
    const at = (t: number): number => sampleK2(r, Seconds(t), m).v;
    expect(at(0.5 + r.sampleS / 2)).toBeCloseTo((at(0.5) + at(0.5 + r.sampleS)) / 2, 9);
    // The loads move to the rear axle, whose propshaft carries the torque; the front one has none.
    sampleK2(r, Seconds(0.9), m);
    expect(m.fz[2]!).toBeGreaterThan(m.fz[0]!);
    expect(m.shaftRearNm).toBeGreaterThan(100);
    expect(m.shaftFrontNm).toBe(0);
    expect(m.driveNm[2]!).toBeGreaterThan(300);
  });

  it('takes a surface under each wheel: ice on the left, and the driver holds the car straight', () => {
    const { dry, ice } = SURFACE_MU;
    const r = k2RunOf({ car: GT4, lane: 'fwd', surfaceMu: [ice, dry, ice, dry], run: { maxS: Seconds(2) } }).finish();
    const m = sampleK2(r, Seconds(2), newK2Moment());
    expect(m.kappa[0]!).toBeGreaterThan(m.kappa[1]!);
    expect(Math.abs(m.y)).toBeLessThan(1);
    // The open axle gives both front wheels what the ice holds, a tenth of their load at least, and the car moves on it.
    expect(m.v).toBeGreaterThan(SURFACE_MU.ice * carById(GT4)!.body.frontShare * 9.81 * 2);
  });

  it('ends when a tail-heavy car on a high centre of mass goes over backwards, with nothing but numbers in it', () => {
    const r = k2RunOf({ ...request(CARRERA, 'own'), figures: { massKg: 1100, frontShare: 0.3, cgHeightM: 1 } }).finish();
    expect(r.overturned).toBe(true);
    expect(r.to100KmhS).toBeNull();
    expect(r.data.every(Number.isFinite)).toBe(true);
    expect(k2Duration(r)).toBeLessThan(3);
    expect(k2RunOf(request(CARRERA, 'own', 'dry', { maxS: Seconds(1.5) })).finish().overturned).toBe(false);
  });

  it('refuses to lock a centre the car does not have', () => {
    const r = k2RunOf(request(E30, 'own'));
    expect(() => new (r.constructor as new (car: unknown, p: unknown) => unknown)(r.car, { ...r.protocol, lockCentre: true })).toThrow(/centre-lock/);
  });
});

describe('the runner', () => {
  it('works a run out once, and asks again after a failure', async () => {
    // No workers in Node: the run goes on this thread in portions, as on a page whose worker cannot start.
    const runner = new K2Runner();
    const r = request(E30, 'own', 'dry', { maxS: Seconds(0.3) });
    const first = runner.get(r);
    expect(runner.get({ ...r, run: { maxS: Seconds(0.3) } })).toBe(first);
    expect((await first).samples).toBe(19);
    const bad = request('no-such-car', 'own');
    await expect(runner.get(bad)).rejects.toThrow(/no K2 car/);
    await expect(runner.get(bad)).rejects.toThrow(/no K2 car/);
  });

  it('keys a run by all that changes it', () => {
    const r = request(GT4, 'split');
    const keys = ([r, { ...r, splitFront: 0.4 }, { ...r, car: E30 }, { ...r, lane: 'ideal' as const }, { ...r, surfaceMu: all('snow') }, { ...r, figures: { cgHeightM: 0.5 } }, { ...r, figures: { massKg: 0.5 } }, { ...r, run: { toM: Metres(5) } }] as const).map(k2Key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(k2Key({ ...r, lane: 'ideal', splitFront: 0.4 })).toBe(k2Key({ ...r, lane: 'ideal' }));
  });
});
