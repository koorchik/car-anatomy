// The car section as the shell sees it: two pages under one section id, the overview (#/car/<car>, CarSection) and the
// car builder (#/car/designer, stage C5). As in the suspensions section (src/ui/suspensions/host.ts), each page is
// written as if it were a section of its own: it fills the slots, borrows the shared page while shown and gives it
// back on leaving. This host mounts a page the first time its address is opened (the builder's code comes as a chunk
// of its own), leaves one page before entering the other, and hides what the page not shown put into the shared
// places: each page's elements are claimed right after it mounts. The shell's TitleBlock and the panels' frame are kept
// per section, so the host clears them between the pages, as the suspensions' does.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { PAGE_AWAY as SHELL_PAGE_AWAY } from '../../shell/section-dom.ts';
import { isDriveRoute } from './overview-cars.ts';
import type { CarSection } from './section.ts';

/** The builder's page, fetched with its dictionaries the first time it is opened. */
export const loadBuilderPage = (): Promise<typeof import('../car-designer/page.ts')> =>
  withDictionaries(['car', 'engines', 'gearbox-parts', 'suspension', 'car-designer', 'designer', 'presets', 'systems', 'lubrication', 'gearboxes', 'gearbox-designer', 'suspension-designer', 'drivetrains'], () =>
    import('../car-designer/page.ts'),
  );

type BuilderModule = Awaited<ReturnType<typeof loadBuilderPage>>;
type BuilderPage = InstanceType<BuilderModule['CarDesignerPage']>;

/** The attribute that hides a page's elements while the other page is shown (car.css). */
export const PAGE_AWAY = SHELL_PAGE_AWAY.car;

type PageId = 'overview' | 'designer';

interface Page {
  mount(ctx: SectionContext): void;
  enter(route: Route, from: Route | null): void;
  leave(to: Route): void;
  frame(dt: number, now: number): void;
  layout(viewport: Viewport): PanelSizes;
  laidOut?(): void;
  time(): TimeCapabilities;
}

export class CarHost implements Section {
  readonly id = 'car' as const;
  readonly solidLabel: string;
  private ctx!: SectionContext;
  private readonly overview: CarSection;
  private builder: BuilderPage | null;
  private readonly loadBuilder: () => Promise<BuilderModule>;
  private shown: PageId | null = null;
  /** The page the last route asked for, so a chunk that comes late does not open over a later address. */
  private wanted: PageId = 'overview';
  private readonly mounted = new Set<PageId>();
  private readonly owned = new Map<Element, PageId>();
  /** Whether the section itself is on screen (between the shell's enter and leave). */
  private onScreen = false;

  constructor(overview: CarSection, builder: BuilderModule | null, loadBuilder: () => Promise<BuilderModule> = loadBuilderPage) {
    this.overview = overview;
    this.solidLabel = overview.solidLabel;
    this.builder = builder ? new builder.CarDesignerPage() : null;
    this.loadBuilder = loadBuilder;
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
  }

  /** The page shown now, for checks in the browser. */
  get page(): PageId | null {
    return this.shown;
  }

  private pageOf(id: PageId): Page | null {
    return id === 'overview' ? this.overview : this.builder;
  }

  /** The places pages fill, as the shell lists them. */
  private places(): HTMLElement[] {
    const s = this.ctx.slots;
    return [s.root, s.backdrop.parent, s.actions.parent, s.title.parent, s.tools.parent, s.status.parent, s.panel.parent, s.results.parent, s.dash.parent, s.table.head.parent];
  }

  /** Mounts a page once and claims what it put into the places. */
  private mountPage(id: PageId, page: Page): void {
    if (this.mounted.has(id)) return;
    const before = new Set<Element>();
    for (const place of this.places()) for (const el of Array.from(place.children)) before.add(el);
    page.mount(this.ctx);
    this.mounted.add(id);
    for (const place of this.places()) for (const el of Array.from(place.children)) if (!before.has(el) && !this.owned.has(el)) this.owned.set(el, id);
  }

  /** Shows the elements of page `id` and hides the other page's. */
  private reveal(id: PageId): void {
    for (const [el, owner] of this.owned) {
      if (!el.isConnected) {
        this.owned.delete(el);
        continue;
      }
      if (owner === id) el.removeAttribute(PAGE_AWAY);
      else el.setAttribute(PAGE_AWAY, '');
    }
  }

  enter(route: Route, from: Route | null): void {
    this.onScreen = true;
    // A build's drive (#/car/designer/<code>?m=drive) is the overview page's mode, not the builder (drive-mode.ts).
    const id: PageId = route.page === 'designer' && !isDriveRoute(route) ? 'designer' : 'overview';
    this.wanted = id;
    if (id === 'designer' && !this.builder) {
      // The page shown stays until the builder's code is here.
      void this.loadBuilder().then(
        (module) => {
          this.builder ??= new module.CarDesignerPage();
          const current = this.ctx.router.current;
          if (this.onScreen && this.wanted === 'designer' && current.section === 'car' && current.page === 'designer' && !isDriveRoute(current)) this.enter(current, from);
        },
        (error: unknown) => console.error(error),
      );
      return;
    }
    const page = this.pageOf(id)!;
    if (this.shown !== id) {
      if (this.shown) this.pageOf(this.shown)!.leave(route);
      // The shared TitleBlock and panels' frame are the section's in the shell: each page says its own on every enter
      // (the builder since stage U9c), so what the other page said goes first.
      this.ctx.title.set(null);
      this.ctx.panels.frame(null);
      this.mountPage(id, page);
      this.shown = id;
      this.reveal(id);
      page.enter(route, from);
      this.ctx.panels.relayout();
      return;
    }
    page.enter(route, from);
  }

  leave(to: Route): void {
    this.onScreen = false;
    if (this.shown) this.pageOf(this.shown)!.leave(to);
    this.shown = null;
  }

  frame(dt: number, now: number): void {
    if (this.shown) this.pageOf(this.shown)!.frame(dt, now);
  }

  layout(viewport: Viewport): PanelSizes {
    const id = this.shown ?? this.wanted;
    const page = this.pageOf(id);
    // The shell lays the page out before its first enter: a page not mounted yet has nothing to size, and enter lays
    // it out again.
    if (!page || !this.mounted.has(id)) return { right: 380, left: 0, dash: 0, rightLabel: '' };
    return page.layout(viewport);
  }

  laidOut(): void {
    if (this.shown) this.pageOf(this.shown)!.laidOut?.();
  }

  time(): TimeCapabilities {
    return (this.pageOf(this.shown ?? 'overview') ?? this.overview).time();
  }
}
