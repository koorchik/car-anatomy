// A designed part's way into the car (src/ui/widgets/into-car.ts, src/car-designer/put.ts, mine.ts): one rule for the
// engine, gearbox, drivetrain, suspension and brake designers. «Поставити в авто» needs no visit to the car builder first; the
// part opened from the builder never writes over the visitor's own last design; the way back asks about changes nobody
// put in; the builder can go back to the build before, lists the visitor's own parts and names what a part left behind.

import { encodeBrakes } from '../src/brake-designer/codec.ts';
import { factoryBrakes } from '../src/brake-designer/defaults.ts';
import { editBrakes } from '../src/brake-designer/edit.ts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { factoryBuild, type CarBuild } from '../src/car-designer/build.ts';
import { buildControls, MINE, type ChoiceControl, type ChoiceOption } from '../src/car-designer/controls.ts';
import { evaluateBuild } from '../src/car-designer/evaluate.ts';
import { hasMine, myUnits } from '../src/car-designer/mine.ts';
import { comparedWith, leftOut, planPut } from '../src/car-designer/put.ts';
import { resolveBuild } from '../src/car-designer/resolve.ts';
import { keepBuild, keptBuild, previousBuild, putInCar, resetBuildStore, takePut, type CarUnit } from '../src/car-designer/store.ts';
import { keepOwnDesign, OWN_DESIGN_KEYS, ownDesign, resetUnitStore, unitForCar, type UnitKind } from '../src/car-designer/unit-store.ts';
import { DEFAULT_DESIGN } from '../src/designer/design.ts';
import { decodeDesign, encodeDesign } from '../src/designer/codec.ts';
import { resolveDesign } from '../src/designer/constraints.ts';
import { encodeDriveline } from '../src/drive-layout/designer/codec.ts';
import { factoryDesign, resolveDriveline } from '../src/drive-layout/designer/constraints.ts';
import { encodeGearboxDesign } from '../src/gearbox-designer/codec.ts';
import { resolveGearboxDesign } from '../src/gearbox-designer/constraints.ts';
import { DEFAULT_GEARBOX_DESIGN } from '../src/gearbox-designer/design.ts';
import { withGearboxType } from '../src/gearbox-designer/presets.ts';
import { Kilograms, Millimetres } from '../src/shared/units.ts';
import type { StatusCard, StatusCardContent } from '../src/shell/section.ts';
import { Router } from '../src/shell/router.ts';
import { statusCardHtml } from '../src/shell/status-cards.ts';
import { parseRoute } from '../src/shell/routes.ts';
import { encodeChassis } from '../src/suspension-designer/codec.ts';
import { DEFAULT_CHASSIS } from '../src/suspension-designer/defaults.ts';
import { optionsHtml } from '../src/ui/widgets/options.ts';
import { putCard, putText } from '../src/ui/car-designer/put-note.ts';
import { DesignAddress, type GestureWindow } from '../src/ui/widgets/design-address.ts';
import { IntoCar } from '../src/ui/widgets/into-car.ts';

const CIVIC = 'civic-type-r-fk8';
const engine = resolveDesign({ ...DEFAULT_DESIGN, name: 'Мій V8', cylinders: 8, layout: 'vee', throws: [] });
const box = resolveGearboxDesign(DEFAULT_GEARBOX_DESIGN);

const win = { location: { hash: '#/designer', origin: 'https://example.org', pathname: '/', search: '', replace: () => undefined }, history: { replaceState: (_: unknown, __: string, url?: string | null) => void (win.location.hash = url!) } };
let items: Map<string, string>;

beforeEach(() => {
  items = new Map();
  const storage = { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
  resetBuildStore(() => storage);
  resetUnitStore(() => storage);
  vi.stubGlobal('window', win);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** A designer's page round one code, and its card. */
function page(kind: UnitKind, start: string, unit: () => CarUnit | null = () => ({ engine })) {
  const state = { code: start, shown: false, content: {} as StatusCardContent };
  const card: StatusCard = { el: { querySelector: () => null } as unknown as HTMLElement, set: (c) => void (state.content = c), show: (on) => void (state.shown = on) };
  const into = new IntoCar({ kind, card: () => card, code: () => state.code, unit, settle: () => undefined });
  return { into, state };
}
const NATURAL = parseRoute('#/designer');
const FROM_CAR = parseRoute('#/designer?car=civic-type-r-fk8&ret=car');

describe('a part opened from the car builder', () => {
  it('is kept apart from the visitor\'s own last design', () => {
    const own = page('engine', 'mine');
    own.into.enter(NATURAL);
    own.into.keep();
    const car = page('engine', 'the-car\'s');
    car.into.enter(FROM_CAR);
    car.state.code = 'changed';
    car.into.edited();
    car.into.keep();
    expect(ownDesign('engine')).toBe('mine');
    expect(items.get(OWN_DESIGN_KEYS.engine)).toBe('mine');
    expect(unitForCar('engine')).toEqual({ opened: 'the-car\'s', now: 'changed' });
    // An address without a design opens the one that belongs there.
    expect(IntoCar.savedCode('engine', FROM_CAR)).toBe('changed');
    expect(IntoCar.savedCode('engine', NATURAL)).toBe('mine');
  });

  it('is asked about on the way back only when it changed, after a reload too', () => {
    const first = page('engine', 'a');
    first.into.enter(FROM_CAR);
    expect(first.into.title().wayBack!()).toBe(false);
    first.state.code = 'b';
    first.into.edited();
    first.into.keep();
    const again = page('engine', 'b');
    again.into.enter(FROM_CAR);
    expect(again.into.title().wayBack!()).toBe(true);
    expect(again.state.shown).toBe(true);
    expect(again.state.content.actions!.map((a) => a.label)).toEqual(['Поставити змінене', 'Повернутися без змін']);
    // The figures of the same design came: the question stays. Another change answers it for now.
    again.into.edited();
    expect(again.state.shown).toBe(true);
    again.state.code = 'c';
    again.into.edited();
    expect(again.state.shown).toBe(false);
    // A visitor who came the natural way has nowhere to go back to.
    const own = page('engine', 'b');
    own.into.enter(NATURAL);
    expect(own.into.title()).toEqual({});
  });

  it('goes in with «Поставити змінене» and leaves the build alone with «Повернутися без змін»', () => {
    const start = factoryBuild(CIVIC);
    keepBuild(start);
    win.location.hash = '#/designer/x?car=civic-type-r-fk8&ret=car';
    const { into, state } = page('engine', 'a');
    into.enter(FROM_CAR);
    state.code = 'b';
    into.title().wayBack!();
    const press = (key: string): void => state.content.actions!.find((a) => a.key === key)!.run();
    press('back');
    expect(win.location.hash).toBe('#/car/designer');
    expect(keptBuild()).toEqual(start);
    press('put');
    expect(win.location.hash).toBe('#/car/designer');
    expect(resolveBuild(keptBuild()).engine).toEqual({ design: engine });
    // The car has it: the next one opened from the builder starts afresh.
    expect(unitForCar('engine')).toBeNull();
  });

  it('is kept when the page goes before its delayed write', () => {
    const own = page('engine', 'a');
    own.into.enter(NATURAL);
    own.state.code = 'b';
    own.into.edited();
    own.into.leave();
    expect(ownDesign('engine')).toBe('b');
  });

  it('is kept as its address is written, and that address never lands over the one the visitor went to', () => {
    const { into, state } = page('engine', 'a');
    const clock = { addEventListener: () => undefined, setTimeout: () => 1, clearTimeout: () => undefined } as unknown as GestureWindow;
    const address = new DesignAddress(new Router(() => win), { target: () => ({ section: 'engines', page: 'designer', path: [state.code], query: {} }), keep: () => into.keep() }, clock);
    into.enter(NATURAL);
    state.code = 'b';
    win.location.hash = '#/car/designer';
    address.schedule();
    address.commit();
    expect(win.location.hash).toBe('#/car/designer');
    expect(ownDesign('engine')).toBe('b');
    state.code = 'c';
    win.location.hash = '#/designer/a';
    address.schedule();
    address.commit();
    expect(win.location.hash).toBe('#/designer/c');
    expect(ownDesign('engine')).toBe('c');
  });

  it('that no car of the builder takes cannot be put in, and the question says so', () => {
    const { into, state } = page('driveline', 'a', () => null);
    into.enter(FROM_CAR);
    state.code = 'b';
    expect(into.actions()).toEqual([]);
    into.title().wayBack!();
    expect(state.content.actions!.map((a) => a.key)).toEqual(['back']);
  });
});

describe('«Поставити в авто»', () => {
  it('is the main action of every part\'s designer, without the car builder first', () => {
    for (const kind of ['engine', 'gearbox', 'driveline', 'suspension', 'brakes'] as const) {
      const { into } = page(kind, 'x');
      into.enter(NATURAL);
      expect(into.actions()).toMatchObject([{ key: 'put-in-car', label: 'Поставити в авто', primary: true }]);
    }
  });

  it('keeps the build before it, and starts one where there was none', () => {
    putInCar({ engine });
    expect(previousBuild()).toBeNull();
    const first = resolveBuild(keptBuild());
    expect(first).toEqual({ ...factoryBuild(CIVIC), engine: { design: engine } });
    expect(comparedWith(null, CIVIC)).toEqual(factoryBuild(CIVIC));
    keepBuild(first);
    putInCar({ suspension: DEFAULT_CHASSIS });
    expect(previousBuild()).toEqual(first);
    expect(comparedWith(previousBuild(), CIVIC)).toEqual(first);
    // The same part once more changes nothing, the build to go back to included.
    keepBuild(resolveBuild(keptBuild()));
    putInCar({ suspension: DEFAULT_CHASSIS });
    expect(previousBuild()).toEqual(first);
    // After a reload as well.
    resetBuildStore(null);
    expect(previousBuild()).toEqual(first);
  });

  it('starts a build of the gearbox\'s own car where the kept one takes no such box, and refuses a box no car takes', () => {
    const civic = factoryBuild(CIVIC);
    keepBuild(civic);
    putInCar({ gearbox: box });
    const plan = planPut(takePut()!.kind, keptBuild(), previousBuild());
    expect(plan.outcome).toBe('gearbox-car');
    const build = resolveBuild(plan.raw);
    expect(build.donor).toBe(box.car);
    expect(build.gearbox).toEqual({ design: box });

    keepBuild(civic);
    putInCar({ gearbox: withGearboxType(box, 'dog') });
    expect(planPut('gearbox', keptBuild(), previousBuild())).toEqual({ raw: civic, outcome: 'gearbox-refused' });
    // With no build there was none to turn the box away.
    expect(planPut('gearbox', { gearbox: { design: box }, donor: CIVIC }, null).outcome).toBe('gearbox');
    // A box that fits goes into the build as it is.
    const e30 = factoryBuild(box.car);
    keepBuild(e30);
    putInCar({ gearbox: box });
    expect(planPut('gearbox', keptBuild(), previousBuild())).toEqual({ raw: keptBuild(), outcome: 'gearbox' });
  });

  it('says what came, what it changed, what the car did not take, and the way back', { timeout: 60_000 }, () => {
    const was = evaluateBuild(factoryBuild(CIVIC));
    const suspension = { ...DEFAULT_CHASSIS, drive: 'rwd', massKg: Kilograms(1000), wheelbaseMm: Millimetres(2400) } as const;
    const p = evaluateBuild({ ...factoryBuild(CIVIC), suspension: { design: suspension } });
    const put = { outcome: 'suspension', unit: { suspension } } as const;
    expect(leftOut(p, put.unit).map((x) => x.id)).toEqual(['drive', 'mass', 'wheelbase', 'split', 'cg', 'tyres']);
    expect(putText(put, p, was.build)).toMatch(/^В авто лишилося своє: передній привід, а не задній привід; маса: 1\s\d{3} кг, а не 1\s000 кг; колісна база: 2\s\d{3} мм, а не 2\s400 мм; розподіл ваги; висота центра мас; шини\.$/);
    const back = vi.fn();
    const close = vi.fn();
    const card = putCard(put, p, { build: was.build, was }, { back, close });
    expect(card.title).toBe('В авто стоїть підвіска з конструктора.');
    expect(card.lines!.join()).toContain('→');
    card.actions![0]!.run();
    expect(back).toHaveBeenCalledOnce();
    expect(statusCardHtml(card)).toMatch(/<ul class="status-lines"><li>.*<\/ul><p class="status-text">.*<button class="btn" type="button" data-status-action="previous">Повернути попередню збірку<\/button>/);
    // Without a build before there is none to bring back.
    const fresh = putCard(put, p, { build: was.build, was }, { back: null, close });
    expect(fresh.actions!.map((a) => a.key)).toEqual(['close']);
    expect(fresh.lines![0]).toBe('Порівняно із заводським авто:');
    // A box no car took changed nothing.
    expect(putCard({ outcome: 'gearbox-refused', unit: { gearbox: box } }, p, { build: was.build, was }, { back, close })).toMatchObject({ lines: [], tone: 'warn', actions: [{ key: 'close' }] });
    // The gearbox designer's engine stays there.
    const e30 = evaluateBuild({ ...factoryBuild(box.car), engine: { catalogue: 'i6' }, gearbox: { design: box } });
    expect(leftOut(e30, { gearbox: box })).toContainEqual({ id: 'engine', part: box.engine });
    expect(putText({ outcome: 'gearbox', unit: { gearbox: box } }, e30, e30.build)).toContain('двигун: ');
  });
});

describe('the builder\'s lists', () => {
  const control = (b: CarBuild, id: string): ChoiceControl => buildControls(b, myUnits()).find((c) => c.id === id) as ChoiceControl;
  const first = (b: CarBuild, id: string): ChoiceOption => control(b, id).options(b)[0]!;

  it('start with «Мої»: the last design of each designer, which goes in as «Поставити в авто» puts it', () => {
    const e30 = factoryBuild('bmw-m3-e30');
    const drive = resolveDriveline({ ...factoryDesign('bmw-m3-e30'), driven: 'both', cls: 'permanent' });
    const own = editBrakes(factoryBrakes('bmw-m3-e30'), { outerMmF: 290 });
    keepOwnDesign('engine', encodeDesign(engine));
    keepOwnDesign('gearbox', encodeGearboxDesign(box));
    keepOwnDesign('driveline', encodeDriveline(drive));
    keepOwnDesign('suspension', encodeChassis(DEFAULT_CHASSIS));
    keepOwnDesign('brakes', encodeBrakes(own));
    const units: Record<UnitKind, CarUnit> = { engine: { engine }, gearbox: { gearbox: box }, driveline: { driveline: drive }, suspension: { suspension: DEFAULT_CHASSIS }, brakes: { brakes: own } };
    for (const kind of ['engine', 'gearbox', 'driveline', 'suspension', 'brakes'] as const) {
      const c = control(e30, kind);
      expect(first(e30, kind), kind).toMatchObject([MINE, expect.any(String), { group: 'Мої', off: false }]);
      expect(c.get(e30)).not.toBe(MINE);
      const next = c.set(e30, MINE);
      expect(hasMine(next, kind, myUnits()), kind).toBe(true);
      expect(control(next, kind).get(next)).toBe(MINE);
      expect(control(next, kind).options(next).map(([v]) => v)).not.toContain('design');
      keepBuild(e30);
      putInCar(units[kind]);
      expect(resolveBuild(keptBuild()), kind).toEqual(next);
    }
    expect(first(e30, 'engine')[1]).toBe('Мій V8');
  });

  it('have no «Мої» before a designer was used, and tell a part of the same name in the build apart', () => {
    const b = resolveBuild({ ...factoryBuild(CIVIC), engine: { design: engine } });
    for (const id of ['engine', 'gearbox', 'suspension']) expect(control(b, id).options(b).map(([v]) => v)).not.toContain(MINE);
    keepOwnDesign('engine', encodeDesign(decodeDesign(encodeDesign({ ...engine, bore: Millimetres(engine.bore + 2) }))!));
    expect(control(b, 'engine').options(b).slice(0, 2).map(([v, name]) => [v, name])).toEqual([[MINE, 'Мій V8'], ['design', 'Мій V8 (зараз у збірці)']]);
  });

  it('name a box or a drive that does not suit the car, without letting it be picked', () => {
    keepOwnDesign('gearbox', encodeGearboxDesign(box));
    keepOwnDesign('driveline', encodeDriveline(resolveDriveline({ ...factoryDesign('bmw-m3-e30'), driven: 'both', cls: 'permanent' })));
    const civic = factoryBuild(CIVIC);
    expect(first(civic, 'gearbox')).toEqual([MINE, 'Коробка з конструктора (не підходить цьому авто)', { group: 'Мої', off: true }]);
    expect(first(civic, 'driveline')[1]).toContain('(зроблено для BMW M3 (E30))');
    expect(optionsHtml(control(civic, 'gearbox').options(civic))).toMatch(/^<optgroup label="Мої"><option value="mine" disabled>[^<]*<\/option><\/optgroup><option value="donor">/);
  });
});
