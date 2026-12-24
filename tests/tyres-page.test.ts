// The tyres section's comparison (src/ui/tyres/): five tyres in one bend. The address, the lanes the pure model gives,
// what each control of the panel moves, what the weather changes, and what the page says of it.

import { describe, expect, it } from 'vitest';
import { BRAKE_PAGE_CAR } from '../src/data/brake-links.ts';
import { OPEN_TYRE_PAGES } from '../src/data/tyres.ts';
import { shownTests, TYRE_SOURCES, TYRE_TESTS } from '../src/data/tyre-tests.ts';
import { BarDifference, Celsius, Degrees, G, KmPerH, Metres, Millimetres, mpsToKmh, Newtons, Seconds } from '../src/shared/units.ts';
import { SECTIONS, type SectionEntry } from '../src/shell/registry.ts';
import { addressOf, formatRoute, parseRoute, type Route } from '../src/shell/routes.ts';
import { gripChassisFor, onSurface, steadyLimits } from '../src/suspension/lap.ts';
import { surfaceShare, treadTemperature } from '../src/tyres/grip.ts';
import { ROAD_SURFACE_IDS } from '../src/vehicle/surface.ts';
import { TYRE_IDS, TYRES, type TyreId } from '../src/vehicle/vehicle.ts';
import { comparisonFromQuery, lanesOf, STOP_CARS } from '../src/ui/brakes/stop/comparison.ts';
import { compareWalk, TYRE_CATALOGUE } from '../src/ui/tyres/catalogue.ts';
import { BEND, best, compare, crossing, distanceAt, LEAVES_AT_M, offsetOf, placeOnPath, type Comparison } from '../src/ui/tyres/compare.ts';
import { laneTreads, laneWidths, roadTemperature, usualLane } from '../src/ui/tyres/lanes.ts';
import { chainNote, chainText } from '../src/ui/tyres/chain-strip.ts';
import { pickChain, tellingLane, typeOfChain, type Control } from '../src/ui/tyres/chain-pick.ts';
import { outlineOf } from '../src/ui/tyres/compare-view.ts';
import { pointCardHtml, testsHtml } from '../src/ui/tyres/evidence.ts';
import { curveOf, isMeasured } from '../src/ui/tyres/friction-chart.ts';
import { stopHref, stopOfTypesHref } from '../src/ui/tyres/pages.ts';
import { reason } from '../src/ui/tyres/lane-reason.ts';
import { limitText, verdict, WET_CHANGE } from '../src/ui/tyres/says.ts';
import { clampNote } from '../src/ui/tyres/setup-panel.ts';
import { clamp, decode, DEFAULT_SETTINGS, encode, PRESSURE, WATER, type TyreSettings } from '../src/ui/tyres/state-code.ts';
import { floatTests, waterCurves } from '../src/ui/tyres/water-chart.ts';
import { allowed, COMPARE_CARS, DEFAULT_STATE, DEFAULT_TYPES, DIFFERS, factorySizes, queryOf, SPEED, stateOf, TELLING_KMH, TEMPERATURE, typesOf, withType, type CompareState } from '../src/ui/tyres/state.ts';
import type { BodyCarId } from '../src/data/ids.ts';

const at = (change: Partial<CompareState> = {}): Comparison => compare(allowed({ ...DEFAULT_STATE, ...change }));
const lost = (c: Comparison): string[] => c.lanes.filter((lane) => lane.outcome === 'leaves').map((lane) => lane.type);

describe('the address', () => {
  it('opens the comparison, every type close by and the laps against the clock', () => {
    expect(parseRoute('#/tyres')).toEqual({ section: 'tyres', page: 'compare', path: [], query: {} });
    expect(parseRoute('#/tyres/semi')).toEqual({ section: 'tyres', page: 'catalogue', path: ['semi'], query: {} });
    expect(parseRoute('#/tyres/attack')).toEqual({ section: 'tyres', page: 'attack', path: [], query: {} });
    // The laps, the racing wet and what is no type at all are no page of the catalogue: the types' page sends such an address to the comparison.
    for (const hash of ['#/tyres/rain', '#/tyres/attack', '#/tyres/attack/winter', '#/tyres/none']) expect(TYRE_CATALOGUE.locate(parseRoute(hash)), hash).toBeNull();
    const entry = SECTIONS.find((s) => s.id === 'tyres')!;
    expect(entry.pages).toEqual([{ key: 'compare', href: '#/tyres' }, { key: 'catalogue', href: '#/tyres/street' }, { key: 'attack', href: '#/tyres/attack' }]);
    expect(SECTIONS.map((s) => s.id).indexOf('tyres')).toBe(SECTIONS.map((s) => s.id).indexOf('suspensions') + 1);
  });

  it('carries every control there and back, and a plain page carries nothing', () => {
    expect(Object.values(parseRoute(addressOf({ section: 'tyres', page: 'compare', path: [], query: queryOf(DEFAULT_STATE) })).query)).toEqual([]);
    expect(stateOf({})).toEqual(DEFAULT_STATE);
    const state: CompareState = { ...DEFAULT_STATE, car: 'tesla-model-3-lr-awd', types: ['slick', 'nordic', 'classic', 'offroad', 'street'], surface: 'snow', temperature: Celsius(-12), speed: KmPerH(38) };
    const back = parseRoute(addressOf({ section: 'tyres', page: 'compare', path: [], query: queryOf(state) }));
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

  it('opens on the car the visitor came from, and remembers another one picked there', () => {
    const civic = { car: 'civic-type-r-fk8' };
    expect(stateOf(civic).car).toBe('civic-type-r-fk8');
    expect(stateOf({ car: 'none' }).car).toBe(DEFAULT_STATE.car);
    // The page's first car needs its key beside another car's `car=`; the car come from needs none.
    for (const car of ['civic-type-r-fk8', DEFAULT_STATE.car, 'bmw-m3-e30']) {
      const { c } = queryOf(allowed({ ...DEFAULT_STATE, car: car as BodyCarId }), civic);
      expect(c, car).toBe(car === civic.car ? undefined : car);
      expect(stateOf({ ...civic, ...(c === undefined ? {} : { c }) }).car, car).toBe(car);
    }
  });

  it('opens on what it can read of a broken link', () => {
    expect(stateOf({ c: 'none', g: 'sand', t: 'none', y: '%%%' })).toEqual(DEFAULT_STATE);
    // The brakes' fifth road: in a bend it would tell no tyres apart.
    expect(stateOf({ g: 'gravel' })).toEqual(DEFAULT_STATE);
    expect(stateOf({ y: btoa('null') })).toEqual(DEFAULT_STATE);
    expect(stateOf({ y: btoa('{"temperature":900,"speed":"fast"}') })).toEqual({ ...DEFAULT_STATE, temperature: TEMPERATURE.max });
    expect(stateOf({ y: btoa('{"speed":1}') }).speed).toBe(SPEED.min);
  });

  it('walks every type, on its page and in the comparison, with its car and its road', () => {
    expect(TYRE_CATALOGUE.items().map((item) => item.id)).toEqual([...TYRE_IDS]);
    expect(OPEN_TYRE_PAGES).toEqual([...TYRE_IDS]);
    let first: TyreId = 'winter';
    const met: string[] = [];
    for (let i = 0; i < TYRE_IDS.length; i++) {
      const { next } = compareWalk(first, { c: 'tesla-model-3-lr-awd', g: 'snow', t: 'gone' });
      const route = parseRoute(next.href) as Route;
      expect(route.query).toMatchObject({ c: 'tesla-model-3-lr-awd', g: 'snow' });
      expect(parseRoute(compareWalk(route.query.t as TyreId, {}).prev.href)).toMatchObject({ query: { t: first } });
      met.push((first = route.query.t as TyreId));
    }
    expect(new Set(met)).toEqual(new Set(TYRE_IDS));
    for (const item of TYRE_CATALOGUE.items()) expect(TYRE_CATALOGUE.locate(parseRoute(item.href))).toEqual({ item: item.id });
  });
});

describe('the code of the settings', () => {
  const built: TyreSettings = {
    axle: 1, load: Newtons(5200), slip: Degrees(7.5), along: -12, camber: Degrees(-3), rubber: Celsius(95), rolls: KmPerH(95),
    temperature: Celsius(4), speed: KmPerH(71), water: Millimetres(6.5), front: Millimetres(20), rear: Millimetres(-10), profile: 1, pressure: BarDifference(-0.4), tread: Millimetres(3.4),
  };
  const bounds = { factory: factorySizes('porsche-718-cayman-gt4'), deepest: Millimetres(8), surface: 'wet' as const };

  it('goes there and back, says only what was changed and nothing as made', () => {
    expect(decode(encode(built)!)).toEqual(built);
    expect(encode(DEFAULT_SETTINGS)).toBeNull();
    expect(decode(undefined)).toEqual(DEFAULT_SETTINGS);
    for (const key of Object.keys(built) as (keyof TyreSettings)[]) {
      const one = { ...DEFAULT_SETTINGS, [key]: built[key] };
      expect(Object.keys(JSON.parse(Buffer.from(encode(one)!, 'base64url').toString()) as object)).toEqual([key]);
      expect(decode(encode(one)!)).toEqual(one);
    }
  });

  it('reads the links of before, and a stranger\'s as far as it can', () => {
    const of = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');
    expect(decode(of({ temperature: -12, speed: 38 }))).toEqual({ ...DEFAULT_SETTINGS, temperature: -12, speed: 38 });
    for (const junk of ['%%%', of(null), of([]), of('x'), of({ water: '8', front: null, tread: [], other: 1 })]) expect(decode(junk)).toEqual(DEFAULT_SETTINGS);
    expect(decode(of({ water: 99, pressure: -7, front: 13, profile: 0.4 }))).toEqual({ ...DEFAULT_SETTINGS, water: WATER.max, pressure: PRESSURE.min, front: 10, profile: 0 });
  });

  it('is taken to what the car, the tyre and the road allow, and then stays', () => {
    const wild: TyreSettings = { ...built, front: Millimetres(-40), rear: Millimetres(40), profile: 3, tread: Millimetres(9) };
    for (const car of COMPARE_CARS) for (const surface of ROAD_SURFACE_IDS) {
      const once = clamp(wild, { factory: factorySizes(car.id), deepest: Millimetres(7), surface });
      expect(clamp(once, { factory: factorySizes(car.id), deepest: Millimetres(7), surface }), car.id).toEqual(once);
      expect(once.water, surface).toBe(surface === 'wet' ? 6.5 : 0);
      expect(once.tread).toBeNull();
    }
    expect(clamp(built, bounds)).toEqual(built);
    // Narrower than the LuAZ's own there is no tyre of its diameter.
    expect(clamp({ ...built, front: Millimetres(-20) }, { ...bounds, factory: factorySizes('luaz-969m') }).front).toBe(0);
  });

  it('comes with what differs in the address', () => {
    for (const differ of DIFFERS) {
      const state = allowed({ ...DEFAULT_STATE, ...built, differ });
      const query = Object.fromEntries(Object.entries(queryOf(state)).filter((e): e is [string, string] => e[1] !== undefined));
      const back = parseRoute(formatRoute({ section: 'tyres', page: 'compare', path: [], query }));
      expect(stateOf(back.section === 'not-found' ? {} : back.query), differ).toEqual(state);
      expect(queryOf(allowed({ ...DEFAULT_STATE, differ })).x, differ).toBe(differ === 'type' ? undefined : differ);
    }
    expect(stateOf({ x: 'colour' }).differ).toBe('type');
  });
});

describe('five of one type', () => {
  const POOL = { water: Millimetres(8) };
  const limits = (c: Comparison): number[] => c.lanes.map((lane) => mpsToKmh(lane.limitSpeed));
  const rising = (v: readonly number[]): boolean => v.every((x, i) => i === 0 || x > v[i - 1]!);

  it('widths: five sizes around the factory one, which hold a little more on dry the wider they are, and less in water', () => {
    const dry = at({ differ: 'width', surface: 'dry' });
    expect(dry.lanes.map((lane) => lane.car.set.sizes.map((size) => size.widthMm))).toEqual([[225, 275], [235, 285], [245, 295], [265, 315], [285, 335]]);
    expect(dry.lanes[usualLane(dry.state)]!.car.set.sizes).toEqual(factorySizes(dry.state.car));
    expect(rising(limits(dry))).toBe(true);
    expect(limits(dry)[4]! - limits(dry)[0]!).toBeLessThan(3);
    const area = dry.lanes.map(({ patch }) => patch.length * patch.width);
    for (const a of area) expect(a / area[0]!).toBeCloseTo(1, 9);
    expect(reason(dry)).toContain('Площа плями в усіх однакова');

    const wet = at({ differ: 'width', ...POOL });
    expect(rising(limits(wet).reverse())).toBe(true);
    expect(rising(wet.lanes.map((lane) => Math.min(...lane.floats)).reverse())).toBe(true);
    expect(reason(wet)).toContain('ширша програє');
  });

  it('widths: there are five for every car, whatever bounds it', () => {
    for (const car of COMPARE_CARS) {
      const widths = laneWidths(factorySizes(car.id));
      expect(new Set(widths).size, car.id).toBe(5);
      expect(widths, car.id).toContain(0);
      expect(rising(widths), car.id).toBe(true);
    }
    expect(laneWidths(factorySizes('luaz-969m'))).toEqual([0, 10, 20, 30, 40]);
  });

  it('pressures: nothing for the limit without water, and in water the harder tyre floats later', () => {
    const film = at({ differ: 'pressure' });
    expect(new Set(limits(film)).size).toBe(1);
    expect(film.lanes.every((lane) => lane.outcome === 'holds')).toBe(true);
    expect(reason(film)).toContain('на стенді');
    const wet = at({ differ: 'pressure', ...POOL });
    expect(rising(limits(wet))).toBe(true);
    expect(rising(wet.lanes.map((lane) => Math.min(...lane.floats)))).toBe(true);
  });

  it('say of water only what it does: nothing while the grooves take it, and nothing of a slick\'s', () => {
    for (const water of [0.5, 1]) {
      expect(reason(at({ water: Millimetres(water) }))).toContain('вирішує гума');
      expect(reason(at({ differ: 'tread', water: Millimetres(water) }))).toContain('навіть стерті');
    }
    // All that float up together are named.
    expect(reason(at(POOL))).toContain('останніми зимові, шиповані');
    expect(reason(at({ differ: 'tread', ...POOL, types: typesOf('slick') }))).toContain('У сліка канавок немає');
    expect(reason(at({ differ: 'tread', water: Millimetres(10), types: typesOf('semi') }))).toContain('замало й нових канавок');
    expect(reason(at({ differ: 'tread', ...POOL }))).toContain('8 мм води відводять канавки');
  });

  it('do not send a visitor to a puddle for a difference a slick never has, nor call the same five both first and last', () => {
    for (const water of [0, 0.5, 8]) expect(reason(at({ differ: 'tread', water: Millimetres(water), types: typesOf('slick') }))).not.toContain('різниця з’явиться');
    expect(reason(at({ differ: 'tread', surface: 'ice', types: typesOf('slick') }))).toContain('канавок немає');
    const alike = at({ ...POOL, types: ['winter', 'studded', 'winter', 'studded', 'winter'] });
    expect(reason(alike)).toContain('усі спливають на');
  });

  it('do not promise more of a wide tyre on snow than anybody measured', () => {
    for (const surface of ['snow', 'ice'] as const) expect(reason(at({ differ: 'width', surface })), surface).toContain('модель не знає');
  });

  it('treads: from the new one to 1.6 mm, the worn one ahead a little on a dry road and afloat first in water', () => {
    expect(laneTreads('touring')).toEqual([8, 6.4, 4.8, 3.2, 1.6]);
    expect(new Set(limits(at({ differ: 'tread', surface: 'wet' }))).size).toBe(1);
    const dry = at({ differ: 'tread', surface: 'dry' });
    expect(rising(limits(dry))).toBe(true);
    // The Flat-Trac's tyre: a tenth more friction with 60 % of the tread gone, so the lane four fifths worn has 13 % more.
    expect(dry.lanes[4]!.friction / dry.lanes[0]!.friction).toBeCloseTo(1 + 0.8 / 6, 9);
    expect(reason(dry)).toContain('стерта шина тримає трохи більше');
    const wet = at({ differ: 'tread', water: Millimetres(5) });
    expect(rising(limits(wet).reverse())).toBe(true);
    expect(wet.lanes[0]!.outcome).toBe('holds');
    expect(wet.lanes[4]!.outcome).toBe('leaves');
    // Deeper water floats every worn one at a speed the new one still steers at.
    const deep = at({ differ: 'tread', ...POOL, speed: KmPerH(70) });
    expect(deep.lanes.map((lane) => lane.outcome)).toEqual(['leaves', 'floats', 'floats', 'floats', 'floats']);
  });

  it('go straight on once they float, and the page says so', () => {
    const c = at({ differ: 'width', ...POOL, speed: KmPerH(74) });
    expect(c.lanes.map((lane) => lane.outcome)).toEqual(['leaves', 'leaves', 'leaves', 'floats', 'floats']);
    const afloat = c.lanes[3]!;
    expect(afloat.limit).toBe(0);
    for (const wheel of afloat.wheels) expect(wheel).toMatchObject({ holds: 0 });
    // Straight on: its heading is still the one it came in with.
    const enters = placeOnPath(BEND.radius, Metres(0)).heading;
    expect(placeOnPath(afloat.radius, distanceAt(afloat, c.speed, afloat.ends)).heading).toBeCloseTo(enters, 2);
    expect(afloat.leaves).toBeGreaterThan(0);
    expect(afloat.offset).toBeLessThan(5);
    expect(verdict(c)).toContain('Спливли й поїхали прямо: 265\u00a0мм, 285\u00a0мм.');
    expect(verdict(at({ differ: 'tread', water: Millimetres(10), speed: KmPerH(90) }))).toContain('Спливли всі п’ять');
  });

  it('come in at the speed the best of them just holds, so that the difference is seen', () => {
    for (const differ of ['width', 'pressure', 'tread'] as const) for (const water of [0, 4, 8]) for (const car of ['porsche-718-cayman-gt4', 'luaz-969m'] as const) {
      const c = at({ differ, car, water: Millimetres(water) });
      expect(mpsToKmh(c.speed), `${differ} ${water}`).toBeCloseTo(c.telling, 9);
      expect(best(c).outcome, `${differ} ${water}`).toBe('holds');
    }
  });
});

describe('the chain of effects over the bend', () => {
  const chain = (change: Partial<CompareState>, control: Control | null = null) => {
    const c = at(change);
    return pickChain(c, control, tellingLane(c.state));
  };

  it('opens on a lane beside the usual one', () => {
    // A type brings its own depth of tread.
    expect(chain({}).changed).toEqual([{ of: 'type', before: 'touring', after: 'winter' }, { of: 'tread', before: 8, after: 9 }]);
    expect(chain({ differ: 'width' }).changed).toMatchObject([{ of: 'width', axle: 0 }, { of: 'width', axle: 1 }]);
    expect(chain({ differ: 'pressure' }).changed).toMatchObject([{ of: 'pressure' }]);
    expect(chain({ differ: 'tread' }).changed).toMatchObject([{ of: 'tread', before: 8, after: 1.6 }]);
  });

  it('follows the control touched last from what the car was made with, until it is back there', () => {
    const changes: Partial<Record<Control, Partial<CompareState>>> = {
      temperature: { temperature: Celsius(5) }, water: { water: Millimetres(6) }, front: { front: Millimetres(20) }, rear: { rear: Millimetres(-10) },
      pressure: { pressure: BarDifference(0.4) }, tread: { tread: Millimetres(4) }, surface: { surface: 'snow' },
    };
    for (const [control, change] of Object.entries(changes)) {
      const { changed } = chain(change, control as Control);
      expect(changed[0]!.of, control).toBe(control === 'front' || control === 'rear' ? 'width' : control);
      // Snow is no warmer than 0 °C, so it brings its temperature along.
      expect(changed.length, control).toBe(control === 'surface' ? 2 : 1);
      expect(chain({}, control as Control).changed[0]!.of, control).toBe(control === 'surface' ? 'surface' : 'type');
    }
  });

  it('names whose tyres it tells of where five types stand beside them, unless it is the types it tells of', () => {
    const cold = at({ temperature: Celsius(0) });
    expect(typeOfChain(cold, pickChain(cold, 'temperature', 2))).toBe('touring');
    expect(typeOfChain(cold, pickChain(cold, null, 2))).toBeNull();
    const wide = at({ differ: 'width', temperature: Celsius(0) });
    expect(typeOfChain(wide, pickChain(wide, 'temperature', 3))).toBeNull();
  });

  it('is told in one line, signed, and says where a change works', () => {
    expect(chainText(chain({ front: Millimetres(20) }, 'front'))).toBe('+20 мм → пляма −7,5 % → тертя +1,1 % → спливає на 3,8 % раніше');
    expect(chainNote(chain({ front: Millimetres(20) }, 'front'))).toContain('Калюжа 8 мм');
    expect(chainNote(chain({ differ: 'tread' }))).toContain('без калюж');
    expect(chainNote(chain({ surface: 'snow', temperature: Celsius(-9) }, 'temperature'))).toContain('не враховує');
    // Afloat in a puddle: neither is there no water, nor does the model not know.
    expect(chainNote(chain({ differ: 'tread', water: Millimetres(8), speed: KmPerH(90) }))).toContain('вже спливли');
    // The puddle is named wherever floating is told of, in the second place too.
    expect(chainNote(chain({}))).toContain('Калюжа 8 мм');
  });

  it('gives no per cent of nothing: a tyre that was afloat and is no more', () => {
    const text = chainText(chain({ water: Millimetres(8), speed: KmPerH(82), pressure: BarDifference(0.6) }, 'pressure'));
    expect(text).toContain('тертя було 0');
    expect(text).not.toContain('100');
  });
});

describe('the chart of the water', () => {
  it('passes through the five cars at every depth, and nobody holds the bend faster than the tyres float', () => {
    const curves = waterCurves(at({ differ: 'tread', surface: 'dry' }).state);
    const c = at({ differ: 'tread', water: Millimetres(6) });
    c.lanes.forEach((lane, i) => expect(curves[i]!.holds[12]).toBeCloseTo(mpsToKmh(lane.limitSpeed), 1));
    for (const { holds, floats } of curves) holds.forEach((v, k) => expect(v).toBeLessThan(floats[k]!));
  });

  it('marks only tests that name the depth', () => {
    expect(floatTests('touring').map(({ test, water }) => [test.id, water])).toEqual([['tcs26-aquaplaning', 8]]);
    expect(floatTests('allseason').map(({ test, water }) => [test.id, water])).toEqual([['sa20-aquaplaning', 9]]);
    expect(floatTests('winter')).toEqual([]);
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
    expect(verdict(at())).toBe('Найшвидші тут літні звичайні: до 75 км/год. Винесло з дороги: зимові, шиповані. Втрималися: літні звичайні, всесезонні, напівсліки.');
    expect(verdict(at({ temperature: Celsius(0) }))).toMatch(/^Найшвидші тут зимові: до 73/);
    // The fastest are those the tables give the highest number, whatever its hidden tenths: 72.2 and 72.8 are both «72».
    for (const surface of ['dry', 'wet', 'snow', 'ice'] as const)
      for (let road = -20; road <= 45; road += 1) {
        const c = at({ surface, temperature: Celsius(road) });
        const limits = c.lanes.map((lane) => Number(limitText(lane, 'type')));
        const top = Math.max(...limits);
        const said = verdict(c).match(/^Найшвидші тут (.+?): до (\d+)/)!;
        expect(Number(said[2]), `${surface} ${road}`).toBe(top);
        expect(said[1]!.split(', '), `${surface} ${road}`).toHaveLength(limits.filter((v) => v === top).length);
      }
    // Where the lanes differ by their size the sentence under it tells who gains.
    expect(verdict(at({ differ: 'width' }))).not.toContain('Найшвидші');
    expect(verdict(at({ speed: KmPerH(30) }))).toContain('всі п’ять');
    expect(verdict(at({ speed: SPEED.max }))).toContain('ніхто');
  });

  it('say that a dry road does not bring the winter tyre back even in frost, only a cold wet one and snow do', () => {
    const says = reason(at({ surface: 'dry', temperature: Celsius(-10) }));
    for (const word of ['Навіть у мороз на сухому асфальті зимові не виходять уперед', 'мокрій', 'снігу']) expect(says).toContain(word);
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
      if (/попереду (зимових|звичайних літніх)/.test(says)) {
        expect(Number(figures[0]!.replace(',', '.')), `${t} °C`).toBeGreaterThan(Number(figures[1]!.replace(',', '.')));
        expect(Number(road), `${t} °C`).not.toBe(t);
      } else expect(road, `${t} °C`).toBe(String(t));
    }
  });
});

describe('the claims about the weather', () => {
  it('call the change of places on a wet road the model\'s, between the two roads of the test', () => {
    expect(WET_CHANGE.tested).toEqual([7, 16]);
    expect(WET_CHANGE.model).toBeGreaterThan(WET_CHANGE.tested[0]);
    expect(WET_CHANGE.model).toBeLessThan(WET_CHANGE.tested[1]);
    for (const road of [0, 10, 20]) expect(reason(at({ temperature: Celsius(road) }))).toContain(`У моделі вони міняються місцями біля ${WET_CHANGE.model}\u00a0°C`.replace('\u00a0', ' '));
  });

  it('say that a summer tyre of another test ahead of the winter one in the cold is only the model\'s', () => {
    // A little below the crossing of the ordinary summer tyre the street one is level with the winter tyre already.
    const cold = at({ temperature: Celsius(10), types: typesOf('street') });
    expect(reason(cold)).toContain('в моделі дорожні не поступаються тут зимовим, не доведено');
    for (const says of [reason(at({ temperature: Celsius(0) })), reason(at({ temperature: Celsius(20), types: typesOf('street') }))]) expect(says).not.toContain('не доведено');
  });

  it('call a figure an estimate wherever its curve is one', () => {
    for (const [road, estimate] of [[0, true], [7, false], [16, false], [20, true]] as const) expect(reason(at({ temperature: Celsius(road) })).includes('(оцінка)'), `${road} °C`).toBe(estimate);
    expect(reason(at({ surface: 'ice' }))).toContain('(оцінка)');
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
        expect(pointCardHtml(point)).toContain(`href="${url}"`);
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

  it('puts the types of the comparison side by side there, on the same car and road', () => {
    const lanes = (state: CompareState) => lanesOf(comparisonFromQuery(parseRoute(stopOfTypesHref(state, brakes(['stop']))!).query));
    expect(lanes({ ...DEFAULT_STATE, surface: 'snow' }).map((l) => [l.car, l.tyre, l.surface])).toEqual(DEFAULT_STATE.types.slice(0, 4).map((type) => [DEFAULT_STATE.car, type, 'snow']));
    // Nothing of the types to compare, or no brakes of this car on that page: the first type and the road go along.
    expect(stopOfTypesHref({ ...DEFAULT_STATE, differ: 'width' }, brakes(['stop']))).toBe(stopHref(DEFAULT_STATE, brakes(['stop'])));
    expect(new Set(lanes({ ...DEFAULT_STATE, car: 'civic-type-r-fk8' }).map((l) => l.tyre))).toEqual(new Set([DEFAULT_STATE.types[0]]));
    expect([...STOP_CARS].sort()).toEqual(Object.values(BRAKE_PAGE_CAR).sort());
  });
});
