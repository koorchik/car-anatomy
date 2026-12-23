// What GearboxPages (src/ui/gearboxes/pages.ts) does as the visitor goes from one gearbox page to another. The shell
// keeps the TitleBlock, the panels' frame and the explode slider for the whole section, so the page that leaves must not
// leave its own behind, and the page that comes must keep what it sets. A page on the shared frame sets them while it
// mounts: once the section cleared them after mounting the next page, and the manual page opened for the first time
// after the automatic came with no name, no ItemNav and no panel tabs. The pages here are stand-ins that record what
// they set; the real ones need the stage and the audio thread (the browser check is scripts/ux-walk.ts).

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseRoute } from '../src/shell/routes.ts';
import type { SectionContext } from '../src/shell/section.ts';

/** What the shell holds for the section now: the last value each page or the section set. */
const shell = { title: null as unknown, frame: null as unknown, explode: null as unknown };
/** The height of the dash the shell last framed the model over. */
let framedOver: number | null = null;

/** A stand-in for a page on the shared frame: it sets the shell's state as it mounts and as it comes back. */
class FramedPage {
  readonly name: string;
  private ctx!: SectionContext;
  private away = false;

  constructor(name: string) {
    this.name = name;
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.present();
  }

  enter(): void {
    this.ctx.tools.explode(() => undefined);
    if (this.away) this.present();
    this.away = false;
  }

  leave(): void {
    this.away = true;
  }

  private present(): void {
    this.ctx.title.set({ title: this.name } as never);
    this.ctx.panels.frame({ kind: 'catalogue', settings: true, left: true });
  }

  frame(): void {}
  layout(): never {
    return {} as never;
  }
  time(): never {
    return { modes: ['real'] } as never;
  }
}

/** A stand-in for a page that still draws its own title: it sets nothing in the shell. */
class OwnPage {
  mount(): void {}
  enter(): void {}
  leave(): void {}
  frame(): void {}
  layout(): never {
    return { dash: 176 } as never;
  }
  time(): never {
    return { modes: ['real'] } as never;
  }
}

vi.mock('../src/ui/gearboxes/section.ts', () => ({ GearboxSection: class extends FramedPage {
  constructor() {
    super('manual');
  }
} }));
vi.mock('../src/ui/gearboxes/automatic/section.ts', () => ({ AutomaticSection: OwnPage }));
vi.mock('../src/i18n/dictionaries.ts', () => ({ withDictionaries: (_names: string[], load: () => Promise<unknown>) => load() }));

const { GearboxPages } = await import('../src/ui/gearboxes/pages.ts');

/** A slot that only counts: the stand-in pages put nothing in. */
const slot = () => ({ parent: {} as HTMLElement, add: () => undefined });

function context(layout: () => { dash: number }): SectionContext {
  return {
    slots: { backdrop: slot(), actions: slot(), title: slot(), tools: slot(), status: slot(), panel: slot(), results: slot(), dash: slot(), afterDash: slot(), root: {} },
    tools: { explode: (on: unknown) => (shell.explode = on), add: () => undefined, addSpeed: () => undefined },
    title: { set: (model: unknown) => (shell.title = model) },
    panels: { frame: (spec: unknown) => (shell.frame = spec), relayout: () => (framedOver = layout().dash) },
    demos: { offer: () => undefined },
    keys: { use: () => undefined },
    time: { refresh: () => undefined },
  } as unknown as SectionContext;
}

/** Lets the lazily loaded page's chunk arrive. */
const loaded = () => new Promise((done) => setTimeout(done, 0));

describe('going from one gearbox page to another', () => {
  let pages: InstanceType<typeof GearboxPages>;
  const automatic = parseRoute('#/gearboxes/automatic');
  const manual = parseRoute('#/gearboxes/manual-rwd');

  beforeEach(() => {
    shell.title = shell.frame = shell.explode = null;
    framedOver = null;
    pages = new GearboxPages();
    pages.mount(context(() => pages.layout({} as never)));
  });

  it('keeps the title and the panels a page sets as it mounts after another page', async () => {
    pages.enter(automatic, null);
    await loaded();
    pages.enter(manual, automatic);
    expect(shell.title).toEqual({ title: 'manual' });
    expect(shell.frame).not.toBeNull();
    expect(shell.explode).not.toBeNull();
  });

  it('takes away what the page that left set, for a page that draws its own', async () => {
    pages.enter(manual, null);
    expect(shell.title).toEqual({ title: 'manual' });
    pages.enter(automatic, manual);
    expect(shell.title).toBeNull();
    expect(shell.frame).toBeNull();
    expect(shell.explode).toBeNull();
    await loaded();
    expect(shell.title).toBeNull();
    // And back: the manual page, mounted before, sets its own again.
    pages.enter(manual, automatic);
    expect(shell.title).toEqual({ title: 'manual' });
    expect(shell.frame).not.toBeNull();
  });

  it('frames the model over the dash of a page that came with its own chunk, after the shell had laid the section out', async () => {
    // The shell lays the section out as it shows it, while the page's code is still on its way: there is no dash yet.
    pages.enter(automatic, null);
    expect(pages.layout({} as never).dash).toBe(0);
    await loaded();
    expect(framedOver).toBe(176);
  });
});
