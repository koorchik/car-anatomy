// The tyres section's comparison (src/ui/tyres/): five tyres in one bend. The address, the lanes the pure model gives,
// what each control of the panel moves, what the weather changes, and what the page says of it.

import { describe, expect, it } from 'vitest';
import { shownTests, TYRE_SOURCES, TYRE_TESTS } from '../src/data/tyre-tests.ts';
import { Celsius, G, KmPerH, Metres, Seconds } from '../src/shared/units.ts';
import { SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';
import { gripChassisFor, onSurface, steadyLimits } from '../src/suspension/lap.ts';
import { surfaceShare, treadTemperature } from '../src/tyres/grip.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import { TYRE_IDS, TYRES } from '../src/vehicle/vehicle.ts';
import { TYRE_CATALOGUE } from '../src/ui/tyres/catalogue.ts';
import { BEND, best, compare, crossing, distanceAt, LEAVES_AT_M, offsetOf, placeOnPath, roadTemperature, type Comparison } from '../src/ui/tyres/compare.ts';
import { outlineOf } from '../src/ui/tyres/compare-view.ts';
import { pointCardHtml, testsHtml } from '../src/ui/tyres/evidence.ts';
import { curveOf, isMeasured } from '../src/ui/tyres/friction-chart.ts';
import { stopHref } from '../src/ui/tyres/pages.ts';
import { clampNote, reason, verdict } from '../src/ui/tyres/says.ts';
import { COMPARE_CARS, DEFAULT_STATE, DEFAULT_TYPES, queryOf, SPEED, stateOf, TELLING_KMH, TEMPERATURE, typesOf, withType, type CompareState } from '../src/ui/tyres/state.ts';

const at = (change: Partial<CompareState> = {}): Comparison => compare({ ...DEFAULT_STATE, ...change });
const lost = (c: Comparison): string[] => c.lanes.filter((lane) => lane.outcome === 'leaves').map((lane) => lane.type);

describe('the address', () => {
  it('opens the comparison, alone in its section so far', () => {
    expect(parseRoute('#/tyres')).toEqual({ section: 'tyres', page: 'compare', path: [], query: {} });
    // The types' pages and the laps are still to come: their addresses show the card of a missing page.
    for (const hash of ['#/tyres/winter', '#/tyres/attack']) expect(parseRoute(hash).section, hash).toBe('not-found');
    const entry = SECTIONS.find((s) => s.id === 'tyres')!;
    expect(entry.pages).toEqual([{ key: 'compare', href: '#/tyres' }]);
    expect(SECTIONS.map((s) => s.id).indexOf('tyres')).toBe(SECTIONS.map((s) => s.id).indexOf('suspensions') + 1);
  });

  it('carries every control there and back, and a plain page carries nothing', () => {
    expect(Object.values(queryOf(DEFAULT_STATE)).filter((v) => v !== undefined)).toEqual([]);
    expect(stateOf({})).toEqual(DEFAULT_STATE);
    const state: CompareState = { car: 'tesla-model-3-lr-awd', types: ['slick', 'nordic', 'classic', 'offroad', 'street'], surface: 'snow', temperature: Celsius(-12), speed: KmPerH(38) };
    const query = Object.fromEntries(Object.entries(queryOf(state)).filter((e): e is [string, string] => e[1] !== undefined));
    const back = parseRoute(formatRoute({ section: 'tyres', page: 'compare', path: [], query }));
    expect(stateOf(back.section === 'not-found' ? {} : back.query)).toEqual(state);
  });

  it('puts the one type of a link into the first lane and keeps five different ones', () => {
    expect(typesOf('winter')).toEqual(['winter', 'allseason', 'touring', 'semi', 'studded']);
    expect(typesOf('slick')).toEqual(['slick', 'allseason', 'winter', 'semi', 'studded']);
    expect(typesOf('slick,slick,none')).toEqual(typesOf('slick'));
    for (const list of [undefined, '', 'classic,nordic', TYRE_IDS.join()]) expect(new Set(typesOf(list)).size, String(list)).toBe(5);
    expect(withType(DEFAULT_TYPES, 0, 'studded')).toEqual(['studded', 'allseason', 'winter', 'semi', 'touring']);
    expect(withType(DEFAULT_TYPES, 1, 'nordic')).toEqual(['touring', 'nordic', 'winter', 'semi', 'studded']);
  });

  it('opens on what it can read of a broken link', () => {
    expect(stateOf({ c: 'none', g: 'sand', t: 'none', y: '%%%' })).toEqual(DEFAULT_STATE);
    // The brakes' fifth road: in a bend it would tell no tyres apart.
    expect(stateOf({ g: 'gravel' })).toEqual(DEFAULT_STATE);
    expect(stateOf({ y: btoa('null') })).toEqual(DEFAULT_STATE);
    expect(stateOf({ y: btoa('{"temperature":900,"speed":"fast"}') })).toEqual({ ...DEFAULT_STATE, temperature: TEMPERATURE.max });
    expect(stateOf({ y: btoa('{"speed":1}') }).speed).toBe(SPEED.min);
  });

  it('gives each type its place in the walk of the section', () => {
    expect(TYRE_CATALOGUE.items().map((item) => item.id)).toEqual([...TYRE_IDS]);
    for (const item of TYRE_CATALOGUE.items()) expect(TYRE_CATALOGUE.locate(parseRoute(item.href))).toEqual({ item: item.id });
  });
});

describe('the five cars', () => {
  it('stand on the same limit as the site\'s lap', () => {
    const c = at({ temperature: Celsius(5) });
    const car = COMPARE_CARS[0]!;
    expect(car.id).toBe('porsche-718-cayman-gt4');
    for (const lane of c.lanes) {
      const share = surfaceShare(lane.type, 'wet', treadTemperature('wet', Celsius(5)));
      expect(lane.limit).toBe(steadyLimits(onSurface(gripChassisFor(car, TYRES[lane.type]), share)).skidpad);
    }
  });

  it('hold what a car of that friction holds in a bend, v² = μ·g·R: exactly in the dry, somewhat more where less weight moves', () => {
    for (const surface of ROAD_SURFACE_IDS) for (const types of [DEFAULT_TYPES, typesOf('street,track200,nordic,offroad,classic')]) {
      for (const lane of at({ surface, types }).lanes) {
        const over = lane.limitSpeed ** 2 / (lane.friction * G * BEND.radius);
        // The peaks were raised for the weight that moves over in the dry; docs/tyre-model.md says how much too much that is elsewhere.
        expect(over, `${surface} ${lane.type}`).toBeGreaterThan(0.99);
        expect(over, `${surface} ${lane.type}`).toBeLessThan(surface === 'dry' ? 1.03 : 1.3);
      }
    }
  });

  it('keep their lane while the tyres hold, or make the tightest arc they allow', () => {
    for (const surface of ROAD_SURFACE_IDS) {
      const c = at({ surface });
      expect(c.asked).toBeCloseTo((TELLING_KMH[surface] / 3.6) ** 2 / BEND.radius, 9);
      for (const lane of c.lanes) {
        if (lane.limit >= c.asked) expect(lane).toMatchObject({ outcome: 'holds', radius: BEND.radius, offset: 0, leaves: null });
        else {
          expect(lane.radius).toBeCloseTo(c.speed ** 2 / lane.limit, 9);
          expect(lane.outcome).toBe(lane.radius - BEND.radius > LEAVES_AT_M ? 'leaves' : 'wide');
        }
        // A wheel asked for more than its circle holds is a car that lacks grip, and the other way round.
        const over = lane.wheels.some((w) => w.asked > w.holds * (1 + 1e-9));
        if (lane.outcome === 'leaves') expect(over, `${surface} ${lane.type}`).toBe(true);
        if (lane.limit > c.asked * 1.02) expect(over, `${surface} ${lane.type}`).toBe(false);
      }
      expect(lost(c).length, surface).toBeGreaterThan(0);
      expect(lost(c).length, surface).toBeLessThan(5);
    }
  });

  it('drive along the bend and come to rest on the grass, short of the next lane', () => {
    const c = at();
    const wide = c.lanes.find((lane) => lane.outcome === 'leaves')!;
    // The bend is entered level with its circle and without a kink.
    const before = placeOnPath(wide.radius, Metres(BEND.lead - 1e-6));
    const after = placeOnPath(wide.radius, Metres(BEND.lead + 1e-6));
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1e-5);
    expect(after.heading).toBeCloseTo(before.heading, 6);
    expect(offsetOf(before)).toBeCloseTo(0, 6);
    expect(offsetOf(placeOnPath(BEND.radius, Metres(BEND.lead + 40)))).toBeCloseTo(0, 9);
    expect(offsetOf(placeOnPath(BEND.radius, Metres(BEND.lead + 200)))).toBeCloseTo(0, 9);
    expect(offsetOf(placeOnPath(wide.radius, distanceAt(wide, c.speed, wide.leaves!)))).toBeCloseTo(LEAVES_AT_M, 3);
    let last = 0;
    for (let time = 0; time < c.ends + 1; time += 0.05) {
      const s = distanceAt(wide, c.speed, Seconds(time));
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
    }
    expect(distanceAt(wide, c.speed, Seconds(wide.ends - 0.01))).toBeCloseTo(distanceAt(wide, c.speed, Seconds(99)), 2);
    for (const surface of ROAD_SURFACE_IDS) for (const lane of at({ surface, speed: SPEED.max }).lanes) expect(lane.offset).toBeLessThan(5);
  });

  it('are every car of the site, each with an outline to draw', () => {
    expect(COMPARE_CARS.length).toBeGreaterThan(20);
    for (const car of COMPARE_CARS) {
      const c = at({ car: car.id });
      for (const lane of c.lanes) {
        expect(lane.limit, `${car.id} ${lane.type}`).toBeGreaterThan(0);
        for (const wheel of lane.wheels) expect(wheel.holds, car.id).toBeGreaterThan(0);
      }
      const { lengthM, widthM, wheelbaseM } = outlineOf(car);
      expect(lengthM, car.id).toBeGreaterThan(wheelbaseM);
      expect(widthM, car.id).toBeGreaterThan(1.4);
    }
  });
});

describe('every control moves a figure', () => {
  const figures = (c: Comparison): string => JSON.stringify(c.lanes.map((l) => [l.type, l.friction, l.limit, l.radius, l.wheels.map((w) => [w.asked, w.holds])]));
  const base = at();
  const moved: Record<string, Partial<CompareState>> = {
    temperature: { temperature: Celsius(10) },
    surface: { surface: 'dry' },
    speed: { speed: KmPerH(60) },
    car: { car: 'tesla-model-3-lr-awd' },
    types: { types: withType(DEFAULT_TYPES, 0, 'nordic') },
  };
  it.each(Object.keys(moved))('%s', (control) => {
    expect(figures(at(moved[control]))).not.toBe(figures(base));
  });

  it('the car: the forces under the wheels, while the limit of speed hardly moves', () => {
    const heavy = at(moved.car);
    heavy.lanes.forEach((lane, i) => {
      expect(lane.wheels[0].asked / base.lanes[i]!.wheels[0].asked).toBeGreaterThan(1.15);
      expect(lane.limitSpeed / base.lanes[i]!.limitSpeed).toBeCloseTo(1, 1);
    });
  });

  it('snow alone does not listen to the temperature, and the page says so', () => {
    const cold = at({ surface: 'snow', temperature: Celsius(-15) });
    const warm = at({ surface: 'snow', temperature: Celsius(-1) });
    expect(cold.lanes.map((l) => l.limit)).toEqual(warm.lanes.map((l) => l.limit));
    expect(reason(cold)).toContain('не залежить');
  });
});

describe('the weather', () => {
  it('changes the best of the five in the wet between 7 and 15 °C', () => {
    expect(best(at({ temperature: Celsius(7) })).type).toBe('winter');
    expect(best(at({ temperature: Celsius(15) })).type).not.toBe('winter');
  });

  it('never changes it in the dry, and frost does not bring the winter tyre back', () => {
    for (let t = TEMPERATURE.min as number; t <= TEMPERATURE.max; t++) {
      const c = at({ surface: 'dry', temperature: Celsius(t) });
      expect(best(c).type, `${t} °C`).toBe('semi');
      const limit = (type: string): number => c.lanes.find((l) => l.type === type)!.limit;
      expect(limit('winter'), `${t} °C`).toBeLessThan(limit('touring'));
    }
    expect(crossing('winter', 'touring', 'dry')).toBeNull();
    const wet = crossing('winter', 'touring', 'wet')!;
    expect(wet).toBeGreaterThan(7);
    expect(wet).toBeLessThan(15);
  });

  it('puts another car on the grass at 0 °C than at 20 °C', () => {
    expect(lost(at())).toEqual(['winter', 'studded']);
    expect(lost(at({ temperature: Celsius(0) }))).toEqual(['touring', 'semi']);
  });

  it('stops where the road cannot follow, and says why', () => {
    expect(roadTemperature('ice', Celsius(20))).toBe(0);
    expect(roadTemperature('wet', Celsius(-20))).toBe(-5);
    expect(roadTemperature('dry', Celsius(-20))).toBe(-20);
    expect(clampNote(at())).toBe('');
    for (const surface of ['snow', 'ice'] as const) expect(clampNote(at({ surface })), surface).toContain('0 °C');
    expect(clampNote(at({ temperature: Celsius(-20) }))).toContain('оцінка');
  });
});

describe('the words', () => {
  it('name who left and who held', () => {
    expect(verdict(at())).toBe('Винесло з дороги: зимові, шиповані. Втрималися: літні звичайні, всесезонні, напівсліки.');
    expect(verdict(at({ speed: KmPerH(30) }))).toContain('всі п’ять');
    expect(verdict(at({ speed: SPEED.max }))).toContain('ніхто');
  });

  it('say that a dry road does not bring the winter tyre back even in frost, only a cold wet one and snow do', () => {
    const says = reason(at({ surface: 'dry', temperature: Celsius(-10) }));
    for (const word of ['Мороз на сухому асфальті зимових не повертає', 'мокрому', 'снігу']) expect(says).toContain(word);
    expect(says).toContain('−10 °C');
    // Frost was measured by nobody the site has read, and ice is a road where winter tyres lead as well.
    expect(says).toContain('оцінка');
    for (const surface of ['snow', 'ice'] as const) {
      const { lanes } = at({ surface });
      expect(lanes.find((l) => l.type === 'winter')!.friction).toBeGreaterThan(lanes.find((l) => l.type === 'touring')!.friction);
    }
    expect(says).toContain('на льоду');
  });

  it('never call one tyre ahead of another at the same figure, nor a road colder or warmer than itself', () => {
    for (let t = -5; t <= TEMPERATURE.max; t++) {
      const says = reason(at({ temperature: Celsius(t) }));
      const figures = says.match(/0,\d\d/g)!;
      const [road] = says.match(/−?\d+(?= °C)/g)!;
      if (says.includes('попереду зимових') || says.includes('попереду літніх')) {
        expect(Number(figures[0]!.replace(',', '.')), `${t} °C`).toBeGreaterThan(Number(figures[1]!.replace(',', '.')));
        expect(Number(road), `${t} °C`).not.toBe(t);
      } else expect(road, `${t} °C`).toBe(String(t));
    }
  });
});

describe('the chart', () => {
  it('shows only tests somebody has read, each with its source', () => {
    let points = 0;
    for (const type of TYRE_IDS) for (const surface of ROAD_SURFACE_IDS) {
      const curve = curveOf(type, surface);
      points += curve.points.length;
      for (const point of curve.points) {
        expect(point.test.status).toBe('measured');
        expect(shownTests(type, surface)).toContain(point.test);
        expect(point.low).toBeLessThanOrEqual(point.high);
        const { url, title } = TYRE_SOURCES[point.test.source];
        expect(url, title).toBeTruthy();
        expect(pointCardHtml(point)).toContain(`href="${url!}"`);
      }
    }
    expect(points).toBeGreaterThan(20);
    expect(TYRE_TESTS.some((test) => test.status === 'unchecked')).toBe(true);
  });

  it('calls a curve measured only between the temperatures of its tests', () => {
    expect(curveOf('touring', 'wet').measured).toEqual([7, 16]);
    expect([6, 7, 16, 17].map((road) => isMeasured(curveOf('touring', 'wet'), Celsius(road)))).toEqual([false, true, true, false]);
    expect(isMeasured(curveOf('studded', 'wet'), Celsius(10))).toBe(false);
    expect(curveOf('nordic', 'ice').measured).toEqual([-14, 0]);
    for (const surface of ROAD_SURFACE_IDS) expect(curveOf('classic', surface).measured, surface).toBeNull();
    expect(testsHtml([curveOf('classic', 'wet')])).toContain('уся крива — оцінка');
  });

  it('goes as far as its road does', () => {
    for (const surface of ROAD_SURFACE_IDS) {
      const { from, values } = curveOf('winter', surface);
      expect(from).toBe(roadTemperature(surface, TEMPERATURE.min));
      expect(from + values.length - 1).toBe(roadTemperature(surface, TEMPERATURE.max));
    }
  });
});

describe('the way to the stopping distance', () => {
  const brakes = (keys: readonly string[]): SectionEntry[] =>
    SECTIONS.map((entry) => (entry.id === 'brakes' ? { ...entry, pages: keys.map((key) => ({ key, href: `#/brakes/${key}` })) } : entry));

  it('is there only once that page is, with the tyre, the road and the car', () => {
    expect(stopHref(DEFAULT_STATE, brakes([]))).toBeNull();
    expect(stopHref(DEFAULT_STATE, brakes(['stop']))).toBe('#/brakes/stop?t=touring&g=wet&c=porsche-718-cayman-gt4');
    expect(stopHref({ ...DEFAULT_STATE, types: typesOf('winter'), surface: 'snow', car: 'luaz-969m' }, brakes(['stop']))).toBe('#/brakes/stop?t=winter&g=snow&c=luaz-969m');
  });
});
