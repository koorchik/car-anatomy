// The shell: the page's skeleton and its layout, the stage, the frame loop, the address, the menu, the keys and their
// help, the time and the parts' cards. Sections (section.ts) fill the skeleton and draw their pages; the shell hands
// them the context. An address no section shows gets the card 'no such page' instead of a page, and the empty address
// the home page (src/home/), which comes in its own chunk and covers the skeleton the same way.

import './shell.css';
import './regions.css';
import './tools.css';
import './phone.css';
import { locale } from '../i18n/locale.ts';
import { withDictionaries } from '../i18n/dictionaries.ts';
import { t } from '../i18n/t.ts';
import { Stage, type Insets, type StageRoom } from '../scene/stage.ts';
import type { ScreenBox } from '../scene/stage-room.ts';
import { CodeOnTheWay } from './code-on-the-way.ts';
import { ShellAudio } from './audio-host.ts';
import { DashEdges, dashPage } from './dash-edges.ts';
import { DemoRoom, dashFolds, demoCover, isSheet, takes, type DemoCover } from './demo-room.ts';
import { ShellDemos } from './demos.ts';
import type { SectionCatalogue } from './catalogue.ts';
import type { FreezeOptions } from './freeze.ts';
import { ShellIdle } from './idle.ts';
import { helpHtml, keyHelp } from './key-help.ts';
import { hintRead, keyHintHtml } from './key-hint.ts';
import { touchScreen } from './key-words.ts';
import { SHELL_KEYS, shellBindings, ShellKeys } from './keys.ts';
import { routeEntry, sectionLabel } from './menu-model.ts';
import { chosenCarPages } from './car-pages.ts';
import { ShellMenu } from './menu.ts';
import { modalOpen } from './modal.ts';
import { MODELS_ABOUT_ATTR } from './model-note.ts';
import { ShellNav } from './nav.ts';
import { choosePanelTab, framedSizes, leftLabel, panelTabs, panelTabsHtml, type PanelFrameSpec, type PanelTab } from './panels.ts';
import { NotFound } from './not-found.ts';
import { ParamsSheet } from './params-sheet.ts';
import { PartCard, partCardPlace } from './part-card.ts';
import { partUi } from './part-ui.ts';
import { watchBar } from './low-bar.ts';
import { lowLayout, onePanel, phoneLayout } from './phone.ts';
import type { SectionEntry } from './registry.ts';
import { router, type Router } from './router.ts';
import { formatRoute, parseRoute, type Route } from './routes.ts';
import { ShellRuns } from './run-store.ts';
import { ScaleBar } from './scale-bar.ts';
import { SectionDom } from './section-dom.ts';
import type { AudioHost, KeyBinding, PanelControl, PanelSide, PanelSizes, Section, SectionContext, TimeCapabilities } from './section.ts';
import { skeletonHtml, skeletonOf, type SkeletonElements } from './skeleton.ts';
import { CLEAR_BACK, crosses, DESKTOP_BACK, stageShort, stageTight, titleRows, toolsUnfolded } from './stage-words.ts';
import { ShellStatus } from './status-cards.ts';
import { TableSearch } from './table-search.ts';
import { ShellTime } from './time.ts';
import { followFigure } from './figure-link.ts';
import { figuresHtml, type PageAction } from './title-block.ts';
import { ShellToolRow } from './tool-row.ts';
import { TouchSliders } from './touch-sliders.ts';
import { wireLanguages } from './top-bar.ts';
import { ShellView } from './view.ts';

// For checks in the browser console and the snapshots: the shell's parts, the sections loaded so far, and freeze.
declare global {
  interface Window {
    __app: {
      router: Router;
      stage: Stage;
      audio: AudioHost;
      readonly sections: Readonly<Record<string, Section>>;
      freeze: (options: FreezeOptions | null) => void;
    };
  }
}

/** A section that takes longer than this to load shows that it is loading. */
const LOADING_DELAY_MS = 150;

/** What the shell needs of the home page (src/home/home.ts). */
export interface HomeView {
  /** Shows the page over the shell, or hides it. */
  show(on: boolean): void;
}

/** What the time control offers before any section is shown. */
const NO_SECTION: TimeCapabilities = { modes: ['slow', 'readable', 'real'] };

export class Shell {
  readonly stage: Stage;
  private readonly context: SectionContext;
  private readonly root: HTMLElement;
  private readonly sections: readonly SectionEntry[];
  /** Each section's code, made once and kept for coming back. */
  private readonly loaded = new Map<string, Promise<Section>>();
  private readonly elements: SkeletonElements;
  private readonly audio = new ShellAudio();
  private readonly idle = new ShellIdle();
  private aboutFilled = false;
  private readonly time: ShellTime;
  private readonly view: ShellView;
  /** The row of tools under the stage, the cards over it and the page's demonstrations (the plan of one layout). */
  private readonly tools: ShellToolRow;
  private readonly status: ShellStatus;
  private readonly demos: ShellDemos;
  /** What the page gives up while a demonstration's card is open, and gets back (demo-room.ts). */
  private readonly demoRoom = new DemoRoom();
  /** The key of the first view, whose name in the help of the keys follows the section shown. */
  private readonly solidKey: KeyBinding;
  private readonly scaleBar: ScaleBar;
  /** The card of the part tapped (part-card.ts). */
  private readonly partCard: PartCard;
  /** Hides what a section put into the shared places while another one is shown. */
  private readonly sectionDom: SectionDom;
  /** The arrows at the edges of a dash that scrolls sideways (dash-edges.ts). */
  private readonly dashEdges: DashEdges;
  private readonly menu: ShellMenu;
  private readonly keys: ShellKeys;
  /** The shared navigation: 'All …', ItemNav, VariantList, the table and the keys ← → T [ ] D (nav.ts). */
  private readonly nav: ShellNav;
  /** The panels' frame each section on it asked for (panels.ts), and the right panel's tab it shows. */
  private readonly frames = new Map<string, PanelFrameSpec>();
  private readonly panelTab = new Map<string, PanelTab>();
  /** The panel's tabs as last written. */
  private tabsHtml = '';
  /** A designer's parameters on a phone, over the lower half of the screen. */
  private readonly sheet: ParamsSheet;
  /** The words the frame was last named after on a TitleBlock's drawing (nav.ts). */
  private framedWords: object | null = null;
  /** Watches the card of a demonstration and what its step has put into it. */
  private readonly demoSize = new ResizeObserver(() => this.demoSettled());
  /** The hint of the keys was read on an earlier visit, and is one line now. */
  private readonly hintRead = hintRead();
  private demoExtra: Element | null = null;
  /** The demonstration and the window the card took its room for (DemoRoom.taken). */
  private demoRoomFor = '';
  /** The tool row's height the model is framed over. */
  private framedTools = 0;
  /** The title block's rows the model is framed beside (stage-words.ts). */
  private framedTitle = '';
  /** The shell folded the left panel of a window with room for one: it comes back with the room. */
  private leftGaveWay = false;
  /** The panel's bodies the frame's tabs hide now, to be shown again when the tab or the page changes. */
  private readonly frameHidden = new Set<HTMLElement>();
  /** The timer that shows a section's loading, and the address it is loading for. */
  private loadingTimer: ReturnType<typeof setTimeout> | null = null;
  /** Opens the address again: what a page that did not load asks for. */
  private readonly reopen = (): void => this.go(router.current);
  /** The code of the section shown that is still on its way at this address (LoadingControl). */
  private readonly onTheWay = new CodeOnTheWay((state) => {
    // While another section is on its way, its own loading is what the visitor is told of.
    if (router.current.section !== router.owner) return;
    const entry = this.sections.find((s) => s.id === this.shown?.id);
    if (entry) this.showLoading(state && { entry, ...state, retry: () => this.onTheWay.retry() });
  }, LOADING_DELAY_MS);
  private readonly lost: NotFound;
  private readonly mounted = new Set<Section>();
  /** The sections made so far, by id (window.__app.sections). */
  private readonly made: Record<string, Section> = {};
  private shown: Section | null = null;
  /** True while the card 'no such page' or the home page stands in for a page: the section shown has been left. */
  private away = false;
  /** Fetches the home page's chunk; made once and kept. */
  private readonly loadHome: () => Promise<HomeView>;
  private homeView: Promise<HomeView> | null = null;
  /** True while the home page covers the shell. */
  private atHome = false;
  /** Where focus was before the help of the keys or the card about the models opened, to go back to when it closes. */
  private focusBeforeHelp: HTMLElement | null = null;
  private route: Route | null = null;
  /** Counts the addresses gone to, so that a section that loads late does not cover a later one. */
  private navigation = 0;
  private readonly open: Record<PanelSide, boolean>;
  private wasSmall: boolean;
  private lastFrame = performance.now();

  /**
   * Builds the skeleton in `root`. The first section is the one under the card of every address no other section
   * claims; `home` fetches the home page, the first time the empty address is gone to.
   */
  constructor(root: HTMLElement, sections: readonly SectionEntry[], home: () => Promise<HomeView>) {
    this.root = root;
    this.sections = sections;
    this.loadHome = home;
    document.documentElement.lang = locale;
    document.title = t('Анатомія авто');
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('Інтерактивна база знань про будову автомобіля: ціле авто в рентгені, двигуни, коробки передач і підвіски в 3D. Моделі можна крутити, заводити й слухати, а в конструкторах зібрати власні.'));
    root.innerHTML = skeletonHtml();
    const { slots, elements } = skeletonOf(root);
    this.elements = elements;
    // The first layout places the panel without sliding (start): a phone's would otherwise slide away across the whole
    // page at every load, and take the taps meant for the page while it does.
    elements.panel.classList.add('no-slide');
    this.dashEdges = new DashEdges(root, () => router.current);
    const places = [slots.backdrop, slots.actions, slots.title, slots.tools, slots.status, slots.panel, slots.results, slots.dash, slots.table.head].map((slot) => slot.parent);
    this.sectionDom = new SectionDom([root, ...places, elements.toolSection, elements.speedExtra, elements.statusList]);
    try {
      this.stage = new Stage(elements.canvas);
    } catch (error) {
      console.error(error);
      root.innerHTML = `<div class="no-webgl"><p>${t('Ця сторінка показує двигуни у 3D, а браузер не зміг увімкнути WebGL. Спробуй увімкнути апаратне прискорення або відкрий сторінку в іншому браузері.')}</p></div>`;
      throw error;
    }
    const small = phoneLayout();
    this.open = { right: !small, left: !small };
    this.wasSmall = small;

    this.menu = new ShellMenu(elements.menu, sections, router, chosenCarPages);
    this.lost = new NotFound(elements.notFound);
    const help = elements.keysHelp;
    const about = elements.modelsAbout;
    // Under an overlay only the keys that reach everywhere work: Esc, mostly.
    const keys = new ShellKeys(window, () => this.away || modalOpen());
    this.keys = keys;
    this.time = new ShellTime(elements.speed, () => this.shown?.time() ?? NO_SECTION, { factor: elements.slowdownFactor, clock: elements.timeClock, note: elements.timeNote, what: elements.timeWhat, box: elements.speed.closest<HTMLElement>('.tool-group') });
    this.tools = new ShellToolRow({ row: elements.tools, explodeTool: elements.explodeTool, explode: elements.explode, section: elements.toolSection, speedExtra: elements.speedExtra }, () => this.toolsSettled());
    if (small) this.tools.fold('all');
    this.status = new ShellStatus({ box: elements.statusCards, strip: elements.statusStrip, list: elements.statusList });
    const demos = new ShellDemos(
      { card: elements.demoCard, menu: elements.demoMenu },
      router,
      () => {
        this.demoRoom.panels(this.demos.isOpen, this.open, phoneLayout());
        this.nav?.redraw();
      },
      () => this.demoSettled(),
    );
    this.demos = demos;
    const view = new ShellView(elements.view);
    this.view = view;
    const panels: PanelControl = {
      isOpen: (side) => this.open[side],
      setOpen: (side, open) => {
        if (!this.demoRoom.holds(side, open)) this.open[side] = open;
      },
      reveal: (side, tab) => {
        if (tab && this.shown) {
          this.panelTab.set(this.shown.id, tab);
          this.applyFrame();
        }
        const other = side === 'right' ? 'left' : 'right';
        const over = (phoneLayout() || onePanel()) && this.open[other];
        this.demoRoom.chosen(side, true);
        if (this.open[side] && !over) return;
        this.open[side] = true;
        if (over) this.open[other] = false;
        this.relayout();
        // A page that needs a wider window than most for both side panels shut the one asked for: the other makes room.
        if (this.open[side]) return;
        this.open[side] = true;
        this.open[other] = false;
        this.relayout();
      },
      relayout: () => this.relayout(),
      frame: (spec) => {
        const id = this.shown?.id;
        if (!id) return;
        if (spec) this.frames.set(id, spec);
        else this.frames.delete(id);
        this.applyFrame();
        // 'Change parameters' comes and goes with the designer's frame.
        this.nav.redraw();
        this.relayout();
      },
      tab: (tab) => {
        if (!this.shown || this.panelTab.get(this.shown.id) === tab) return;
        this.panelTab.set(this.shown.id, tab);
        elements.panel.scrollTop = 0;
        this.applyFrame();
      },
    };
    elements.panelTabs.addEventListener('click', (event) => {
      const button = (event.target as Element).closest<HTMLElement>('[data-panel-tab-button]');
      if (!button || !this.shown) return;
      this.panelTab.set(this.shown.id, button.dataset.panelTabButton as PanelTab);
      elements.panel.scrollTop = 0;
      this.applyFrame();
    });
    // The tabs are one stop of Tab, and the arrows go between them, as in any tablist.
    elements.panelTabs.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const tabs = [...elements.panelTabs.querySelectorAll<HTMLElement>('[data-panel-tab-button]')];
      const at = tabs.indexOf(event.target as HTMLElement);
      if (at < 0) return;
      event.preventDefault();
      const next = tabs[(at + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length]!;
      next.click();
      next.focus();
    });
    this.sheet = new ParamsSheet(elements.panel, elements.panelTitleRow, { resized: () => this.relayout(), close: () => setPanel('right', false) });
    this.nav = new ShellNav(
      { topButton: elements.openTable, title: elements.titleShared, tableHead: elements.tableHeadText, table: slots.table, search: new TableSearch(elements.tableTools, slots.table.body) },
      router,
      () => {
        this.refreshHint();
        // Another page of a section may show another thing: the tyres have a page of cars and pages of one tyre.
        if (this.shown) this.nameView(this.shown);
        this.sheet.figures(figuresHtml(this.nav?.state?.figures ?? []));
        // The frame names the panel after the section's words, which come with its catalogue: once they are here. A
        // TitleBlock drawn again with the same words (a designer's name as it is typed) lays nothing out again.
        const words = this.shown ? (this.nav?.wordsOf(this.shown.id) ?? null) : null;
        if (words && this.frames.has(this.shown!.id) && words !== this.framedWords) {
          this.framedWords = words;
          this.applyFrame();
          this.relayout();
        }
      },
      {
        actions: () => {
          const action = demos.action();
          return action ? [action] : [];
        },
        step: (direction) => demos.key(direction < 0 ? 'ArrowLeft' : 'ArrowRight'),
        stepLabel: () => (demos.isOpen ? t('Попередній або наступний крок') : null),
        folded: () => demos.isOpen,
        change: () => (this.shown && this.frames.get(this.shown.id)?.kind === 'designer' ? changeParams : null),
      },
    );
    const changeParams: PageAction = {
      key: 'params',
      label: t('Змінити параметри'),
      run: () => {
        setPanel('right', true);
        this.sheet.focus();
      },
    };
    keys.onUse(() => this.refreshHint());
    this.context = { stage: this.stage, audio: this.audio, slots, router, idle: this.idle, runs: new ShellRuns(), keys, time: this.time, view, panels, title: this.nav.title, tools: this.tools, status: this.status, demos, loading: { page: (code) => this.onTheWay.follow(code, false, this.reopen), part: (code, retry) => this.onTheWay.follow(code, true, retry ?? this.reopen) } };

    const shellKeys = shellBindings({
      // Esc closes what is on top: the help, the sheet, the table, then the part's card.
      close: () => {
        // The browser's own dialog (the forces' diagram) closes itself.
        if (document.querySelector('dialog[open]')) return;
        if (!about.hidden) this.showAbout(false);
        else if (!help.hidden) this.showHelp(false);
        else if (this.menu.sheetOpen) this.menu.openSheet(false);
        else if (slots.table.isOpen) this.nav.closeTable();
        else if (demos.closeMenu() || this.tools.closeMenu() || demos.key('Escape')) return;
        else this.partCard.close();
      },
      view: (mode) => void view.set(mode),
      nextView: () => view.next(),
      help: () => this.showHelp(true),
    });
    this.solidKey = shellKeys[0]!;
    keys.bind(SHELL_KEYS, [...shellKeys, ...this.nav.keys]);
    elements.keysHelpClose.addEventListener('click', () => this.showHelp(false));
    help.addEventListener('click', (event) => {
      if (event.target === help) this.showHelp(false);
    });
    // The line under every panel's head, and any other place that names the attribute, opens the card about the models.
    root.addEventListener('click', (event) => {
      if ((event.target as Element | null)?.closest?.(`[${MODELS_ABOUT_ATTR}]`)) this.showAbout(true);
    });
    elements.modelsAboutClose.addEventListener('click', () => this.showAbout(false));
    about.addEventListener('click', (event) => {
      if (event.target === about) this.showAbout(false);
    });
    const setPanel = (side: PanelSide, open: boolean): void => {
      const panel = side === 'right' ? elements.panel : elements.resultsPanel;
      const hadFocus = panel.contains(document.activeElement);
      this.open[side] = open;
      if (side === 'left') this.leftGaveWay = false;
      this.demoRoom.chosen(side, open);
      // A small laptop has no room for both once the card is closed: the one just asked for is the one to stay.
      if (open && onePanel()) {
        const other = side === 'right' ? 'left' : 'right';
        this.demoRoom.chosen(other, false);
        this.open[other] = false;
      }
      this.relayout();
      // A panel closing under the keyboard's focus hands it to the button that brings the panel back.
      if (!open && hadFocus) {
        const back = side === 'right' ? (phoneLayout() ? elements.panelOpen : elements.panelToggleClosed) : elements.resultsOpen;
        if (!back.hidden) back.focus();
      }
    };
    elements.panelClose.addEventListener('click', () => setPanel('right', false));
    elements.panelToggleClosed.addEventListener('click', () => setPanel('right', true));
    elements.panelOpen.addEventListener('click', () => setPanel('right', true));
    elements.resultsOpen.addEventListener('click', () => setPanel('left', true));
    elements.resultsClose.addEventListener('click', () => setPanel('left', false));
    // A verdict under the page's name, or over a phone's sheet of parameters, opens its reasons in 'Performance'.
    root.addEventListener('click', (event) => followFigure(event.target as Element, elements.resultsPanel, () => panels.reveal('left')));
    wireLanguages(root);
    root.querySelector('.keys-open')?.addEventListener('click', () => this.showHelp(true));
    slots.table.body.addEventListener('click', (event) => {
      const link = (event.target as HTMLElement).closest('a');
      // A card opened in another tab leaves the table where it is.
      if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (!this.nav.followFromTable(link.getAttribute('href')!)) event.preventDefault();
    });
    elements.tableClose.addEventListener('click', () => this.nav.closeTable());
    // Before any page listens to a slider of its own.
    new TouchSliders(window);
    this.partCard = new PartCard(slots.partCard, () => partCardPlace(router.current, demos.current));
    partUi(this.stage, { canvas: elements.canvas, tip: elements.partTip, card: slots.partCard, callout: elements.partsCallout });
    this.scaleBar = new ScaleBar(this.stage, elements.scaleLine, elements.scaleLabel);
    window.addEventListener('popstate', () => this.nav.arrived());
    window.addEventListener('hashchange', () => {
      router.arrived();
      this.go(router.current);
    });
    // The pages' own links (a variant, the way to the designer, a row of the table) are plain `#/…` in their markup.
    // Followed, they keep the visitor's context as the router's writes do, so 'back to the car' stays on the next page.
    document.addEventListener('click', (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href^="#/"]');
      if (!link || link.target) return;
      const written = link.getAttribute('href')!;
      // The way back over the page's name: a page with unsaved work of the visitor's asks first.
      if (link.matches('.back-to-car, .sheet-back') && this.nav.holdsBack()) {
        event.preventDefault();
        return;
      }
      // A mode that changes the page in place takes the place of the current history entry (Router.swap).
      if (link.hasAttribute('data-replace')) {
        event.preventDefault();
        router.swap(parseRoute(written));
        return;
      }
      // «All engines: 132» of another section's page: the table opens over the page it leads to.
      if (link.hasAttribute('data-table')) this.nav.tableOn(router.link(written));
      // The menu's links leave the way back to a step of the route behind (menu.ts marks them).
      const from = link.hasAttribute('data-menu') ? 'menu' : 'page';
      if (router.link(written, from) === written) return;
      event.preventDefault();
      router.follow(written, from);
    });
    window.__app = {
      router,
      stage: this.stage,
      audio: this.audio,
      sections: this.made,
      freeze: (options) => this.freeze(options),
    };
  }

  /**
   * Shows the section of the current address and starts the frame loop. The loader has brought that section
   * alongside the shell's own code, and its catalogue: without it the first picture would stand without the page's
   * neighbours and tabs and jump a moment later, when nav.ts has fetched them. It also says whether the address names a
   * page there is. Null: that one did not come.
   * `reading`: the visitor has had the page's article before them meanwhile (boot-frame.ts), so the panel stays on it
   * even where the page would open on its settings.
   */
  start(section: Section, catalogue: SectionCatalogue | null, reading = false): void {
    if (reading) this.panelTab.set(section.id, 'about');
    const route = router.current;
    this.loaded.set(section.id, Promise.resolve(section));
    const entry = routeEntry(route, this.sections);
    if (catalogue && entry?.id === section.id) this.nav.know(entry, catalogue);
    router.owner = section.id;
    this.show(section);
    new ResizeObserver(() => {
      this.relayout();
      this.demoSettled();
    }).observe(this.root);
    watchBar(this.elements.topBar);
    // On a phone the scale bar stands under the page's title block, whose height each page's buttons, cars and chips
    // decide (a variant list, the way back to the car, a row of demonstrations): a fixed place crossed them.
    // The status cards keep clear of it too, where the stage is too narrow for both side by side.
    const title = this.root.querySelector<HTMLElement>('.engine-name');
    let keepUnderTitle: (() => void) | null = null;
    if (title) {
      keepUnderTitle = () => {
        this.titleBottom();
        this.status.keepClear(title);
        this.titleSettled();
      };
      // A row may grow in the block's own width (the chips come late, a name takes a smaller size): each is watched too.
      const rows = new ResizeObserver(keepUnderTitle);
      const watch = (): void => title.querySelectorAll(':scope, :scope > *, .title-shared > *, .item-nav > *').forEach((el) => rows.observe(el));
      rows.observe(title);
      watch();
      new MutationObserver(watch).observe(title, { childList: true, subtree: true });
    }
    // The status cards stand under the hint of the keys, whose lines each page's keys decide.
    const hint = this.elements.hint;
    new ResizeObserver(() => this.keepHintClear()).observe(hint);
    // On a phone the first visit's hint stands over their strip, whose title may take two lines and which a tap opens.
    const cards = this.elements.statusCards;
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--status-cards-h', `${cards.offsetHeight}px`);
      this.cardsFoot();
    }).observe(cards);
    // The words of a step, a chart or a lab's controls that came into its card: a phone's sheet grew with them.
    this.demoSize.observe(this.elements.demoCard);
    this.relayout();
    // The title block measures its words, which a font changes when it comes: some come only with the first page that uses them.
    document.fonts.addEventListener('loadingdone', () => {
      this.nav.fit();
      this.menu.fit();
      // The tools wrap into other rows too, and the model is framed over them.
      this.toolsSettled();
    });
    requestAnimationFrame(() => requestAnimationFrame(() => this.elements.panel.classList.remove('no-slide')));
    this.route = route;
    // The entry already has the table over its page: a link of the home page led to it, or the page was loaded again.
    router.arrived();
    if (router.covered) this.nav.tableOn(formatRoute(route));
    this.mark(route);
    if (route.section === 'home') {
      // The loader brought this section for the page the visitor was leaving the home page for, and Back came first:
      // the section waits, mounted but not entered, behind the home page.
      this.away = true;
      this.goHome(route);
    } else if (entry && this.nav.lacks(entry, route)) {
      // The section would write its first page over the address: it waits behind the card, not entered.
      this.away = true;
      this.lose(route);
    } else {
      section.enter(route, null);
      // The first section came because nobody else claims the address; it waits behind the card, ready for a link.
      if (!entry) this.lose(route);
    }
    // Before the first picture, not after it: a card that stands under a name of three rows would jump into its place.
    this.tools.measure();
    keepUnderTitle?.();
    requestAnimationFrame(this.frame);
  }

  /**
   * Holds the page still for a snapshot, the same way before and after a change (freeze.ts). Null lets go. The
   * section takes the camera home on its next frame, once the model stands at the frozen angle (TimeControl.frozen).
   */
  freeze(options: FreezeOptions | null): void {
    // Framed anew: the last layout may have measured the tools before a font or a switch came.
    if (options) this.relayout();
    this.time.freeze(options);
    if (!options) this.stage.freeze(null);
  }

  /** The section shown now. */
  get section(): Section | null {
    return this.shown;
  }

  private entryFor(route: Route): SectionEntry {
    return this.sections.find((s) => s.id === route.section) ?? this.sections[0]!;
  }

  /** A section's code, loaded the first time it is wanted. */
  private load(entry: SectionEntry, route: Route): Promise<Section> {
    let section = this.loaded.get(entry.id);
    if (!section) {
      section = entry.load(route);
      this.loaded.set(entry.id, section);
      // A failed download may work on the next visit to the address.
      section.catch(() => this.loaded.delete(entry.id));
    }
    return section;
  }

  private show(section: Section): void {
    // The shell's regions follow the section before it mounts: what it asks of them is its own.
    this.tools.show(section.id);
    this.status.show(section.id);
    this.demos.show(section.id);
    if (!this.mounted.has(section)) {
      this.mounted.add(section);
      this.made[section.id] = section;
      section.mount(this.context);
    }
    this.shown = section;
    this.nameView(section);
    this.time.showSection();
    this.refreshHint();
    this.applyFrame();
  }

  /** The first view in the words of the section shown (Section.solidLabel). */
  private nameView({ solidLabel }: Section): void {
    this.view.name(solidLabel);
    this.solidKey.label = solidLabel;
    this.elements.canvas.setAttribute('aria-label', t('Тривимірна модель: {name}. Перетягуй, щоб обертати, коліщатком наближай.', { name: solidLabel.toLocaleLowerCase() }));
  }

  /**
   * The right panel's tabs for a section on the shared frame (panels.ts): the chosen tab's bodies shown, the other's
   * hidden. Nothing for a section that has not asked for the frame.
   */
  private applyFrame(): void {
    const el = this.elements;
    const spec = this.shown ? this.frames.get(this.shown.id) : undefined;
    const words = this.shown ? this.nav.wordsOf(this.shown.id) : null;
    // A page that leaves the frame, or a tab chosen anew, shows again the bodies the frame's tabs hid; a body its section
    // hid itself (another page of the section) stays hidden.
    for (const body of this.frameHidden) body.hidden = false;
    this.frameHidden.clear();
    if (!spec || !words) {
      el.panelTabs.hidden = true;
      return;
    }
    const tabs = panelTabs(spec, words);
    const chosen = this.panelTab.get(this.shown!.id) ?? spec.first ?? 'about';
    el.panelTabs.hidden = tabs.length === 0;
    // Written only when the page has other tabs, so that the one pressed keeps the focus.
    const html = panelTabsHtml(tabs, 'about');
    if (html !== this.tabsHtml) el.panelTabs.innerHTML = this.tabsHtml = html;
    choosePanelTab(el.panelTabs.querySelectorAll<HTMLElement>('[data-panel-tab-button]'), chosen);
    if (!tabs.length) return;
    for (const body of el.panel.querySelectorAll<HTMLElement>('[data-panel-tab]')) {
      if (body.hidden || body.dataset.panelTab === chosen) continue;
      body.hidden = true;
      this.frameHidden.add(body);
    }
  }

  /** The hint over the stage, from the keys the page has in use (key-hint.ts); empty until it has put any in use. */
  private refreshHint(): void {
    const keys = this.keys;
    this.elements.hint.innerHTML = keyHintHtml(keys.used ? keys.stack : null, (context) => keys.of(context), touchScreen(), this.hintRead);
  }

  /**
   * A section being fetched (the plan of one layout, loading states): the TitleBlock names it and says it is loading,
   * the panel shows its head, the stage 'Loading…'; a failure says so and offers to try again. A mode or a feature of
   * the page shown (`part`) leaves the page as it is: only the stage says that it loads, and a failure stands under the
   * title. Null hides it all.
   */
  private showLoading(state: { entry: SectionEntry; failed: boolean; part?: boolean; retry: () => void } | null): void {
    const el = this.elements;
    if (this.loadingTimer !== null) clearTimeout(this.loadingTimer);
    this.loadingTimer = null;
    const whole = state !== null && !state.part;
    el.titleBlock.classList.toggle('loading', whole);
    el.sectionLoading.hidden = !whole && !state?.failed;
    el.sectionLoading.classList.toggle('of-part', state?.part === true);
    el.stageLoading.hidden = state === null || state.failed;
    el.panelLoading.hidden = !whole;
    // The hint names the keys of the page in use; the coming section's are not in use yet.
    if (!state) {
      this.refreshHint();
      return;
    }
    const retry = `<button class="btn" type="button" id="section-retry">${t('Спробувати ще раз')}</button>`;
    if (state.part) {
      el.sectionLoading.innerHTML = state.failed ? `<p>${t('Не вдалося завантажити цю частину сторінки')}</p>${retry}` : '';
      el.sectionLoading.querySelector('#section-retry')?.addEventListener('click', state.retry);
      return;
    }
    el.hint.innerHTML = '';
    const name = sectionLabel(state.entry.id);
    el.panelLoadingTitle.textContent = name;
    el.sectionLoading.innerHTML = state.failed
      ? `<p class="loading-name">${name}</p><p>${t('Не вдалося завантажити розділ')}</p>${retry}`
      : `<p class="loading-name">${name}</p><p class="loading-bars" aria-hidden="true"><i></i><i></i></p><p class="sr-only">${t('Завантажую…')}</p>`;
    el.sectionLoading.querySelector('#section-retry')?.addEventListener('click', state.retry);
  }

  /** Another address. A section not shown yet loads first; the page stays as it is until then. */
  private go(route: Route): void {
    const ticket = ++this.navigation;
    this.onTheWay.forget();
    if (route.section === 'home') {
      this.goHome(route);
      return;
    }
    if (!routeEntry(route, this.sections)) {
      this.lose(route);
      return;
    }
    const entry = this.entryFor(route);
    if (this.nav.lacks(entry, route)) {
      this.lose(route);
      return;
    }
    if (this.shown?.id === entry.id) {
      this.showLoading(null);
      this.enter(this.shown, route);
      return;
    }
    if (this.loadingTimer !== null) clearTimeout(this.loadingTimer);
    this.loadingTimer = setTimeout(() => {
      if (ticket === this.navigation) this.showLoading({ entry, failed: false, retry: () => this.go(route) });
    }, LOADING_DELAY_MS);
    // The catalogue says whether the address names a page there is, before the section opens its first one instead.
    const catalogue = this.nav.knows(entry) ? null : entry.catalogue().catch(() => null);
    Promise.all([this.load(entry, route), catalogue]).then(
      ([section, known]) => {
        if (known) this.nav.know(entry, known);
        // Another address came while this one's section was loading: that one is shown instead.
        if (ticket !== this.navigation) return;
        this.showLoading(null);
        if (this.nav.lacks(entry, route)) {
          this.lose(route);
          return;
        }
        this.enter(section, route);
      },
      (error: unknown) => {
        console.error(error);
        if (ticket === this.navigation) this.showLoading({ entry, failed: true, retry: () => this.go(route) });
      },
    );
  }

  private enter(section: Section, route: Route): void {
    const from = this.route;
    this.route = route;
    // From here on the address is this section's to write; until now the one shown had lost it already.
    router.owner = section.id;
    // The table lies over the page it was opened on: another address (a link in it, Back) closes it, within the section
    // too. A page whose own address asks for the table opens it after this (ShellNav.tableOn, from mark).
    this.context.slots.table.open(false);
    this.partCard.close();
    this.mark(route);
    // The card of a lost address and the home page have already left the section under them (leaveForCover).
    const left = this.away;
    if (this.away) {
      this.away = false;
      this.lost.show(null);
      this.showHome(false);
      // A closed panel stays out of reach once the card gives the page back.
      this.elements.panel.inert = !this.open.right;
    }
    if (section !== this.shown) {
      // What the page left asked for after the address had changed is not the coming page's to report.
      this.onTheWay.forget();
      if (this.shown) {
        if (!left) this.shown.leave(route);
        // The card gives back what the section lent it before the section's elements are counted, or a lab's controls
        // would count as the next section's and stay hidden on the way back.
        this.demos.show(section.id);
        this.sectionDom.claim(this.shown.id);
      }
      this.audio.release();
      this.show(section);
      this.sectionDom.show(section.id);
      this.tools.refresh();
      this.status.refresh();
      this.relayout();
    }
    section.enter(route, from);
    // Another page or mode starts at its dash's own start, whatever the one before was scrolled to.
    if (!from || dashPage(from) !== dashPage(route)) this.dashEdges.reset();
    this.demos.fromRoute(route);
    // A card closed as a cover came over the page (leaveForCover) left the page laid out for it.
    this.demoSettled();
    // On a phone the panel itself scrolls, whatever stands in it: another page starts at its beginning.
    if (from?.section !== route.section || from.page !== route.page || from.path.join('/') !== route.path.join('/')) this.elements.panel.scrollTop = 0;
  }

  /** No section shows this address: the card says so, and the page under it is left as on going to another section. */
  private lose(route: Route): void {
    this.leaveForCover(route);
    this.showHome(false);
    // After the page under it has left: a page gives back the tab's title it borrowed as it leaves.
    this.lost.show(route, this.menu.items);
  }

  /** The empty address: the home page covers the shell, and the page under it is left as for the card of a lost address. */
  private goHome(route: Route): void {
    this.leaveForCover(route);
    this.lost.show(null);
    const ticket = this.navigation;
    this.homeView ??= this.loadHome();
    this.homeView.then(
      (home) => {
        // Another address came while the home page was loading.
        if (ticket === this.navigation && this.away) {
          this.atHome = true;
          home.show(true);
        }
      },
      (error: unknown) => {
        // A failed download may work on the next visit to the address.
        this.homeView = null;
        console.error(error);
        if (ticket !== this.navigation || !this.away) return;
        // The empty address hides the shell under the home page (base.css); without one its card and menu are the page.
        delete document.body.dataset.section;
        this.root.inert = false;
        this.lost.showFailed(route, this.menu.items, () => this.go(router.current));
      },
    );
    this.root.inert = true;
  }

  /** Leaves the page shown for a cover over it: the card of a lost address or the home page. */
  private leaveForCover(route: Route): void {
    this.route = route;
    // A section that was loading for an earlier address is not coming: the cover says what is here instead.
    this.showLoading(null);
    this.mark(route);
    if (this.away) return;
    this.away = true;
    this.showHelp(false);
    this.showAbout(false);
    this.context.slots.table.open(false);
    this.partCard.close();
    this.demos.dismiss();
    this.shown?.leave(route);
    this.audio.release();
  }

  private showHome(on: boolean): void {
    this.root.inert = on;
    if (!on && this.atHome) {
      this.atHome = false;
      void this.homeView?.then((home) => home.show(false));
    }
  }

  /** The menu and the body's attributes follow the address, before the section draws the page. */
  private mark(route: Route): void {
    // Another address closes the sheet, whichever way it came: a link in the sheet, Back, or a link on the page.
    this.menu.openSheet(false);
    this.menu.update(route);
    document.body.dataset.section = route.section;
    document.body.dataset.page = route.page;
    const entry = routeEntry(route, this.sections);
    if (entry) this.nav.update(entry, route);
  }

  /** The help of the keys: what each key does on the page shown now. */
  private showHelp(on: boolean): void {
    const { keysHelp, keysHelpBody, keysHelpClose } = this.elements;
    if (on === !keysHelp.hidden) return;
    if (on) {
      const groups = keyHelp(this.keys.stack, (context) => this.keys.of(context));
      keysHelpBody.innerHTML = helpHtml(groups);
      this.focusBeforeHelp = document.activeElement as HTMLElement | null;
    }
    keysHelp.hidden = !on;
    if (on) keysHelpClose.focus();
    else this.focusBeforeHelp?.focus?.();
  }

  /** The card about the models (models-about.ts): what is computed, what is simplified, where the numbers come from. */
  private showAbout(on: boolean): void {
    const { modelsAbout, modelsAboutClose } = this.elements;
    if (on === !modelsAbout.hidden) return;
    if (on) void this.fillAbout();
    if (on) this.focusBeforeHelp = document.activeElement as HTMLElement | null;
    modelsAbout.hidden = !on;
    if (on) modelsAboutClose.focus();
    else this.focusBeforeHelp?.focus?.();
  }

  /** Fetches the card's text the first time it is asked for. */
  async fillAbout(): Promise<void> {
    if (this.aboutFilled) return;
    const { modelsAboutBody: body } = this.elements;
    body.innerHTML = `<p role="status">${t('Завантажую…')}</p>`;
    try {
      const { modelsAboutHtml } = await withDictionaries(['home'], () => import('./models-about.ts'));
      body.innerHTML = `${modelsAboutHtml()}\n      `;
      this.aboutFilled = true;
    } catch (error) {
      console.error(error);
      body.innerHTML = `<p role="alert">${t('Не вдалося завантажити цю частину сторінки')}</p><button class="btn" type="button">${t('Спробувати ще раз')}</button>`;
      body.querySelector('button')!.addEventListener('click', () => void this.fillAbout());
    }
  }

  /** What an open demonstration asks of the layout: its step, whether the dash folds, and what the card covers now. */
  private demoNow(): { step: string; folded: boolean; cover: DemoCover | null } {
    const { demos } = this;
    const small = phoneLayout();
    const title = this.root.querySelector('.engine-name');
    const cover = demos.current && title ? demoCover(this.elements.demoCard.getBoundingClientRect(), title.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }, this.elements.tools.offsetHeight + 8) : null;
    return { step: demos.current ? `${demos.current.id} ${demos.current.step}` : '', folded: dashFolds(demos.isOpen, small, demos.usesDash, this.demoRoom.taken), cover };
  }

  /** A demonstration's step is on the page, or its card is gone: the page is laid out again if its room is another one. */
  private demoSettled(): void {
    if (this.away || !this.shown) return;
    const { current } = this.demos;
    const card = this.elements.demoCard;
    // What stands under the step's words comes later than they do, into a card that may be as tall as it can be already.
    const extra = current && card.querySelector('.demo-card-extra');
    if (extra !== this.demoExtra) {
      if (this.demoExtra) this.demoSize.unobserve(this.demoExtra);
      this.demoExtra = extra;
      if (extra) this.demoSize.observe(extra);
    }
    // Another demonstration, or another window, asks for its own room.
    const wanted = current ? `${current.id} ${window.innerWidth} ${window.innerHeight}` : '';
    const given = wanted !== this.demoRoomFor && this.demoRoom.shrink(this.open);
    this.demoRoomFor = wanted;
    this.titleBottom();
    const { step, folded, cover } = this.demoNow();
    this.demoPlace(cover);
    if (given || this.demoRoom.stale(step, folded, cover)) this.relayout();
    if (!current || phoneLayout()) return;
    while (card.scrollHeight > card.clientHeight + 2 && this.demoRoom.grow(this.open, window.innerWidth, this.elements.resultsPanel.offsetWidth)) this.relayout();
  }

  /** Where the card stands, for the tool row: on top of a phone's sheet, or beside a card that has taken its line. */
  private demoPlace(cover: DemoCover | null): void {
    const css = document.documentElement.style;
    const card = this.elements.demoCard.getBoundingClientRect();
    css.setProperty('--demo-sheet-h', `${cover && isSheet(card, window.innerWidth) ? Math.round(card.height) : 0}px`);
    if (cover) css.setProperty('--demo-beside', `${cover.left}px`);
  }

  /** The tool row has taken a line more or given one back: the model is framed over the row as it stands. */
  private toolsSettled(): void {
    if (this.away || !this.shown || lowLayout()) return;
    if (Math.abs(this.elements.tools.offsetHeight - this.framedTools) > 2) this.relayout();
  }

  /**
   * The title block has other rows than the model is framed beside: the page's buttons came, or a line more of them. A
   * list the visitor has opened and the reason under an inactive tab lie over the model for a moment and move nothing.
   */
  private titleSettled(): void {
    if (this.away || !this.shown || phoneLayout()) return;
    const title = this.elements.titleShared;
    if (title.querySelector('.mode-why, .chip-more[aria-expanded="true"], .chips-open[aria-expanded="true"]')) return;
    if (this.titleKey(this.wordsOver()) !== this.framedTitle) this.relayout();
  }

  /** The title block's rows on a computer; a phone's stage starts under its title. */
  private wordsOver(even = false): ScreenBox[] {
    const title = this.root.querySelector('.engine-name');
    return title && !phoneLayout() ? titleRows(title, even) : [];
  }

  /** Rows that stand within a few pixels of where they stood are the same rows. */
  private titleKey(rows: readonly ScreenBox[]): string {
    return rows.map((r) => [r.top, r.right, r.bottom].map((px) => Math.round(px / 6)).join(' ')).join(';');
  }

  /** The hint of the keys steps back where the title block reaches it; the status cards stand under it while it shows. */
  private keepHintClear(rows = this.wordsOver()): void {
    const { hint } = this.elements;
    const box = hint.getBoundingClientRect();
    const crowded = rows.some((row) => crosses(row, box));
    hint.classList.toggle('crowded', crowded);
    document.documentElement.style.setProperty('--hint-bottom', `${crowded ? 0 : Math.ceil(box.bottom)}px`);
  }

  /** What the stage's words leave the model on a computer, for Stage.resize; null on a phone, whose insets say it all. */
  private stageRoom(insets: Insets, dashH: number, { cover, clearOfWords }: PanelSizes, rows: readonly ScreenBox[]): StageRoom | null {
    if (phoneLayout()) return null;
    const { hint, tools, topBar } = this.elements;
    // And what a section keeps in a corner of the stage (the switches of an engine's systems).
    const kept = [...this.root.querySelectorAll('[data-over-stage]')].map((el) => el.getBoundingClientRect());
    const over = [...rows, tools.getBoundingClientRect(), ...kept];
    if (!hint.classList.contains('crowded')) over.push(hint.getBoundingClientRect());
    return {
      bounds: { left: insets.left, right: window.innerWidth - insets.right, top: Math.max(topBar.offsetHeight, cover?.top ?? 0), bottom: window.innerHeight - Math.max(dashH, cover?.bottom ?? 0) },
      over: over.filter((b) => b.right > b.left && b.bottom > b.top),
      ...(toolsUnfolded({ width: window.innerWidth, height: window.innerHeight }) ? { mostBack: clearOfWords ? CLEAR_BACK : DESKTOP_BACK } : {}),
      ...(clearOfWords ? { clear: true } : {}),
    };
  }

  /** What the tool row takes of the status cards' column: its height where it reaches under it, else nothing. */
  private cardsFoot(): void {
    const { statusCards, tools } = this.elements;
    const [cards, row] = [statusCards.getBoundingClientRect(), tools.getBoundingClientRect()];
    if (cards.width === 0) return;
    const under = row.width > 0 && row.right > cards.left && row.left < cards.right;
    document.documentElement.style.setProperty('--cards-foot', `${under ? Math.ceil(row.height) + 12 : 0}px`);
  }

  /** Where the page's title block ends, for what stands under it. */
  private titleBottom(): void {
    const title = this.root.querySelector('.engine-name');
    if (title) document.documentElement.style.setProperty('--title-bottom', `${Math.ceil(title.getBoundingClientRect().bottom)}px`);
  }

  /** The panels from the section's sizes, the stage's insets, then the section's charts. */
  private relayout(): void {
    const section = this.shown;
    if (!section) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const small = phoneLayout(width, height);
    // Crossing into the phone layout or out of it: a side panel would otherwise become a sheet covering the model.
    if (small !== this.wasSmall) {
      this.wasSmall = small;
      this.open.right = !small;
      this.open.left = !small;
      this.demoRoom.crossed(this.open);
    }
    let asked = section.layout({ width, height, small });
    // One side panel beside the model in a window too narrow for both; the left one is back with the room.
    if (this.leftGaveWay && !onePanel(width, height)) {
      this.leftGaveWay = false;
      if (!small && !this.open.left) {
        this.open.left = true;
        asked = section.layout({ width, height, small });
      }
    } else if (onePanel(width, height) && this.open.left && this.open.right && asked.left > 0 && asked.right > 0) {
      this.open.left = false;
      this.leftGaveWay = true;
      asked = section.layout({ width, height, small });
    }
    const frame = this.frames.get(section.id);
    const words = this.nav.wordsOf(section.id);
    const sizes = frame && words ? framedSizes(frame, asked, words) : asked;
    const panelW = this.open.right && !small ? sizes.right : 0;
    const leftW = this.open.left && !small ? sizes.left : 0;
    const el = this.elements;
    const css = document.documentElement.style;
    el.resultsPanel.classList.toggle('closed', !this.open.left);
    this.resultsButton(sizes.left > 0, small);
    // The right panel's name on every place that says it, written here alone: a section that named the heading itself
    // took the next section's words for its own as it left, and came back under them.
    // A page whose code is still on its way has no words yet: the section's name stands, as while a section loads.
    const label = sizes.rightLabel || sectionLabel(section.id);
    for (const named of [this.context.slots.panelTitle, el.panelToggleClosed, el.panelOpen]) named.textContent = label;
    el.panel.setAttribute('aria-label', label);
    // A framed page's left button and panel are named the same on every page (panels.ts); another page names its own.
    if (frame && words) {
      el.resultsOpen.textContent = leftLabel();
      const head = el.resultsPanel.querySelector('.results-head h2');
      if (head) head.textContent = leftLabel();
    }
    // The one place that sets the dash's height: a page asks for it in its layout, and the next page's replaces it. On
    // the body itself, over any rule a page's class on the body might bring.
    const taken = small ? 'own' : this.demos.isOpen ? this.demoRoom.taken : (sizes.cardRoom ?? 'own');
    const folded = dashFolds(this.demos.isOpen, small, this.demos.usesDash, taken);
    const dashH = folded ? 0 : sizes.dash;
    document.body.style.setProperty('--dash-h', `${dashH}px`);
    document.body.classList.toggle('dash-folded', folded);
    document.body.classList.toggle('demo-beside', takes(taken, 'tools'));
    document.body.classList.toggle('demo-wide', takes(taken, 'wide'));
    // A demonstration's card says itself where the tools stand beside it (demoPlace); a page's own is covered for here.
    if (!this.demos.isOpen) css.setProperty('--demo-beside', `${takes(taken, 'tools') ? (sizes.cover?.left ?? 0) : 0}px`);
    css.setProperty('--left-w', `${leftW}px`);
    const sheetH = this.sheet.layout(small && frame?.kind === 'designer', this.open.right, height);
    const covered = Math.max(sizes.cover?.bottom ?? 0, sheetH);
    el.panel.classList.toggle('closed', !this.open.right);
    // A closed panel slides out of sight but stays in the page: inert keeps the keyboard and screen readers out of it.
    el.panel.inert = !this.open.right || !el.notFound.hidden;
    document.body.classList.toggle('panel-closed', !this.open.right);
    el.panelToggleClosed.hidden = this.open.right || small;
    // The button that brings a closed panel back stands over the right end of the top bar, which keeps clear of it.
    if (el.panelToggleClosed.hidden) css.removeProperty('--panel-toggle-w');
    else css.setProperty('--panel-toggle-w', `${el.panelToggleClosed.offsetWidth + 14}px`);
    el.panelOpen.hidden = !small;
    el.panelClose.textContent = small ? t('Закрити') : t('Сховати');
    css.setProperty('--stage-right', `${panelW}px`);
    css.setProperty('--stage-left', `${leftW}px`);
    css.setProperty('--panel-w', `${panelW}px`);
    css.setProperty('--stage-x', `${((leftW + (width - leftW - panelW) / 2) / width) * 100}%`);
    const stage = { width: width - leftW - panelW, height: height - dashH - el.topBar.offsetHeight };
    const tight = !small && stageTight(stage);
    const short = !small && stageShort(stage);
    document.body.classList.toggle('stage-tight', tight);
    document.body.classList.toggle('stage-short', short);
    this.nav.fit();
    this.menu.fit();
    this.titleBottom();
    const desktop = toolsUnfolded({ width, height });
    // Beside a demonstration's card the row is its three buttons; a page's own card leaves a desktop room for all of it.
    if (small || (takes(taken, 'tools') && (this.demos.isOpen || !desktop))) this.tools.fold('all');
    else if (desktop) this.tools.fold('none');
    else this.tools.foldFor(height - dashH - (this.root.querySelector('.engine-name')?.getBoundingClientRect().bottom ?? 0));
    this.tools.measure();
    // The view options wrap into more rows on a narrower stage; the model is framed above them as before.
    // A phone held sideways has the row beside the page's navigation instead (phone.css), and its name in the bar.
    const low = lowLayout(width, height);
    this.framedTools = el.tools.offsetHeight;
    const toolsH = low ? 0 : this.framedTools + 8;
    // On an upright phone a designer's title block carries the design's line and figures too, except over an open sheet.
    const titleH = small ? (frame?.kind === 'designer' && sheetH === 0 && !low ? 130 : 90) : 60;
    // Measured now that the title and the dash stand as the card has them.
    this.titleBottom();
    const now = this.demoNow();
    this.demoPlace(now.cover);
    const card = this.demoRoom.frame(now.step, folded, now.cover);
    const topH = Math.max(titleH, sizes.cover?.top ?? 0, card?.top ?? 0);
    const bottomH = Math.max(covered, card?.bottom ?? 0, dashH + (low ? 8 : small ? Math.max(30, toolsH - 48) : Math.max(28, toolsH * 0.4)));
    const insets: Insets = { left: Math.max(leftW, sizes.cover?.left ?? 0, card?.left ?? 0), right: Math.max(panelW, sizes.cover?.right ?? 0), top: topH, bottom: bottomH };
    const rows = this.wordsOver();
    this.framedTitle = this.titleKey(rows);
    this.keepHintClear(rows);
    this.stage.resize(width, height, insets, this.stageRoom(insets, dashH, sizes, this.wordsOver(true)));
    // The panel's width moved the status cards' column, which may meet the title block now or no longer.
    this.status.keepClear(null);
    this.cardsFoot();
    section.laidOut?.();
    // The page may have taken its own button of the left panel in or out as it was laid out.
    this.resultsButton(sizes.left > 0, small);
  }

  /**
   * The button that opens the left panel, in the top bar: on a phone; on a computer while a demonstration's card folds
   * the page's own button away, whose figures a step may name, and where the panel gave way on a page with none.
   */
  private resultsButton(hasLeft: boolean, small: boolean): void {
    const own = this.nav.state?.actions?.some((a) => a.label === leftLabel()) ?? false;
    this.elements.resultsOpen.hidden = !(hasLeft && (small || (!this.open.left && (this.demos.isOpen || (onePanel() && !own)))));
  }

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    const frozen = this.time.frozen !== null;
    // A frozen page stands still: nothing drawn gets any time to move.
    const dt = frozen ? 0 : Math.max(0, Math.min(0.1, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.audio.tick(dt, frozen);
    this.idle.run();
    // Behind the card of a lost address nothing is drawn.
    if (this.away) return;
    this.shown?.frame(dt, now);
    this.stage.render(dt);
    this.scaleBar.update();
    this.partCard.update();
    this.dashEdges.update(now);
  };
}
