import { describe, expect, it } from 'vitest';
import { BIKES } from '../src/data/bikes.ts';
import { DRIVE_CARS } from '../src/data/drive-cars.ts';
import { OWN_DRIVELINES } from '../src/data/drivelines.ts';
import { ALL_GEARBOXES } from '../src/data/gearboxes.ts';
import type { GearboxRecord } from '../src/drivetrain/catalogue.ts';
import { defineBike, defineDriveCar, defineDriveline, defineGearbox } from '../src/drivetrain/define-record.ts';
import type { DriveCar } from '../src/drivetrain/drive-car.ts';
import type { Plain } from '../src/shared/units.ts';

const e30 = DRIVE_CARS['bmw-m3-e30']! as Plain<DriveCar>;
const box = ALL_GEARBOXES[0]! as Plain<GearboxRecord>;

describe('the doors of the drivetrain\'s records', () => {
  it('give the written record itself, so a page pays nothing for its type', () => {
    for (const r of Object.values(DRIVE_CARS)) expect(defineDriveCar(r as Plain<typeof r>)).toBe(r);
    for (const r of ALL_GEARBOXES) expect(defineGearbox(r as Plain<typeof r>)).toBe(r);
    for (const r of OWN_DRIVELINES) expect(defineDriveline(r as Plain<typeof r>)).toBe(r);
    for (const r of BIKES) expect(defineBike(r as Plain<typeof r>)).toBe(r);
  });

  it('refuse a wrong number with the record and the field', () => {
    const dynamics = e30.dynamics!;
    const clamp = (clampN: number) => ({ ...e30, dynamics: { ...dynamics, clutch: { ...dynamics.clutch!, clampN } } });
    expect(() => defineDriveCar(clamp(Number.NaN))).toThrow(/^bmw-m3-e30: dynamics\.clutch\.clampN is NaN, not a finite number/);
    expect(() => defineDriveCar(clamp(-5200))).toThrow(/^bmw-m3-e30: dynamics\.clutch\.clampN is -5200, less than nothing/);
    expect(() => defineGearbox({ ...box, unverified: ['speeds[9].module'] })).toThrow(`${box.id}: unverified 'speeds[9].module' names no field`);
  });

  it('let a point of the shafts lie to the right of the car and behind its front axle', () => {
    expect(JSON.stringify(e30.driveline)).toMatch(/-\d/);
    expect(() => defineDriveCar(e30)).not.toThrow();
  });
});
