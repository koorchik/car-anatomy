import { describe, expect, it } from 'vitest';
import { finiteNumber, oneOf } from '../src/shared/parse.ts';
import {
  BarAbsolute, BarGauge, barToPa, Celsius, celsiusToKelvin, CrankRpm, Degrees, degToRad, KmPerH, kmhToMps, Kelvin, kelvinToCelsius, Kilograms, Litres, LitresPerMin, Metres, MetresPerS, Millimetres, mmToM,
  mmToScene, mpsToKmh, Pascals, paToBar, perMinToPerS, perSToPerMin, Radians, radToDeg, radSToRpm, RadPerS, Rpm, rpmToRadS, SceneUnits, sceneToM, sceneToMm,
  type Along, type Bar, type Plain,
} from '../src/shared/units.ts';

/**
 * What the compiler has to refuse: `npx tsc --noEmit` fails on a @ts-expect-error with no error under it, so a unit
 * that stops being checked breaks the build. Never called.
 */
export function refused(m: Metres, mm: Millimetres, rpm: Rpm, engine: CrankRpm, w: RadPerS, gauge: BarGauge, absolute: BarAbsolute): void {
  const takesMetres = (_: Metres): void => {};
  const takesCrank = (_: CrankRpm): void => {};
  const takesBar = (_: Bar): void => {};
  const takesGauge = (_: BarGauge): void => {};
  const takesNumber = (_: number): void => {};
  // Goes: the unit itself, a kind where its unit is asked for, a quantity where a number is.
  takesMetres(m);
  takesBar(gauge);
  takesBar(absolute);
  takesNumber(mm);
  takesMetres(Metres(m * 2 + mm / 1000));
  // @ts-expect-error a bare number has no unit
  takesMetres(3);
  // @ts-expect-error arithmetic gives a bare number
  takesMetres(m + m);
  // @ts-expect-error another unit
  takesMetres(mm);
  // @ts-expect-error naming a quantity's unit again does not convert it
  takesMetres(Metres(mm));
  // An assertion names the unit of a bare number too, and leaves nothing at run time; it does not convert either.
  takesMetres((m + m) as Metres);
  // @ts-expect-error millimetres as metres
  takesMetres(mm as Metres);
  // @ts-expect-error absolute pressure as gauge
  takesGauge(absolute as BarGauge);
  // @ts-expect-error rad/s for rpm
  takesCrank(w);
  // @ts-expect-error some speed for the crank's
  takesCrank(rpm);
  takesCrank(CrankRpm(rpm));
  // @ts-expect-error the crank's speed is no radians per second
  radSToRpm(engine);
  // @ts-expect-error absolute pressure for gauge
  takesGauge(absolute);
  const takesKelvin = (_: Kelvin): void => {};
  // @ts-expect-error a gas's temperature counts from absolute zero
  takesKelvin(Celsius(20));

  const felt: { x: Metres } & Along<'body'> = { x: m };
  const inCar = (_: { x: Metres } & Along<'car'>): void => {};
  inCar({ x: m });
  // @ts-expect-error components along the body's axes for the car's
  inCar(felt);

  interface Car { massKg: Kilograms; tyre: { radiusM: Metres }; name: string }
  const written: Plain<Car> = { massKg: 1410, tyre: { radiusM: 0.31 }, name: 'x' };
  // @ts-expect-error the written record is not the typed one until a parser makes it so
  const typed: Car = written;
  void typed;
}

describe('units', () => {
  it('are plain numbers at run time', () => {
    expect(Metres(1.5)).toBe(1.5);
    expect(typeof CrankRpm(Rpm(3000))).toBe('number');
    expect(JSON.stringify({ oil: Litres(5) })).toBe('{"oil":5}');
    // One maker serves them all, so a unit adds nothing to the bundle but its name.
    expect(Metres as unknown).toBe(BarGauge);
  });

  it('convert by the figures of the units themselves', () => {
    expect(degToRad(Degrees(180))).toBe(Math.PI);
    expect(radToDeg(Radians(Math.PI / 2))).toBe(90);
    expect(rpmToRadS(Rpm(60))).toBeCloseTo(2 * Math.PI, 12);
    expect(radSToRpm(RadPerS(2 * Math.PI))).toBeCloseTo(60, 12);
    expect(kmhToMps(KmPerH(36))).toBe(10);
    expect(mpsToKmh(MetresPerS(10))).toBe(36);
    expect(mmToM(Millimetres(250))).toBe(0.25);
    expect(mmToScene(Millimetres(100))).toBe(1);
    expect(sceneToM(SceneUnits(10))).toBe(1);
    expect(sceneToMm(SceneUnits(1))).toBe(100);
    expect(paToBar(Pascals(100_000))).toBe(1);
    expect(barToPa(BarAbsolute(1.5))).toBe(150_000);
    expect(celsiusToKelvin(Celsius(25))).toBeCloseTo(298.15, 12);
    expect(kelvinToCelsius(Kelvin(273.15))).toBe(0);
    expect(perSToPerMin(perMinToPerS(LitresPerMin(30)))).toBe(30);
  });
});

describe('parsers', () => {
  it('take a member of the list and nothing else', () => {
    const sumps = ['wet', 'dry'] as const;
    expect(oneOf(sumps, 'dry')).toBe('dry');
    for (const text of ['', 'DRY', 'toString', null, undefined]) expect(oneOf(sumps, text)).toBeNull();
  });

  it('take a finite number and nothing else', () => {
    expect(finiteNumber('-1.5')).toBe(-1.5);
    for (const text of ['', ' ', 'x', 'Infinity', 'NaN', null, undefined]) expect(finiteNumber(text)).toBeNull();
  });
});
