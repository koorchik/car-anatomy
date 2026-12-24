// Drill-down and the way back (the whole-car plan, navigation): every system of every overview car leads into its
// section's page with this car (`car=`), and «← До авто» from that page, even after the page rewrote its address,
// brings the same system back into focus.

import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { drivelineJump } from '../src/car-designer/routes.ts';
import { encodeBuild } from '../src/car-designer/codec.ts';
import { cameFromCar, forgetHeldBuild, keepBuild } from '../src/car-designer/store.ts';
import { encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { factoryDesign } from '../src/drive-layout/designer/constraints.ts';
import { designFromPath } from '../src/ui/drivetrains/designer/route.ts';
import { BRAKE_PAGE_CAR } from '../src/data/brake-links.ts';
import { BRAKE_RECORDS, brakesOf } from '../src/data/brake-records.ts';
import { CARS, carById } from '../src/data/cars.ts';
import { suspensionCarLink } from '../src/data/suspension-links.ts';
import { SUSPENSION_PAGES } from '../src/data/suspensions.ts';
import { steeringCar } from '../src/suspension-designer/steering-cars.ts';
import { carOfDesign, designStart } from '../src/ui/suspension-designer/starts.ts';
import { choiceOf } from '../src/ui/suspensions/pages.ts';
import { pageScenesOf, scenesOf } from '../src/ui/suspensions/scenes.ts';
import { chosenCarPages, OTHER_LINKS } from '../src/shell/car-pages.ts';
import { backLabel, backToCar, menuItems, onCar } from '../src/shell/menu-model.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { pageHasCar, pageShown, SECTIONS } from '../src/shell/registry.ts';
import { Router } from '../src/shell/router.ts';
import { formatRoute, parseRoute, type Route } from '../src/shell/routes.ts';
import { OVERVIEW_CARS, OVERVIEW_LINKS } from '../src/ui/car/overview-cars.ts';
import { compareCarOf } from '../src/ui/drivetrains/race.ts';
import { layoutOfRoute } from '../src/ui/drivetrains/pages.ts';
import { readPatch } from '../src/ui/tyres/patch-reading.ts';
import { patchStateOf } from '../src/ui/tyres/patch-state.ts';
import { BRAKE_PAGE_OF_CAR, CAR_SYSTEMS, drillTarget, focusForRoute, isCarSystem, returnFocus, type PageShown } from '../src/vehicle/car-systems.ts';

const shown: PageShown = (section, page, car) => pageShown(section, page) && (car === undefined || pageHasCar(section, page, car));
const cases = OVERVIEW_CARS.flatMap((carId) => CAR_SYSTEMS.map((system) => [carId, system] as const));

describe('what the menu knows of a car without its record', () => {
  it.each(OVERVIEW_LINKS)('$id is as its record has it', (link) => {
    const { id, name, engine, gearbox, suspension, drive, tyre } = carById(link.id)!;
    expect(link).toEqual({ id, name, engine, gearbox, suspension, drive, tyre: { id: tyre.id } });
  });

  it.each(OTHER_LINKS)('$id, which the overview has not, is as its record has it', (link) => {
    const { id, engine, gearbox, suspension, drive, tyre } = carById(link.id)!;
    expect(link).toEqual({ id, engine: engine.startsWith('design:') ? 'design:' : engine, gearbox, suspension, drive, tyre: { id: tyre.id } });
  });

  it('has every car of the site', () => {
    expect([...OVERVIEW_LINKS, ...OTHER_LINKS].map((car) => car.id).sort()).toEqual(Object.keys(CARS).sort());
  });

  it('is enough for the way back: no other car has suspension pages of its own', () => {
    expect(Object.values(CARS).filter((car) => car.suspension && !OVERVIEW_CARS.includes(car.id)).map((car) => car.id)).toEqual([]);
  });
});

/** The system the overview brings back after «← До авто» from `hash`, having gone in from `came`. */
const back = (hash: string, carId: string, came: string): string | null => {
  const href = backToCar(parseRoute(hash));
  if (!href) return null;
  const route = parseRoute(href);
  expect(route.section).toBe('car');
  expect(route.path[0]).toBe(carId);
  const asked = route.query.focus;
  expect(isCarSystem(asked)).toBe(true);
  return returnFocus(carById(carId)!, asked as never, came as never, shown, parseRoute(hash));
};

describe('the overview drills into the sections', () => {
  it.each(cases)('%s: %s leads to a page of its section with this car', (carId, system) => {
    const car = carById(carId)!;
    const target = drillTarget(car, system, shown);
    // The body has no section, and a car no brakes' page stands on keeps the card of its brakes alone.
    if (system === 'body' || (system === 'brakes' && !brakesOf(carId))) {
      expect(target).toBeNull();
      return;
    }
    expect(target, system).not.toBeNull();
    const route = parseRoute(formatRoute({ ...target!, path: target!.path }));
    expect(route.section).toBe(target!.section);
    expect(route.page).toBe(target!.page);
    expect(route.query.car).toBe(carId);
    // A suspension page shows only the real cars it lists: an id it does not know would open its typical axle.
    if (target!.section === 'suspensions' && target!.path.length > 1) expect(suspensionCarLink(target!.path[0]!, carId), target!.path.join('/')).toBeDefined();
  });

  it('leads to the layout’s own page when that page does not list the car', () => {
    const civic = carById('civic-type-r-fk8')!;
    const without: PageShown = (section, page, car) => car === undefined && pageShown(section, page);
    for (const system of ['front-suspension', 'rear-suspension'] as const) {
      const target = drillTarget(civic, system, without)!;
      expect(target.path).toEqual([system === 'front-suspension' ? civic.suspension!.front : civic.suspension!.rear]);
      expect(target.query.car).toBe(civic.id);
      expect(back(formatRoute(target), civic.id, system)).toBe(system);
    }
  });

  // The whole-car plan's table: the steering leads to the steering scene (stage P13) on the page of the car's front
  // suspension.
  it.each(OVERVIEW_CARS)('%s: the steering opens its scene on the front page, which has it', (carId) => {
    const car = carById(carId)!;
    const target = drillTarget(car, 'steering', shown)!;
    expect(target.path[0]).toBe(car.suspension!.front);
    expect(target.query.s).toBe('steering');
    const page = SUSPENSION_PAGES.find((p) => p.id === target.path[0])!;
    const pageCar = page.cars.find((c) => c.link.car === target.path[1]) ?? null;
    expect(scenesOf(pageScenesOf(page), steeringCar(page, pageCar) !== null), page.id).toContain('steering');
    expect(focusForRoute(parseRoute(formatRoute(target)), car)).toBe('steering');
  });

  it.each(OVERVIEW_CARS)('%s: the wheels open the page of its own tyre, on this very car (stage T3b)', (carId) => {
    const car = carById(carId)!;
    const target = drillTarget(car, 'wheels', shown)!;
    expect(formatRoute(target)).toBe(`#/tyres/${car.tyre.id}?s=patch&c=${carId}&car=${carId}`);
    const state = patchStateOf(car.tyre.id, target.query);
    expect(state.car).toBe(carId);
    expect(readPatch(state).size).toMatchObject({ rimIn: Number(/R\s?(\d+)/.exec(car.tyre.size)![1]) });
    expect(focusForRoute(parseRoute(formatRoute(target)), car)).toBe('wheels');
    // Until the tyres have that page there is no way in, and the card says so by itself.
    expect(drillTarget(car, 'wheels', (section, ...rest) => section !== 'tyres' && shown(section, ...rest))).toBeNull();
  });

  it.each(cases)('%s: %s comes back into focus through «← До авто»', (carId, system) => {
    const target = drillTarget(carById(carId)!, system, shown);
    if (!target) return;
    const hash = formatRoute(target);
    expect(back(hash, carId, system)).toBe(system);
  });

  it.each(cases)('%s: %s comes back into focus after the page rewrote its address', (carId, system) => {
    const target = drillTarget(carById(carId)!, system, shown);
    if (!target) return;
    // A page adds its own keys (a mode, a view, a slider's value) and may drop the layer the overview turned on.
    const { l: _layer, ...rest } = target.query;
    for (const query of [{ ...target.query, v: 'mech', m: 'dyno' }, { ...rest, x: '1' }]) {
      expect(back(formatRoute({ ...target, query }), carId, system)).toBe(system);
    }
  });

  it('names the page’s own system when the visitor did not come from the overview', () => {
    const civic = carById('civic-type-r-fk8')!;
    expect(focusForRoute(parseRoute('#/engines/i4/civic-type-r-k20c1?car=civic-type-r-fk8&l=coolant'), civic)).toBe('cooling');
    expect(focusForRoute(parseRoute('#/engines/i4/civic-type-r-k20c1?car=civic-type-r-fk8&l=coolant,oil'), civic)).toBe('engine');
    expect(focusForRoute(parseRoute('#/sump/i4?car=civic-type-r-fk8'), civic)).toBe('oil');
    expect(focusForRoute(parseRoute(`#/suspensions/${civic.suspension!.rear}?car=civic-type-r-fk8`), civic)).toBe('rear-suspension');
    // A layer the engines do not have is no layer: not a key the object inherits.
    expect(focusForRoute(parseRoute('#/engines/i4/civic-type-r-k20c1?car=civic-type-r-fk8&l=toString'), civic)).toBe('engine');
    // The front page's own scenes name their systems; the rear page stays the rear suspension whatever its scene.
    expect(focusForRoute(parseRoute(`#/suspensions/${civic.suspension!.front}/${civic.id}?car=${civic.id}&s=steering`), civic)).toBe('steering');
    // The old address of the tyre's scene is the tyres' now, whichever page it stood on.
    for (const page of [civic.suspension!.front, civic.suspension!.rear]) expect(focusForRoute(parseRoute(`#/suspensions/${page}/${civic.id}?car=${civic.id}&s=tyre`), civic)).toBe('wheels');
    expect(focusForRoute(parseRoute(`#/suspensions/${civic.suspension!.front}/${civic.id}?car=${civic.id}&s=roll`), civic)).toBe('front-suspension');
    expect(focusForRoute(parseRoute(`#/suspensions/${civic.suspension!.front}/${civic.id}?car=${civic.id}&s=toString`), civic)).toBe('front-suspension');
    expect(focusForRoute(parseRoute(`#/suspensions/${civic.suspension!.rear}/${civic.id}?car=${civic.id}&s=steering`), civic)).toBe('rear-suspension');
    expect(back('#/designer?car=civic-type-r-fk8', civic.id, 'gearbox')).toBe('engine');
  });
});

describe('the remembered system', () => {
  it('counts only on the way back from a page of this car', () => {
    const civic = carById('civic-type-r-fk8')!;
    const engine = `#/engines/${civic.engine}`;
    // Went in from the cooling, came back, then reached the engine's page through the menu: «На авто» names the engine.
    const on = onCar(parseRoute(engine))!;
    expect(returnFocus(civic, parseRoute(on.href).query.focus as never, 'cooling', shown, parseRoute(engine))).toBe('engine');
    // A link from elsewhere, a chip on the overview itself and a first load name the address's own system.
    expect(returnFocus(civic, 'engine', 'cooling', shown, parseRoute('#/car/civic-type-r-fk8?focus=cooling'))).toBe('engine');
    expect(returnFocus(civic, 'engine', 'cooling', shown, null)).toBe('engine');
    // Back from the engine's page with the cooling layer turned off there.
    expect(returnFocus(civic, 'engine', 'cooling', shown, parseRoute(`${engine}?car=${civic.id}`))).toBe('cooling');
    // Went in from the front suspension and turned the page to its steering scene, or the other way round.
    const front = `#/suspensions/${civic.suspension!.front}/${civic.id}?car=${civic.id}`;
    expect(returnFocus(civic, 'steering', 'front-suspension', shown, parseRoute(`${front}&s=steering`))).toBe('front-suspension');
    expect(returnFocus(civic, 'front-suspension', 'steering', shown, parseRoute(`${front}&s=roll`))).toBe('steering');
  });
});

describe('«На авто»', () => {
  it.each(OVERVIEW_CARS)('%s: the pages of its engine variant and suspensions lead to it', (carId) => {
    const car = carById(carId)!;
    const hashes = [`#/engines/${car.engine}`, ...(car.suspension ? [`#/suspensions/${car.suspension.front}/${car.id}`, `#/suspensions/${car.suspension.rear}/${car.id}`] : [])];
    for (const hash of hashes) {
      const on = onCar(parseRoute(hash));
      expect(on?.name, hash).toBe(car.name);
      const route = parseRoute(on!.href);
      expect(route.section).toBe('car');
      expect(route.path[0]).toBe(carId);
      expect(route.query.focus).toBe(focusForRoute(parseRoute(hash), car));
    }
  });

  it('gives way to «← До авто» when the visitor came from the car, and says nothing on a page of no car', () => {
    expect(onCar(parseRoute('#/engines/i4/civic-type-r-k20c1?car=civic-type-r-fk8'))).toBeNull();
    expect(onCar(parseRoute('#/engines/i4'))).toBeNull();
    expect(onCar(parseRoute('#/engines/v8-cross'))).toBeNull();
  });
});

describe('the final drive and the halfshafts (stage V11a)', () => {
  /** The layout of every overview car, in the plan's words: a new car of the overview joins this list. */
  const LAYOUTS: Record<string, string> = {
    'civic-type-r-fk8': 'fwd',
    'bmw-m3-e30': 'fr',
    'porsche-718-cayman-gt4': 'mr',
    'porsche-911-carrera-t-992': 'rr',
    'subaru-wrx-sti-va': 'centre-lsd',
  };

  it('know the layout of every car of the overview', () => {
    expect(Object.keys(LAYOUTS).sort()).toEqual([...OVERVIEW_CARS].sort());
  });

  it.each(OVERVIEW_CARS)('%s: lead to the page of its layout, which shows this very car, and come back', (carId) => {
    const car = carById(carId)!;
    for (const system of ['final-drive', 'halfshafts'] as const) {
      const target = drillTarget(car, system, shown)!;
      expect([target.section, ...target.path], system).toEqual(['drivetrains', LAYOUTS[carId]]);
      expect(pageHasCar('drivetrains', target.path[0]!, carId)).toBe(true);
      const hash = formatRoute(target);
      expect(layoutOfRoute(parseRoute(hash))).toEqual({ id: LAYOUTS[carId], car: carId });
      // Back from the page itself, from another of its scenes, from the next layout and from the comparison.
      const other = LAYOUTS[carId] === 'mr' ? 'rr' : 'mr';
      for (const from of [hash, `${hash}&s=flow`, `#/drivetrains/${other}?car=${carId}`, `#/drivetrains?car=${carId}`]) expect(back(from, carId, system), from).toBe(system);
    }
  });

  it.each(OVERVIEW_CARS)('%s: the gearbox keeps the page of the gearbox, when it has one', (carId) => {
    const car = carById(carId)!;
    const target = drillTarget(car, 'gearbox', shown)!;
    expect([target.section, ...target.path].join('/')).toBe(car.gearbox && pageShown('gearboxes', car.gearbox.split('/')[0]!) ? `gearboxes/${car.gearbox}` : `drivetrains/${LAYOUTS[carId]}`);
  });

  it('fall back to the gearbox and the driven axle’s suspension while the layout has no page', () => {
    const e30 = carById('bmw-m3-e30')!;
    const without: PageShown = (section, page, car) => section !== 'drivetrains' && shown(section, page, car);
    expect(drillTarget(e30, 'final-drive', without)!.path).toEqual(['manual-rwd']);
    expect(drillTarget(e30, 'halfshafts', without)!.path[0]).toBe(e30.suspension!.rear);
  });

  it('come back from the differential page too, where the E30’s layout leads on, and that page names its car by itself', () => {
    for (const system of ['final-drive', 'halfshafts'] as const) expect(back('#/gearboxes/differential?car=bmw-m3-e30', 'bmw-m3-e30', system)).toBe(system);
    const on = onCar(parseRoute('#/gearboxes/differential'))!;
    expect(on.name).toBe(carById('bmw-m3-e30')!.name);
    expect(parseRoute(on.href).query.focus).toBe('final-drive');
  });
});

describe('the brakes (stage B7c)', () => {
  it('know the same page of a car as the section does', () => {
    expect(BRAKE_PAGE_OF_CAR).toEqual(Object.fromEntries(Object.entries(BRAKE_PAGE_CAR).map(([page, car]) => [car, page])));
    for (const { car, page } of BRAKE_RECORDS) expect(BRAKE_PAGE_OF_CAR[car]).toBe(page);
  });

  it.each([['porsche-718-cayman-gt4', 'fixed'], ['bmw-m3-e30', 'floating']])('%s: lead to its own page and come back, whatever the visitor opened there', (carId, page) => {
    const target = drillTarget(carById(carId)!, 'brakes', shown)!;
    expect(formatRoute(target)).toBe(`#/brakes/${page}?car=${carId}`);
    for (const from of [`#/brakes/${page}?car=${carId}`, `#/brakes/${page}?s=balance&car=${carId}`, `#/brakes/drum?car=${carId}`, `#/brakes?car=${carId}`]) expect(back(from, carId, 'brakes'), from).toBe('brakes');
    // Reached some other way, the page names its car by itself.
    const on = onCar(parseRoute(`#/brakes/${page}`))!;
    expect(on.name).toBe(carById(carId)!.name);
    expect(parseRoute(on.href).query.focus).toBe('brakes');
  });

  it('say nothing of a car on a page whose car the overview does not have', () => {
    for (const page of ['drum', 'blended']) expect(onCar(parseRoute(`#/brakes/${page}`)), page).toBeNull();
  });

  it('keep the card alone while the section is not there', () => {
    const without: PageShown = (section, page, car) => section !== 'brakes' && shown(section, page, car);
    expect(drillTarget(carById('bmw-m3-e30')!, 'brakes', without)).toBeNull();
  });
});

describe('the WRX STI and the page of its layout (stages C8b and V7a)', () => {
  const sti = carById('subaru-wrx-sti-va')!;

  it('takes its gearbox, its three differentials and its propshaft to the page of its layout', () => {
    for (const system of ['gearbox', 'final-drive', 'halfshafts'] as const) {
      const target = drillTarget(sti, system, shown)!;
      expect(target.section, system).toBe('drivetrains');
      expect(target.path, system).toEqual(['centre-lsd']);
      expect(target.query.car).toBe(sti.id);
      // «← До авто» from there brings back the system the visitor went in from.
      expect(back(formatRoute(target), sti.id, system), system).toBe(system);
    }
    // The engine and the rear double wishbones lead to their own pages.
    expect(drillTarget(sti, 'engine', shown)!.path).toEqual(['b4']);
    expect(drillTarget(sti, 'rear-suspension', shown)!.path[0]).toBe('double-wishbone');
  });

  it('is the car «На авто» names on that page, with or without its id, and at the address the page had', () => {
    for (const hash of ['#/drivetrains/centre-lsd', `#/drivetrains/centre-lsd/${sti.id}`, '#/gearboxes/awd', `#/gearboxes/awd/${sti.id}`]) {
      const on = onCar(parseRoute(hash));
      expect(on?.name, hash).toBe(sti.name);
      // The page is about what shares the torque out, whatever system the visitor came for.
      expect(parseRoute(on!.href).query.focus).toBe('final-drive');
    }
    // Another car of the page is that car's, which the overview has not.
    expect(onCar(parseRoute('#/drivetrains/centre-lsd/audi-q5-8r'))).toBeNull();
    // The GR Yaris and the Land Cruiser are no cars of the overview.
    for (const page of ['hang-on', 'full-time']) expect(onCar(parseRoute(`#/drivetrains/${page}`)), page).toBeNull();
  });
});

describe('the drivetrain designer and the way back (stage V9c)', () => {
  it.each(OVERVIEW_CARS)('%s: opened from the car it comes back to the final drive', (carId) => {
    expect(back(`#/drivetrains/designer/from/${carId}?car=${carId}`, carId, 'final-drive')).toBe('final-drive');
    // The page writes its design into the address over the one it was opened with.
    const code = encodeDriveline(factoryDesign(carId));
    expect(back(`#/drivetrains/designer/${code}?car=${carId}`, carId, 'halfshafts')).toBe('halfshafts');
  });

  it.each(OVERVIEW_CARS)('%s: opened from the car builder it goes back to the build', (carId) => {
    const target = drivelineJump(evaluateBuild(factoryBuild(carId)))!;
    const route = parseRoute(formatRoute(target as Route));
    expect(route).toMatchObject({ section: 'drivetrains', page: 'designer', query: { car: carId, ret: 'car' } });
    expect(designFromPath(route.path)).toEqual(factoryDesign(carId));
    expect(cameFromCar(route)).toBe(true);
    expect(backLabel(route)).toBe('← До конструктора авто');
    expect(parseRoute(backToCar(route)!)).toMatchObject({ section: 'car', page: 'designer', path: [] });
  });
});

describe('the chosen car stays chosen (stage X10)', () => {
  const items = (hash: string) => menuItems(SECTIONS, parseRoute(hash), (link) => link, chosenCarPages);
  const itemHref = (hash: string, id: string): string => items(hash).find((item) => item.id === id)!.href!;
  const tabHref = (hash: string, id: string, key: string): string => items(hash).find((item) => item.id === id)!.tabs.find((tab) => tab.key === key)!.href;

  it('drills into the axle the card is about, on a page with both of the car’s', () => {
    const cayman = carById('porsche-718-cayman-gt4')!;
    for (const [system, end] of [['front-suspension', 'F'], ['rear-suspension', 'R'], ['steering', 'F']] as const) {
      const target = drillTarget(cayman, system, shown)!;
      const choice = choiceOf(target.path, target.query);
      expect(choice.car?.link.car).toBe(cayman.id);
      expect(choice.car?.link.end, system).toBe(end);
    }
  });

  it.each(OVERVIEW_CARS)('%s: the front card opens the front axle and the rear card the rear, wherever a page has them', (carId) => {
    const car = carById(carId)!;
    for (const [system, end] of [['front-suspension', 'F'], ['rear-suspension', 'R']] as const) {
      const target = drillTarget(car, system, shown)!;
      const choice = choiceOf(target.path, target.query);
      if (target.path.length > 1) expect(choice.car!.link.end, system).toBe(end);
    }
    // A page with both axles of an overview car opens on the rear: the way back from a bare address counts on it.
    if (car.suspension!.front === car.suspension!.rear) expect(suspensionCarLink(car.suspension!.front, carId)?.end).toBe('R');
  });

  it.each(OVERVIEW_CARS.flatMap((carId) => CAR_SYSTEMS.map((system) => [carId, system] as const)))('%s: from %s «✎ Змінити в конструкторі» keeps the car', async (carId, system) => {
    const target = drillTarget(carById(carId)!, system, shown);
    if (!target) return;
    const entry = SECTIONS.find((s) => s.id === target.section)!;
    const win = { location: { hash: formatRoute(target), origin: '', pathname: '/', search: '', replace: () => undefined }, history: { replaceState: () => undefined } };
    const router = new Router(() => win);
    const { nav } = itemNavModel(entry, await entry.catalogue(), parseRoute(formatRoute(target)), (hash) => router.link(hash));
    // A gearbox the designer cannot copy has no link at all; every link there is names its start and the car.
    if (!nav?.designer) return void expect(target.section).not.toBe('suspensions');
    const designer = parseRoute(nav.designer.href);
    expect(designer.query.car).toBe(carId);
    expect(designer.path[0]).toBe('from');
    if (target.section === 'engines') expect(designer.path.slice(1).join('/')).toBe(carById(carId)!.engine);
    if (target.section === 'drivetrains' || target.section === 'suspensions') expect(designer.path[1]).toBe(carId);
    if (target.section === 'suspensions') {
      const start = designStart(designer.path[1]!)!;
      expect(start.design.car).toBe(carId);
      expect(carOfDesign(start.design)).toEqual({ name: carById(carId)!.name, changed: false });
    }
  });

  it('comes back to the axle the visitor looked at last, and to the wheels from the tyre', () => {
    const cayman = carById('porsche-718-cayman-gt4')!;
    const page = `#/suspensions/macpherson/${cayman.id}`;
    const back = (hash: string, came: Parameters<typeof returnFocus>[2]) => {
      const from = parseRoute(`${hash}${hash.includes('?') ? '&' : '?'}car=${cayman.id}`);
      return returnFocus(cayman, parseRoute(backToCar(from)!).query.focus as never, came, shown, from);
    };
    expect(back(`${page}?axle=front`, 'front-suspension')).toBe('front-suspension');
    expect(back(`${page}?axle=rear`, 'front-suspension')).toBe('rear-suspension');
    expect(back(`${page}?axle=front`, 'rear-suspension')).toBe('front-suspension');
    expect(back(`${page}?axle=rear`, 'wheels')).toBe('rear-suspension');
    // A scene of the whole car on the way is no change of the axle; an old link to the tyre is still about the wheels.
    expect(back(`${page}?s=steering&axle=rear`, 'rear-suspension')).toBe('rear-suspension');
    expect(back(`${page}?s=tyre`, null)).toBe('wheels');
    expect(back(page, null)).toBe('rear-suspension');
  });

  it('takes the car along to a page that has nothing of it, so the section after it still knows the car', () => {
    for (const carId of OVERVIEW_CARS) {
      for (const item of items(`#/car/${carId}`)) {
        if (item.id === 'car') continue;
        for (const href of [item.href!, ...item.tabs.map((tab) => tab.href)]) {
          expect(parseRoute(href).query.car, href).toBe(carId);
          expect(itemHref(href, 'suspensions'), href).toBe(itemHref(`#/car/${carId}`, 'suspensions'));
        }
      }
      expect(tabHref(`#/car/${carId}`, 'engines', 'cylinder')).toBe(`#/cylinder/${carById(carId)!.engine}?car=${carId}`);
    }
    // The comparison of the drives takes the car the visitor came with (compareCarOf).
    expect(compareCarOf(parseRoute(tabHref('#/car/bmw-m3-e30', 'drivetrains', 'compare')).query)).toBe('bmw-m3-e30');
  });

  it('leads every item of the menu to the chosen car’s page of the section', () => {
    for (const carId of OVERVIEW_CARS) {
      const car = carById(carId)!;
      for (const from of [`#/brakes?car=${carId}`, `#/car/${carId}?m=lift`]) {
        for (const [id, system] of [['engines', 'engine'], ['gearboxes', 'gearbox'], ['drivetrains', 'final-drive'], ['suspensions', 'front-suspension']] as const) {
          const target = drillTarget(car, system, shown)!;
          // The WRX STI's gearbox has no page of its own yet: its section opens as it always does.
          const href = target.section === id ? formatRoute(target) : `${SECTIONS.find((s) => s.id === id)!.pages![0]!.href}?car=${carId}`;
          expect(itemHref(from, id), `${from}: ${id}`).toBe(href);
        }
        expect(itemHref(from, 'car')).toBe(`#/car/${carId}`);
        expect(tabHref(from, 'engines', 'sump')).toBe(formatRoute(drillTarget(car, 'oil', shown)!));
      }
    }
  });

  it('leads the menu where it always led without a car, and past a car the site does not have', () => {
    const plain = items('#/brakes').map((item) => item.href);
    expect(plain.length).toBeGreaterThan(5);
    expect(plain).toEqual(items('#/brakes').map((item) => item.id).map((id) => SECTIONS.find((s) => s.id === id)!.pages![0]!.href));
    for (const car of ['no-such-car', 'constructor']) expect(items(`#/brakes?car=${car}`).map((item) => item.href), car).toEqual(plain);
    // A designed engine (the LuAZ's) has no page of the catalogue: the section opens as it always does.
    expect(itemHref('#/drivetrains?car=luaz-969m', 'engines')).toBe(`${SECTIONS[0]!.pages![0]!.href}?car=luaz-969m`);
    expect(itemHref('#/drivetrains?car=luaz-969m', 'drivetrains')).toContain('#/drivetrains/part-time');
  });

  it('puts the page shown before the car: another engine’s oil, not the car’s', () => {
    expect(tabHref('#/engines/v10?car=civic-type-r-fk8', 'engines', 'sump')).toBe('#/sump/v10');
    expect(itemHref('#/engines/v10?car=civic-type-r-fk8', 'engines')).toContain('#/engines/i4/civic-type-r-k20c1');
  });

  it('leads the builder’s tabs to its donor, from its own address, a link’s build and the kept one', () => {
    const donor = 'porsche-718-cayman-gt4';
    const code = encodeBuild(factoryBuild(donor));
    for (const hash of [`#/car/designer/from/${donor}`, `#/car/designer/${code}`, `#/car/designer/${code}?m=drive`]) {
      expect(tabHref(hash, 'car', 'overview'), hash).toBe(`#/car/${donor}`);
      expect(tabHref(hash, 'car', 'lap'), hash).toBe(`#/car/${donor}?m=lap`);
    }
    expect(tabHref(`#/car/designer/${code}`, 'car', 'drive')).toBe(`#/car/${donor}?m=drive`);
    // The drive of a build stays the build's.
    expect(tabHref(`#/car/designer/${code}?m=drive`, 'car', 'drive')).toBe(`#/car/designer/${code}?m=drive`);
    keepBuild(factoryBuild(donor));
    try {
      expect(tabHref('#/car/designer', 'car', 'overview')).toBe(`#/car/${donor}`);
    } finally {
      forgetHeldBuild();
    }
    expect(tabHref('#/car/designer', 'car', 'overview')).toBe(`#/car/${OVERVIEW_CARS[0]}`);
  });
});
