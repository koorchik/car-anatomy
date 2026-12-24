// The lap's real gearbox (stage K7, src/drivetrain/powertrain.ts): at every speed its maxDrive is the steady force of
// the whole core in the same gear within 1 % (gearbox plan, the link with the lap). The core is held with its wheels
// turning at the road speed and the engine at full load until the halfshafts settle; their mean torque over the wheel
// radius is the force the drivetrain gives that gear, before the tyre. With the wheels held no tyre damps the
// driveline's shuffle, and on the M3 E46 it swings by hundreds of rpm without dying out, so the mean is taken over
// 2 s: over 0.5 s the E46 read 1.5 % off, over 2 s every car is within 0.3 %.

import { describe, expect, it } from 'vitest';
import { buildCarDrive, lapCarDrive } from '../src/data/car-drive.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { carVehicle, CRANK, type CarDrive } from '../src/drivetrain/car-model.ts';
import { memberIndex } from '../src/drivetrain/core.ts';
import { fullLoadTorque } from '../src/drivetrain/engine-stub.ts';
import { drivetrainPowertrain, type DrivetrainPowertrain } from '../src/drivetrain/powertrain.ts';
import { driveStep, setRolling } from '../src/drivetrain/runs.ts';
import { CrankRadPerS, CrankRpm, Metres, MetresPerS, Newtons, RPM_PER_RAD_S } from '../src/shared/units.ts';
import type { DriveSample } from '../src/vehicle/powertrain.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const CARS = Object.keys(DRIVE_CARS);

const powertrainOf = (cd: CarDrive): DrivetrainPowertrain =>
  drivetrainPowertrain(cd, { torqueAt: (rpm) => fullLoadTorque(cd.map, CrankRadPerS(rpm / RPM_PER_RAD_S)), idleRpm: cd.map.idleRpm });

/** Mean force of the core at the driven tyres in gear k with the wheels held at road speed v, N. */
function coreSteadyForce(cd: CarDrive, k: number, v: number): number {
  const veh = carVehicle(cd);
  const s = veh.solver;
  setRolling(cd, veh, MetresPerS(v), cd.gears[k]!);
  const crank = memberIndex(s.core, CRANK);
  const hubs: number[] = [];
  s.core.springs.anchor.forEach((slot, j) => {
    if (cd.driven.includes(slot)) hubs.push(j);
  });
  const dt = driveStep(cd);
  const omega = cd.radius.map((r) => v / r);
  const settle = 1.5;
  const measure = 2;
  let sum = 0;
  let n = 0;
  for (let t = 0; t < settle + measure; t += dt) {
    for (let i = 0; i < Math.min(omega.length, s.anchorSpeed.length); i++) {
      s.anchorSpeed[i] = omega[i]!;
      s.anchorAngle[i] = omega[i]! * t;
    }
    s.memberTorque[crank] = fullLoadTorque(cd.map, CrankRadPerS(s.memberSpeed(crank)));
    s.step(dt);
    if (t >= settle) {
      sum += hubs.reduce((a, j) => a + s.springApplied[j]!, 0);
      n++;
    }
  }
  return sum / n / cd.radius[cd.driven[0]]!;
}

describe('the lap\'s real gearbox', () => {
  it.each(CARS)('%s: maxDrive is the core\'s steady force in the same gear within 1 %', (id) => {
    const cd = buildCarDrive(id as BodyCarId);
    const pt = powertrainOf(cd);
    const out: DriveSample = { forceN: Newtons(0), rpm: CrankRpm(0), gear: 0 };
    // From just above the launch speed in first to near the top speed.
    const v0 = (pt.launchRpm * 1.05) / pt.gearRpm(0, MetresPerS(1));
    for (const v of [v0, 20, 35, 50, 65].filter((x) => x >= v0)) {
      pt.maxDrive(MetresPerS(v), out);
      const steady = coreSteadyForce(cd, out.gear - 1, v);
      expect(Math.abs(out.forceN / steady - 1), `${id} at ${(v * 3.6).toFixed(0)} km/h in ${out.gear}`).toBeLessThan(0.01);
    }
  });

  it('picks the gear that pulls hardest and holds the engine at the launch speed below it', () => {
    const cd = buildCarDrive('civic-type-r-fk8');
    const pt = powertrainOf(cd);
    const out: DriveSample = { forceN: Newtons(0), rpm: CrankRpm(0), gear: 0 };
    for (const v of [5, 15, 30, 45, 60]) {
      pt.maxDrive(MetresPerS(v), out);
      const forces = pt.gears.map((_, k) => pt.gearForceN(k, MetresPerS(v)) ?? -1);
      // In first below the launch speed the clutch slips: the force is the launch speed's, more than gearForceN gives.
      if (out.gear > 1) expect(out.forceN).toBeCloseTo(Math.max(...forces), 6);
      expect(out.rpm).toBeLessThanOrEqual(pt.redlineRpm);
    }
    pt.maxDrive(MetresPerS(1), out);
    expect(out.gear).toBe(1);
    expect(out.rpm).toBe(pt.launchRpm);
    pt.maxDrive(MetresPerS(150), out);
    expect(out.forceN).toBe(0);
    expect(out.gear).toBe(pt.gears.length);
  });

  it('scales the force with another tyre radius, as a build on other tyres has it', () => {
    const cd = buildCarDrive('civic-type-r-fk8');
    const own = powertrainOf(cd);
    const bigger = drivetrainPowertrain(cd, { torqueAt: (rpm) => fullLoadTorque(cd.map, CrankRadPerS(rpm / RPM_PER_RAD_S)), idleRpm: cd.map.idleRpm, tyreRadiusM: Metres(own.tyreRadiusM * 1.1) });
    // The same engine speed at 10 % more road speed, and 10 % less force.
    expect(bigger.gearRpm(2, MetresPerS(33))).toBeCloseTo(own.gearRpm(2, MetresPerS(30)), 9);
    expect(bigger.gearForceN(2, MetresPerS(33))! * 1.1).toBeCloseTo(own.gearForceN(2, MetresPerS(30))!, 6);
  });

  it('is offered to the lap only for a car the gearbox section drives', () => {
    expect(lapCarDrive('civic-type-r-fk8')).not.toBeNull();
    expect(lapCarDrive('chevrolet-camaro-ss-gen6')).toBeNull();
    expect(lapCarDrive('no-such-car')).toBeNull();
  });
});
