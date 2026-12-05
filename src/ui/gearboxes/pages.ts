// The gearbox section as the shell sees it: one Section that hands each address to the page that shows it. The
// manual pages (layshaft) are GearboxSection; a page with a section of its own (the planetary automatic, stage K11)
// is listed in OWN_PAGES and loads as a chunk of its own the first time its address is opened. Each page is mounted
// when it is first shown (never while the section is away: mounting sets the stage and the engine), into the same
// slots, through a context of its own (page-scope.ts): what it adds there is recorded in its scope, its lookups search
// only that, and it is hidden while another page of the section shows, the way the shell hides other sections
// (section-dom.ts): a page gets its elements back exactly as it left them. Only what a page adds is its: other
// sections fill the same places, and their elements must never carry PAGE_AWAY.
//
// What the shell keeps for the whole section (the TitleBlock's state, the panels' frame, the explode slider) is
// cleared when another page comes: a page on the shared regions sets it again as it enters, a page not on them yet
// draws its own.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import { PAGE_AWAY as SHELL_PAGE_AWAY } from '../../shell/section-dom.ts';
import { PageScope, scopedContext } from './page-scope.ts';
import { GearboxSection } from './section.ts';

/** The attribute that hides an element of a gearbox page not shown (gearboxes.css). */
export const PAGE_AWAY = SHELL_PAGE_AWAY.gearboxes;

/** Pages with a section of their own, by the id in `#/gearboxes/<page>`. */
const OWN_PAGES: Record<string, () => Promise<GearboxPage>> = {
  automatic: async () => {
    const { AutomaticSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-automatic', 'gearbox-shift-lab'], () => import('./automatic/section.ts'));
    return new AutomaticSection();
  },
  'power-split': async () => {
    const { PowerSplitSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'presets', 'gearbox-power-split'], () => import('./power-split/section.ts'));
    return new PowerSplitSection();
  },
  cvt: async () => {
    const { CvtSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-cvt', 'presets'], () => import('./cvt/section.ts'));
    return new CvtSection();
  },
  sequential: async () => {
    const { SequentialSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-sequential', 'presets'], () => import('./sequential/section.ts'));
    return new SequentialSection();
  },
  differential: async () => {
    const { DifferentialSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'presets', 'gearbox-differential'], () => import('./differential/section.ts'));
    return new DifferentialSection();
  },
  dct: async () => {
    const { DctSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'gearbox-dct', 'gearbox-shift-lab', 'presets'], () => import('./dct/section.ts'));
    return new DctSection();
  },
  awd: async () => {
    const { AwdSection } = await withDictionaries(['engines', 'gearboxes', 'gearbox-parts', 'presets', 'gearbox-awd'], () => import('./awd/section.ts'));
    return new AwdSection();
  },
};

type GearboxPage = Section & { readonly drive?: unknown };

export class GearboxPages implements Section {
  readonly id = 'gearboxes' as const;
  readonly solidLabel = t('Коробка');
  private ctx!: SectionContext;
  /** Each mounted page's elements. */
  private readonly scopes = new Map<string, PageScope>();
  private readonly pages = new Map<string, GearboxPage>();
  /** Pages whose chunk has come while another address was shown: mounted when their address is. */
  private readonly unmounted = new Map<string, GearboxPage>();
  /** Pages whose chunk is on its way, and the address that asked last. */
  private readonly loading = new Set<string>();
  private wanted: { route: Route; from: Route | null } | null = null;
  private current: { key: string; page: GearboxPage } | null = null;
  /** The section is not shown: its page has left already. */
  private away = false;
  /** The manual pages' section, which the window's hooks (window.__engine.gearbox) reach. */
  manual: GearboxSection | null = null;

  /** The one Drive, as the page shown uses it. */
  get drive(): unknown {
    return this.current?.page.drive ?? null;
  }

  /** The page shown. */
  get page(): Section | null {
    return this.current?.page ?? null;
  }

  mount(ctx: SectionContext): void {
    // The way to every gearbox (the button 'All transmissions', T, ← →) is the shell's, from the section's catalogue.
    this.ctx = ctx;
  }

  enter(route: Route, from: Route | null): void {
    const key = this.keyOf(route);
    this.wanted = { route, from };
    let fromForPage = from;
    if (this.current?.key !== key) {
      if (this.current && !this.away) this.current.page.leave(route);
      this.current = null;
      // What the page that left set for the whole section goes before the next page mounts: a page mounting sets its
      // own (a page mounted for the first time after another one would lose its title and panel tabs otherwise). Its
      // elements are hidden first, so that the tool row, refreshed as the slider goes, no longer counts its switches.
      this.show(key);
      this.clearShared();
      let page = this.pages.get(key);
      const ready = this.unmounted.get(key);
      if (!page && ready) {
        this.unmounted.delete(key);
        page = ready;
        this.mountPage(key, page);
      }
      if (!page && key !== 'manual') {
        // The page's chunk first; the page shown meanwhile has left and its elements are hidden.
        this.show(key);
        this.away = false;
        // No page's keys meanwhile; the shell's (T, ← →) still work.
        this.ctx.keys.use([]);
        if (!this.loading.has(key)) {
          this.loading.add(key);
          OWN_PAGES[key]!().then(
            (loaded) => {
              this.loading.delete(key);
              const wanted = this.wanted;
              // Mounted by enter(), after what the shell keeps for the section is cleared; when another address came
              // meanwhile, once its own is opened again.
              this.unmounted.set(key, loaded);
              if (wanted && !this.away && this.keyOf(wanted.route) === key) this.enter(wanted.route, wanted.from);
            },
            (error: unknown) => {
              // A failed download may work on the next visit to the address.
              this.loading.delete(key);
              console.error(error);
            },
          );
        }
        return;
      }
      if (!page) {
        page = this.manual = new GearboxSection();
        this.mountPage(key, page);
      }
      this.current = { key, page };
      // The page enters as if it were shown for the first time since it left.
      fromForPage = null;
    }
    const switched = fromForPage === null && from !== null;
    this.away = false;
    this.show(key);
    this.current!.page.enter(route, fromForPage);
    // Another page of the section offers its own time modes.
    if (switched) this.ctx.time.refresh();
  }

  leave(to: Route): void {
    const was = this.away;
    // Away first: the keys the page leaves in use as it goes are not the section's any more.
    this.away = true;
    if (!was) this.current?.page.leave(to);
    this.ctx.keys.use([]);
  }

  frame(dt: number, now: number): void {
    this.current?.page.frame(dt, now);
  }

  layout(viewport: Viewport): PanelSizes {
    return this.current ? this.current.page.layout(viewport) : { right: 400, left: 340, dash: 0, rightLabel: t('Про коробку') };
  }

  laidOut(): void {
    this.current?.page.laidOut?.();
  }

  time(): TimeCapabilities {
    return this.current ? this.current.page.time() : { modes: ['slow', 'readable', 'real'] };
  }

  private keyOf(route: Route): string {
    const id = route.page === 'catalogue' ? route.path[0] : undefined;
    return id && OWN_PAGES[id] ? id : 'manual';
  }

  /** Mounts a page in a context of its own: what it adds through it is its. */
  private mountPage(key: string, page: GearboxPage): void {
    const scope = new PageScope();
    this.scopes.set(key, scope);
    this.pages.set(key, page);
    page.mount(scopedContext(this.ctx, scope));
  }

  /** What the shell holds for the section, which the page that left may have set: the next page sets its own. */
  private clearShared(): void {
    this.ctx.title.set(null);
    this.ctx.panels.frame(null);
    this.ctx.tools.explode(null);
  }

  private show(key: string): void {
    for (const [owner, scope] of this.scopes) {
      for (const el of scope.elements) {
        if (owner === key) el.removeAttribute(PAGE_AWAY);
        else el.setAttribute(PAGE_AWAY, '');
      }
    }
  }
}
