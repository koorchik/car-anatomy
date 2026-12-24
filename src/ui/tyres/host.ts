// The tyres section as the shell sees it: the pages under one section id, the comparison of five tyres (#/tyres,
// section.ts), a type close by (#/tyres/<type>, type-page.ts) and the laps against the clock (#/tyres/attack,
// attack-page.ts). As in the drivetrains' section (src/ui/drivetrains/host.ts), each page is written as if it were a
// section of its own and comes as a chunk of its own: the host fetches it the first time its address is opened, leaves one page before entering the other, clears
// the shell's TitleBlock and panels' frame between them, and hides what the page not shown put into the shared places.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { PAGE_AWAY as SHELL_PAGE_AWAY } from '../../shell/section-dom.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { PagePlaces } from '../widgets/page-places.ts';
import './host.css';

type Page = Pick<Section, 'mount' | 'enter' | 'leave' | 'frame' | 'layout' | 'laidOut' | 'time'> & {
  /** Fetches what the address asks of the page beyond its own code, before the page is first shown. */
  prepare?(route: Route): Promise<void>;
};

/** The attribute that hides a page's elements while another page is shown (host.css). */
export const PAGE_AWAY = SHELL_PAGE_AWAY.tyres;

/** The section's pages by their name in the address table (src/shell/routes.ts). */
const PAGES: Readonly<Record<string, () => Promise<Page>>> = {
  compare: () => withDictionaries(['tyres', 'tyre-names'], () => import('./section.ts')).then((m) => new m.CompareTyres()),
  catalogue: () => withDictionaries(['tyres', 'tyres-patch', 'tyre-names'], () => import('./type-page.ts')).then((m) => new m.TypePage()),
  attack: () => withDictionaries(['tyres', 'tyres-attack', 'tyre-names', 'car-body'], () => import('./attack-page.ts')).then((m) => new m.AttackPage()),
};
const FIRST = 'compare';
const pageId = (route: Route): string => (route.page in PAGES ? route.page : FIRST);

export class TyresHost implements Section {
  readonly id = 'tyres' as const;
  /** What the first view shows, by the page the section opens on: the comparison draws whole cars, a type's page a tyre. */
  get solidLabel(): string {
    return this.wanted === 'catalogue' ? t('Шина') : t('Ціле авто');
  }

  private ctx!: SectionContext;
  private readonly pages = new Map<string, Page>();
  private readonly loading = new Map<string, Promise<Page>>();
  private shown: string | null = null;
  /** The page the last route asked for, so a chunk that comes late does not open over a later address. */
  private wanted = FIRST;
  private readonly mounted = new Set<string>();
  private readonly owned = new PagePlaces<string>(() => this.places(), PAGE_AWAY);
  /** Whether the section itself is on screen (between the shell's enter and leave). */
  private onScreen = false;

  /** Fetches the page of the section's first address before the shell shows the section. */
  async prepare(route: Route): Promise<void> {
    this.wanted = pageId(route);
    await (await this.load(this.wanted)).prepare?.(route);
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
    this.owned.claim(null);
    page.mount(this.ctx);
    this.mounted.add(id);
    this.owned.claim(id);
  }

  enter(route: Route, from: Route | null): void {
    // What came while other sections were on is theirs.
    if (!this.onScreen) this.owned.claim(null);
    this.onScreen = true;
    const id = pageId(route);
    this.wanted = id;
    const page = this.pages.get(id);
    if (!page) {
      // The page shown stays until the other's code is here.
      const code = this.load(id).then((made) => made.prepare?.(route));
      this.ctx.loading.page(code);
      code.then(
        () => {
          const current = this.ctx.router.current;
          if (this.onScreen && this.wanted === id && current.section === 'tyres' && pageId(current) === id) this.enter(current, from);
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
    // A scene that came on demand has added its own since the page was mounted.
    if (this.shown !== null) this.owned.claim(this.shown, [this.ctx.slots.dash.parent]);
    this.page?.leave(route);
    // The shared TitleBlock and panels' frame are the section's in the shell: each page says its own on every arrival, so
    // what the other page said goes first.
    this.ctx.title.set(null);
    this.ctx.panels.frame(null);
    this.ctx.demos.offer([]);
    this.mountPage(id, page);
    this.shown = id;
    this.owned.reveal(id);
    // Another page of the section is no page this one has been entered from: it takes its places anew.
    page.enter(route, null);
    this.ctx.time.refresh();
    this.ctx.panels.relayout();
  }

  leave(to: Route): void {
    this.onScreen = false;
    if (this.shown !== null) this.owned.claim(this.shown, [this.ctx.slots.dash.parent]);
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
