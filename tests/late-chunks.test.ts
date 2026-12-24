// Code of a feature or a mode that comes after the visitor has moved on. Each of these is loaded the first time it is
// used, and on a slow network the visitor presses something and goes elsewhere before it is here. What arrives then
// must not touch the page shown now (the oil page once named the gearbox page after itself, the dyno stood under the
// brakes), and what the visitor did ask for must be there when they come back. The chunks here come when the test says
// so; the sections' DOM is a stand-in.

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { formatRoute, parseRoute } from '../src/shell/routes.ts';

/** A chunk that comes, or fails, when told. */
const { made, held } = vi.hoisted(() => {
  const held = <T>(value: T) => {
    type Ask = { done: (v: T) => void; failed: (e: Error) => void };
    let asks: Ask[] = [];
    let pending: Promise<T> | null = null;
    return {
      value: null as T | null,
      load(): Promise<T> {
        return (pending ??= new Promise<T>((done, failed) => asks.push({ done, failed })));
      },
      async comes(): Promise<void> {
        this.value = value;
        for (const ask of asks.splice(0)) ask.done(value);
        await new Promise((r) => setTimeout(r, 0));
      },
      async fails(): Promise<void> {
        const lost = asks;
        asks = [];
        pending = null;
        for (const ask of lost) ask.failed(new Error('no chunk'));
        await new Promise((r) => setTimeout(r, 0));
      },
    };
  };
  /** What the late code did to the shared page. */
  const made = { dyno: false, dynos: 0, forces: 0, forcesShown: false, valves: 0, sump: 0, speeds: 0 };
  return { made, held };
});

vi.mock('../src/ui/engines/chunks.ts', () => ({
  DYNO: held({
    DynoPanel: class {
      isActive = false;
      private readonly host: { changed: (on: boolean) => void };
      constructor(host: { changed: (on: boolean) => void }) {
        this.host = host;
        made.dynos++;
      }
      attachModel(): void {}
      setView(): void {}
      setExplode(): void {}
      setEngine(): void {}
      setActive(on: boolean): void {
        this.isActive = made.dyno = on;
        this.host.changed(on);
      }
    },
  }),
  FORCES: held({
    BalancePanel: class {
      isOn = false;
      private readonly box: { checked: boolean };
      constructor(_tools: unknown, _app: unknown, box: { checked: boolean }) {
        this.box = box;
        made.forces++;
      }
      setEngine(): void {}
      shareStage(): void {}
      show(on: boolean): void {
        this.isOn = this.box.checked = made.forcesShown = on;
      }
    },
  }),
  VALVES: held({
    ValveReadout: class {
      element = {};
      constructor() {
        made.valves++;
      }
      setEngine(): void {}
    },
  }),
  SUMP: held({
    SumpPage: class {
      settings = {};
      dash = {};
      about = {};
      constructor() {
        made.sump++;
      }
      enter(): void {}
      leave(): void {}
    },
  }),
  LAYER_CODE: held({}),
  DESIGNER: held({}),
  CYLINDER: held({}),
}));
vi.mock('../src/ui/systems-view.ts', () => ({ SystemsView: class { shown: string[] = []; sim = {}; isOn(): boolean { return false; } toggle(): void {} setExplode(): void {} } }));
const checkbox = { checked: false, listeners: [] as Array<() => void>, addEventListener(_type: string, fn: () => void) { this.listeners.push(fn); }, dispatchEvent() { for (const fn of this.listeners) fn(); } };
vi.mock('../src/ui/forces-toggle.ts', () => ({ forcesToggle: () => checkbox }));
vi.mock('../src/ui/dyno/toggle.ts', () => ({ dynoToggle: () => element(), dynoColumn: () => element() }));
vi.mock('../src/ui/engines/dom.ts', () => ({ $: () => element() }));

/** An element that takes whatever is done to it. */
function element(): Record<string, unknown> {
  return { style: { setProperty: () => undefined }, classList: { toggle: () => undefined, add: () => undefined, remove: () => undefined }, dataset: {}, addEventListener: () => undefined, append: () => undefined, dispatchEvent: () => undefined, get parentElement() { return { children: [] }; } };
}
vi.stubGlobal('document', { body: element(), documentElement: element(), createElement: () => element(), getElementById: () => null });
vi.stubGlobal('window', { innerWidth: 1440 });
vi.stubGlobal('ResizeObserver', class { observe(): void {} });
afterAll(() => vi.unstubAllGlobals());

const chunks = (await import('../src/ui/engines/chunks.ts')) as unknown as Record<'DYNO' | 'FORCES' | 'VALVES' | 'SUMP', ReturnType<typeof held>>;
const { EngineFeatures } = await import('../src/ui/engines/features.ts');
const { SumpMode } = await import('../src/ui/engines/sump-host.ts');
const { EnginesSection } = await import('../src/ui/engines/section.ts');

/** The engines section as its features see it, on an address. */
function section(hash: string) {
  let route = parseRoute(hash);
  /** Parts the section told the shell of: what the shell would offer to try again. */
  const told: Array<{ retry?: () => void }> = [];
  const slot = () => ({ parent: element(), add: () => undefined });
  const s = {
    away: false,
    onDesigner: false,
    explode: 0,
    model: null,
    engine: { spec: { vvt: undefined as unknown } },
    drive: { stop: () => undefined, lock: () => undefined, snapshot: () => ({ state: 'off' }) },
    dash: { pedal: { letGo: () => undefined } },
    settings: { root: element() },
    cards: { systems: { show: () => undefined } },
    publishTitle: () => undefined,
    useKeys: () => undefined,
    syncSlowTool: () => undefined,
    leaveDesigner: () => undefined,
    onExplode: () => undefined,
    ctx: {
      slots: { tools: slot(), dash: slot(), status: slot(), panel: slot(), panelTitle: element(), root: { append: () => undefined } },
      stage: { extras: null, orbit: true, setOrbit(on: boolean) { this.orbit = on; } },
      panels: { relayout: () => undefined, frame: () => undefined, setOpen: () => undefined },
      time: { mode: 'readable', refresh: () => undefined, restore: () => void made.speeds++ },
      view: { mode: 'solid', set: () => undefined },
      title: { set: () => undefined },
      tools: { explode: () => undefined },
      status: { card: () => ({ el: element(), show: () => undefined }) },
      runs: null,
      loading: { page: () => undefined, part: (code: Promise<unknown>, retry?: () => void) => (code.catch(() => undefined), void told.push({ retry })) },
      router: {
        get current() {
          return route;
        },
        replace: (patch: { query: Record<string, string | null> }) => {
          route = parseRoute(formatRoute({ ...route, query: Object.fromEntries(Object.entries(patch.query).filter(([, v]) => v !== null)) as Record<string, string> }));
        },
        amend(_section: string, change: Record<string, string | null>) {
          this.replace({ query: { ...route.query, ...change } });
        },
      },
    },
    features: null as unknown as InstanceType<typeof EngineFeatures>,
    sump: null as unknown as InstanceType<typeof SumpMode>,
    cylinder: { on: false },
  };
  s.features = new EngineFeatures(s as never);
  s.sump = new SumpMode(s as never);
  return {
    ...{ s, told },
    get hash() {
      return formatRoute(route);
    },
    go: (to: string) => void (route = parseRoute(to)),
    /** The section is left and another shown, as EnginesSection.leave and resume do. */
    leave: () => {
      s.features.dropDyno();
      s.away = true;
    },
    comeBack: () => {
      s.away = false;
      s.features.catchUp();
    },
  };
}

beforeEach(async () => {
  // What a test left on its way has nowhere to arrive.
  for (const chunk of [chunks.DYNO, chunks.FORCES, chunks.VALVES, chunks.SUMP]) {
    await chunk.fails();
    chunk.value = null;
  }
  Object.assign(made, { dyno: false, dynos: 0, forces: 0, forcesShown: false, valves: 0, sump: 0, speeds: 0 });
  checkbox.checked = false;
  checkbox.listeners = [];
});

describe('the dyno pressed before its code is here', () => {
  it('goes on once it comes, and the address says so from the press on', async () => {
    const page = section('#/engines/i4');
    page.s.features.toggleDyno();
    expect([page.s.features.dynoShown, page.hash]).toEqual([true, '#/engines/i4?m=dyno']);
    await chunks.DYNO.comes();
    expect([made.dyno, page.hash]).toEqual([true, '#/engines/i4?m=dyno']);
  });

  it('is taken back by a second press', async () => {
    const page = section('#/engines/i4');
    page.s.features.toggleDyno();
    page.s.features.toggleDyno();
    expect(page.hash).toBe('#/engines/i4');
    await chunks.DYNO.comes();
    expect(made.dyno).toBe(false);
  });

  it('stays off when the visitor has gone to another section, and after they come back', async () => {
    const page = section('#/engines/i4');
    page.s.features.toggleDyno();
    page.leave();
    await chunks.DYNO.comes();
    expect(made.dyno).toBe(false);
    page.go('#/engines/i4');
    page.comeBack();
    expect([made.dyno, page.s.features.dynoShown]).toEqual([false, false]);
  });

  it('stays off when the visitor has gone to the oil page', async () => {
    const page = section('#/engines/i4');
    page.s.features.toggleDyno();
    page.go('#/sump');
    page.s.sump.set(true);
    await chunks.DYNO.comes();
    expect(made.dyno).toBe(false);
  });

  it('comes off again when its code does not come, and one more press asks for it anew', async () => {
    const page = section('#/engines/i4');
    page.s.features.toggleDyno();
    await chunks.DYNO.fails();
    expect([page.s.features.dynoShown, page.hash, page.told.length]).toEqual([false, '#/engines/i4', 1]);
    page.told[0]!.retry!();
    await chunks.DYNO.comes();
    expect(made.dyno).toBe(true);
  });
});

describe('the speed the dyno cannot run at', () => {
  it('is given back as the engine comes off it, and not while it goes on', async () => {
    const page = section('#/engines/i4');
    page.s.features.toggleDyno();
    await chunks.DYNO.comes();
    expect([made.dyno, made.speeds]).toEqual([true, 0]);
    page.s.features.toggleDyno();
    expect([made.dyno, made.speeds]).toEqual([false, 1]);
  });
});

describe('the force arrows and the valve labels asked for before their code is here', () => {
  it('are not built under another section, and are there on coming back', async () => {
    const page = section('#/engines/i4');
    page.s.engine.spec.vvt = {};
    page.s.features.catchUp();
    page.s.features.setForces(true);
    page.leave();
    await chunks.FORCES.comes();
    await chunks.VALVES.comes();
    expect([made.forces, made.valves]).toEqual([0, 0]);
    page.comeBack();
    await chunks.FORCES.comes();
    expect([made.forces, made.valves, made.forcesShown]).toEqual([1, 1, true]);
  });

  it('wait behind the oil page, which has no arrows', async () => {
    const page = section('#/engines/i4');
    page.s.features.showForces();
    page.go('#/sump');
    page.s.sump.set(true);
    await chunks.FORCES.comes();
    expect(made.forces).toBe(0);
    page.go('#/engines/i4');
    page.s.sump.set(false);
    await chunks.FORCES.comes();
    expect(made.forcesShown).toBe(true);
  });

  it('wait behind the cylinder too', async () => {
    const page = section('#/engines/i4');
    page.s.features.showForces();
    page.go('#/cylinder');
    page.s.cylinder.on = true;
    await chunks.FORCES.comes();
    expect(made.forces).toBe(0);
    page.s.cylinder.on = false;
    page.s.features.catchUp();
    await chunks.FORCES.comes();
    expect(made.forcesShown).toBe(true);
  });

  it('leave the switch off when they do not come', async () => {
    const page = section('#/engines/i4');
    page.s.features.setForces(true);
    await chunks.FORCES.fails();
    expect([checkbox.checked, page.told.length]).toEqual([false, 1]);
  });
});

describe('the oil page opened before its code is here', () => {
  it('does not put itself into another section, and is made on coming back', async () => {
    const page = section('#/sump');
    page.s.sump.set(true);
    page.s.sump.enter();
    page.s.away = true;
    page.go('#/gearboxes/manual-rwd');
    await chunks.SUMP.comes();
    expect(made.sump).toBe(0);
    page.s.away = false;
    page.go('#/sump');
    page.s.sump.enter();
    await chunks.SUMP.comes();
    expect(made.sump).toBe(1);
  });
});

describe('the slow turn the oil page holds still', () => {
  it('is given back to the next section, and held again on coming back to the oil', () => {
    const page = section('#/sump');
    const { stage } = page.s.ctx;
    page.s.sump.set(true);
    expect(stage.orbit).toBe(false);
    const nothing = () => undefined;
    const body = { ...(document.body.classList as object), contains: () => false };
    Object.assign(document.body, { classList: body });
    Object.assign(page.s.ctx, { keys: { use: nothing } });
    const shown = Object.assign(Object.create(EnginesSection.prototype) as { leave(to: unknown): void; resume(): void }, page.s, { leftTitles: {}, leftBodyClasses: [], dash: { pedal: { reset: nothing } }, applyView: nothing });
    Object.defineProperty(shown, 'drive', { value: { stop: nothing, lock: nothing, setEngine: nothing } });
    shown.leave(parseRoute('#/gearboxes/manual-rwd'));
    expect(stage.orbit).toBe(true);
    shown.resume();
    expect(stage.orbit).toBe(false);
  });
});
