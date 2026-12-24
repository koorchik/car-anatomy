// The K2 runs in a turn (drivetrains plan, test 7; stage V2c2): two axles tied together on a tight circle against the
// geometry and the closed forms of windup.ts, on the Land Cruiser 100's record, and the step of gas on a steady circle.
//
// The tight turn runs below LOW_SPEED_MS, where the tyre model's own low-speed damping carries much of the slip: what
// follows from geometry and from a force balance is held tight here, a dry road against snow only to its order.

import { describe, expect, it } from 'vitest';
import { awdCarById } from '../src/data/awd-cars.ts';
import { carById } from '../src/data/cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import { k2Build, k2RunOf, type K2Request } from '../src/data/k2-car.ts';
import { isStandIn, k2ChassisDesign } from '../src/data/k2-chassis.ts';
import { k2Duration, newK2Moment, sampleK2, waySlip, type K2Moment, type K2Record } from '../src/drive-layout/k2-record.ts';
import { k2CarOf, K2Run, TIGHT_TURN_RUN } from '../src/drive-layout/k2-runs.ts';
import { axleSpeedRatio, windupEnergy, windupLimitNm, windupTorque } from '../src/drive-layout/windup.ts';
import type { AwdDrive } from '../src/drivetrain/awd.ts';
import { drivelineOfAwdCar, twoAxleDrive } from '../src/drivetrain/driveline.ts';
import { Metres, NewtonMetres, NewtonMetresPerRad, Newtons, RAD_PER_DEG, Seconds } from '../src/shared/units.ts';
import { catalogueChassis } from '../src/suspension-designer/catalogue.ts';
import { buildChassis } from '../src/suspension/chassis.ts';
import { k2Key } from '../src/ui/drivetrains/k2-runner.ts';
import { SURFACE_MU, type SurfaceId } from '../src/vehicle/surface.ts';
import { longitudinalOf } from '../src/vehicle/tyre.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const LC100 = 'toyota-land-cruiser-100';
const CIVIC = 'civic-type-r-fk8';
const GT4 = 'porsche-718-cayman-gt4';
const STI = 'subaru-wrx-sti-va';
const RADIUS_M = 6;
/** By this moment the tight turn is steady, and it lasts to its end. */
const STEADY_S = 9;
const END_S = Seconds(11);

const all = (surface: SurfaceId): [number, number, number, number] => {
  const mu = SURFACE_MU[surface];
  return [mu, mu, mu, mu];
};
const tight = (surface: SurfaceId, lockCentre: boolean, run: Partial<Record<'coastAtS' | 'maxS', Seconds>> = {}): K2Request => ({
  car: LC100, lane: 'own', surfaceMu: all(surface), lockCentre, run: { kind: 'tight-turn', radiusM: Metres(RADIUS_M), maxS: END_S, ...run },
});
const circle = (car: BodyCarId, lane: K2Request['lane'], run: object = {}): K2Request => ({ car, lane, surfaceMu: all('dry'), run: { kind: 'circle', ...run } });

const known = new Map<string, K2Record>();
const recordOf = (r: K2Request): K2Record => {
  const key = k2Key(r);
  if (!known.has(key)) known.set(key, k2RunOf(r).finish());
  return known.get(key)!;
};
const at = (r: K2Record, t: number): K2Moment => sampleK2(r, Seconds(t), newK2Moment());

/** Mean over the steady part of a tight turn. */
function mean(r: K2Record, of: (m: K2Moment) => number): number {
  const m = newK2Moment();
  let sum = 0;
  let n = 0;
  for (let i = Math.round(STEADY_S / r.sampleS); i < r.samples; i++, n++) sum += of(sampleK2(r, Seconds(i * r.sampleS), m));
  return sum / n;
}

const build = k2Build({ car: LC100, lane: 'own' });
const { radius, tyre } = build.drive;
const WHEELBASE_M = carById(LC100)!.body.wheelbaseM;
const RATIO = axleSpeedRatio(WHEELBASE_M, Metres(RADIUS_M));
/** Shaft speed over wheel speed: the final drive of either axle. */
const { ratio: FINAL, efficiency: FINAL_EFFICIENCY } = (build.drive as AwdDrive).rear;

/** An axle's true slip κ = ω·r/v − 1 (the record's own is over at least LOW_SPEED_MS). */
const slip = (m: K2Moment, first: 0 | 2): number => ((m.omega[first]! + m.omega[first + 1]!) * radius[first]!) / (m.vx[first]! + m.vx[first + 1]!) - 1;

describe('the closed forms', () => {
  it('the front axle has the longer way, by the wheelbase over the radius', () => {
    expect(RATIO).toBeCloseTo(Math.sqrt(1 + (WHEELBASE_M / RADIUS_M) ** 2), 12);
    expect(RATIO).toBeCloseTo(1.107, 3);
    expect(axleSpeedRatio(WHEELBASE_M, Metres(1e9))).toBeCloseTo(1, 12);
  });

  it('the weaker axle sets the limit: the Land Cruiser’s rear one, some 4.3 kN·m at the wheels with a friction of 1', () => {
    const nm = windupLimitNm({ gripN: Newtons(1475 * 9.81), radiusM: Metres(0.39) }, { gripN: Newtons(1135 * 9.81), radiusM: Metres(0.39) });
    expect(nm).toBeCloseTo(1135 * 9.81 * 0.39, 6);
    expect(nm / 1000).toBeCloseTo(4.3, 1);
  });

  it('a drive shared by the gears winds nothing up, and equal and opposite shafts wind up by their torque', () => {
    expect(windupTorque(NewtonMetres(0.4 * 500), NewtonMetres(0.6 * 500), 0.4)).toBeCloseTo(0, 9);
    expect(windupTorque(NewtonMetres(-700), NewtonMetres(700), 0.4)).toBeCloseTo(700, 9);
    // The energy is that of the two springs, each under the whole torque.
    expect(windupEnergy(NewtonMetres(700), NewtonMetresPerRad(10_000), NewtonMetresPerRad(20_000))).toBeCloseTo((700 * 700) / 2 / 10_000 + (700 * 700) / 2 / 20_000, 9);
  });
});

describe('the tight turn of the Land Cruiser 100', { timeout: 120_000 }, () => {
  it('runs on its circle at a walking pace, on a chassis that stands in for its own', () => {
    expect(isStandIn(LC100)).toBe(true);
    for (const lock of [false, true]) {
      const r = recordOf(tight('dry', lock));
      expect(k2Duration(r)).toBeCloseTo(END_S, 6);
      expect(r.overturned || r.spun).toBe(false);
      expect(Math.abs(mean(r, (m) => m.v / m.yawRate) / RADIUS_M - 1)).toBeLessThan(0.02);
      expect(Math.abs(mean(r, (m) => m.v * 3.6) / 8 - 1)).toBeLessThan(0.05);
    }
  });

  it('with the centre open the axle shafts turn at the ratio of their ways, and hold nothing against each other', () => {
    const r = recordOf(tight('dry', false));
    expect(Math.abs(mean(r, (m) => m.shaftFrontRad / m.shaftRearRad) - RATIO)).toBeLessThan(0.005);
    const tied = mean(recordOf(tight('dry', true)), (m) => m.windupNm);
    expect(Math.abs(mean(r, (m) => m.windupNm))).toBeLessThan(0.005 * tied);
    expect(mean(r, (m) => m.windupJ)).toBeLessThan(0.001);
  });

  it('with the centre locked the shafts turn alike and the tyres slip by the difference: the front ones drag, the rear ones push', () => {
    const r = recordOf(tight('dry', true));
    expect(mean(r, (m) => m.shaftFrontRad / m.shaftRearRad)).toBeCloseTo(1, 3);
    const front = mean(r, (m) => slip(m, 0));
    const rear = mean(r, (m) => slip(m, 2));
    expect(front).toBeLessThan(-0.02);
    expect(rear).toBeGreaterThan(0.02);
    // Both slips are speeds of the same shaft against two ways, so their difference is the geometry's only when both are
    // over one way, the rear axle's: (v_f − v_r)/v_r = (κ_r − κ_f)/(1 + κ_f).
    expect(Math.abs(mean(r, (m) => (slip(m, 2) - slip(m, 0)) / (1 + slip(m, 0))) - (RATIO - 1))).toBeLessThan(0.005);
    // Each over its own way, they differ by a front slip of 4 % less than that: 0.8 of a point.
    expect(rear - front).toBeLessThan(RATIO - 1);
    expect(Math.abs(rear - front - (RATIO - 1))).toBeLessThan(0.01);
  });

  it('the shafts carry no more than the tyres of the weaker axle hold', () => {
    const p = longitudinalOf(tyre);
    for (const surface of ['dry', 'snow'] as const) {
      const r = recordOf(tight(surface, true));
      const m = newK2Moment();
      const grip = (first: 0 | 2) => ({
        gripN: Newtons(SURFACE_MU[surface] * [m.fz[first]!, m.fz[first + 1]!].reduce((s, fz) => s + p.peakMu(Newtons(fz)) * fz, 0)), radiusM: Metres(radius[first]!),
      });
      let most = 0;
      let shaft = 0;
      for (let i = 0; i < r.samples; i++) {
        sampleK2(r, Seconds(i * r.sampleS), m);
        const limit = windupLimitNm(grip(0), grip(2));
        most = Math.max(most, (Math.abs(m.windupNm) * FINAL) / limit);
        shaft = Math.max(shaft, (Math.max(Math.abs(m.shaftFrontNm), Math.abs(m.shaftRearNm)) * FINAL) / limit);
        // The research's figure for the dry road, with a friction of 1 on the standing loads (§6.1).
        expect(Math.abs(m.windupNm) * FINAL).toBeLessThan(4343);
      }
      expect(most, surface).toBeLessThan(1);
      expect(most, surface).toBeGreaterThan(0.4);
      // A shaft itself carries its share of the drive on top. On the dry road that still stays within the limit; on snow
      // the rear tyres spin as the car sets off, and the shaft holds their whole grip, the final drive's loss and what
      // spins the wheels up, 2-3 % more.
      expect(shaft, surface).toBeGreaterThan(most);
      if (surface === 'dry') expect(shaft).toBeLessThan(1);
      else expect(shaft * FINAL_EFFICIENCY).toBeLessThan(1.03);
    }
  });

  it('gives the slip over the wheel’s own way, which the recorded κ is less than at this speed', () => {
    const m = at(recordOf(tight('dry', true)), END_S);
    for (let i = 0; i < 4; i++) {
      const slip = (m.omega[i]! * radius[i]!) / m.vx[i]! - 1;
      expect(waySlip(m, i)).toBeCloseTo(slip, 9);
      expect(Math.abs(m.kappa[i]!)).toBeLessThan(Math.abs(slip));
    }
    // At rest there is no way to count it over, and it stays a number.
    expect(waySlip(newK2Moment(), 0)).toBe(0);
  });

  it('a dry road winds the shafts up several times more than snow does', () => {
    const [dry, snow] = (['dry', 'snow'] as const).map((s) => mean(recordOf(tight(s, true)), (m) => m.windupNm)) as [number, number];
    expect(snow).toBeGreaterThan(50);
    expect(dry / snow).toBeGreaterThan(2);
    expect(dry / snow).toBeLessThan(10);
  });

  it('a part-time drive’s dog ties the axles as the lock does, and its free front axle carries nothing', () => {
    const awd = awdCarById(LC100)!;
    const car = carById(LC100)!;
    const link = { kind: 'dog', primary: 'rear', engaged: false, freewheelHubs: false } as const;
    const drive = twoAxleDrive({ car, driveline: { ...drivelineOfAwdCar(awd), link }, gearbox: gearboxById(awd.gearbox)!, map: build.drive.map });
    const k2 = k2CarOf(drive, buildChassis(catalogueChassis(k2ChassisDesign(LC100)!)), build.car.engine);
    const run = (lockCentre: boolean): K2Record => new K2Run(k2, { ...TIGHT_TURN_RUN, maxS: END_S, surfaceMu: all('dry'), lockCentre }).finish();
    const [free, tied] = [run(false), run(true)];
    expect(Math.abs(mean(free, (m) => m.shaftFrontRad / m.shaftRearRad) - RATIO)).toBeLessThan(0.005);
    expect(Math.abs(mean(free, (m) => m.windupNm))).toBeLessThan(5);
    expect(mean(tied, (m) => m.shaftFrontRad / m.shaftRearRad)).toBeCloseTo(1, 3);
    // It is the front shaft's whole torque, and that shaft holds the car back.
    expect(mean(tied, (m) => m.shaftFrontNm)).toBeLessThan(-300);
    expect(mean(tied, (m) => m.windupNm + m.shaftFrontNm)).toBeCloseTo(0, 6);
  });

  it('the energy in the shafts is the wind-up torque’s, and it stops the rolling car short', () => {
    const r = recordOf(tight('dry', true));
    const m = at(r, END_S);
    const [front, rear] = build.car.windup!.stiffness;
    expect(m.windupJ).toBeCloseTo(windupEnergy(m.windupNm, front, rear), 6);
    expect(m.windupJ).toBeGreaterThan(10);
    const roll = (lock: boolean): number => {
      const run = recordOf(tight('dry', lock, { coastAtS: Seconds(5), maxS: Seconds(40) }));
      expect(at(run, 40).v).toBeLessThan(0.05);
      return (at(run, 40).yaw - at(run, 5).yaw) * RADIUS_M;
    };
    expect(roll(true)).toBeLessThan(0.3 * roll(false));
  });
});

describe('a step of gas on the circle', { timeout: 120_000 }, () => {
  const GAS_S = 1;
  /** The change of the understeer angle over the second and a half after the gas, rad: the driven tyres hold more along the road than across, so a strong car needs a second to pass them. */
  const change = (r: K2Record, afterS = 1.5): number => at(r, GAS_S + afterS).understeer - at(r, GAS_S).understeer;

  it('begins in the steady state: the speed, the circle and the steering hold', () => {
    for (const [car, lane] of [[CIVIC, 'own'], [GT4, 'own'], [STI, 'own']] as const) {
      const r = recordOf(circle(car, lane));
      expect(r.steady, car).toBe(true);
      const [a, b] = [at(r, 0), at(r, GAS_S)];
      for (const m of [a, b]) {
        expect(Math.abs(m.v * 3.6 - 50), car).toBeLessThan(1);
        expect(Math.abs(m.v / m.yawRate / 40 - 1), car).toBeLessThan(0.03);
      }
      expect(Math.abs(b.steer - a.steer), car).toBeLessThan(0.25 * RAD_PER_DEG);
      expect(Math.abs(b.understeer - a.understeer), car).toBeLessThan(0.15 * RAD_PER_DEG);
    }
  });

  it.each([CIVIC, GT4] as const)('pushes the front-driven %s wide and swings the rear-driven one in, with the steering where it was', (car) => {
    const [front, rear, both] = (['fwd', 'rwd', 'split'] as const).map((lane) => recordOf(circle(car, lane))) as [K2Record, K2Record, K2Record];
    // The Cayman's semi-slicks give way to the gas a little less than the Civic's street tyres.
    expect(change(front)).toBeGreaterThan((car === GT4 ? 0.8 : 1) * RAD_PER_DEG);
    // Two and a half seconds pass before the Cayman's rear tyres let go; the Civic's do so at once.
    expect(change(rear, k2Duration(rear) - GAS_S)).toBeLessThan(-RAD_PER_DEG);
    expect(at(front, GAS_S + 0.5).steer).toBeCloseTo(at(front, GAS_S).steer, 2);
    expect([front.spun, rear.spun]).toEqual([false, true]);
    // With both axles driven it lies between the two, until the Cayman has gathered speed on all four semi-slicks.
    const soon = car === GT4 ? 0.5 : 1.5;
    expect(change(both, soon)).toBeLessThan(change(front, soon));
    expect(change(both, soon)).toBeGreaterThan(change(rear, soon));
  });

  it('without the gas nothing changes, and hands on the circle keep steering', () => {
    const steady = recordOf(circle(GT4, 'fwd', { step: null, maxS: 3 }));
    expect(Math.abs(at(steady, 3).understeer - at(steady, 0).understeer)).toBeLessThan(0.15 * RAD_PER_DEG);
    const path = recordOf(circle(GT4, 'fwd', { step: { atS: GAS_S, pedal: 1, hands: 'path' } }));
    expect(at(path, 2).steer).toBeGreaterThan(at(path, GAS_S).steer + 3 * RAD_PER_DEG);
  });

  it('says when the tyres do not hold the speed asked for, with nothing but numbers in the record', () => {
    for (const lane of ['fwd', 'rwd'] as const) {
      const r = recordOf(circle(GT4, lane, { speedKmh: 90 }));
      expect(r.steady, lane).toBe(false);
      expect(r.samples).toBeGreaterThan(0);
      expect(r.data.every(Number.isFinite)).toBe(true);
    }
  });
});

describe('the runs in a turn', { timeout: 120_000 }, () => {
  it('are the same however they are cut into portions', () => {
    for (const r of [circle(GT4, 'fwd', { speedKmh: 20, maxS: 1.5 }), tight('dry', true, { maxS: Seconds(1.5) })]) {
      const whole = k2RunOf(r).finish();
      const cut = k2RunOf(r);
      let n = 0;
      while (!cut.advance([1, 370, 2500][n++ % 3])) expect(n).toBeLessThan(1e4);
      expect(cut.record).toEqual(whole);
    }
  });

  it('tie the axles of a car that can be tied, and of no other', () => {
    const { car, protocol } = k2RunOf(circle(CIVIC, 'own'));
    expect(() => new K2Run(car, { ...protocol, lockCentre: true })).toThrow(/centre-lock/);
    expect(() => new K2Run(car, { ...protocol, lockCentre: false })).not.toThrow();
  });

  it('take a field left undefined for one left out, as the key does', () => {
    const bare = circle(GT4, 'own');
    const loose = circle(GT4, 'own', { step: undefined, maxS: undefined, speedKmh: undefined });
    expect(k2Key(loose)).toBe(k2Key(bare));
    expect(k2RunOf(loose).protocol).toEqual(k2RunOf(bare).protocol);
  });

  it('have keys of their own', () => {
    const r = circle(GT4, 'own');
    const run = r.run as object;
    const keys = [
      r, { ...r, run: {} }, { ...r, run: { kind: 'tight-turn' as const } }, { ...r, lockCentre: true }, { ...r, lockCentre: false },
      { ...r, run: { ...run, speedKmh: 40 } }, { ...r, run: { ...run, step: null } }, { ...r, run: { ...run, step: { atS: 1, pedal: 0.5, hands: 'held' } } },
      { ...r, run: { ...run, step: { atS: 1, pedal: 0.5, hands: 'path' } } }, { ...r, run: { ...run, radiusM: 30 } },
    ].map((k) => k2Key(k as K2Request));
    expect(new Set(keys).size).toBe(keys.length);
  });
});
