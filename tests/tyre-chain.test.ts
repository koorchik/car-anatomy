// The chain of effects of a change of tyres (src/tyres/chain.ts) and the car on a set of tyres it is run on (shod.ts,
// widths.ts): what each control moves, the front tyre of the 718 Cayman GT4 two sizes wider, and the sizes a wheel may take.

import { describe, expect, it } from 'vitest';
import { carBodyById } from '../src/data/car-bodies.ts';
import { BarGauge, Celsius, Inches, kmhToMps, KmPerH, Metres, Millimetres, mpsToKmh } from '../src/shared/units.ts';
import { gripChassisFor, onSurface, steadyLimits } from '../src/suspension/lap.ts';
import { chainOf, moved, type Chain, type ChainRun, type OnlyWhere } from '../src/tyres/chain.ts';
import { surfaceShare } from '../src/tyres/grip.ts';
import { bendSpeed, floatsAt, floatSpeed, newTread, nominalPressure, patchOf, shoe, turnLimit, type PerAxle, type ShodCar, type TyreRoad, type TyreSet } from '../src/tyres/shod.ts';
import { DIAMETER_TOLERANCE, diameterChange, profileSteps, sizeAt, widthRange, WIDTH_CHANGE } from '../src/tyres/widths.ts';
import type { TyreDims } from '../src/vehicle/tyre-rating.ts';
import { parseTyreSize } from '../src/vehicle/tyre-size.ts';
import { TYRES } from '../src/vehicle/vehicle.ts';

const BEND = Metres(60);
const GT4 = 'porsche-718-cayman-gt4';
const factoryOf = (id: string): PerAxle<TyreDims> => {
  const { tyre } = carBodyById(id)!;
  return [parseTyreSize(tyre.size), parseTyreSize(tyre.sizeRear ?? tyre.size)];
};
const FACTORY = factoryOf(GT4);
const wider = (front: number, rear = front): PerAxle<TyreDims> => [sizeAt(FACTORY[0], Millimetres(front)), sizeAt(FACTORY[1], Millimetres(rear))];
const chassis = gripChassisFor(carBodyById(GT4)!, TYRES.touring);
const winter = gripChassisFor(carBodyById(GT4)!, TYRES.winter);

const shod = (set: Partial<TyreSet> = {}): ShodCar => {
  const type = set.type ?? 'touring';
  return { chassis: type === 'winter' ? winter : chassis, factory: FACTORY, set: { type, sizes: FACTORY, pressure: nominalPressure(type), tread: newTread(type), ...set } };
};
const DRY: TyreRoad = { surface: 'dry', temperature: Celsius(20), water: Millimetres(0) };
const FILM: TyreRoad = { ...DRY, surface: 'wet' };
const POOL: TyreRoad = { ...FILM, water: Millimetres(8) };
const run = (road: TyreRoad, set: Partial<TyreSet> = {}): ChainRun => ({ car: shod(set), road, bend: BEND, speed: kmhToMps(KmPerH(55)) });

/** The cells that moved: the patch, the friction, the car. */
const cells = (chain: Chain): number => [chain.patch, chain.friction, chain.car].filter(moved).length;

describe('the chain of a change', () => {
  // The bounds are the plan's own, off the research's rule for a change of width (§3) [estimate].
  it('245 to 265 mm at the front of the GT4: a shorter patch, a little more friction, afloat a little sooner', () => {
    const chain = chainOf(run(DRY), run(DRY, { sizes: wider(20, 0) }));
    expect(chain.changed).toMatchObject([{ of: 'width', axle: 0, before: { widthMm: 245 }, after: { widthMm: 265 } }]);
    expect(chain.patch).toMatchObject({ of: 'length', axle: 0 });
    expect(chain.patch.change).toBeGreaterThan(-0.08);
    expect(chain.patch.change).toBeLessThan(-0.07);
    expect(chain.friction.axle).toBe(0);
    expect(chain.friction.change).toBeGreaterThan(0.005);
    expect(chain.friction.change).toBeLessThan(0.03);
    expect(chain.car).toMatchObject({ of: 'floats', axle: 0, puddle: true });
    expect(chain.car.change).toBeGreaterThan(-0.05);
    expect(chain.car.change).toBeLessThan(-0.03);
  });

  const controls: Record<string, { from?: Partial<TyreSet>; set?: Partial<TyreSet>; road?: Partial<TyreRoad> }> = {
    type: { set: { type: 'winter' } },
    'width, front': { set: { sizes: wider(20, 0) } },
    'width, rear': { set: { sizes: wider(0, -20) } },
    // 315/30 to 315/25 on the driven axle.
    profile: { from: { sizes: wider(0, 20) }, set: { sizes: [FACTORY[0], sizeAt(FACTORY[1], Millimetres(20), -1)] } },
    pressure: { set: { pressure: BarGauge(2) } },
    tread: { set: { tread: Millimetres(4) } },
    temperature: { road: { temperature: Celsius(5) } },
    water: { road: { water: Millimetres(6) } },
    surface: { road: { surface: 'snow', water: Millimetres(0) } },
  };
  const roads = { dry: DRY, 'a wet film': FILM, 'standing water': POOL, snow: { ...DRY, surface: 'snow' as const, temperature: Celsius(-5) } };

  // Where a control does less, and why: on a wet road the grooves have nothing to do without a puddle, and no law of the tread or of the
  // temperature is for snow. Everywhere else it must move two cells.
  const only: Record<string, Partial<Record<keyof typeof roads, OnlyWhere>>> = {
    tread: { 'a wet film': 'inWater', snow: 'noLaw' },
    temperature: { snow: 'noLaw' },
  };

  it.each(Object.keys(controls))('%s moves at least two cells or says where it works', (control) => {
    const { from, set, road } = controls[control]!;
    for (const [name, on] of Object.entries(roads) as [keyof typeof roads, TyreRoad][]) {
      // Water stands on a wet road alone, and snow for snow is no change.
      if ((control === 'water' && on.surface !== 'wet') || (control === 'surface' && on.surface === 'snow')) continue;
      const chain = chainOf(run(on, from), run({ ...on, ...road }, set));
      const why = only[control]?.[name] ?? null;
      expect(chain.only, `${control} on ${name}`).toBe(why);
      if (why === null) expect(cells(chain), `${control} on ${name}`).toBeGreaterThanOrEqual(2);
      else expect(cells(chain), `${control} on ${name}`).toBeLessThan(2);
      if (moved(chain.car)) expect(chain.outcomes[0]).toBe(chain.car);
      expect(chain.outcomes.length).toBeLessThanOrEqual(2);
    }
  });

  it('does not blame the road where the tyres are afloat anyway, or the grooves do nothing', () => {
    const fast = (set: Partial<TyreSet> = {}, road: TyreRoad = POOL): ChainRun => ({ ...run(road, set), speed: kmhToMps(KmPerH(90)) });
    expect(chainOf(fast(), fast({ tread: Millimetres(4) }))).toMatchObject({ only: 'afloat', friction: { before: 0, after: 0 }, car: { of: 'floats', puddle: false } });
    expect(chainOf(fast(), fast({}, { ...POOL, temperature: Celsius(5) }))).toMatchObject({ only: 'afloat', car: { of: 'bend' } });
    // A slick has no grooves, and a worn tyre still takes a millimetre away.
    expect(chainOf(run(POOL, { type: 'slick' }), run(POOL, { type: 'slick', tread: Millimetres(1.6) })).only).toBe('little');
    const shallow = { ...FILM, water: Millimetres(1) };
    expect(chainOf(run(shallow), run(shallow, { tread: Millimetres(1.6) })).only).toBe('little');
  });

  it('feels the revs on the driven axle alone', () => {
    const revs = (before: PerAxle<TyreDims>, after: PerAxle<TyreDims>): boolean =>
      chainOf(run(DRY, { sizes: before }), run(DRY, { sizes: after })).outcomes.some(({ of }) => of === 'sameRevs');
    expect(chassis.driven).toEqual([false, true]);
    expect(revs(wider(0, 20), [FACTORY[0], sizeAt(FACTORY[1], Millimetres(20), -1)])).toBe(true);
    expect(revs(wider(20, 0), [sizeAt(FACTORY[0], Millimetres(20), 1), FACTORY[1]])).toBe(false);
  });

  it('asks no puddle of a road that is frozen', () => {
    for (const surface of ['snow', 'ice'] as const) {
      const frozen = { ...DRY, surface, temperature: Celsius(-5) };
      const { outcomes } = chainOf(run(frozen), run(frozen, { sizes: wider(20), pressure: BarGauge(2) }));
      expect(outcomes.map(({ of }) => of), surface).not.toContain('floats');
      expect(outcomes.length, surface).toBeGreaterThan(0);
    }
  });

  it('works in water where the control does, and says so elsewhere', () => {
    expect(chainOf(run(FILM), run(FILM, { tread: Millimetres(4) }))).toMatchObject({ only: 'inWater', car: { of: 'floats', puddle: true } });
    expect(chainOf(run(POOL), run(POOL, { tread: Millimetres(4) }))).toMatchObject({ only: null, patch: { of: 'dry' }, car: { of: 'floats', puddle: false } });
    // Friction on snow does not follow the temperature: nothing measured was found.
    expect(chainOf(run(roads.snow), run({ ...roads.snow, temperature: Celsius(-15) }))).toMatchObject({ only: 'noLaw', outcomes: [] });
  });

  it('turns round with the change, and is still where nothing was changed', () => {
    const there = chainOf(run(POOL), run(POOL, { pressure: BarGauge(2.8) }));
    const back = chainOf(run(POOL, { pressure: BarGauge(2.8) }), run(POOL));
    for (const cell of ['patch', 'friction', 'car'] as const) expect((1 + there[cell].change) * (1 + back[cell].change), cell).toBeCloseTo(1, 9);
    const still = chainOf(run(POOL), run(POOL));
    expect(still).toMatchObject({ changed: [], outcomes: [], only: null });
    expect(cells(still)).toBe(0);
  });
});

describe('a car on a set of tyres', () => {
  it('as it was made is the very car of the lap, to the last bit', () => {
    expect(shoe(shod()).tyres).toEqual(chassis.tyres);
    expect(turnLimit(shod(), DRY, kmhToMps(KmPerH(80)))).toBe(steadyLimits(chassis).skidpad);
    const share = surfaceShare('touring', 'wet', Celsius(20));
    for (const v of [20, 80, 160]) expect(turnLimit(shod(), FILM, kmhToMps(KmPerH(v)))).toBe(steadyLimits(onSurface(chassis, share)).skidpad);
  });

  it('meets its limit at the highest speed of the bend, on a film and in standing water', () => {
    for (const water of [0, 2, 4, 6, 7, 8, 10]) for (const tread of [8, 5, 1.6]) {
      const road = { ...FILM, water: Millimetres(water) };
      const car = shod({ tread: Millimetres(tread) });
      const v = bendSpeed(car, road, BEND);
      expect(Math.sqrt(turnLimit(car, road, v) * BEND) - v, `${water} mm, ${tread} mm of tread`).toBeCloseTo(0, 1);
      expect(v).toBeLessThan(floatSpeed(car, road));
    }
  });

  it('holds nothing once an axle floats, the wider one first', () => {
    const [front, rear] = floatsAt(shod(), POOL.water);
    expect(rear).toBeLessThan(front);
    expect(turnLimit(shod(), POOL, rear)).toBe(0);
    expect(turnLimit(shod(), POOL, kmhToMps(KmPerH(mpsToKmh(rear) - 1)))).toBeGreaterThan(0);
  });

  it('keeps the area of its patch whatever the width, and changes it with the pressure', () => {
    const area = (set: Partial<TyreSet>): number => {
      const { length, width } = patchOf(shod(set), DRY, 0, kmhToMps(KmPerH(50)));
      return length * width;
    };
    for (const change of [-40, 20, 40]) expect(area({ sizes: wider(change) }) / area({})).toBeCloseTo(1, 9);
    expect(area({ pressure: BarGauge(1.8) }) / area({})).toBeCloseTo(2.3 / 1.8, 9);
  });

  it('loses more in deep water, the wider its tyres are, while on dry the wider ones hold a little more', () => {
    const at = (road: TyreRoad) => [-20, 0, 20, 40].map((change) => bendSpeed(shod({ sizes: wider(change) }), road, BEND) as number);
    const rising = (v: number[]): boolean => v.every((x, i) => i === 0 || x > v[i - 1]!);
    expect(rising(at(DRY))).toBe(true);
    expect(rising(at(POOL).reverse())).toBe(true);
  });
});

describe('the sizes a wheel may take', () => {
  const cars = ['porsche-718-cayman-gt4', 'luaz-969m', 'chevrolet-corvette-z06-c8'].flatMap((id) => [...factoryOf(id)]);

  it('keep the diameter within 3 %, and the factory one is itself', () => {
    expect(cars.length).toBe(6);
    for (const factory of cars) {
      expect(sizeAt(factory, Millimetres(0))).toBe(factory);
      const { min, max } = widthRange(factory);
      for (let change: number = min; change <= max; change += WIDTH_CHANGE.step) for (const step of profileSteps(factory, Millimetres(change))) {
        const size = sizeAt(factory, Millimetres(change), step);
        expect(size.widthMm - factory.widthMm).toBeCloseTo(change, 9);
        expect(Math.abs(diameterChange(size, factory)), `${size.widthMm}/${size.aspect}`).toBeLessThanOrEqual(DIAMETER_TOLERANCE);
        // The profile first offered is the nearest one.
        expect(Math.abs(diameterChange(sizeAt(factory, Millimetres(change)), factory))).toBeLessThanOrEqual(Math.abs(diameterChange(size, factory)));
      }
    }
  });

  it('end where the rim, the makers or the diameter end them, and say which', () => {
    expect(widthRange(FACTORY[0])).toEqual({ min: -40, max: 40, why: { min: 'rim', max: 'rim' } });
    expect(sizeAt(FACTORY[0], Millimetres(20))).toMatchObject({ widthMm: 265, aspect: 30, rimIn: 20 });
    expect(widthRange({ widthMm: Millimetres(345), aspect: 25, rimIn: Inches(21) })).toMatchObject({ max: 20, why: { max: 'widest' } });
    expect(widthRange({ widthMm: Millimetres(145), aspect: 70, rimIn: Inches(13) })).toMatchObject({ min: -20, why: { min: 'narrowest' } });
    // The tall cross-ply tyre of the LuAZ: a narrower one of its diameter is not made.
    expect(widthRange(factoryOf('luaz-969m')[0])).toMatchObject({ min: 0, why: { min: 'diameter' } });
  });
});
