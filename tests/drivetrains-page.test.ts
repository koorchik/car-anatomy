// The comparison page of the drivetrains (`#/drivetrains`, stage V5a) without the DOM: every control of its panel moves
// a figure the page shows, the site's own 0–100 stays the gearbox section's, and its addresses open the right car.

import { describe, expect, it } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { cgHeightOf, DRIVE_LAYOUTS, factorySetup, LAYOUT_PAGES } from '../src/data/drive-layouts.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { LAUNCH_DISTANCE_M, LAUNCH_LANES, textbookLimitG } from '../src/drive-layout/launch-bound.ts';
import { LAUNCH_RANGES, type LaunchNumber, type LaunchSetup } from '../src/drive-layout/launch-car.ts';
import type { LaneRun, RaceRuns } from '../src/drive-layout/launch-replay.ts';
import { RUN } from '../src/drivetrain/launch-protocol.ts';
import { lapZeroTo100 } from '../src/lubrication/scenario.ts';
import { catalogueBodyHtml } from '../src/shell/catalogue-table.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { panelTabs } from '../src/shell/panels.ts';
import { COUPLED_LANE, DRIVETRAIN_CATALOGUE, drivetrainCatalogue, layoutShown } from '../src/ui/drivetrains/catalogue.ts';
import { articleHtml } from '../src/ui/drivetrains/article.ts';
import { drivetrainKeys } from '../src/ui/drivetrains/keys.ts';
import { layoutChips } from '../src/ui/drivetrains/layout-cars.ts';
import { OPEN_LAYOUTS } from '../src/ui/drivetrains/open-layouts.ts';
import { accelAt, compareCarOf, DEFAULT_COMPARE_CAR, raceOf, type Race } from '../src/ui/drivetrains/race.ts';
import { DRIVER_GRIP, HAND_SHIFT_S, makerTimeText } from '../src/ui/drivetrains/maker-time.ts';
import { siteZeroTo100 } from '../src/data/site-time.ts';
import { boundStandsIn } from '../src/ui/drivetrains/k2-race.ts';
import { brokenOff, closedFormNote, deltaText, num, ownShortText, signedGap, splitLabel } from '../src/ui/drivetrains/words.ts';
import { tyreRadiiM, vehicleSpec } from '../src/vehicle/car.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import { reachable } from './import-graph.ts';
import type { BodyCarId } from '../src/data/ids.ts';
import { FrictionCoefficient, Metres, Seconds } from '../src/shared/units.ts';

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
      for (const surface of ROAD_SURFACE_IDS) {
        const base = shown(raceOf(car, { surface }));
        for (const key of Object.keys(LAUNCH_RANGES) as LaunchNumber[]) {
          const change: Partial<LaunchSetup> = { surface, [key]: factorySetup(carById(car)!)[key] + steps[key] };
          expect(shown(raceOf(car, change)), `${car} ${surface} ${key}`).not.toEqual(base);
        }
      }
    const roads = ROAD_SURFACE_IDS.map((surface) => shown(raceOf(DEFAULT_COMPARE_CAR, { surface })).join());
    expect(new Set(roads).size).toBe(ROAD_SURFACE_IDS.length);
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

describe('the textbook table', () => {
  it('takes the same height of the centre of mass as the lanes, each car its own', () => {
    const html = articleHtml();
    for (const { car: id } of DRIVE_LAYOUTS) {
      const car = carById(id)!;
      const { frontShare, wheelbaseM } = car.body;
      const row = html.slice(html.indexOf(`<th scope="row">${car.name}</th>`)).split('</tr>')[0]!;
      const cells = [1, 0, 0.5, 0.41].map((s) => num(textbookLimitG({ frontShare, wheelbaseM, cgHeightM: Metres(cgHeightOf(car).m) }, FrictionCoefficient(1), s), 2));
      expect([...row.matchAll(/<td[^>]*>([^<]*)<\/td>/g)].slice(0, 4).map((m) => m[1]), id).toEqual(cells);
    }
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
    const own = (car: BodyCarId) => raceOf(car).own;
    expect(own('luaz-969m')).toBe('fwd');
    for (const car of ['toyota-gr-yaris', 'porsche-911-carrera-4-992', 'toyota-land-cruiser-100', 'subaru-wrx-sti-va'] as const) expect(own(car), car).toBe('split');
    expect(own('porsche-718-cayman-gt4')).toBe('rwd');
  });

  it('gets every lane over the strip on every road', () => {
    for (const { car } of DRIVE_LAYOUTS)
      for (const surface of ROAD_SURFACE_IDS)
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

describe('the maker’s own time beside it', () => {
  it('names the figure and why the model is slower, by the protocol the runs keep', () => {
    expect([DRIVER_GRIP, HAND_SHIFT_S] as const).toEqual([RUN.gripTarget, RUN.shiftS]);
    const text = (id: BodyCarId, modelS: number): string => makerTimeText(carById(id)!, modelS);
    // Honda: 5.7 s, by hand; Porsche: 3.9 s with two clutches, which pause for nothing; BMW: 6.7 s on tyres of its time.
    expect(text('civic-type-r-fk8', 6.9)).toMatch(/^Виробник називає 5,7 с\. .*98 %.*перемикання.*0,25 с/);
    expect(text(DEFAULT_COMPARE_CAR, 4.7)).toMatch(/^Виробник називає 3,9 с\. .*98 %/);
    expect(text(DEFAULT_COMPARE_CAR, 4.7)).not.toContain('перемикання');
    expect(text('bmw-m3-e30', 8.2)).toContain('1980-х');
    // Launch control is what the two-clutch Porsche was timed with; the hand-shifted cars were made without it.
    expect(text(DEFAULT_COMPARE_CAR, 4.7)).toContain('системи старту');
    for (const id of ['civic-type-r-fk8', 'bmw-m3-e30'] as const) expect(text(id, 9), id).not.toContain('системи старту');
  });

  it('says nothing where the maker’s figure is missing or not verified, and gives no reasons where the model is not slower', () => {
    for (const { car } of DRIVE_LAYOUTS) {
      const record = carById(car)!;
      const known = record.published.zeroTo100S !== null && !record.unverified.includes('published.zeroTo100S');
      expect(makerTimeText(record, 20) !== '', car).toBe(known);
    }
    expect(makerTimeText(carById('civic-type-r-fk8')!, 5.5)).toBe('Виробник називає 5,7 с.');
  });
});

describe('what the page says of its runs', () => {
  const run = (over: Partial<LaneRun>): Pick<RaceRuns, 'runs' | 'full' | 'deltaS'> =>
    ({ runs: [{ lane: 'rwd', to100KmhS: null, to100MS: null, endS: 9, overturned: false, spun: false, ...over } as LaneRun], full: true, deltaS: [null] });

  it('a car that turned round has not run out of time, and neither has one that went over', () => {
    expect(deltaText(run({ spun: true }), 0)).toBe('розвернуло');
    expect(brokenOff(run({ spun: true })).join()).toContain('розвертає');
    expect(ownShortText(run({ spun: true }), 0)).toContain('розвертає');
    expect(brokenOff(run({ overturned: true })).join()).toContain('перекидається');
    expect(brokenOff(run({}))).toEqual([]);
    expect(ownShortText(run({}), 0)).toContain('не розігналося');
    expect(ownShortText(run({ to100KmhS: Seconds(5) }), 0)).toBe('');
  });

  it('the full run has a body, shifts and slip, so only the closed form is called one with an ideal gearbox', () => {
    const missing = articleHtml().split('Чого тут немає')[1]!;
    const [list, note] = missing.split('</ul>');
    // What the run does model (RoadChassis, the box's shifts, the tyres past their peak) is no longer on the list.
    for (const word of ['коробка ідеальна', 'пружин', 'піку зчеплення']) expect(list).not.toContain(word);
    expect(note).toContain('проста формула');
    expect(note).toContain('коробка ідеальна');
    expect(closedFormNote()).toContain('проста формула');
  });
});

describe('the bound while the full runs are on their way', () => {
  it('gives differences on tarmac only: on snow and ice it says another thing than the full run', () => {
    const own = (surface: 'snow' | 'ice'): number => Math.min(...raceOf('bmw-m3-e30', { surface }).lanes.map((l) => l.deltaS ?? 0));
    expect(own('ice')).toBeLessThan(-100);
    expect((['dry', 'wet', 'snow', 'ice'] as const).map((surface) => boundStandsIn(raceOf('bmw-m3-e30', { surface })))).toEqual([true, true, false, false]);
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
      expect(DRIVETRAIN_CATALOGUE.locate(parseRoute(card.href!))).toMatchObject({ item: card.id });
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


describe('the cars of one layout', () => {
  const [own, other] = ['porsche-718-cayman-gt4', 'bmw-m3-e30'] as const;
  /** The registry with a second car on one more layout; which car it is does not matter here. */
  const pages = LAYOUT_PAGES.map((p) => (p.id === 'mr' ? { ...p, variants: [other] } : p));
  const catalogue = drivetrainCatalogue(pages);
  const entry = SECTIONS.find((s) => s.id === 'drivetrains')!;
  const nav = (hash: string) => itemNavModel(entry, catalogue, parseRoute(hash));

  it('are two chips with the name, the years and the address of each', () => {
    const { variants } = nav('#/drivetrains/mr');
    expect(variants!.list).toEqual([
      { href: '#/drivetrains/mr', title: 'Porsche 718 Cayman GT4, 2020–2024', current: true },
      { href: `#/drivetrains/mr/${other}`, title: 'BMW M3 (E30), 1986–1989', current: false },
    ]);
  });

  it('are found again from the address: the second by its id, the page’s own by the layout’s', () => {
    expect(catalogue.locate(parseRoute(`#/drivetrains/mr/${other}`))).toEqual({ item: 'mr', variant: other });
    for (const hash of ['#/drivetrains/mr', `#/drivetrains/mr/${own}`, '#/drivetrains/mr/nobody']) expect(catalogue.locate(parseRoute(hash)), hash).toEqual({ item: 'mr', variant: 'mr' });
    expect(nav(`#/drivetrains/mr/${other}`).variants!.list.map((v) => v.current)).toEqual([false, true]);
  });

  it('keep the scene when the visitor goes from one to the other, and ← → go on to the next layout', () => {
    const { nav: walk, variants } = nav(`#/drivetrains/mr/${other}?s=flow`);
    expect(variants!.list.map((v) => v.href)).toEqual(['#/drivetrains/mr?s=flow', `#/drivetrains/mr/${other}?s=flow`]);
    expect([walk!.prev!.href, walk!.next!.href]).toEqual(['#/drivetrains/fr?s=flow', '#/drivetrains/rr?s=flow']);
  });

  it('stand on the layout’s card, the one shown marked, and count in «Усі приводи»', async () => {
    const data = await catalogue.table();
    const card = data.cards.find((c) => c.id === 'mr')!;
    expect(card.links!.map((l) => l.href)).toEqual(['#/drivetrains/mr', `#/drivetrains/mr/${other}`]);
    expect(data.cards.filter((c) => c.links).map((c) => c.id)).toEqual(pages.filter((p) => p.variants.length).map((p) => p.id));
    const html = catalogueBodyHtml(data, catalogue.locate(parseRoute(`#/drivetrains/mr/${other}`)));
    expect([...html.matchAll(/href="([^"]*)" aria-current="page"/g)].map((m) => m[1])).toEqual([`#/drivetrains/mr/${other}`]);
    expect(catalogue.count()).toBe(DRIVETRAIN_CATALOGUE.count() + 1);
  });

  it('are no choice on a page with one car, nor on a page still to open', () => {
    for (const page of LAYOUT_PAGES.filter((p) => !p.variants.length)) expect(itemNavModel(entry, DRIVETRAIN_CATALOGUE, parseRoute(`#/drivetrains/${page.id}`)).variants, page.id).toBeUndefined();
    const closed = LAYOUT_PAGES.map((p) => ({ ...p, variants: [other] }));
    for (const item of drivetrainCatalogue(closed).items()) expect(item.variants.length, item.id).toBe((OPEN_LAYOUTS as readonly string[]).includes(item.id) ? 2 : 0);
  });
});

describe('the layouts on the comparison', () => {
  it('are a row of chips, one for each open page in the order of the pages, one driven axle first', () => {
    const went: string[] = [];
    const chips = layoutChips((href) => went.push(href));
    // Named by the row, 'Open the type:', since they lead to pages rather than filter, and folded behind 'N more'.
    expect(chips.map((c) => [c.chips, c.named])).toEqual(chips.map(() => ['Відкрити тип', true]));
    for (const chip of chips) expect(chip.hint!.length, chip.label).toBeGreaterThanOrEqual(chip.label.length);
    for (const chip of chips) chip.run();
    const open = LAYOUT_PAGES.filter((p) => (OPEN_LAYOUTS as readonly string[]).includes(p.id));
    expect(went).toEqual(open.map((p) => `#/drivetrains/${p.id}`));
    expect(open).toHaveLength(OPEN_LAYOUTS.length);
    const groups = open.map((p) => p.group);
    expect(groups).toEqual([...groups].sort((a, b) => Number(a === 'awd') - Number(b === 'awd')));
  });
});

describe('the keys', () => {
  it('starts and pauses with Space, once for a key held down', () => {
    let toggles = 0;
    const [space] = drivetrainKeys({ toggle: () => toggles++ });
    const press = (repeat: boolean): unknown => space!.down!({ repeat, preventDefault: () => undefined } as unknown as KeyboardEvent);
    press(false);
    press(true);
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
    expect(html).toContain('Підручникові числа: μ поверхні однаковий для всіх шин');
    // The 718 GT4 on a dry road, at its own height of 0.47 m (the research's table takes 0.52 m for every car).
    for (const cell of ['0,36', '0,70', '0,62', '0,24']) expect(html).toContain(`>${cell}</td>`);
  });
});

describe('what the comparison loads', () => {
  it('has no solver in it: a thrust needs two efficiencies, not the drivetrain’s core', () => {
    const loaded = [...reachable('src/ui/drivetrains/section.ts').keys()];
    expect(loaded).toContain('src/drive-layout/electric-lanes.ts');
    for (const file of ['core', 'solver', 'topology']) expect(loaded).not.toContain(`src/drivetrain/${file}.ts`);
  });
});
