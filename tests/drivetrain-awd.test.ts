// Four-wheel drive (gearbox plan, tests/drivetrain-dynamics 18, stage K16a; build order, A1 and K16a), in a file of
// its own so the lanes that extend drivetrain-dynamics do not meet here. The step is 1/3000 s, as there. The WRX STI
// (planetary centre 41:59) carries the centre devices, the Land Cruiser 100 the transfer case's low range.
import { describe, expect, it } from 'vitest';
import { buildAwdDrive } from '../src/data/car-drive.ts';
import { AWD_CARS, awdCarById } from '../src/data/awd-cars.ts';
import { CARS } from '../src/data/cars.ts';
import { gearboxById } from '../src/data/gearboxes.ts';
import {
  awdDriveOf, awdVehicle, CENTRE_FRONT, CENTRE_LOCK, CENTRE_REAR, COUPLING, CENTRE_CLUTCH, FRONT_HALFSHAFTS, FRONT_SHAFT, overallRatio, REAR_HALFSHAFTS, REAR_SHAFT,
  setCentreClutch, setCentreLock, setRange, withoutFinalDrive, type AwdDrive, type AwdDriveOptions,
} from '../src/drivetrain/awd.ts';
import { iceFrontLimitGrade } from '../src/drivetrain/awd-figures.ts';
import { gearboxSpec } from '../src/drivetrain/catalogue.ts';
import { COUPLING_FULL_SLIP, CouplingControl, couplingSlip, couplingTarget, parkingShare, steerLead } from '../src/drivetrain/control/coupling.ts';
import { CLUTCH, CRANK, DISC, elementIndex, memberIndex } from '../src/drivetrain/core.ts';
import { lockOfTbr } from '../src/drivetrain/final-drive.ts';
import { finalRatio, speedRatio } from '../src/drivetrain/layouts/transaxle.ts';
import { LOCKED, SLIP, type DrivetrainSolver } from '../src/drivetrain/solver.ts';
import { buildGearbox } from '../src/drivetrain/topology.ts';
import { MetresPerS, NewtonMetres, RAD_S_PER_RPM, Radians, RadPerS, Seconds } from '../src/shared/units.ts';
import type { LongitudinalChassis } from '../src/vehicle/longitudinal.ts';
import { roadLoadN } from '../src/vehicle/road-load.ts';
import { SURFACE_MU } from '../src/vehicle/surface.ts';
import type { VehicleStep } from '../src/vehicle/vehicle-step.ts';
import { FL, FR, RL, RR } from '../src/vehicle/wheel-bus.ts';
import type { CarId } from '../src/data/ids.ts';

const H = 1 / 3000;
const chassisOf = (veh: VehicleStep) => veh.chassis as LongitudinalChassis;
const shaftNm = (s: DrivetrainSolver, id: string) => s.springTorque(s.core.springs.ids.indexOf(id));
const sti = (o: AwdDriveOptions = {}) => buildAwdDrive('subaru-wrx-sti-va', o);

/** The car at rest in first with the engine held at `rpm` and the clutch open. */
function heldEngine(ad: AwdDrive, rpm: number): VehicleStep {
  const veh = awdVehicle(ad);
  const s = veh.solver;
  const w = rpm * RAD_S_PER_RPM;
  s.drive[memberIndex(s.core, CRANK)] = w;
  s.core.coords.forEach((id, k) => {
    if (id === CRANK || id === DISC) s.phiDot[k] = w;
  });
  s.command[elementIndex(s.core, 'sync-1')] = 600;
  return veh;
}

/**
 * Both front wheels on ice, the rear ones dry, the engine held at `rpm` in first, the clutch closing over 1.5 s. With
 * `holdS` the rear brakes hold the car that long, so the front wheels are spinning before it is let go. `each` runs
 * before every step, `after` after every step once the car is let go.
 */
function frontIceRun(
  ad: AwdDrive, grade: number, seconds: number, each?: (veh: VehicleStep) => void, holdS = 0, after?: (veh: VehicleStep) => void, rpm = 2000,
): VehicleStep {
  const veh = heldEngine(ad, rpm);
  const ch = chassisOf(veh);
  ch.surfaceMu[FL] = ch.surfaceMu[FR] = SURFACE_MU.ice;
  ch.gradeRad = Radians(Math.atan(grade));
  const clutch = elementIndex(veh.solver.core, CLUTCH);
  while (veh.time < seconds) {
    veh.solver.command[clutch] = Math.min(1, veh.time / 1.5);
    veh.bus.brakeNm[RL] = veh.bus.brakeNm[RR] = veh.time < holdS ? 5000 : 0;
    each?.(veh);
    veh.step(H);
    if (veh.time >= holdS) after?.(veh);
  }
  return veh;
}

describe('18. four-wheel drive', () => {
  it('drives all four wheels: each wheel slot ends a halfshaft, and the front and rear axles have one final drive each', () => {
    for (const awd of AWD_CARS) {
      const ad = buildAwdDrive(awd.car);
      const anchors = ad.core.springs.anchor;
      expect([...anchors].filter((a) => a >= 0).sort(), awd.car).toEqual([FL, FR, RL, RR].sort());
      for (const id of [...FRONT_HALFSHAFTS, ...REAR_HALFSHAFTS, FRONT_SHAFT, REAR_SHAFT]) expect(ad.core.springs.ids, `${awd.car} ${id}`).toContain(id);
      expect(CARS[awd.car as CarId].drive, awd.car).toBe('awd');
      expect(gearboxById(awd.gearbox)?.car, awd.car).toBe(awd.car);
    }
  });

  it('gives the rear propshaft the length of its own points, which the 3D draws (to 6 %)', () => {
    // The shaft's stiffness and inertia come from lengthM; the awd page and the overview draw the points. When the
    // overview moved the STI's centre unit forward (stage C8b) the two parted by a fifth.
    for (const awd of AWD_CARS) {
      const p = awd.driveline.propshaft!.points;
      let drawn = 0;
      for (let i = 1; i < p.length; i++) drawn += Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1], p[i]![2] - p[i - 1]![2]);
      expect(Math.abs(awd.rear.shaft.lengthM - drawn) / drawn, awd.car).toBeLessThan(0.06);
    }
  });

  it("the STI's transaxle gives its gears without its final drive, which goes behind the centre; forward stays forward", () => {
    const record = gearboxById('subaru-ty856')!;
    const whole = buildGearbox(gearboxSpec(record));
    const ad = sti();
    expect(finalRatio(gearboxSpec(record))).toBeCloseTo(3.9, 12);
    expect(ad.box.spec.finalDrive).toBeUndefined();
    expect(withoutFinalDrive(ad.box.spec)).toBe(ad.box.spec);
    for (const g of ad.gears) {
      const own = Math.abs(speedRatio(whole, whole.states.find((s) => s.name === g.name)!)!);
      expect(g.ratio, g.name).toBeCloseTo(own, 12);
      expect(overallRatio(ad, g.name), g.name).toBeCloseTo(own * 3.9, 12);
    }
    // Published to three places; third and fourth are the nearest pairs a 70-tooth gear allows.
    record.published.ratios.forEach((r, i) => expect(Math.abs(ad.gears[i]!.ratio - r), `${i + 1}`).toBeLessThanOrEqual(0.001));
    // The car moves forward in first.
    const veh = frontIceRun(ad, 0, 4);
    expect(chassisOf(veh).v).toBeGreaterThan(0.3);
  });

  it('open centre, front axle on ice, level road: the car pulls at (F_front·(1 + s_r/s_f) − F_roll)/m_eq to 5 %, the rear getting s_r/s_f', () => {
    const ad = sti();
    const sf = ad.centre.frontShare;
    const k = (1 - sf) / sf;
    const r = ad.radius[RL]!;
    const J = ad.wheelInertia[RL]!;
    let worst = 0;
    let split = 0;
    let samples = 0;
    // At 4000 rpm the car is still far below the speed first gear gives it when the run ends: the front keeps spinning.
    frontIceRun(ad, 0, 6, undefined, 0, (veh) => {
      if (veh.time < 2.5) return;
      const ch = chassisOf(veh);
      const b = veh.bus;
      const front = b.fx[FL]! + b.fx[FR]!;
      // The engine is held, so the case turns steadily: s_f·α_front + s_r·α_rear = 0, and the spinning front wheels
      // slow as the car gathers speed. Their inertia then counts with the factor (s_r/s_f)², the rear ones' with 1.
      const meq = ch.spec.roadLoad.massKg + ((2 * J) / (r * r)) * (1 + k * k);
      const expected = (front * (1 + k) - roadLoadN(ch.spec.roadLoad, ch.v, Radians(0))) / meq;
      worst = Math.max(worst, Math.abs(ch.ax / expected - 1));
      split = Math.max(split, Math.abs(shaftNm(veh.solver, REAR_SHAFT) / shaftNm(veh.solver, FRONT_SHAFT) / k - 1));
      samples++;
    }, 4000);
    expect(samples).toBeGreaterThan(1000);
    expect(worst).toBeLessThan(0.05);
    expect(split).toBeLessThan(0.02);
  });

  it('open centre, front axle on ice: on the limit grade plus 2 points the car never climbs, 2 below it does, and locked it climbs the steeper one', () => {
    const ad = sti();
    const limit = iceFrontLimitGrade(ad);
    // Research §13: about 12–13 % for the STI, on tyres of a μ of 1.0 in place of the site's 1.14.
    expect(limit).toBeGreaterThan(0.1);
    expect(limit).toBeLessThan(0.16);
    let top = 0;
    frontIceRun(ad, limit + 0.02, 13, undefined, 3, (veh) => (top = Math.max(top, chassisOf(veh).v)));
    expect(top).toBeLessThanOrEqual(0);
    expect(chassisOf(frontIceRun(ad, limit - 0.02, 13, undefined, 3)).v).toBeGreaterThan(0.1);
    // The same hill with the centre locked: the rear axle pulls with all its grip.
    const locked = frontIceRun(ad, limit + 0.02, 13, (veh) => setCentreLock(veh.solver, true), 3);
    expect(chassisOf(locked).v).toBeGreaterThan(0.5);
    expect(locked.solver.state[elementIndex(locked.solver.core, CENTRE_LOCK)]).toBe(LOCKED);
  });

  it('diagonal lift with open axle differentials: no force on the level, whether the centre is open or locked', () => {
    for (const lock of [false, true]) {
      const ad = sti({ frontDifferential: { kind: 'open' }, rearDifferential: { kind: 'open' } });
      const veh = heldEngine(ad, 1500);
      const ch = chassisOf(veh);
      ch.lifted[FL] = ch.lifted[RR] = 1;
      setCentreLock(veh.solver, lock);
      const clutch = elementIndex(veh.solver.core, CLUTCH);
      while (veh.time < 4) {
        veh.solver.command[clutch] = Math.min(1, veh.time / 1.5);
        veh.step(H);
      }
      const b = veh.bus;
      // TBR × 0 = 0: the wheels on the ground get what the wheels in the air hold, which is nothing.
      expect(Math.abs(b.driveNm[FR]!) + Math.abs(b.driveNm[RL]!), `lock ${lock}`).toBeLessThan(2);
      expect(Math.abs(ch.v), `lock ${lock}`).toBeLessThan(0.01);
      expect(b.omega[FL]!, `lock ${lock}`).toBeGreaterThan(5);
    }
  });

  it("the Land Cruiser's low range multiplies the force at the wheels by its own ratio, 2.488", () => {
    const ad = buildAwdDrive('toyota-land-cruiser-100');
    expect(ad.awd.transfer).toEqual({ high: 1, low: 2.488 });
    /** Brakes hold all four wheels, the engine held at 1500 rpm, the clutch slipping on a light, steady clamp. */
    const held = (range: 'high' | 'low'): number => {
      const veh = heldEngine(ad, 1500);
      setRange(veh.solver, range);
      for (const i of [FL, FR, RL, RR] as const) veh.bus.brakeNm[i] = 5000;
      const clutch = elementIndex(veh.solver.core, CLUTCH);
      veh.solver.command[clutch] = 0.15;
      while (veh.time < 2) veh.step(H);
      expect(veh.solver.state[clutch]).toBe(SLIP);
      return [FL, FR, RL, RR].reduce((s, i) => s + veh.bus.driveNm[i]!, 0);
    };
    const high = held('high');
    const low = held('low');
    expect(high).toBeGreaterThan(500);
    expect(low / high).toBeCloseTo(2.488, 2);
    expect(overallRatio(ad, '1', 'low') / overallRatio(ad, '1', 'high')).toBeCloseTo(2.488, 12);
  });

  it("Toyota's own top speeds per gear and range (NCF147E) are one engine speed across the model's overall ratios", () => {
    // The appendix's "max. permissible speed" of the HDJ100R-GNMEZW, km/h, low and high range: independent of the
    // ratio rows, so the gears, the low range and the final drive are checked together; each figure is rounded to 1.
    const toyota: Record<string, { low: number; high: number }> = { 1: { low: 14, high: 36 }, 2: { low: 26, high: 64 }, 3: { low: 40, high: 98 }, 4: { low: 59, high: 147 } };
    const ad = buildAwdDrive('toyota-land-cruiser-100');
    const products = Object.entries(toyota).flatMap(([gear, v]) => (['low', 'high'] as const).map((range) => ({ k: v[range] * overallRatio(ad, gear, range), tol: 0.5 / v[range] })));
    const mean = products.reduce((s, p) => s + p.k, 0) / products.length;
    for (const p of products) expect(Math.abs(p.k / mean - 1)).toBeLessThanOrEqual(p.tol + 0.01);
    // That engine speed on the model's rolling radius: a little below the map's rev limit.
    const rpm = (mean / 3.6 / ad.radius[RL]!) * (30 / Math.PI);
    expect(rpm).toBeGreaterThan(0.9 * ad.map.limitRpm);
    expect(rpm).toBeLessThanOrEqual(ad.map.limitRpm);
  });

  it('a centre Torsen 50:50, front axle on ice: the rear shaft carries TBR times the front one', () => {
    // The rear brakes hold the car, so the front spins all the time.
    const veh = frontIceRun(sti({ centre: { device: { kind: 'torsen', tbr: 3 }, frontShare: 0.5, lock: false } }), 0, 4, undefined, 4);
    expect(shaftNm(veh.solver, REAR_SHAFT) / shaftNm(veh.solver, FRONT_SHAFT)).toBeCloseTo(3, 1);
  });

  it('on the STI\'s 41:59 gears the same lock adds its torque to the split: (s_r + S/2)/(s_f − S/2)', () => {
    const S = lockOfTbr(1.5);
    const veh = frontIceRun(sti({ centre: { device: { kind: 'torsen', tbr: 1.5 } } }), 0, 4, undefined, 4);
    expect(shaftNm(veh.solver, REAR_SHAFT) / shaftNm(veh.solver, FRONT_SHAFT)).toBeCloseTo((0.59 + S / 2) / (0.41 - S / 2), 1);
  });

  it('locked centre, front axle on ice: both outputs turn as one and the rear takes everything the ice does not', () => {
    // While the clutch still slips the car gathers speed under a large torque; later the held engine sets its speed.
    const veh = frontIceRun(sti(), 0, 1.2, (v) => setCentreLock(v.solver, true));
    const s = veh.solver;
    expect(Math.abs(s.memberSpeed(memberIndex(s.core, CENTRE_FRONT)) - s.memberSpeed(memberIndex(s.core, CENTRE_REAR)))).toBeLessThan(1e-6);
    expect(shaftNm(s, REAR_SHAFT) / shaftNm(s, FRONT_SHAFT)).toBeGreaterThan(3 * (0.59 / 0.41));
  });

  it("the DCCD's clutch of 600 N·m set to a third, front axle on ice: it moves exactly 200 N·m from the front output to the rear", () => {
    const ad = sti({ centre: { clutchNm: NewtonMetres(600) } });
    // Beyond 1 the level stays at the clutch's capacity.
    const over = awdVehicle(ad);
    setCentreClutch(over.solver, 5);
    expect(over.solver.command[elementIndex(over.solver.core, CENTRE_CLUTCH)]).toBe(1);
    const veh = frontIceRun(ad, 0, 4, (v) => setCentreClutch(v.solver, 1 / 3), 4);
    const s = veh.solver;
    expect(s.state[elementIndex(s.core, CENTRE_CLUTCH)]).toBe(SLIP);
    // T_front = s_f·T_case − C and T_rear = s_r·T_case + C, so T_rear − (s_r/s_f)·T_front = C/s_f.
    const sf = ad.centre.frontShare;
    const moved = (shaftNm(s, REAR_SHAFT) - ((1 - sf) / sf) * shaftNm(s, FRONT_SHAFT)) * sf;
    expect(Math.abs(moved / 200 - 1)).toBeLessThan(0.03);
  });

  it('the coupling\'s control: the capacity comes 63 % of the way to its target in lagS at any step, and grows with the slip to full', () => {
    const veh = awdVehicle(sti({ centre: { device: { kind: 'coupling', maxNm: NewtonMetres(800), lagS: Seconds(0.15), control: 'slip' }, frontShare: 1, lock: false } }));
    for (const h of [1 / 3000, 1 / 1000, 0.01]) {
      const c = new CouplingControl(veh.solver, { maxNm: NewtonMetres(800), lagS: Seconds(0.15), control: 'predictive' }, { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR });
      for (let t = 0; t < 0.15 - 1e-9; t += h) c.step(veh.solver, Seconds(h), 1);
      expect(c.capacity / 800, `h ${h}`).toBeCloseTo(1 - Math.exp(-1), 2);
    }
    const slip = { maxNm: NewtonMetres(800), control: 'slip' } as const;
    expect(couplingTarget(slip, RadPerS(COUPLING_FULL_SLIP / 2), 1)).toBeCloseTo(400, 9);
    expect(couplingTarget(slip, RadPerS(-3 * COUPLING_FULL_SLIP), 0)).toBe(800);
  });

  it('a Haldex-type coupling, front axle on ice, the car held: the front spins first, the rear joins with the lag, carrying what the coupling holds', () => {
    const lagS = 0.15;
    const ad = sti({ centre: { device: { kind: 'coupling', maxNm: NewtonMetres(800), lagS: Seconds(lagS), control: 'slip' }, frontShare: 1, lock: false } });
    let control: CouplingControl | null = null;
    let tSpin = -1;
    let t0 = -1;
    let capAt0 = 0;
    const rearAt: Array<[number, number, number]> = [];
    frontIceRun(ad, 0, 2, (veh) => {
      control ??= new CouplingControl(veh.solver, { maxNm: NewtonMetres(800), lagS: Seconds(lagS), control: 'slip' }, { element: COUPLING, front: CENTRE_FRONT, rear: CENTRE_REAR });
      // The clutch closed at once: the held engine keeps the front spinning whatever the coupling takes.
      veh.solver.command[elementIndex(veh.solver.core, CLUTCH)] = 1;
      const before = control.capacity;
      control.step(veh.solver, Seconds(H));
      const s = veh.solver;
      const slipNow = s.memberSpeed(memberIndex(s.core, CENTRE_FRONT)) - s.memberSpeed(memberIndex(s.core, CENTRE_REAR));
      if (tSpin < 0 && slipNow >= 0.1 * COUPLING_FULL_SLIP) tSpin = veh.time;
      if (t0 < 0 && slipNow >= COUPLING_FULL_SLIP) {
        t0 = veh.time;
        capAt0 = before;
      }
      rearAt.push([veh.time, shaftNm(s, REAR_SHAFT), control.capacity]);
    }, 2);
    expect(t0).toBeGreaterThan(0);
    // When the front starts to spin the coupling has not clamped yet, and the rear carries next to nothing.
    const at = (t: number) => rearAt.find(([time]) => time >= t)!;
    expect(tSpin).toBeGreaterThan(0);
    expect(at(tSpin)[1]).toBeLessThan(0.05 * 800);
    // One lag after the target went full, the capacity is 63 % of the way there, and the rear shaft carries it.
    const expected = 800 + (capAt0 - 800) * Math.exp(-1);
    expect(Math.abs(at(t0 + lagS)[2] / expected - 1)).toBeLessThan(0.02);
    expect(Math.abs(at(t0 + lagS)[1] / expected - 1)).toBeLessThan(0.1);
    // Three lags on it holds nearly all of it, the plates still slipping.
    expect(at(t0 + 3 * lagS)[1]).toBeGreaterThan(0.9 * 800);
  });

  it('lets go of a car that is being parked and of no other', () => {
    const car = { maxNm: NewtonMetres(1000), control: 'predictive' } as const;
    const asks = (speed: number, throttle: number, steerDeg: number, spin = 0): number => {
      const lead = steerLead(Radians((steerDeg * Math.PI) / 180));
      const rear = (4 * speed) / 0.33;
      // The rolling front axle runs ahead by the turn's own lead, a spinning one by `spin` rad/s besides.
      return couplingTarget(car, couplingSlip(RadPerS(lead * rear + spin), RadPerS(rear), lead), throttle, parkingShare(MetresPerS(speed), throttle, lead));
    };
    // At 8 km/h with the wheels at 23° and a light pedal: well under what the pedal alone would ask for.
    expect(asks(2.2, 0.2, 23)).toBeLessThan(0.35 * asks(2.2, 0.2, 0));
    // Straight on, floored or at road speed the wheels' angle changes nothing that the driver asks for.
    expect(asks(2.2, 0.2, 0)).toBeCloseTo(200, 9);
    expect(asks(2.2, 1, 23)).toBeCloseTo(1000, 9);
    expect(asks(10, 0.3, 23)).toBeCloseTo(300, 9);
    // A front wheel that spins in the turn is still a slip to answer.
    expect(asks(2.2, 0.2, 23, COUPLING_FULL_SLIP)).toBeCloseTo(1000, 9);
  });

  it('builds only what makes sense', () => {
    expect(() => sti({ centre: { device: { kind: 'coupling', maxNm: NewtonMetres(800), lagS: Seconds(0.1), control: 'slip' } } })).toThrow(/frontShare 1/);
    expect(() => sti({ centre: { frontShare: 1 } })).toThrow(/front share/);
    expect(() => sti({ centre: { device: { kind: 'torsen', tbr: 0.5 } } })).toThrow(/below 1/);
    expect(() => sti({ centre: { device: { kind: 'plate' } } })).toThrow(/locking values/);
    // The STI has no low range.
    expect(() => setRange(awdVehicle(sti()).solver, 'low')).toThrow(/low range/);
    expect(() => overallRatio(sti(), '1', 'low')).toThrow(/low range/);
    // Centre gears with two different final drives would bind.
    const records = { car: CARS['subaru-wrx-sti-va'], awd: awdCarById('subaru-wrx-sti-va')!, gearbox: gearboxById('subaru-ty856')!, map: sti().map };
    const odd = { ...records, awd: { ...records.awd, rear: { ...records.awd.rear, finalDrive: { ...records.awd.rear.finalDrive, ratio: 4.1 } } } };
    expect(() => awdDriveOf(odd)).toThrow(/differ/);
    expect(() => awdDriveOf(odd, { centre: { device: { kind: 'coupling', maxNm: NewtonMetres(800), lagS: Seconds(0.1), control: 'slip' }, frontShare: 1, lock: false } })).not.toThrow();
  });
});
