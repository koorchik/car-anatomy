// The comparison of tyres (src/ui/tyres/section.ts) as the visitor comes and goes: what it takes of the shell's shared
// places and gives back, and what it asks of the layout. The DOM here is a stand-in that answers everything; the two
// pictures are not drawn.

import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseRoute } from '../src/shell/routes.ts';
import type { SectionContext } from '../src/shell/section.ts';
import { LOW, titleRoom } from '../src/ui/tyres/room.ts';

vi.mock('../src/ui/tyres/compare-view.ts', () => ({ BendView: class { resize(): void {} draw(): void {} enlarged = () => 1; }, outlineOf: () => ({}) }));
vi.mock('../src/ui/tyres/friction-view.ts', () => ({ FrictionView: class { resize(): void {} draw(): void {} } }));
vi.mock('../src/ui/tyres/chain-strip.ts', () => ({ ChainStrip: class { show(chain: unknown): void { shell.chains.push(chain); } } }));
vi.mock('../src/ui/tyres/water-panel.ts', () => ({ reason: () => '', WaterPanel: class { resize(): void {} draw(state: { differ: string }): void { shell.waters.push(state.differ); } } }));
vi.mock('../src/ui/widgets/action-column.ts', () => ({ ActionColumn: class {}, actionColumnHtml: () => '' }));

/** An element that takes whatever the section writes and answers with more of the same. */
function element(): HTMLElement {
  const own: Record<string, unknown> = {
    style: { setProperty: () => undefined, removeProperty: () => undefined, getPropertyValue: () => '' },
    classList: { contains: () => false, toggle: () => undefined },
    addEventListener: () => undefined,
    setAttribute: () => undefined,
    getAttribute: () => null,
    querySelectorAll: () => [],
    querySelector: () => element(),
    textContent: '',
    className: '',
    hidden: true,
  };
  return own as unknown as HTMLElement;
}

const body = element();
/** The body's own inline properties, kept: the section writes none, for what it left there the next one would be laid out by. */
const inline = new Map<string, string>();
Object.assign(body.style, {
  setProperty: (name: string, value: string) => void inline.set(name, value),
  removeProperty: (name: string) => void inline.delete(name),
  getPropertyValue: (name: string) => inline.get(name) ?? '',
});
vi.stubGlobal('document', { body, title: '', activeElement: null, getElementById: () => null });
vi.stubGlobal('window', { innerWidth: 1440, matchMedia: () => ({ matches: false }) });
vi.stubGlobal('ResizeObserver', class { observe(): void {} });
afterAll(() => vi.unstubAllGlobals());

const { CompareTyres } = await import('../src/ui/tyres/section.ts');

const shell = { chains: [] as unknown[], waters: [] as string[], asked: [] as Promise<unknown>[], keys: [] as readonly string[], frames: 0, suspended: 0, title: '', sub: '', fitting: 0, clock: null as number | null };
const open = { left: false, right: false };

function context(): SectionContext {
  const slot = () => ({ parent: element(), add: () => undefined });
  return {
    slots: { status: slot(), panel: slot(), results: slot(), dash: slot(), root: element(), panelTitle: element(), partCard: element() },
    audio: { suspend: () => shell.suspended++ },
    idle: { add: () => (shell.fitting++, () => shell.fitting--) },
    keys: { bind: () => undefined, use: (contexts: readonly string[]) => (shell.keys = contexts) },
    panels: { frame: () => shell.frames++, setOpen: (side: 'left' | 'right', on: boolean) => (open[side] = on), isOpen: (side: 'left' | 'right') => open[side], relayout: () => undefined },
    time: { onChange: () => undefined, refresh: () => undefined, clock: (s: number | null) => (shell.clock = s), factor: 1 },
    view: { onChange: () => undefined, mode: 'xray' },
    status: { card: () => ({ el: element(), set: () => undefined, show: () => undefined }) },
    demos: { current: null, offer: () => undefined },
    title: { set: (model: { title: string; sub: string }) => Object.assign(shell, { title: model.title, sub: model.sub }) },
    loading: { part: (code: Promise<unknown>) => void shell.asked.push(code) },
    router: { current: parseRoute('#/tyres'), replace: () => undefined, amend: () => undefined, push: () => undefined },
  } as unknown as SectionContext;
}

describe('coming to the comparison of tyres', () => {
  const here = parseRoute('#/tyres');
  const engines = parseRoute('#/engines/v8-cross');
  let section: InstanceType<typeof CompareTyres>;

  const there = (): boolean => body.className === 'section-tyres' && shell.keys.includes('tyres') && shell.title === 'П’ять шин, один поворот';

  beforeEach(() => {
    Object.assign(shell, { keys: [], frames: 0, suspended: 0, title: '', sub: '', fitting: 0, clock: null });
    body.className = '';
    section = new CompareTyres();
    section.mount(context());
  });

  it('takes its places on the first page of the visit and after another section alike, and gives them back', () => {
    for (const from of [null, engines]) {
      section.enter(here, from);
      expect(there(), String(from?.section)).toBe(true);
      expect(shell.fitting).toBe(1);
      section.leave();
      expect(body.className).toBe('');
      expect(shell.keys).toEqual([]);
      expect(shell.fitting).toBe(0);
      expect(shell.clock).toBeNull();
    }
    expect(shell.frames).toBe(2);
    expect(shell.suspended).toBe(2);
  });

  it("asks for its dash's height, less of it in a low window, and leaves the writing of it to the shell", () => {
    section.enter(here, engines);
    expect(section.layout({ width: 1440, height: 900, small: false }).dash).toBe(212);
    expect(section.layout({ width: 1366, height: 768, small: false }).dash).toBe(168);
    expect(section.layout({ width: 390, height: 844, small: true }).dash).toBe(176);
    section.leave();
    expect([...inline]).toEqual([]);
  });

  it('asks the style sheet for the same low window as the panels', () => {
    const css = readFileSync(new URL('../src/ui/tyres/tyres.css', import.meta.url), 'utf8');
    expect(css).toContain(`(min-width: 1200px) and (min-height: 501px) and (max-height: ${LOW.height}px)`);
  });

  it.each([[1440, 900, true], [1280, 900, false], [1024, 900, false], [1440, 860, false], [1600, 860, true]])('gives the bend of a narrow or a low desktop its room, %i × %i: the left panel gives way to the right one', (width, height, both) => {
    section.enter(here, null);
    section.layout({ width, height, small: false });
    expect(open).toEqual({ left: both, right: true });
  });

  it('drives the cars through the bend once and stops them there', () => {
    section.enter(here, null);
    section.frame(0.5);
    expect(shell.clock).toBeCloseTo(0.5);
    for (let i = 0; i < 100; i++) section.frame(0.1);
    const end = shell.clock!;
    expect(end).toBeGreaterThan(3);
    section.frame(1);
    expect(shell.clock).toBe(end);
    // Another address of the same page changes the road under cars that stay at the end.
    section.enter(parseRoute('#/tyres?g=snow'), here);
    section.frame(0);
    expect(shell.sub).toContain('сніг, 0 °C');
    expect(shell.clock).toBeGreaterThan(3);
    expect(shell.frames).toBe(1);
  });

  it('opens each comparison of its address, with its tyre and its water in the title and its chain over the bend', () => {
    const water = Buffer.from('{"water":8}').toString('base64url');
    for (const x of ['width', 'pressure', 'tread']) {
      shell.chains.length = 0;
      section.enter(parseRoute(`#/tyres?x=${x}&t=street&y=${water}`), here);
      section.frame(0);
      expect(there(), x).toBe(true);
      expect(shell.sub, x).toContain('дорожні · мокро, вода 8 мм');
      expect((shell.chains.at(-1) as { changed: { of: string }[] }).changed[0]!.of).toBe(x);
      section.leave();
    }
  });

  it('fetches the chart of the water once, when lanes of one type are first set side by side', async () => {
    Object.assign(shell, { asked: [], waters: [] });
    section.enter(here, null);
    section.frame(0);
    expect(shell.asked).toHaveLength(0);
    for (const x of ['width', 'tread']) {
      section.enter(parseRoute(`#/tyres?x=${x}`), here);
      section.frame(0);
    }
    expect(shell.asked).toHaveLength(1);
    await shell.asked[0];
    section.frame(0);
    expect(shell.waters).toEqual(['tread']);
    section.leave();
  });

  it('keeps a chain to tell of when the car changes to one with other widths', () => {
    // The outermost lane of the LuAZ is its factory width, which the Cayman has in the middle.
    section.enter(parseRoute('#/tyres?x=width'), here);
    (section as unknown as { follows(lane: number): void }).follows(0);
    section.enter(parseRoute('#/tyres?x=width&c=luaz-969m'), here);
    expect((shell.chains.at(-1) as { changed: { of: string }[] }).changed.map(({ of }) => of)).toEqual(['width', 'width']);
    section.leave();
  });
});

describe('the room beside the title of a type', () => {
  it('is kept in a low window that has it, and nowhere else', () => {
    const at = (width: number, height: number, left = 0): number => titleRoom({ width, height, small: false }, left, 380);
    expect(at(1280, 720)).toBeGreaterThan(400);
    expect(at(1920, 860, 320)).toBe(320 + at(1280, 720));
    expect([at(1440, 900), at(1024, 720), titleRoom({ width: 1280, height: 720, small: true }, 0, 0)]).toEqual([0, 0, 0]);
  });
});
