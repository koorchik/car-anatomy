// The gearbox pages' «In the car», whose code comes the first time it is opened. The visitor may leave it for the table,
// or open one of the table's demonstrations, before the car is here: the car once came all the same, under an address
// without m=drive. The pages are too much of a DOM to build here, so the methods that decide run on a bare object with
// the state they read; the rest of the page is a stand-in, and the browser check covers it.

import { describe, expect, it, vi } from 'vitest';
import { formatRoute, parseRoute, type Route } from '../src/shell/routes.ts';

const { car } = vi.hoisted(() => ({ car: { ask: [] as Array<() => void>, down: false } }));
vi.mock('../src/i18n/dictionaries.ts', () => ({
  // Every chunk here is the car's: it comes when the test says so.
  withDictionaries: () => (car.down ? Promise.reject(new Error('no chunk')) : new Promise((done) => car.ask.push(() => done({ automaticCar: () => ({}), CarMode: class { on = true; enter(): void {} leave(): void {} }, pageCarRecords: () => ({}) })))),
}));

vi.stubGlobal('window', { innerWidth: 1440, addEventListener: () => undefined });
const { AutomaticSection } = await import('../src/ui/gearboxes/automatic/section.ts');
const { GearboxSection } = await import('../src/ui/gearboxes/section.ts');

/** The page's state that says where it is, over methods of the page that do nothing here. */
function bare(proto: object, hash: string, own: Record<string, unknown>) {
  let route = parseRoute(hash);
  const nothing = () => undefined;
  const told: Array<Promise<unknown>> = [];
  const ctx = {
    router: {
      get current() {
        return route;
      },
      replace: (patch: { query?: Record<string, string | null> }) => {
        const query = Object.fromEntries(Object.entries(patch.query ?? route.query).filter(([, v]) => v !== null)) as Record<string, string>;
        route = parseRoute(formatRoute({ ...route, query }));
      },
      amend(_section: string, change: Record<string, string | null>) {
        this.replace({ query: { ...route.query, ...change } });
      },
    },
    tools: { explode: nothing },
    time: { mode: 'readable', refresh: nothing, restore: nothing },
    panels: { relayout: nothing, setOpen: nothing },
    keys: { use: nothing },
    demos: { current: null, follow: nothing, open: nothing, offer: nothing },
    loading: { page: (code: Promise<unknown>) => told.push(code), part: (code: Promise<unknown>) => told.push(code) },
  };
  const page = Object.create(proto) as Record<string, unknown> & { mode: string; enter(route: Route, from: Route | null): void };
  const parts = { el: () => ({ hidden: false }), pedal: { reset: nothing }, drive: { lock: nothing }, ignition: { show: nothing }, stateChanged: nothing, showTitle: nothing, showModeNote: nothing, showDemoStep: nothing, closeDemo: nothing, closeLab: nothing, closeShift: nothing };
  for (const [key, value] of Object.entries({ ...parts, ...own, ctx, away: false, mode: 'table', modeTicket: 0 })) Object.defineProperty(page, key, { value, writable: true, configurable: true });
  const go = (to: string): void => {
    const from = route;
    route = parseRoute(to);
    page.enter(route, from);
  };
  return {
    page,
    told,
    go,
    get hash() {
      return formatRoute(route);
    },
  };
}

const arrives = async (): Promise<void> => {
  for (const come of car.ask.splice(0)) come();
  await new Promise((r) => setTimeout(r, 0));
};

/** The car mode, made before: on the crank or off it. */
const crank = () => {
  const mode = { on: false, enter: () => void (mode.on = true), leave: () => void (mode.on = false) };
  return mode;
};

const automatic = () => bare(AutomaticSection.prototype, '#/gearboxes/automatic', { readoutsFor: { key: '' }, car: crank(), startDemo: () => undefined, demo: null });

describe('the car that comes after the visitor has gone back to the table', () => {
  it('is not taken on the automatic’s page', async () => {
    const a = automatic();
    a.go('#/gearboxes/automatic?m=drive');
    a.go('#/gearboxes/automatic');
    await arrives();
    expect(a.page.mode).toBe('table');
    // And it is, for a visitor who waits.
    a.go('#/gearboxes/automatic?m=drive');
    await arrives();
    expect(a.page.mode).toBe('drive');
  });

  it('gives way to a demonstration of the table opened meanwhile, and the address follows', async () => {
    const a = automatic();
    a.go('#/gearboxes/automatic?m=drive');
    // The card has written the demonstration's name into the address, and plays its first step.
    (a.page.ctx as { router: { replace(p: object): void } }).router.replace({ query: { m: 'drive', demo: 'matrix' } });
    (a.page as unknown as { leaveCar(): void }).leaveCar();
    await arrives();
    expect([a.page.mode, a.hash]).toEqual(['table', '#/gearboxes/automatic?demo=matrix']);
  });

  const manual = () =>
    bare(GearboxSection.prototype, '#/gearboxes/manual-rwd', {
      data: { record: { id: 'manual-rwd', car: 'bmw-m3-e30' }, layout: {} },
      pageId: () => 'manual-rwd',
      carModeOffered: () => true,
      designerTicket: 0,
      onDesigner: false,
      setup: { finalDrive: 1 },
      desc: {},
      car: crank(),
      composite: null,
      withEngine: false,
      engineView: null,
      closeCarDemo: () => undefined,
      keyContexts: () => [],
      syncSound: () => undefined,
      pressGear: () => undefined,
      table: { selected: 'N' },
    });

  it('is not taken on a manual page either', async () => {
    const m = manual();
    m.go('#/gearboxes/manual-rwd?m=drive');
    m.go('#/gearboxes/manual-rwd');
    await arrives();
    expect(m.page.mode).toBe('table');
    m.go('#/gearboxes/manual-rwd?m=drive');
    await arrives();
    expect(m.page.mode).toBe('drive');
  });

  it('does not come while the gearbox designer, asked for after it, is still loading', async () => {
    const m = manual();
    Object.defineProperty(m.page, 'enterDesigner', { value: () => Promise.resolve() });
    m.go('#/gearboxes/manual-rwd?m=drive');
    m.go('#/gearboxes/designer');
    await arrives();
    expect(m.page.mode).toBe('table');
  });

  it('leaves the page on the table when it does not come, tells the shell, and is asked for again', async () => {
    const a = automatic();
    car.down = true;
    a.go('#/gearboxes/automatic?m=drive');
    await arrives();
    expect([a.page.mode, a.told.length]).toEqual(['table', 1]);
    await expect(a.told[0]).rejects.toThrow('no chunk');
    car.down = false;
    // 'Try again' opens the address anew.
    a.go('#/gearboxes/automatic?m=drive');
    await arrives();
    expect(a.page.mode).toBe('drive');
  });
});
