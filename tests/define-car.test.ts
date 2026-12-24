import { describe, expect, it } from 'vitest';
import { CAR_LIST, CARS } from '../src/data/cars.ts';
import { electricCarById } from '../src/data/electric-cars.ts';
import type { CarRecord, ElectricCar } from '../src/vehicle/car.ts';
import { defineCar, defineElectricCar } from '../src/vehicle/define-car.ts';
import type { Plain } from '../src/shared/units.ts';

const e30 = CARS['bmw-m3-e30']! as Plain<CarRecord>;
const body = (change: Partial<Plain<CarRecord>['body']>): Plain<CarRecord> => ({ ...e30, body: { ...e30.body, ...change } });

describe('defineCar', () => {
  it('gives the written record itself, so a page pays nothing for its type', () => {
    for (const car of CAR_LIST) expect(defineCar(car as Plain<CarRecord>)).toBe(car);
  });

  it.each([
    ['a mass that is no number', { ...e30, massKg: Number.NaN }, /^bmw-m3-e30: massKg is NaN/],
    ['a mass of nothing', { ...e30, massKg: 0 }, /^bmw-m3-e30: massKg is 0/],
    ['a wheelbase in millimetres', body({ wheelbaseM: 2562 }), /^bmw-m3-e30: body\.wheelbaseM is 2562 m/],
    ['a slipped digit in a track', body({ trackRearM: 0.1424 }), /^bmw-m3-e30: body\.trackRearM is 0\.1424 m/],
    ['a front track too wide', body({ trackFrontM: 2.4 }), /^bmw-m3-e30: body\.trackFrontM/],
    ['a front share in per cent', body({ frontShare: 53 }), /^bmw-m3-e30: body\.frontShare is 53/],
    ['a tyre nobody can read', { ...e30, tyre: { ...e30.tyre, size: '205-55-15' } }, /^bmw-m3-e30: tyre\.size is '205-55-15'/],
    ['a point that is no number', { ...e30, packaging: { ...e30.packaging!, crankFront: [0.1, Number.NaN, 0.4] as const } }, /^bmw-m3-e30: packaging\.crankFront\.1 is NaN/],
    ['a top speed below zero', { ...e30, published: { ...e30.published, vmaxKmh: -235 } }, /^bmw-m3-e30: published\.vmaxKmh is -235/],
    ['a coast-down without the air', { ...e30, roadLoad: { a: 100, b: 2, c: 0, source: 'a test' } }, /^bmw-m3-e30: roadLoad\.c is 0/],
    ['an unverified field the record has not', { ...e30, unverified: ['body.trackFront'] }, /^bmw-m3-e30: unverified 'body\.trackFront' names no field/],
  ] as const)('refuses %s with the car and the field', (_, written, error) => {
    expect(() => defineCar(written)).toThrow(error);
  });

  it('lets a point lie on the axes and behind the front axle', () => {
    expect(() => defineCar({ ...e30, packaging: { ...e30.packaging!, crankFront: [-0.3, 0, 0.4] } })).not.toThrow();
  });

  it('lets the middle term of a coast-down bend either way', () => {
    for (const b of [-1.5, 0]) expect(() => defineCar({ ...e30, roadLoad: { a: 100, b, c: 0.4, source: 'a test' } })).not.toThrow();
  });

  it('checks a car with motors the same way', () => {
    const tesla = electricCarById('tesla-model-3-lr-awd')! as Plain<ElectricCar>;
    expect(defineElectricCar(tesla)).toBe(tesla);
    expect(() => defineElectricCar({ ...tesla, massKg: Infinity })).toThrow(/^tesla-model-3-lr-awd: massKg is Infinity/);
  });
});
