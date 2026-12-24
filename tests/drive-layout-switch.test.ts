// A layout's page (src/ui/drivetrains/layout/page.ts) as the visitor changes its car on the chips under the title
// (stage W5): the scene, the road, the grade and the torque at the input stay, the car's own figures are those of the new
// car, and the 3D is built once for it. The shell, the 3D and the scenes are stand-ins; the setup is the page's own.

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { carById } from '../src/data/cars.ts';
import { layoutPage } from '../src/data/drive-layouts.ts';
import { Metres } from '../src/shared/units.ts';
import { parseRoute } from '../src/shell/routes.ts';
import type { SectionContext } from '../src/shell/section.ts';

const built = vi.hoisted(() => ({ cars: [] as string[], entered: [] as string[] }));

vi.mock('../src/ui/drivetrains/layout/stage.ts', () => ({
  LayoutStage: class {
    constructor({ records }: { records: { car: { id: string } } }) {
      built.cars.push(records.car.id);
    }
    show(): void {}
    hide(): void {}
    dispose(): void {}
    aim(): void {}
    setFrontShare(): void {}
    setLayer(): void {}
    setOverlays(): void {}
    setView(): void {}
    setExplode(): void {}
  },
}));
vi.mock('../src/ui/drivetrains/layout/voice.ts', () => ({ SceneVoice: class { follow(): void {} enter(): void {} leave(): void {} } }));
vi.mock('../src/ui/drivetrains/layout/setup-panel.ts', () => ({ SetupPanel: class { write(): void {} }, deviceName: () => '', setupPanelHtml: () => '' }));
vi.mock('../src/ui/drivetrains/layout/markup.ts', () => ({ labelsHtml: () => '', panelHtml: () => '', resultsHtml: () => '', toolsHtml: () => '' }));
vi.mock('../src/ui/drivetrains/layout/scenes.ts', () => {
  const scene = (id: string) => ({ id, dash: () => '', mount: () => undefined, enter: () => built.entered.push(id), leave: () => undefined, frame: () => undefined, edited: () => undefined, time: () => ({ modes: ['real'] }) });
  const SCENE_MODULES = ['flow', 'steer'].map((id) => ({ key: id, id, label: () => id, make: () => scene(id) }));
  return { SCENE_MODULES, sceneModule: (id: string) => SCENE_MODULES.find((m) => m.id === id) };
});

/** An element that takes whatever the page writes and answers with more of the same. */
function element(): HTMLElement {
  const own: Record<string, unknown> = {
    style: { setProperty: () => undefined, removeProperty: () => undefined, getPropertyValue: () => '' },
    classList: { contains: () => false, toggle: () => undefined },
    addEventListener: () => undefined,
    setAttribute: () => undefined,
    getAttribute: () => null,
    remove: () => undefined,
    querySelectorAll: () => [],
    querySelector: () => element(),
    children: [],
    textContent: '',
    className: '',
    hidden: true,
  };
  own.content = { children: [], get firstElementChild() { return element(); } };
  return own as unknown as HTMLElement;
}

vi.stubGlobal('document', { body: element(), title: '', createElement: () => element() });
vi.stubGlobal('window', { innerWidth: 1440 });
// The page of the front-driven car, the one with two scenes, with a second car of its kind: the E30's records do for it.
const page = layoutPage('fwd')!;
const [own, other] = [page.car, 'bmw-m3-e30'];
const variants = page.variants;
Object.assign(page, { variants: [other] });
afterAll(() => {
  Object.assign(page, { variants });
  vi.unstubAllGlobals();
});

const { LayoutPages } = await import('../src/ui/drivetrains/layout/page.ts');

const shell = { sub: '', mode: '' };

function context(): SectionContext {
  const slot = () => ({ parent: element(), add: () => undefined });
  return {
    slots: { status: slot(), panel: slot(), results: slot(), dash: slot(), root: element(), panelTitle: element(), partCard: element() },
    audio: { suspend: () => undefined, current: null },
    keys: { bind: () => undefined, use: () => undefined },
    panels: { frame: () => undefined, setOpen: () => undefined, isOpen: () => true, relayout: () => undefined },
    loading: { page: () => undefined, part: () => undefined },
    time: { refresh: () => undefined, open: () => undefined },
    view: { onChange: () => undefined, mode: 'xray' },
    stage: { fitScale: 1, orbit: false, shadows: true, setOrbit: () => undefined, setShadows: () => undefined },
    tools: { explode: () => undefined, add: () => undefined },
    title: { set: (state: { sub: string; modes?: { key: string; current: boolean }[] }) => Object.assign(shell, { sub: state.sub, mode: state.modes?.find((m) => m.current)?.key }) },
    router: { current: parseRoute('#/drivetrains/fwd'), href: () => '', swap: () => undefined, replace: () => undefined, amend: () => undefined, push: () => undefined },
  } as unknown as SectionContext;
}

describe('another car of the same layout', () => {
  let pages: InstanceType<typeof LayoutPages>;
  const at = (hash: string): void => pages.enter(parseRoute(hash), null);

  beforeEach(() => {
    Object.assign(built, { cars: [], entered: [] });
    pages = new LayoutPages();
    pages.mount(context());
    at('#/drivetrains/fwd?s=steer');
    pages.edit({ grounds: ['ice', 'dry', 'dry', 'snow'], grade: 0.2, input: 0.8, cgHeightM: Metres(0.7), device: 'locked' });
  });

  it('keeps the scene and the road, and is built once', () => {
    at(`#/drivetrains/fwd/${other}?s=steer`);
    expect(built.cars).toEqual([own, other]);
    expect(built.entered).toEqual(['steer', 'steer']);
    expect(shell.mode).toBe('steer');
    expect(shell.sub).toContain(carById(other)!.name);
    expect(pages.setup).toMatchObject({ grounds: ['ice', 'dry', 'dry', 'snow'], grade: 0.2, input: 0.8 });
  });

  it('comes with its own device and masses, not with those set on the car before', () => {
    at(`#/drivetrains/fwd/${other}?s=steer`);
    const { grounds: _g, grade: _s, input: _i, ...car } = pages.setup;
    expect(pages.stock).toMatchObject(car);
  });

  it('gives the page’s own car back on Back and the other one on Forward', () => {
    for (const [hash, car] of [[`#/drivetrains/fwd/${other}`, other], ['#/drivetrains/fwd', own], [`#/drivetrains/fwd/${other}`, other]] as const) {
      at(hash);
      expect(pages.records.car.id, hash).toBe(car);
    }
    expect(built.cars).toEqual([own, other, own, other]);
  });

  it('leaves the road behind when the visitor goes on to another layout', () => {
    at('#/drivetrains/rr');
    expect(pages.setup).toMatchObject({ grounds: ['dry', 'dry', 'dry', 'dry'], grade: 0.1 });
  });
});
