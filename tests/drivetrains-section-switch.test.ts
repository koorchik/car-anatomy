// The drivetrains section (src/ui/drivetrains/section.ts) as the visitor comes and goes. The shell gives enter() the
// address before it, which is null only on the very first page of the visit: a section that takes the shell's shared
// places on `from === null` alone came from the menu without its body class, its panels and its keys, with the 3D
// stage's hints over the race. The DOM here is a stand-in that answers everything; the pictures are not drawn.

import { readdirSync, readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { parseRoute } from '../src/shell/routes.ts';
import type { SectionContext } from '../src/shell/section.ts';

vi.mock('../src/ui/drivetrains/race-view.ts', () => ({ RaceView: class { moments = []; resize(): void {} draw(): void {} } }));
vi.mock('../src/ui/drivetrains/accel-chart.ts', () => ({ AccelChart: class { resize(): void {} draw(): void {} } }));
vi.mock('../src/ui/drivetrains/site-time.ts', () => ({ siteTimes: { get: () => new Promise(() => undefined) } }));
vi.mock('../src/ui/widgets/action-column.ts', () => ({ ActionColumn: class { setStatus(): void {} }, actionColumnHtml: () => '' }));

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
vi.stubGlobal('document', { body, title: '', activeElement: null });
vi.stubGlobal('window', { innerWidth: 1440, matchMedia: () => ({ matches: false }) });
vi.stubGlobal('ResizeObserver', class { observe(): void {} });
afterAll(() => vi.unstubAllGlobals());

const { DrivetrainsSection } = await import('../src/ui/drivetrains/section.ts');

const shell = { keys: [] as readonly string[], frames: 0, suspended: 0, title: '' };
const open = { left: false, right: false };

function context(): SectionContext {
  const slot = () => ({ parent: element(), add: () => undefined });
  return {
    slots: { status: slot(), panel: slot(), results: slot(), dash: slot(), root: element(), panelTitle: element(), partCard: element() },
    audio: { suspend: () => shell.suspended++ },
    keys: { bind: () => undefined, use: (contexts: readonly string[]) => (shell.keys = contexts) },
    panels: { frame: () => shell.frames++, setOpen: (side: 'left' | 'right', on: boolean) => (open[side] = on), isOpen: (side: 'left' | 'right') => open[side], relayout: () => undefined },
    time: { onChange: () => undefined, refresh: () => undefined, clock: () => undefined, factor: 1 },
    view: { onChange: () => undefined, mode: 'xray' },
    title: { set: (model: { title: string }) => (shell.title = model.title) },
    router: { current: parseRoute('#/drivetrains'), replace: () => undefined, push: () => undefined },
  } as unknown as SectionContext;
}

describe('coming to the comparison', () => {
  const here = parseRoute('#/drivetrains');
  const engines = parseRoute('#/engines/v8-cross');
  let section: InstanceType<typeof DrivetrainsSection>;

  const there = (): boolean => body.className === 'section-drivetrains' && shell.keys.includes('drivetrains') && shell.title === 'Передній, задній чи повний: хто рушить першим';

  beforeEach(() => {
    Object.assign(shell, { keys: [], frames: 0, suspended: 0, title: '' });
    body.className = '';
    section = new DrivetrainsSection();
    section.mount(context());
  });

  it('takes its places on the first page of the visit and after another section alike', () => {
    for (const from of [null, engines]) {
      section.enter(here, from);
      expect(there(), String(from?.section)).toBe(true);
      section.leave();
      expect(body.className).toBe('');
      expect(shell.keys).toEqual([]);
    }
    expect(shell.frames).toBe(2);
    expect(shell.suspended).toBe(2);
  });

  it("asks for its dash's height and leaves the writing of it to the shell", () => {
    section.enter(here, engines);
    expect(section.layout({ width: 1440, height: 900, small: false }).dash).toBe(168);
    expect(section.layout({ width: 390, height: 844, small: true }).dash).toBe(176);
    expect([...inline]).toEqual([]);
    section.leave();
    expect([...inline]).toEqual([]);
  });

  it('gives the lanes of a narrow desktop their room: the left panel gives way to the right one', () => {
    section.enter(here, null);
    expect(open).toEqual({ left: true, right: true });
    section.layout({ width: 1200, height: 800, small: false });
    expect(open).toEqual({ left: true, right: true });
    section.layout({ width: 1024, height: 768, small: false });
    expect(open).toEqual({ left: false, right: true });
    // The left panel alone stays.
    Object.assign(open, { left: true, right: false });
    section.layout({ width: 1024, height: 768, small: false });
    expect(open).toEqual({ left: true, right: false });
  });

  it('takes them once while the visitor stays', () => {
    section.enter(here, engines);
    section.enter(parseRoute('#/drivetrains?c=bmw-m3-e30'), here);
    expect(shell.frames).toBe(1);
    expect(there()).toBe(true);
  });
});

describe("the dash's height on the body", () => {
  // dashPx() writes the height itself. Asked for the value to borrow with, it wrote before what stood there was read, so
  // the page gave its own height back on leaving, and the car's overview after it stood over an empty band.
  it('is borrowed with a value that writes nothing', () => {
    const files = readdirSync('src/ui', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    const borrowing = files.flatMap((f) => readFileSync(`src/ui/${f}`, 'utf8').split('\n').filter((line) => line.includes('this.borrow(') && line.includes("'--dash-h'")).map((line) => ({ f, line })));
    expect(borrowing.length).toBeGreaterThanOrEqual(5);
    expect(borrowing.filter(({ line }) => line.includes('dashPx(')).map(({ f }) => f)).toEqual([]);
  });
});
