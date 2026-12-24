// The car's modes as tabs (stage U9a, the plan of one layout, ModeTabs): the overview, the lift, the drive and the lap
// of one car under its `?m=`, in one order in the page's ModeTabs and in the phone's sheet of the sections (the whole-car
// plan, navigation), and not in the Crumbs; a tab leads to the mode of the car shown, and the cars'
// catalogue keeps the mode from car to car.

import { describe, expect, it } from 'vitest';
import { factoryBuild } from '../src/car-designer/build.ts';
import { encodeBuild } from '../src/car-designer/codec.ts';
import { crumbTabs, menuItems } from '../src/shell/menu-model.ts';
import { itemNavModel } from '../src/shell/nav.ts';
import { SECTIONS } from '../src/shell/registry.ts';
import { Router } from '../src/shell/router.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { CAR_CATALOGUE } from '../src/ui/car/catalogue.ts';
import { drivelineById } from '../src/data/drivelines.ts';
import { hasCarLap } from '../src/ui/car/lap-cars.ts';
import { CAR_MODES, carHasMode, carMode, carModeHref, focusQuery } from '../src/ui/car/modes.ts';
import { hasDrive, hasLift, OVERVIEW_CARS } from '../src/ui/car/overview-cars.ts';
import { drivable } from '../src/vehicle/drivable.ts';

const car = SECTIONS.find((s) => s.id === 'car')!;
const carTabs = (hash: string) => menuItems(SECTIONS, parseRoute(hash)).find((item) => item.id === 'car')!.tabs;

describe('the car’s modes', () => {
  it('knows which car has which mode as the lift, the drive and the lap themselves do', () => {
    for (const id of OVERVIEW_CARS) {
      expect(carHasMode(id, 'overview'), id).toBe(true);
      expect(carHasMode(id, 'lift'), id).toBe(hasLift(id));
      expect(carHasMode(id, 'drive'), id).toBe(hasDrive(id));
      // The menu's light answers (no driveline and no chassis data in the shell's chunk) are the load's and the lap's own.
      expect(hasLift(id), id).toBe(drivable(drivelineById(id)));
      expect(carHasMode(id, 'lap'), id).toBe(hasCarLap(id));
    }
  });

  it('reads the mode an address shows: the one asked for when the car has it, else the overview', () => {
    expect(carMode(parseRoute('#/car/civic-type-r-fk8'))).toBe('overview');
    for (const mode of CAR_MODES) expect(carMode(parseRoute(carModeHref('civic-type-r-fk8', mode))), mode).toBe(mode);
    // The M3 E30 is not on the oil page yet, so it has no lap; the WRX STI goes on the lift with all four wheels driven.
    expect(carMode(parseRoute('#/car/bmw-m3-e30?m=lap'))).toBe('overview');
    expect(carMode(parseRoute('#/car/subaru-wrx-sti-va?m=lift'))).toBe('lift');
    // A link's build drives on the overview's page; the builder itself is no mode.
    expect(carMode(parseRoute('#/car/designer/abc?m=drive'))).toBe('drive');
    expect(carMode(parseRoute('#/car/designer'))).toBeNull();
  });

  it('gives the section the tabs of the whole-car plan, the route after the overview, the modes in the ModeTabs’ order and the builder last', () => {
    expect(carTabs('#/car/civic-type-r-fk8').map((tab) => [tab.key, tab.label])).toEqual([
      ['overview', 'Огляд'],
      ['how', 'Як працює авто'],
      ['lift', 'На підйомнику'],
      ['drive', 'Їзда'],
      ['lap', 'Коло'],
      ['designer', 'Зібрати авто'],
    ]);
    // The beginner's route stands right after the overview, which the menu item itself leads to.
    expect(car.pages!.map((p) => p.key)).toEqual(['overview', 'how', ...CAR_MODES.slice(1), 'designer']);
  });

  it('marks the mode shown and leads each tab to that mode of the car shown, or of a car that has it', () => {
    const tabs = carTabs('#/car/bmw-m3-e30?m=lift&focus=engine');
    expect(tabs.filter((tab) => tab.current).map((tab) => tab.key)).toEqual(['lift']);
    expect(tabs.find((tab) => tab.key === 'overview')!.href).toBe('#/car/bmw-m3-e30');
    expect(tabs.find((tab) => tab.key === 'drive')!.href).toBe('#/car/bmw-m3-e30?m=drive');
    // The M3 has no lap: its tab leads to the first car's.
    expect(tabs.find((tab) => tab.key === 'lap')!.href).toBe(`#/car/${OVERVIEW_CARS.find((id) => hasCarLap(id))}?m=lap`);
    expect(carTabs('#/car/designer').filter((tab) => tab.current).map((tab) => tab.key)).toEqual(['designer']);
    expect(carTabs('#/car/designer/abc?m=drive').filter((tab) => tab.current).map((tab) => tab.key)).toEqual(['drive']);
    // A build on the road: its own drive, and the other modes of the car it is made of, not of the first car.
    const code = encodeBuild({ ...factoryBuild('subaru-wrx-sti-va'), engine: { catalogue: 'i4/zaz-1102-memz-245' } });
    const build = carTabs(`#/car/designer/${code}?m=drive`);
    expect(build.find((tab) => tab.key === 'drive')!.href).toBe(`#/car/designer/${code}?m=drive`);
    for (const mode of ['overview', 'lift', 'lap'] as const) expect(build.find((tab) => tab.key === mode)!.href).toBe(carModeHref('subaru-wrx-sti-va', mode));
    for (const broken of ['abc', 'bnVsbA', '%25']) expect(carTabs(`#/car/designer/${broken}?m=drive`).find((tab) => tab.key === 'overview')!.href, broken).toBe(`#/car/${OVERVIEW_CARS[0]}`);
    // From another section the tabs lead to the first car's modes, as the registry lists them.
    expect(menuItems(SECTIONS, parseRoute('#/engines/i4')).find((item) => item.id === 'car')!.tabs.map((tab) => tab.href)).toEqual(car.pages!.map((p) => p.href));
  });

  it('has one place for the modes: the Crumbs keep the pages alone, and the overview is the one shown in every mode', () => {
    const crumbs = (hash: string) => crumbTabs(carTabs(hash)).map((tab) => [tab.label, tab.href, tab.current]);
    for (const mode of CAR_MODES) {
      expect(crumbs(carModeHref('civic-type-r-fk8', mode)), mode).toEqual([
        ['Огляд', '#/car/civic-type-r-fk8', true],
        ['Як працює авто', '#/how', false],
        ['Зібрати авто', '#/car/designer', false],
      ]);
    }
    expect(crumbs('#/how').map(([, , current]) => current)).toEqual([false, true, false]);
    expect(crumbs('#/car/designer').map(([, , current]) => current)).toEqual([false, false, true]);
    // The registry says which tabs are modes, and they are the page's ModeTabs; no other section has any.
    expect(car.pages!.filter((p) => p.mode).map((p) => p.key)).toEqual(CAR_MODES.slice(1));
    for (const entry of SECTIONS) if (entry !== car) expect(entry.pages!.some((p) => p.mode), entry.id).toBe(false);
  });

  it('keeps the mode and its road in the address while a system is in focus and after it', () => {
    const win = {
      location: { hash: '', origin: '', pathname: '/', search: '', replace: () => undefined },
      history: { replaceState: (_data: unknown, _unused: string, url?: string | null) => void (win.location.hash = url!) },
    };
    const router = new Router(() => win);
    for (const address of ['#/car/subaru-wrx-sti-va?m=drive&road=lap', '#/car/subaru-wrx-sti-va?m=lift', '#/car/designer/abc?m=drive', '#/car/subaru-wrx-sti-va']) {
      win.location.hash = address;
      const before = router.current;
      router.replace({ query: focusQuery(router.current.query, 'final-drive') });
      expect(router.current.query, address).toEqual({ ...before.query, focus: 'final-drive' });
      expect(carMode(router.current), address).toBe(carMode(before));
      router.replace({ query: focusQuery(router.current.query, null) });
      expect(router.current, address).toEqual(before);
    }
  });

  it('keeps the system in focus when the drive moves to its other road', () => {
    const win = {
      location: { hash: '#/car/subaru-wrx-sti-va?m=drive&road=lap&focus=final-drive', origin: '', pathname: '/', search: '', replace: () => undefined },
      history: { replaceState: () => undefined },
    };
    const router = new Router(() => win);
    router.push({ section: 'car', page: 'overview', path: ['subaru-wrx-sti-va'], query: focusQuery({ m: 'drive', road: null }, router.current.query.focus ?? null) });
    expect(router.current.query).toEqual({ m: 'drive', focus: 'final-drive' });
    // The road it is on already: the same address, so the click opens nothing anew.
    const there = win.location.hash;
    router.push({ section: 'car', page: 'overview', path: ['subaru-wrx-sti-va'], query: focusQuery({ m: 'drive', road: null }, 'final-drive') });
    expect(win.location.hash).toBe(there);
  });

  it('finds the car on every mode’s address, and ← → keep the mode, past a car without it', () => {
    for (const mode of CAR_MODES) {
      const route = parseRoute(carModeHref('porsche-718-cayman-gt4', mode));
      expect(CAR_CATALOGUE.locate(route), mode).toEqual({ item: 'porsche-718-cayman-gt4' });
      const { nav } = itemNavModel(car, CAR_CATALOGUE, route);
      const keep = mode === 'overview' ? '' : `?m=${mode}`;
      expect(nav!.prev!.href, mode).toBe(`#/car/porsche-911-carrera-t-992${keep}`);
      // The M3 has no lap, so the lap steps on past it to the WRX STI's (SectionCatalogue.walks).
      expect(nav!.next!.href, mode).toBe(mode === 'lap' ? '#/car/subaru-wrx-sti-va?m=lap' : `#/car/bmw-m3-e30${keep}`);
    }
  });

  it('leads «✎ Змінити в конструкторі» to the car builder started from the car shown', () => {
    for (const id of OVERVIEW_CARS) {
      const { nav } = itemNavModel(car, CAR_CATALOGUE, parseRoute(`#/car/${id}?m=lift`));
      if (nav!.designer) expect(nav!.designer.href, id).toBe(`#/car/designer/from/${id}`);
    }
    expect(itemNavModel(car, CAR_CATALOGUE, parseRoute('#/car/civic-type-r-fk8')).nav!.designer?.href).toBe('#/car/designer/from/civic-type-r-fk8');
    expect(itemNavModel(car, CAR_CATALOGUE, parseRoute('#/car/designer')).nav!.designer).toBeUndefined();
  });
});
