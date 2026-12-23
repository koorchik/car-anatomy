// The brakes section's pages (src/ui/brakes/, src/data/brakes.ts): its addresses, the scenes of each page, the address
// that carries the visitor's changes, and that no control of the panel is dead: each moves a figure or the picture.

import { describe, expect, it } from 'vitest';
import { axleLoads, brakeForces, brakingState, criticalDecelG, idealFrontShare, lockPoints } from '../src/brakes/balance.ts';
import { tyreGrip } from '../src/brakes/grip.ts';
import { BRAKE_PAGE_CAR, BRAKE_PAGE_IDS, OPEN_BRAKE_PAGES } from '../src/data/brake-links.ts';
import { brakeCarOf } from '../src/data/brake-cars.ts';
import { BRAKE_PAGES, brakePage, scenesOfPage } from '../src/data/brakes.ts';
import { carBodyById } from '../src/data/car-bodies.ts';
import { formatRoute, parseRoute, QUERY_KEYS } from '../src/shell/routes.ts';
import { BRAKE_CATALOGUE } from '../src/ui/brakes/catalogue.ts';
import { chartLines } from '../src/ui/brakes/balance-chart.ts';
import { brakesHref, brakesOfRoute } from '../src/ui/brakes/pages.ts';
import { clampSetup, factorySetup, loadedCar, SETUP_RANGES, setupFromQuery, setupQuery, splitOf, type BrakeSetup } from '../src/ui/brakes/setup.ts';
import { SURFACE_IDS } from '../src/vehicle/surface.ts';
import { TYRE_IDS } from '../src/vehicle/vehicle.ts';

const page = brakePage('fixed')!;
const record = carBodyById(page.car)!;
const car = brakeCarOf(record);
const factory = factorySetup(car, page.balance!);
/** The pedal at the floor in the scene (FULL_PEDAL_G). */
const FLOOR = 1.8;

/** Everything the scene shows for a setup at a pedal, as numbers. */
function shown(setup: BrakeSetup, demandG: number): number[] {
  const c = loadedCar(car, setup);
  const split = splitOf(setup);
  const grip = tyreGrip(record, setup.tyre, setup.surface);
  const points = lockPoints(c, split, grip, FLOOR);
  const { front, rear } = brakeForces(c, split, demandG);
  const s = brakingState(c, split, grip, points, demandG);
  return [criticalDecelG(c, split.frontShare), points.first === 'front' ? 0 : 1, points.bestG, front, rear, s.z, s.frontLoadN, s.rearLoadN, s.frontPeakN, s.rearPeakN];
}

describe('the pages of the brakes', () => {
  it('opens the first page on #/brakes and each open one on its own address', () => {
    expect(brakesOfRoute(parseRoute('#/brakes'))).toBe('fixed');
    for (const id of OPEN_BRAKE_PAGES) {
      const route = parseRoute(brakesHref(id));
      expect(route).toEqual({ section: 'brakes', page: 'catalogue', path: [id], query: {} });
      expect(brakesOfRoute(route)).toBe(id);
      expect(BRAKE_CATALOGUE.locate(route)).toEqual({ item: id });
    }
    expect(brakesOfRoute(parseRoute('#/brakes/no-such-brake'))).toBeNull();
    expect(BRAKE_CATALOGUE.locate(parseRoute('#/drivetrains'))).toBeNull();
  });

  it('keeps every key of a scene in the address', () => {
    const hash = '#/brakes/fixed?s=balance&b=eyJ9&t=slick&g=wet';
    expect(formatRoute(parseRoute(hash))).toBe(hash);
    const scenes = QUERY_KEYS.find((k) => k.key === 's')!.values!.brakes!;
    for (const id of BRAKE_PAGE_IDS) for (const scene of scenesOfPage(id)) expect(scenes, scene).toContain(scene);
    expect(QUERY_KEYS.find((k) => k.key === 'g')!.values!.brakes).toEqual(SURFACE_IDS);
  });

  it('stands every page on a car of the site, and opens each on its own scene', () => {
    for (const p of BRAKE_PAGES) expect(carBodyById(BRAKE_PAGE_CAR[p.id]), p.car).toBeDefined();
    expect(Object.fromEntries(BRAKE_PAGE_IDS.map((id) => [id, scenesOfPage(id)[0]]))).toEqual({ fixed: 'balance', floating: 'press', drum: 'servo', blended: 'press' });
  });

  it('lists every type in the table, a link only to those open', async () => {
    const { cards } = await BRAKE_CATALOGUE.table();
    expect(cards.map((c) => c.id)).toEqual([...BRAKE_PAGE_IDS]);
    expect(cards.filter((c) => c.href !== null).map((c) => c.id)).toEqual([...OPEN_BRAKE_PAGES]);
    expect(cards[0]!.numbers!.map((n) => n.value)).toEqual(['65:35', '1,13 g', 'задня вісь']);
  });
});

describe('the split of the GT4', () => {
  it('is the 991.2 GT3’s ideal one at 1.25 g, and ideal for the GT4 at 1.13 g', () => {
    const { twin, frontForceShare } = page.balance!;
    expect(frontForceShare).toBeCloseTo(0.655, 3);
    expect(idealFrontShare(brakeCarOf(carBodyById(twin!.car)!), twin!.idealAtG)).toBe(frontForceShare);
    expect(criticalDecelG(car, frontForceShare)).toBeCloseTo(1.13, 2);
  });

  it('locks the rear first on the page’s own tyres in the dry, and the front first on every slippery road', () => {
    const first = (setup: BrakeSetup): string | null => lockPoints(car, splitOf(setup), tyreGrip(record, setup.tyre, setup.surface), FLOOR).first;
    expect(first(factory)).toBe('rear');
    for (const surface of SURFACE_IDS.filter((s) => s !== 'dry')) expect(first({ ...factory, surface }), surface).toBe('front');
  });
});

describe('what the visitor sets', () => {
  const changes: Array<Partial<BrakeSetup>> = [
    { frontShare: 0.75 },
    { valve: 'limiter' },
    { valve: 'ebd' },
    { valve: 'limiter', kneeG: 0.4 },
    { bootKg: 150 },
    ...TYRE_IDS.filter((tyre) => tyre !== factory.tyre).map((tyre) => ({ tyre })),
    ...SURFACE_IDS.filter((surface) => surface !== 'dry').map((surface) => ({ surface })),
  ];

  it.each(changes)('$frontShare $valve $kneeG $bootKg $tyre $surface moves what the scene shows', (change) => {
    const at = 1.22;
    expect(shown({ ...factory, ...change }, at)).not.toEqual(shown(factory, at));
  });

  it('moves the limiter’s knee where a limiter is chosen', () => {
    const limiter = { ...factory, valve: 'limiter' as const };
    expect(shown({ ...limiter, kneeG: 0.4 }, 1)).not.toEqual(shown(limiter, 1));
    // As it comes it holds the rear back before the split's own crossing.
    expect(factory.kneeG).toBeLessThan(criticalDecelG(car, factory.frontShare));
    expect(lockPoints(car, splitOf(limiter), tyreGrip(record, 'semi', 'dry'), FLOOR).first).toBe('front');
  });

  it('comes back from the address as it was set, and leaves a car as made without a key', () => {
    expect(setupQuery(factory, factory)).toEqual({ b: null, t: null, g: null });
    for (const change of changes) {
      const setup = { ...factory, ...change };
      const query = Object.fromEntries(Object.entries(setupQuery(setup, factory)).filter((e): e is [string, string] => e[1] !== null));
      expect(setupFromQuery(query, factory)).toEqual(setup);
    }
  });

  it('takes nothing impossible from a link', () => {
    expect(setupFromQuery({ b: 'not-a-code', t: 'studded', g: 'lava' }, factory)).toEqual(factory);
    const wild = clampSetup({ frontShare: 9, kneeG: -3, bootKg: Number.NaN, valve: 'magic', extra: 1 }, factory);
    expect(wild).toEqual({ ...factory, frontShare: SETUP_RANGES.frontShare.max, kneeG: SETUP_RANGES.kneeG.min });
  });
});

describe('the chart', () => {
  const lines = (setup: BrakeSetup) => chartLines(loadedCar(car, setup), splitOf(setup), tyreGrip(record, setup.tyre, setup.surface).mu, null, FLOOR);

  it('marks the crossing on both the parabola and the line of the split', () => {
    const { at, g } = lines(factory).crossing!;
    expect(at[0] + at[1]).toBeCloseTo(g, 9);
    expect(at[0] / g).toBeCloseTo(factory.frontShare, 9);
    expect(idealFrontShare(car, g)).toBeCloseTo(factory.frontShare, 9);
  });

  it('has the tyres’ edges meet on the parabola at the friction of the road', () => {
    const { mu } = tyreGrip(record, factory.tyre, 'dry');
    const { frontEdge, rearEdge } = lines(factory);
    const load = axleLoads(car, mu);
    const total = load.front + load.rear;
    const meet = [(mu * load.front) / total, (mu * load.rear) / total] as const;
    const on = ([a, b]: typeof frontEdge, [px, py]: readonly [number, number]): number => (b![0] - a![0]) * (py - a![1]) - (b![1] - a![1]) * (px - a![0]);
    expect(on(frontEdge, meet)).toBeCloseTo(0, 9);
    expect(on(rearEdge, meet)).toBeCloseTo(0, 9);
  });

  it('has no crossing to mark where the split is never ideal', () => {
    expect(lines({ ...factory, frontShare: 0.4 }).crossing).toBeNull();
    expect(lines({ ...factory, valve: 'ebd' }).crossing).toBeNull();
  });

  it('marks the crossing on the line as the limiter bends it, not on the split’s own', () => {
    const { split, crossing } = lines({ ...factory, valve: 'limiter' });
    const { at, g } = crossing!;
    expect(g).toBeGreaterThan(criticalDecelG(car, factory.frontShare) + 0.1);
    // Between two points of the drawn line that stand on either side of it.
    const i = split.findIndex((p) => p[0] >= at[0]);
    const [a, b] = [split[i - 1]!, split[i]!];
    expect(a[1] + ((b[1] - a[1]) * (at[0] - a[0])) / (b[0] - a[0])).toBeCloseTo(at[1], 6);
  });
});
