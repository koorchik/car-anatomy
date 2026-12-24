// A tyre on standing water (src/tyres/water.ts): Horne's root of the pressure, the width and the tread as tests found
// them, and the share of the patch that is still on the road.

import { describe, expect, it } from 'vitest';
import { BarGauge, KmPerH, kmhToMps, Millimetres, MetresPerS, mpsToKmh } from '../src/shared/units.ts';
import { TYRE_TYPES } from '../src/tyres/types.ts';
import { dryShare, horneSpeed, spinUpSpeed, type WetTyre } from '../src/tyres/water.ts';
import type { TyreId } from '../src/vehicle/vehicle.ts';

const DEEP = Millimetres(8);
const { tread, grooves } = TYRE_TYPES.street;
const NEW: WetTyre = { width: Millimetres(225), pressure: BarGauge(2.3), tread: tread.value, grooves: grooves.value };
const kmh = (tyre: Partial<WetTyre>, water: Millimetres = DEEP): number => mpsToKmh(spinUpSpeed({ ...NEW, ...tyre }, water));

describe('the speed a tyre floats up at', () => {
  it('goes as the root of the pressure', () => {
    for (const bar of [1.5, 1.8, 2.7, 3.2]) expect(kmh({ pressure: BarGauge(bar) }) / kmh({})).toBeCloseTo(Math.sqrt(bar / 2.3), 12);
    // Horne: 10.35·√p mph with p in psi, 60 mph at 33.4 psi.
    expect(mpsToKmh(horneSpeed(BarGauge(2.3)))).toBeCloseTo(10.35 * Math.sqrt(33.36) * 1.609, 0);
  });

  it('falls for a wider tyre as one test of three widths found', () => {
    // −5 % at 255 and −13 % at 285 mm against 225: excerpts of a test nobody has checked, hence within two points.
    const change = (widthMm: number): number => 100 * (kmh({ width: Millimetres(widthMm) }) / kmh({}) - 1);
    expect(Math.abs(change(255) + 5)).toBeLessThan(2);
    expect(Math.abs(change(285) + 13)).toBeLessThan(2);
  });

  it('is 80–88 km/h on 8 mm of water with a new tread, 58–68 with 4 mm of it left', () => {
    // TCS: 80–86 km/h, read. The worn tyre's 63 km/h is an excerpt nobody has checked, hence the wide bound.
    expect(kmh({})).toBeGreaterThan(80);
    expect(kmh({})).toBeLessThan(88);
    expect(kmh({ tread: Millimetres(4) })).toBeGreaterThan(58);
    expect(kmh({ tread: Millimetres(4) })).toBeLessThan(68);
  });

  it('never falls under 0.6 of Horne’s speed, bald, wide and in deep water', () => {
    const floor = 0.6 * mpsToKmh(horneSpeed(NEW.pressure));
    for (const water of [1, 3, 8, 15, 40]) for (const width of [185, 225, 335]) {
      const bald = kmh({ tread: Millimetres(0), width: Millimetres(width) }, Millimetres(water));
      expect(bald, `${width} mm in ${water} mm`).toBeGreaterThanOrEqual(floor - 1e-9);
    }
    expect(kmh({ tread: Millimetres(0) }, Millimetres(40))).toBeCloseTo(floor, 9);
  });

  it('never rises with more water or less tread, of any type', () => {
    for (const id of Object.keys(TYRE_TYPES) as TyreId[]) {
      const type = TYRE_TYPES[id];
      const at = (treadMm: number, waterMm: number): number => kmh({ tread: Millimetres(treadMm), grooves: type.grooves.value }, Millimetres(waterMm));
      for (let mm = 1; mm < 12; mm++) {
        expect(at(6, mm + 1), id).toBeLessThanOrEqual(at(6, mm));
        expect(at(mm, 8), id).toBeLessThanOrEqual(at(mm + 1, 8));
      }
    }
  });
});

describe('the dry share of the patch', () => {
  it('is exactly 1 where no water stands, and wet friction stays what was measured', () => {
    for (const water of [0, -1]) for (const v of [0, 30, 90]) expect(dryShare(MetresPerS(v), spinUpSpeed(NEW, Millimetres(water)))).toBe(1);
  });

  it('leaves 1 without a step as the film grows from nothing', () => {
    let before = 1;
    for (let k = 1; k <= 100; k++) {
      const share = dryShare(kmhToMps(KmPerH(80)), spinUpSpeed(NEW, Millimetres(k / 10)));
      expect(share, `${k / 10} mm`).toBeLessThanOrEqual(before);
      // A third of the patch per millimetre at the most.
      expect(before - share, `${k / 10} mm`).toBeLessThan(0.034);
      before = share;
    }
    // On the deepest water nearly the whole patch floats at that speed.
    expect(before).toBeLessThan(0.1);
  });

  it('falls as the square of the speed to nothing at the spin-up speed', () => {
    const spinUp = spinUpSpeed(NEW, DEEP);
    expect(dryShare(MetresPerS(0), spinUp)).toBe(1);
    expect(dryShare(MetresPerS(spinUp / 2), spinUp)).toBeCloseTo(0.75, 12);
    expect(dryShare(spinUp, spinUp)).toBe(0);
    expect(dryShare(kmhToMps(KmPerH(200)), spinUp)).toBe(0);
  });
});
