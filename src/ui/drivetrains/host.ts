// The drivetrains section as the shell sees it: its pages under one section id, the comparison of drives (#/drivetrains,
// section.ts), two cars side by side (#/drivetrains/pair, pair/page.ts, stage W6; on the move, pair/motion.ts, stage W8), the layouts' own pages
// (#/drivetrains/<layout>, layout/page.ts, stage V5b1) and the designer (#/drivetrains/designer, designer/page.ts, stage
// V9b). As in the car's section
// (src/ui/car/host.ts), each page is written as if it were a section of its own and comes as a chunk of its own: the
// host fetches it the first time its address is opened, leaves one page before entering the other, clears the shell's
// TitleBlock and panels' frame between them, and hides what the page not shown put into the shared places. A page is a
// row of PAGES.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { PAGE_AWAY as SHELL_PAGE_AWAY } from '../../shell/section-dom.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { motionSceneOf } from './compare-modes.ts';
import './host.css';

type Page = Pick<Section, 'mount' | 'enter' | 'leave' | 'frame' | 'layout' | 'laidOut' | 'time'>;

/** The attribute that hides a page's elements while another page is shown (host.css). */
export const PAGE_AWAY = SHELL_PAGE_AWAY.drivetrains;

/** The section's pages by their name in the address table (src/shell/routes.ts). */
const PAGES: Readonly<Record<string, () => Promise<Page>>> = {
  compare: () => withDictionaries(['drivetrains', 'driving'], () => import('./section.ts')).then((m) => new m.DrivetrainsSection()),
  catalogue: () =>
    withDictionaries(['drivetrains', 'drivetrains-pages', 'driveline-parts', 'driveline-overlays', 'car-common', 'suspension-common', 'engine-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./layout/page.ts')).then((m) => new m.LayoutPages()),
  designer: () =>
    withDictionaries(['drivetrains', 'drivetrains-designer', 'driveline-parts', 'driveline-overlays', 'car-common', 'suspension-common', 'engine-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./designer/page.ts')).then((m) => new m.DrivetrainDesignerPage()),
  pair: () =>
    withDictionaries(['drivetrains', 'drivetrains-pair', 'drive-modes', 'driveline-parts', 'car-common', 'suspension-common', 'engine-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./pair/page.ts')).then((m) => new m.PairPage()),
  // The same pair on the move (stage W8): an address of the pair with a scene.
  'pair-motion': () =>
    withDictionaries(['drivetrains', 'drivetrains-pair', 'driveline-parts', 'driveline-overlays', 'car-common', 'suspension-common', 'engine-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./pair/motion.ts')).then((m) => new m.PairMotionPage()),
};
const FIRST = 'compare';
const pageId = (route: Route): string => (motionSceneOf(route) ? 'pair-motion' : route.page in PAGES ? route.page : FIRST);

export class DrivetrainsHost implements Section {
  readonly id = 'drivetrains' as const;
  readonly solidLabel = t('Ціле авто');
  private ctx!: SectionContext;
  private readonly pages = new Map<string, Page>();
  private readonly loading = new Map<string, Promise<Page>>();
  private shown: string | null = null;
  /** The page the last route asked for, so a chunk that comes late does not open over a later address. */
  private wanted = FIRST;
  private readonly mounted = new Set<string>();
  private readonly owned = new Map<Element, string>();
  /** Whether the section itself is on screen (between the shell's enter and leave). */
  private onScreen = false;

  /** Fetches the page of the section's first address before the shell shows the section. */
  async prepare(route: Route): Promise<void> {
    await this.load(pageId(route));
  }

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
  }

  /** The page shown now, for checks in the browser. */
  get page(): Page | null {
    return this.shown === null ? null : this.pages.get(this.shown)!;
  }

  private load(id: string): Promise<Page> {
    let page = this.loading.get(id);
    if (!page) {
      page = PAGES[id]!().then((made) => {
        this.pages.set(id, made);
        return made;
      });
      // A chunk the network lost is asked for again at the next address.
      page.catch(() => this.loading.delete(id));
      this.loading.set(id, page);
    }
    return page;
  }

  /** The places pages fill, as the shell lists them. */
  private places(): HTMLElement[] {
    const s = this.ctx.slots;
    return [s.root, s.backdrop.parent, s.actions.parent, s.title.parent, s.tools.parent, s.status.parent, s.panel.parent, s.results.parent, s.dash.parent, s.table.head.parent];
  }

  /** Mounts a page once and claims what it put into the places. */
  private mountPage(id: string, page: Page): void {
    if (this.mounted.has(id)) return;
    const before = new Set<Element>();
    for (const place of this.places()) for (const el of Array.from(place.children)) before.add(el);
    page.mount(this.ctx);
    this.mounted.add(id);
    for (const place of this.places()) for (const el of Array.from(place.children)) if (!before.has(el) && !this.owned.has(el)) this.owned.set(el, id);
  }

  /** Shows the elements of page `id` and hides the others'. */
  private reveal(id: string): void {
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
    const id = pageId(route);
    this.wanted = id;
    const page = this.pages.get(id);
    if (!page) {
      // The page shown stays until the other's code is here.
      const code = this.load(id);
      this.ctx.loading.page(code);
      code.then(
        () => {
          const current = this.ctx.router.current;
          if (this.onScreen && this.wanted === id && current.section === 'drivetrains' && pageId(current) === id) this.enter(current, from);
        },
        // The shell has said so, and asks for it again (ctx.loading).
        () => undefined,
      );
      return;
    }
    if (this.shown === id) {
      page.enter(route, from);
      return;
    }
    this.page?.leave(route);
    // The shared TitleBlock and panels' frame are the section's in the shell: each page says its own on every arrival, so
    // what the other page said goes first.
    this.ctx.title.set(null);
    this.ctx.panels.frame(null);
    this.mountPage(id, page);
    this.shown = id;
    this.reveal(id);
    // Another page of the section is no page this one has been entered from: it takes its places anew.
    page.enter(route, null);
    this.ctx.time.refresh();
    this.ctx.panels.relayout();
  }

  leave(to: Route): void {
    this.onScreen = false;
    this.page?.leave(to);
    this.shown = null;
  }

  frame(dt: number, now: number): void {
    this.page?.frame(dt, now);
  }

  layout(viewport: Viewport): PanelSizes {
    const page = this.page;
    // The shell lays the page out before its first enter: a page not entered yet has nothing to size, and enter lays it
    // out again.
    return page ? page.layout(viewport) : { right: 380, left: 0, dash: dashHeight(212, viewport.small), rightLabel: '' };
  }

  laidOut(): void {
    this.page?.laidOut?.();
  }

  time(): TimeCapabilities {
    return this.page?.time() ?? { modes: ['real'] };
  }
}
