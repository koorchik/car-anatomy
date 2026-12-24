// The car section as the shell sees it: three pages under one section id, the overview (#/car/<car>, CarSection), the
// car builder (#/car/designer, stage C5) and the beginner's route «How a car works» (#/how/<step>, stage H1). As in the
// suspensions section (src/ui/suspensions/host.ts), each page is written as if it were a section of its own: it fills
// the slots, borrows the shared page while shown and gives it back on leaving. This host mounts a page the first time
// its address is opened (each page's code is a chunk of its own, and load.ts brings the first one alongside), leaves one
// page before entering the other, and hides what the pages not shown put into the shared places: each page's elements
// are claimed right after it mounts. The shell's TitleBlock and the panels' frame are kept
// per section, so the host clears them between the pages, as the suspensions' does.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { PAGE_AWAY as SHELL_PAGE_AWAY } from '../../shell/section-dom.ts';
import { isDriveRoute } from './overview-cars.ts';

/** The builder's page, fetched with its dictionaries the first time it is opened. */
export const loadBuilderPage = (): Promise<typeof import('../car-designer/page.ts')> =>
  withDictionaries(['car', 'car-common', 'engine-common', 'suspension-common', 'car-designer', 'designer', 'presets', 'lubrication-common', 'gearboxes', 'gearbox-designer', 'suspension-designer', 'drivetrains', 'brakes', 'brakes-designer', 'tyres', 'engine-records', 'gearbox-records', 'driving'], () =>
    import('../car-designer/page.ts'),
  );

const loadOverviewPage = (): Promise<typeof import('./section.ts')> => withDictionaries(['car', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./section.ts'));

const loadHowPage = (): Promise<typeof import('../how/page.ts')> => withDictionaries(['how', 'driving'], () => import('../how/page.ts'));

/** The pages' code, as much of it as has come: load.ts brings the first page's, the host fetches the others'. */
export interface CarPageModules {
  overview?: typeof import('./section.ts') | null;
  designer?: Awaited<ReturnType<typeof loadBuilderPage>> | null;
  how?: typeof import('../how/page.ts') | null;
}

/** The attribute that hides a page's elements while another page is shown (car.css, how.css). */
export const PAGE_AWAY = SHELL_PAGE_AWAY.car;

type PageId = keyof CarPageModules;

/** The page a route of the section shows: a build's drive (#/car/designer/<code>?m=drive) is a mode of the overview's (drive-mode.ts). */
const pageOfRoute = (route: Route): PageId => (route.page === 'how' ? 'how' : route.page === 'designer' && !isDriveRoute(route) ? 'designer' : 'overview');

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
  readonly solidLabel = t('Ціле авто');
  private ctx!: SectionContext;
  private readonly pages: Partial<Record<PageId, Page>> = {};
  private shown: PageId | null = null;
  /** The page the last route asked for, so a chunk that comes late does not open over a later address. */
  private wanted: PageId = 'overview';
  private readonly mounted = new Set<PageId>();
  private readonly owned = new Map<Element, PageId>();
  /** Whether the section itself is on screen (between the shell's enter and leave). */
  private onScreen = false;

  constructor(modules: CarPageModules) {
    this.take(modules);
  }

  /** Makes the pages whose code has come. */
  private take({ overview, designer, how }: CarPageModules): void {
    if (overview) this.pages.overview ??= new overview.CarSection();
    if (designer) this.pages.designer ??= new designer.CarDesignerPage();
    if (how) this.pages.how ??= new how.HowPage();
  }

  /** Fetches a page's code; the builder takes the overview's styles, so that chunk comes with it. */
  private async fetch(id: PageId): Promise<void> {
    if (id === 'how') return this.take({ how: await loadHowPage() });
    const [overview, designer] = await Promise.all([this.pages.overview ? null : loadOverviewPage(), id === 'designer' ? loadBuilderPage() : null]);
    this.take({ overview, designer });
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
  }

  /** The page shown now, for checks in the browser. */
  get page(): PageId | null {
    return this.shown;
  }

  private pageOf(id: PageId): Page | null {
    return this.pages[id] ?? null;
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

  /** Shows the elements of page `id` and hides the other pages'. */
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
    const id = pageOfRoute(route);
    this.wanted = id;
    const page = this.pageOf(id);
    if (!page) {
      // The page shown stays until the asked one's code is here.
      const code = this.fetch(id);
      this.ctx.loading.page(code);
      code.then(
        () => {
          const current = this.ctx.router.current;
          if (this.onScreen && this.wanted === id && current.section === 'car' && pageOfRoute(current) === id) this.enter(current, from);
        },
        // The shell has said so, and asks for it again (ctx.loading).
        () => undefined,
      );
      return;
    }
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
      // Each page has its own speeds: the route's last step stands still, the overview's car always does.
      this.ctx.time.refresh();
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
    return (this.shown && this.pageOf(this.shown)?.time()) || { modes: [] };
  }
}
