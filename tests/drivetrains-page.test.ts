// The comparison page of the drivetrains (`#/drivetrains`, stage V5a) without the DOM: every control of its panel moves
// a figure the page shows, the site's own 0–100 stays the gearbox section's, and its addresses open the right car.

import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { DRIVE_LAYOUTS, factorySetup, LAYOUT_PAGES } from '../src/data/drive-layouts.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { LAUNCH_DISTANCE_M, LAUNCH_LANES } from '../src/drive-layout/launch-bound.ts';
import { LAUNCH_RANGES, type LaunchNumber, type LaunchSetup } from '../src/drive-layout/launch-car.ts';
import { lapZeroTo100 } from '../src/lubrication/scenario.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { panelTabs } from '../src/shell/panels.ts';
import { COUPLED_LANE, DRIVETRAIN_CATALOGUE, layoutShown } from '../src/ui/drivetrains/catalogue.ts';
import { articleHtml } from '../src/ui/drivetrains/article.ts';
import { drivetrainKeys } from '../src/ui/drivetrains/keys.ts';
import { accelAt, compareCarOf, DEFAULT_COMPARE_CAR, raceOf, type Race } from '../src/ui/drivetrains/race.ts';
import { siteZeroTo100 } from '../src/ui/drivetrains/site-time-job.ts';
import { num, signedGap, splitLabel } from '../src/ui/drivetrains/words.ts';
import { tyreRadiiM, vehicleSpec } from '../src/vehicle/car.ts';
import { SURFACE_IDS } from '../src/vehicle/surface.ts';
import { reachable } from './import-graph.ts';

/** The figures as the page prints them: a change nobody can read does not count. */
const shown = (race: Race): string[] => [
  ...race.lanes.flatMap((l) => [num(l.limitG, 2), l.deltaS === null ? '' : signedGap(l.deltaS), l.by]),
  splitLabel(race.idealShare),
  num(race.vAwdKmh),
  num(race.vOwnKmh),
];

describe('the panel of the comparison', () => {
  const steps: Record<LaunchNumber, number> = { cgHeightM: 0.1, frontShare: 0.08, splitFront: 0.2, massKg: 300 };

  it('has no control that is dead, on any car and road', () => {
    for (const { car } of DRIVE_LAYOUTS)
      for (const surface of SURFACE_IDS) {
        const base = shown(raceOf(car, { surface }));
        for (const key of Object.keys(LAUNCH_RANGES) as LaunchNumber[]) {
          const change: Partial<LaunchSetup> = { surface, [key]: factorySetup(carById(car)!)[key] + steps[key] };
          expect(shown(raceOf(car, change)), `${car} ${surface} ${key}`).not.toEqual(base);
        }
      }
    const roads = SURFACE_IDS.map((surface) => shown(raceOf(DEFAULT_COMPARE_CAR, { surface })).join());
    expect(new Set(roads).size).toBe(SURFACE_IDS.length);
  });

  it('holds every car as made within the sliders', () => {
    for (const { car } of DRIVE_LAYOUTS) {
      const race = raceOf(car);
      expect(race.setup, car).toEqual(race.factory);
    }
  });

  it('opens on Setup, and the visitor finds the article beside it', () => {
    expect(panelTabs({ kind: 'catalogue', settings: true, left: true, first: 'settings' }, { about: () => 'a' }).map((x) => x.tab)).toEqual(['about', 'settings']);
  });
});

describe('the race', () => {
  it('measures the others from the own drive, which differs from itself by nothing', () => {
    for (const { car } of DRIVE_LAYOUTS) {
      const race = raceOf(car);
      const own = race.lanes.find((l) => l.lane === race.own)!;
      expect(own.deltaS, car).toBe(0);
      const ideal = race.lanes[LAUNCH_LANES.indexOf('ideal')]!;
      for (const lane of race.lanes) expect(ideal.trace.toDistanceS!, car).toBeLessThanOrEqual(lane.trace.toDistanceS! + 1e-9);
    }
  });

  it('measures an all-wheel drive with a moved split from the split it was made with', () => {
    const race = raceOf('subaru-wrx-sti-va', { splitFront: 0.7 });
    expect(race.lanes[LAUNCH_LANES.indexOf('split')]!.deltaS).toBeGreaterThan(0.1);
  });

  it('takes only a drive with a dog for one-axle on the road: a car whose coupling closes at the start is all-wheel drive', () => {
    const own = (car: string) => raceOf(car).own;
    expect(own('luaz-969m')).toBe('fwd');
    for (const car of ['toyota-gr-yaris', 'porsche-911-carrera-4-992', 'toyota-land-cruiser-100', 'subaru-wrx-sti-va']) expect(own(car), car).toBe('split');
    expect(own('porsche-718-cayman-gt4')).toBe('rwd');
  });

  it('gets every lane over the strip on every road', () => {
    for (const { car } of DRIVE_LAYOUTS)
      for (const surface of SURFACE_IDS)
        for (const lane of raceOf(car, { surface }).lanes) {
          expect(lane.trace.toDistanceS, `${car} ${surface} ${lane.lane}`).not.toBeNull();
          expect(lane.trace.x.at(-1)!).toBeGreaterThanOrEqual(LAUNCH_DISTANCE_M);
        }
  });

  it('draws in the chart the acceleration it drives with', () => {
    const race = raceOf('civic-type-r-fk8');
    for (const lane of race.lanes) {
      const { v, dt } = lane.trace;
      for (const i of [10, 150, 400]) expect((v[i + 1]! - v[i - 1]!) / (2 * dt)).toBeCloseTo(accelAt(race, lane, v[i]!), 1);
    }
  });
});

describe('a difference of two times', () => {
  it('is never printed as nothing while there is one to read, nor as hundredths of nothing', () => {
    expect([0.3, 0.05, 0.02, -0.025, 0.004, 0].map(signedGap)).toEqual(['+0,3', '+0,1', '+0,02', '−0,03', '0,0', '0,0']);
  });
});

describe("the site's 0–100 of the own lane", () => {
  it('is the gearbox section’s figure for the 718 Cayman GT4', () => {
    const id = 'porsche-718-cayman-gt4';
    expect(siteZeroTo100(id)).toBe(lapZeroTo100(vehicleSpec(carById(id)!)));
    expect(siteZeroTo100(id)).toBeGreaterThan(raceOf(id).lanes[LAUNCH_LANES.indexOf('rwd')]!.trace.toSpeedS!);
  });
});

describe('the addresses', () => {
  it('open the comparison, its car and nothing else', () => {
    expect(parseRoute('#/drivetrains')).toMatchObject({ section: 'drivetrains', page: 'compare', path: [] });
    expect(formatRoute({ section: 'drivetrains', page: 'compare', path: [], query: { c: 'bmw-m3-e30', g: 'snow' } })).toBe('#/drivetrains?c=bmw-m3-e30&g=snow');
    expect(compareCarOf({})).toBe(DEFAULT_COMPARE_CAR);
    expect(compareCarOf({ c: 'bmw-m3-e30', car: 'civic-type-r-fk8' })).toBe('bmw-m3-e30');
    // The visitor came from a car of the section; a car it does not list opens the page's own.
    expect(compareCarOf({ car: 'civic-type-r-fk8' })).toBe('civic-type-r-fk8');
    expect(compareCarOf({ c: 'nobody', car: 'toyota-prius-xw30' })).toBe(DEFAULT_COMPARE_CAR);
  });

  it('give the table a card for every layout with a page or a car in the race, which opens it', async () => {
    const { cards } = await DRIVETRAIN_CATALOGUE.table();
    expect(cards.map((c) => c.id)).toEqual(LAYOUT_PAGES.filter((p) => layoutShown(p.id)).map((p) => p.id));
    for (const card of cards) {
      expect(DRIVETRAIN_CATALOGUE.locate(parseRoute(card.href!))).toEqual({ item: card.id });
      expect(card.glyph).toContain('<svg');
      expect(card.glyph).not.toContain('NaN');
    }
  });
});

describe('the limit in the table', () => {
  it('of a car with a coupling is of both axles pulling, which the coupling can pass, and not of its released split', async () => {
    const { cards } = await DRIVETRAIN_CATALOGUE.table();
    const coupled = LAYOUT_PAGES.filter((p) => layoutShown(p.id) && drivelineById(p.car)?.link?.kind === 'coupling');
    expect(coupled.map((p) => p.id)).toContain('hang-on');
    for (const { id, car } of coupled) {
      const link = drivelineById(car)!.link!;
      if (link.kind !== 'coupling') throw new Error(car);
      const { limit } = raceOf(car).lanes.find((l) => l.lane === COUPLED_LANE)!.trace;
      const second = link.primary === 'front' ? 'rear' : 'front';
      const [loadN, mu] = second === 'rear' ? [limit.loadRN, limit.muR] : [limit.loadFN, limit.muF];
      const couplingN = (link.coupling.maxNm * drivelineById(car)![second]!.finalDrive.ratio) / tyreRadiiM(carById(car)!)[second];
      expect(couplingN, car).toBeGreaterThan(loadN * mu);
      const card = cards.find((c) => c.id === id)!;
      const values = card.numbers!.map((n) => n.value);
      expect(values).toContain(`${num(raceOf(car).lanes.find((l) => l.lane === COUPLED_LANE)!.limitG, 2)} g`);
      expect(values.join()).not.toContain('100:0');
    }
  });
});

describe('the keys', () => {
  it('starts and pauses with Space, once for a key held down, and leaves a focused button its own', () => {
    let toggles = 0;
    const [space] = drivetrainKeys({ toggle: () => toggles++ });
    const press = (repeat: boolean, button = false): unknown =>
      space!.down!({ repeat, preventDefault: () => undefined, target: { closest: () => (button ? {} : null) } } as unknown as KeyboardEvent);
    press(false);
    press(true);
    expect(toggles).toBe(1);
    expect(press(false, true)).toBe(false);
    expect(toggles).toBe(1);
  });
});

describe('the article', () => {
  it("marks the own drive of every car in both of the textbook's tables", () => {
    expect(articleHtml().split('class="own"').length - 1).toBe(2 * DRIVE_LAYOUTS.length);
  });

  it("shows the textbook's table for every car, with its caption", () => {
    const html = articleHtml();
    for (const { car } of DRIVE_LAYOUTS) expect(html.split(carById(car)!.name).length - 1, car).toBe(2);
    expect(html).toContain('Підручникові числа: μ поверхні, одна висота центра мас');
    // The 718 GT4 on a dry road: the research's own numbers.
    for (const cell of ['0,36', '0,71', '0,62', '0,23']) expect(html).toContain(`>${cell}</td>`);
  });
});

describe('what the comparison loads', () => {
  it('has no solver in it: a thrust needs two efficiencies, not the drivetrain’s core', () => {
    const loaded = [...reachable('src/ui/drivetrains/section.ts').keys()];
    expect(loaded).toContain('src/drive-layout/electric-lanes.ts');
    for (const file of ['core', 'solver', 'topology']) expect(loaded).not.toContain(`src/drivetrain/${file}.ts`);
  });
});
