// The shared navigation of every section (the plan of one layout): 'All …: N' and its table, ItemNav and VariantList
// in the TitleBlock, and the keys ← → T [ ] D. All of it comes from the section's catalogue in the registry and from
// what the section says of its page (ctx.title.set); no section draws or binds any of it.
//
// A section that has not moved onto the shared regions yet still draws its own name, neighbours and variants into the
// title slot: for it the shell draws no ItemNav, only the 'All …' button in the top bar, and the keys still work.

import { numberLocale } from '../i18n/locale.ts';
import { t } from '../i18n/t.ts';
import { lacksPage, neighbourHref, neighbours, type CatalogueItem, type SectionCatalogue } from './catalogue.ts';
import { allLabel, catalogueBodyHtml, catalogueHeadHtml } from './catalogue-table.ts';
import { sectionLabel } from './menu-model.ts';
import type { SectionEntry } from './registry.ts';
import type { Router } from './router.ts';
import { formatRoute, parseRoute, type Route, type SectionId } from './routes.ts';
import type { KeyBinding, TableOverlay } from './section.ts';
import type { TableSearch } from './table-search.ts';
import { TitleBlock, type PageAction, type PageWalk, type TitleBlockModel, type TitleState } from './title-block.ts';

/** The neighbours ItemNav walks to: the catalogue's on a catalogue page, or the page's own list (TitleState.walk). */
type Walk = PageWalk;

/** What the shell's other regions add to the navigation: the demonstrations' menu and their steps on ← →. */
export interface NavExtras {
  /** Actions the shell puts before the page's own: 'Demonstrations: N ▾'. */
  actions(): PageAction[];
  /** ← → while a demonstration is open go through its steps: true when it took the key. */
  step(direction: -1 | 1): boolean;
  /** What ← → are called while they go through the steps; null when they walk the catalogue. */
  stepLabel(): string | null;
  /** 'Change parameters', a designer's main button on a phone; null on a page whose panel holds none. */
  change?(): PageAction | null;
  /** A demonstration's card is open: the TitleBlock folds to the page's name (demo-room.ts). */
  folded?(): boolean;
}

const NO_EXTRAS: NavExtras = { actions: () => [], step: () => false, stepLabel: () => null };

/** What the shell's navigation keys do (nav.ts wires them to the catalogue shown). */
export interface NavKeyActions {
  /** The previous (-1) or the next (1) item; false when the page walks no catalogue. */
  step(direction: -1 | 1): boolean;
  table(): void;
  /** The previous (-1) or the next (1) mode of the page; false when it has no modes. */
  mode(direction: -1 | 1): boolean;
  /** Opens the page's demonstrations; false when it has none. */
  demos(): boolean;
}

/** What takes the arrows itself: the panel's article, which scrolls on them, a pedal, an open list, a menu, the panel's tabs. */
const OWN_ARROWS = '.panel-scroll, [role="slider"], [role="listbox"], [role="menu"], [role="tablist"]';

/** Whether a key went to something that takes the arrows itself: they must not walk to another page under it. */
const ownArrows = (target: EventTarget | null): boolean => {
  const el = target as { closest?: (selector: string) => unknown } | null;
  return typeof el?.closest === 'function' && el.closest(OWN_ARROWS) !== null;
};

/**
 * The shell's navigation keys. The labels are the section's (its catalogue's words), so the shell writes them on each
 * page; a key the page has no use for has no label and stays out of the help.
 */
export function navBindings(actions: NavKeyActions): KeyBinding[] {
  return [
    {
      codes: ['ArrowLeft', 'ArrowRight'],
      label: null,
      down: (event) => {
        if (ownArrows(event.target)) return false;
        if (!actions.step(event.code === 'ArrowLeft' ? -1 : 1)) return false;
        event.preventDefault();
        return true;
      },
    },
    { codes: ['KeyT'], label: null, down: () => actions.table() },
    { codes: ['BracketLeft', 'BracketRight'], label: null, down: (event) => actions.mode(event.code === 'BracketLeft' ? -1 : 1) },
    { codes: ['KeyD'], label: null, down: () => actions.demos() },
  ];
}

/** The labels of the navigation keys on a page: from the catalogue's words, null where the page has no such thing. */
export function navLabels(catalogue: SectionCatalogue | null, walks: boolean, state: TitleState | null): Record<'step' | 'table' | 'mode' | 'demos', string | null> {
  const words = catalogue?.words;
  return {
    step: words && walks ? (state?.walk?.words?.either ?? words.either()) : null,
    table: words ? words.all() : null,
    mode: (state?.modes?.length ?? 0) > 1 ? t('Попередній або наступний режим') : null,
    demos: state?.actions?.some((a) => a.key === 'demos') ? t('Демонстрації') : null,
  };
}

/**
 * Where '‹ Previous / Next ›' and ← → lead from a route: the page's own list where it gives one (`own`,
 * TitleState.walk), else the catalogue's neighbours on a catalogue page, and nowhere (null) on a designer or a tool page.
 */
export function pageWalk(entry: SectionEntry, catalogue: SectionCatalogue, route: Route, own?: Walk): Walk | null {
  const kind = entry.kind(route);
  if (own) return own;
  // A section with one page open so far has no other to walk to.
  const at = kind === 'catalogue' && catalogue.items().length > 1 ? neighbours(catalogue, route) : null;
  const link = (item: CatalogueItem) => ({ href: neighbourHref(catalogue, route, item), title: item.title(), short: item.short?.() });
  return at ? { prev: link(at.prev), next: link(at.next) } : null;
}

/**
 * Every short name the neighbours' buttons of a section may carry: the buttons are as wide as the widest of them on each
 * page, so that 'Next' stays under the pointer. Undefined where they say 'Previous' and 'Next', which do not change.
 */
function stepNames(catalogue: SectionCatalogue, walk: Walk | null): string[] | undefined {
  if (!walk?.prev?.short && !walk?.next?.short) return undefined;
  return catalogue.items().flatMap((item) => item.short?.() ?? []);
}

/** A neighbour named in full, with its short name where the full one has it not: what the button says must be in it. */
const fullName = ({ title, short }: { title: string; short?: string }): string => (!short || title.includes(short) ? title : `${title} (${short})`);

/**
 * ItemNav and VariantList for a route of a section: the neighbours (pageWalk) and the variants on a catalogue page,
 * 'All …: N' and the designer's link on every page that has them. `link` writes a page's `#/…` as the router would,
 * with the visitor's context (car=, ret=) kept. Pure, so the test of the registry walks every page with it.
 */
export function itemNavModel(entry: SectionEntry, catalogue: SectionCatalogue, route: Route, link: (hash: string) => string = (hash) => hash, own?: Walk): Pick<TitleBlockModel, 'nav' | 'variants'> {
  const words = catalogue.words;
  const kind = entry.kind(route);
  const at = kind === 'catalogue' ? neighbours(catalogue, route) : null;
  const walk = pageWalk(entry, catalogue, route, own);
  const said = walk?.words;
  const text = { prev: said?.prev ?? words.prev(), next: said?.next ?? words.next() };
  const step = (side: 'prev' | 'next') => {
    const next = walk?.[side];
    if (!next) return undefined;
    const item = side === 'prev' ? (said?.prevItem ?? words.prevItem()) : (said?.nextItem ?? words.nextItem());
    return { href: link(next.href), text: next.short ?? text[side], short: next.short !== undefined, label: `${item}: ${fullName(next)}` };
  };
  const designer = catalogue.designerHref?.(route) ?? null;
  const items = catalogue.items();
  const nav = {
    kind,
    types: at && items.length > 1 ? catalogue.types({ n: items.findIndex((item) => item.id === at.item.id) + 1, of: items.length }) : undefined,
    stepNames: stepNames(catalogue, walk),
    label: t('{section}: {prev} і {next}', { section: sectionLabel(entry.id), prev: text.prev.toLocaleLowerCase(), next: text.next.toLocaleLowerCase() }),
    prev: step('prev'),
    next: step('next'),
    // A tool's own steps lead on there, not the table: the bright button steps back beside them.
    all: { text: allLabel(words, catalogue.count()), quiet: kind === 'tool' && own !== undefined },
    onCard: own?.onCard,
    designer: designer ? { href: link(designer) } : undefined,
  };
  const variants =
    at && !own && at.item.variants.length > 1
      ? { label: words.variants?.() ?? t('Реальні приклади'), of: at.item.title(), list: at.item.variants.map((v) => ({ href: link(neighbourHref(catalogue, route, v)), title: v.title(), current: v.id === at.variant })) }
      : undefined;
  return { nav, variants };
}

/**
 * What the address should say of the scene (`?s=`) on a page whose modes are scenes: the scene shown where the one asked
 * for is not among them (← → keep the key, and the next page may lack the scene; a link may be old), null for the page's
 * first scene, which needs no key. Undefined leaves the address alone.
 */
export function sceneToSay(route: Route, modes: TitleState['modes']): string | null | undefined {
  const asked = route.query.s;
  if (asked === undefined || !modes) return undefined;
  const sceneOf = (href: string): string | null => parseRoute(href).query.s ?? null;
  if (modes.some((mode) => !mode.disabled && sceneOf(mode.href) === asked)) return undefined;
  const shown = modes.find((mode) => mode.current);
  return shown && sceneOf(shown.href);
}

export interface NavElements {
  /** The 'All …' button of the top bar, for a section still drawing its own name. */
  topButton: HTMLButtonElement;
  /** The TitleBlock's rows after the Crumbs. */
  title: HTMLElement;
  /** The words of the table's head. */
  tableHead: HTMLElement;
  table: TableOverlay;
  /** The table's search and its line of groups, which draw its cards again as the visitor types. */
  search?: TableSearch;
}

export class ShellNav {
  private readonly el: NavElements;
  private readonly router: Router;
  private readonly block: TitleBlock;
  private readonly catalogues = new Map<SectionId, SectionCatalogue>();
  private readonly states = new Map<SectionId, TitleState>();
  private entry: SectionEntry | null = null;
  private route: Route | null = null;
  /** The address whose table opens as soon as its page is here (tableOn). */
  private tableAt: string | null = null;
  /** Counts the addresses shown: a table made for one does not open over the next. */
  private visit = 0;
  readonly keys: KeyBinding[];
  /** What each section says of its page (SectionContext.title); set while that section is shown. */
  readonly title: { set(state: TitleState | null): void };

  /** Called after each drawing: the hint over the stage names the keys anew. */
  private readonly rendered: () => void;
  private readonly extras: NavExtras;

  constructor(el: NavElements, router: Router, rendered: () => void = () => undefined, extras: NavExtras = NO_EXTRAS) {
    this.el = el;
    this.router = router;
    this.rendered = rendered;
    this.extras = extras;
    this.block = new TitleBlock(el.title);
    this.keys = navBindings({
      step: (direction) => this.step(direction),
      table: () => void this.openTable(),
      mode: (direction) => this.stepMode(direction),
      demos: () => this.block.run('demos'),
    });
    this.title = {
      set: (state) => {
        const id = this.entry?.id;
        if (!id) return;
        if (state) this.states.set(id, state);
        else this.states.delete(id);
        // The address says what is shown, on every page alike. A page that rewrote its address in place is drawn from it.
        const said = this.router.current;
        const scene = said.section === id ? sceneToSay(said, state?.modes) : undefined;
        if (scene !== undefined) this.router.replace({ query: { ...said.query, s: scene } });
        const now = this.router.current;
        if (this.route && now.section === this.route.section && now.page === this.route.page) this.route = now;
        if (state) document.title = t('{title}. Анатомія авто', { title: state.title });
        this.render();
      },
    };
    el.topButton.addEventListener('click', () => void this.openTable());
    el.title.addEventListener('click', (event) => {
      if ((event.target as Element).closest('[data-open-table]')) void this.openTable();
    });
  }

  /** The address shown, in the section of `entry`. Its catalogue is fetched the first time, then drawn from. */
  update(entry: SectionEntry, route: Route): void {
    this.entry = entry;
    this.route = route;
    const visit = ++this.visit;
    const table = this.tableAt === formatRoute(route);
    this.tableAt = null;
    if (this.catalogues.has(entry.id)) {
      this.render();
      if (table) void this.showTable('page');
      return;
    }
    this.render();
    entry.catalogue().then(
      (catalogue) => {
        this.know(entry, catalogue);
        if (this.entry !== entry) return;
        this.render();
        if (table && this.visit === visit) void this.showTable('page');
      },
      (error: unknown) => console.error(error),
    );
  }

  /** A section's catalogue that came before the first address of the section did. */
  know(entry: SectionEntry, catalogue: SectionCatalogue): void {
    this.catalogues.set(entry.id, catalogue);
  }

  /** Whether a section's catalogue is here. */
  knows(entry: SectionEntry): boolean {
    return this.catalogues.has(entry.id);
  }

  /** Whether the address names an item its section has not (lacksPage); false while the section's catalogue is not here. */
  lacks(entry: SectionEntry, route: Route): boolean {
    const catalogue = this.catalogues.get(entry.id);
    return catalogue !== undefined && lacksPage(catalogue, route);
  }

  /** Whether the page shown keeps the visitor who takes the way back over its name, to ask first (TitleState.wayBack). */
  holdsBack(): boolean {
    return (this.entry && this.states.get(this.entry.id)?.wayBack?.()) ?? false;
  }

  /**
   * The words of a section, once its catalogue is here; null for any but the one of the address. The navigation goes to
   * the coming section while the one shown has yet to leave, whose panel must not take the other's name meanwhile.
   */
  wordsOf(section: string): SectionCatalogue['words'] | null {
    return this.entry?.id === section ? (this.catalogue?.words ?? null) : null;
  }

  private get catalogue(): SectionCatalogue | null {
    return this.entry ? (this.catalogues.get(this.entry.id) ?? null) : null;
  }

  /** What the section shown says of its page; null while it draws its own name. */
  get state(): TitleState | null {
    return this.entry ? (this.states.get(this.entry.id) ?? null) : null;
  }

  /** The block's model for the page shown, from the section's catalogue and what it said of its page. */
  model(state: TitleState): TitleBlockModel {
    const actions = [...this.extras.actions(), ...(state.actions ?? [])];
    const model: TitleBlockModel = { title: state.title, sub: state.sub, figures: state.figures, modes: state.modes, modeLabel: state.modeLabel, actions: actions.length ? actions : undefined };
    const catalogue = this.catalogue;
    if (!catalogue) return model;
    const shared = itemNavModel(this.entry!, catalogue, this.route!, (hash) => this.router.link(hash), state.walk);
    const change = this.extras.change?.() ?? undefined;
    return { ...model, ...shared, nav: shared.nav && { ...shared.nav, change } };
  }

  /** The stage's width changed: the block fits its name and its chips into it again. */
  fit(): void {
    this.block.fit();
  }

  /** Draws the block again: the demonstrations offered or the card opened or closed. */
  redraw(): void {
    this.render();
  }

  /** Draws the block and the top bar's button for the page shown, and names the keys after its catalogue. */
  private render(): void {
    const entry = this.entry;
    const route = this.route;
    if (!entry || !route) return;
    const catalogue = this.catalogue;
    const state = this.states.get(entry.id) ?? null;
    this.block.render(state ? this.model(state) : null, this.extras.folded?.() ?? false);
    const button = this.el.topButton;
    // A section on the shared regions has 'All …' in its ItemNav; another one keeps the top bar's.
    button.hidden = !catalogue || state !== null;
    if (catalogue) {
      // The count hides where the bar is narrow (shell.css), the word stays.
      button.querySelector('.btn-word')!.textContent = catalogue.words.all();
      button.querySelector('.btn-count')!.textContent = `: ${catalogue.count().toLocaleString(numberLocale)}`;
    }
    const extra = this.extras.actions();
    const labels = navLabels(catalogue, catalogue !== null && pageWalk(entry, catalogue, route, state?.walk) !== null, state && { ...state, actions: [...extra, ...(state.actions ?? [])] });
    const [step, table, mode, demos] = this.keys;
    const steps = this.extras.stepLabel();
    step!.label = steps ?? labels.step;
    step!.hint = steps ? undefined : (state?.walk?.words?.other ?? catalogue?.words.other());
    table!.label = labels.table;
    mode!.label = labels.mode;
    demos!.label = labels.demos;
    this.rendered();
  }

  private step(direction: -1 | 1): boolean {
    if (this.extras.step(direction)) return true;
    const entry = this.entry;
    const route = this.route;
    const catalogue = this.catalogue;
    if (!entry || !route || !catalogue) return false;
    const walk = pageWalk(entry, catalogue, route, this.states.get(entry.id)?.walk);
    const to = direction < 0 ? walk?.prev : walk?.next;
    if (!to) return false;
    this.router.push(parseRoute(to.href));
    return true;
  }

  private stepMode(direction: -1 | 1): boolean {
    const modes = this.entry ? this.states.get(this.entry.id)?.modes?.filter((m) => !m.disabled) : undefined;
    if (!modes || modes.length < 2) return false;
    const i = Math.max(0, modes.findIndex((m) => m.current));
    const next = modes[(i + direction + modes.length) % modes.length]!;
    if (next.replace) this.router.swap(parseRoute(next.href));
    else this.router.push(parseRoute(next.href));
    return true;
  }

  /** The next page, if it is the one at `hash`, opens with its section's table 'All …' over it: a link from another section. */
  tableOn(hash: string): void {
    this.tableAt = formatRoute(parseRoute(hash));
  }

  /** The table over the page shown, on an entry of its own in the browser's history: Back closes it. */
  async openTable(): Promise<void> {
    if (!this.el.table.isOpen) await this.showTable('own');
  }

  /** Closes the table by hand (Esc, 'Close'): the page under it stays, and Back does not lead to the table again. */
  closeTable(): void {
    this.el.table.open(false);
    this.router.uncover();
  }

  /**
   * A card or another link of the table was followed: the table goes, and Back brings it back where it was. False for a
   * link to the very page under the table, which leads nowhere: the table just closes.
   */
  followFromTable(hash: string): boolean {
    if (formatRoute(parseRoute(this.router.link(hash))) === formatRoute(this.router.current)) {
      this.closeTable();
      return false;
    }
    if (this.el.search) this.router.leaveTable(this.el.search.view);
    this.el.table.open(false);
    return true;
  }

  /** The browser arrived at a history entry (popstate): the table opens or closes as the entry says. */
  arrived(): void {
    const moved = this.router.arrived();
    // A table still being made for the entry left does not open over this one.
    this.visit++;
    if (!this.router.covered) this.el.table.open(false);
    // Another address: its page comes first, and the table opens over it (update).
    else if (moved) this.tableOn(formatRoute(this.router.current));
    else if (!this.el.table.isOpen) void this.showTable('page');
  }

  /** The table 'All …' of the section shown, the item shown marked; where the visitor left it, if Back led here. */
  private async showTable(how: 'own' | 'page'): Promise<void> {
    const catalogue = this.catalogue;
    const route = this.route;
    if (!catalogue || !route) return;
    const visit = this.visit;
    const data = await catalogue.table();
    // Another page came while the cards were being made.
    if (this.visit !== visit || !this.router.cover(how)) return;
    const words = catalogue.words;
    this.el.tableHead.innerHTML = catalogueHeadHtml(words, catalogue.count());
    const current = catalogue.locate(route);
    this.el.table.show(allLabel(words, catalogue.count()), catalogueBodyHtml(data, current));
    this.el.search?.fill(data, catalogue.count(), current, this.router.tableView);
  }
}
