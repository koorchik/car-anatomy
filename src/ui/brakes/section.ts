// The pages of the types of brake, #/brakes/<type>?s=<scene> (stage B1a): one page for every row of src/data/brakes.ts.
// It owns what the scenes share: the car, the panels with the article, the title with the scenes as its modes, the view
// and the shell's places. The scene shown (scenes.ts) brings its model and its controls.

import { BRAKE_PAGES, brakePage, scenesOfPage, type BrakeArticle, type BrakePage, type BrakeSceneId } from '../../data/brakes.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import { BODY_PARTS } from '../../scene/car/body-parts.ts';
import { BRAKE_PARTS } from '../../scene/brakes/parts.ts';
import { registerParts } from '../../scene/parts-registry.ts';
import type { ModelOptions } from '../../scene/stage.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { parseRoute, type Route } from '../../shell/routes.ts';
import type { KeyBinding, PanelSizes, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { demoCardCover, demoSheetCover } from '../widgets/demo-cover.ts';
import { brakeArticleHtml } from './article.ts';
import { DemoPlayer, type DemoStage } from './demo-player.ts';
import { BRAKE_KEY_CONTEXTS, brakeKeys } from './keys.ts';
import { brakesHref, brakesOfRoute, FIRST_BRAKES } from './pages.ts';
import { SCENE_ATTR, type BrakeModel, type BrakeScene, type SceneHost } from './scene.ts';
import { SCENE_MODULES, sceneModule } from './scenes.ts';
import { esc } from './words.ts';
import './brakes.css';

const PHONE = 860;
/** A desktop narrower than this has room for one side panel. */
const BOTH_PANELS = 1200;
const LEFT_PX = 320;
const BODY_CLASS = 'section-brakes';
const PANEL_CLOSED = 'panel-closed';
/** The page writes its address this long after the last change, so that a slider does not write it at every step. */
const RECORD_AFTER_MS = 300;

/** The articles, each a chunk with its own English. */
const ARTICLES: Readonly<Record<BrakePageId, () => Promise<BrakeArticle>>> = {
  fixed: () => withDictionaries(['brakes-fixed'], () => import('../../data/brake-articles/fixed.ts')).then((m) => m.FIXED_ARTICLE),
  floating: () => withDictionaries(['brakes-floating'], () => import('../../data/brake-articles/floating.ts')).then((m) => m.FLOATING_ARTICLE),
  drum: () => withDictionaries(['brakes-drum'], () => import('../../data/brake-articles/drum.ts')).then((m) => m.DRUM_ARTICLE),
  blended: () => withDictionaries(['brakes-blended'], () => import('../../data/brake-articles/blended.ts')).then((m) => m.BLENDED_ARTICLE),
};

/** The scenes of a page that have what plays them, in the order of its tabs. */
export const scenesHere = (id: BrakePageId): BrakeSceneId[] => scenesOfPage(id).filter((scene) => sceneModule(scene) !== undefined);

export class BrakePages implements SceneHost, DemoStage {
  ctx!: SectionContext;
  page!: BrakePage;
  car!: CarBody;
  phone = false;
  private readonly scenes = new Map<BrakeSceneId, BrakeScene>(SCENE_MODULES.map((m) => [m.id, m.make()]));
  scene!: BrakeScene;
  private model: BrakeModel | null = null;
  present = false;
  private readonly demos = new DemoPlayer(this);
  private readonly borrowed: Array<() => void> = [];
  private readonly shown = new Map<string, string>();
  private readonly found = new Map<string, HTMLElement>();
  private explode = 0;
  private overlaysOn = true;
  private overlaysBox: Element | null = null;
  /** Between a scene's enter and its leave. */
  private sceneOn = false;
  private readonly keys: KeyBinding[] = brakeKeys({ press: (on) => this.present && this.scene.press(on) });
  /** What Space does in a scene that says nothing of it. */
  private readonly spaceHeld = this.keys[0]!.label;
  private figuresShown = false;
  /** What the model was last framed beside (BrakeScene.cover). */
  private covered = '';
  private homedFor: FreezeOptions | null = null;
  private recording: { timer: number; query: Record<string, string | null> } | null = null;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    registerParts(BRAKE_PARTS);
    registerParts(BODY_PARTS);
    const own = (part: 'panel' | 'figures'): string => [...this.scenes].map(([id, s]) => `<div ${SCENE_ATTR}="${id}">${s[part]()}</div>`).join('');
    slots.panel.add(`<div class="panel-scroll" id="brk-setup" data-panel-tab="settings" tabindex="0">${own('panel')}</div>
  <div class="panel-scroll" id="brk-about" data-panel-tab="about" tabindex="0"></div>`);
    slots.results.add(`<div class="panel-scroll brk-results" id="brk-results" tabindex="0">${own('figures')}</div>`);
    for (const [id, scene] of this.scenes) {
      const dash = document.createElement('template');
      dash.innerHTML = scene.dash();
      for (const col of Array.from(dash.content.children)) {
        col.setAttribute(SCENE_ATTR, id);
        slots.dash.add(col);
      }
    }
    for (const scene of this.scenes.values()) scene.mount(this);
    ctx.keys.bind(BRAKE_KEY_CONTEXTS[0], this.keys);
    ctx.view.onChange((mode) => {
      if (this.present) this.model?.setView(mode);
    });
  }

  enter(route: Route, _from: Route | null): void {
    const id = brakesOfRoute(route);
    if (!id) {
      // A type still to come, or one nobody knows, opens the first page.
      this.ctx.router.swap(parseRoute(brakesHref(FIRST_BRAKES)));
      return;
    }
    const had = this.demos.moveOn();
    const arriving = !this.present;
    const another = this.page?.id !== id;
    if (another) this.setPage(id);
    if (arriving) this.takePlaces();
    const scenes = scenesHere(id);
    const asked = scenes.find((scene) => scene === route.query.s) ?? scenes[0]!;
    this.showScene(asked, route.query, another || arriving);
    this.showTitle();
    // The title says how high it stands only now, and another scene may keep other room.
    if (JSON.stringify(this.coverOf(this.viewport)) !== this.covered) this.ctx.panels.relayout();
    if (arriving) {
      this.ctx.time.refresh();
      this.ctx.time.open(this.scene.opens);
    } else if (had) {
      if (had.scene === asked) this.ctx.time.open(had.mode, had.factor);
      else this.ctx.time.open(this.scene.opens);
    }
    const { demos } = this.ctx;
    if (another || arriving) this.demos.offer(id);
    // The address has set the scene anew under a demonstration it still names: the step shown sets it again.
    else if (demos.current && demos.current.id === route.query.demo) demos.open(demos.current.id, demos.current.step);
  }

  leave(): void {
    // Only passed through, on the way to where an unknown address leads: nothing was taken.
    if (!this.present) return;
    this.present = false;
    this.demos.moveOn();
    this.dropRecord();
    this.scene.leave();
    this.sceneOn = false;
    this.takeModelOff();
    // What a scene that came late put on the page is not among what the host hides under another page.
    for (const el of this.ctx.slots.root.querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = true;
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed.length = 0;
  }

  private get viewport(): Viewport {
    const { innerWidth: width, innerHeight: height } = window;
    return { width, height, small: width <= PHONE };
  }

  private coverOf(viewport: Viewport): PanelSizes['cover'] {
    if (!this.present) return undefined;
    const own = (this.scene as BrakeScene | undefined)?.cover?.(viewport);
    const card = viewport.small
      ? demoSheetCover(this.ctx.slots.title.parent.getBoundingClientRect().bottom, viewport.height)
      : demoCardCover(this.ctx.panels.isOpen('left') ? LEFT_PX : 0, false).cover;
    // A scene that keeps room of its own over a phone's sheet, for the labels of its wheels, asks for more than the sheet.
    return own || card ? { ...own, ...card, ...(card && 'bottom' in card ? { bottom: Math.max(card.bottom, own?.bottom ?? 0) } : {}) } : undefined;
  }

  layout(viewport: Viewport): PanelSizes {
    const { width, small } = viewport;
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    const dash = this.dashPx(small);
    const cover = this.coverOf(viewport);
    this.covered = JSON.stringify(cover);
    return { right: 380, left: LEFT_PX, dash, rightLabel: t('Про гальма'), ...(cover ? { cover } : {}) };
  }

  laidOut(): void {
    // The first layout of an arrival comes before its scene.
    if (!this.present || !this.scene) return;
    if (this.figuresShown !== this.wantsFigures()) this.showTitle();
    this.scene.laidOut?.();
  }

  time(): TimeCapabilities {
    return this.scene?.time() ?? { modes: ['readable', 'real'] };
  }

  frame(dt: number): void {
    if (!this.present) return;
    const { stage, time } = this.ctx;
    const { frozen } = time;
    this.demos.frame();
    this.scene.frame(frozen ? 0 : dt);
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  // ---- For the scenes ----

  show(model: BrakeModel, options: ModelOptions): void {
    const { stage, view, slots } = this.ctx;
    this.model = model;
    model.setOverlays(this.overlaysOn);
    model.setView(view.mode);
    model.setExplode(this.explode);
    stage.setModel(model, options);
    slots.partCard.hidden = true;
  }

  record(query: Record<string, string | null>): void {
    this.demos.touched();
    if (this.recording) window.clearTimeout(this.recording.timer);
    this.recording = {
      query: { ...this.recording?.query, ...query },
      timer: window.setTimeout(() => this.settle(), RECORD_AFTER_MS),
    };
  }

  settle(): void {
    if (!this.recording) return;
    const { router } = this.ctx;
    const { query } = this.recording;
    this.dropRecord();
    router.replace({ query: { ...router.current.query, ...query } });
    // The scenes' tabs are links that carry the settings: without this the other scene would open as made.
    this.showTitle();
  }

  turnTo(id: BrakeSceneId, drop: string | null): void {
    const { router } = this.ctx;
    const { demo, ...query } = router.current.query;
    router.replace({ query: { ...query, ...(demo && demo !== drop ? { demo } : {}), s: id === scenesHere(this.page.id)[0] ? null : id } });
    this.showScene(id, router.current.query, false);
    this.showTitle();
  }

  /** A change not written yet belongs to the address being left. */
  private dropRecord(): void {
    if (this.recording) window.clearTimeout(this.recording.timer);
    this.recording = null;
  }

  el<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) {
      el = this.ctx.slots.root.querySelector<HTMLElement>(`#${id}`)!;
      this.found.set(id, el);
    }
    return el as T;
  }

  readonly put = (id: string, text: string): void => {
    if (this.shown.get(id) === text) return;
    this.shown.set(id, text);
    this.el(id).textContent = text;
  };

  // ---- The page and its scene ----

  private setPage(id: BrakePageId): void {
    this.page = brakePage(id) ?? BRAKE_PAGES[0]!;
    this.car = carBodyById(this.page.car)!;
    const about = this.el('brk-about');
    about.textContent = '';
    const { page, car } = this;
    ARTICLES[id]().then(
      (article) => {
        // The visitor may have gone on to another page while the article came.
        if (this.page !== page) return;
        about.innerHTML = brakeArticleHtml(page, article, car);
        about.scrollTop = 0;
      },
      (error: unknown) => console.error(error),
    );
  }

  private showScene(id: BrakeSceneId, query: Readonly<Record<string, string>>, anew: boolean): void {
    this.dropRecord();
    const next = this.scenes.get(id)!;
    const before = this.scene as BrakeScene | undefined;
    if (before === next && !anew) {
      next.open(query);
      return;
    }
    // Asked of the scene and not of the model: a scene may still be waiting for its models.
    if (this.sceneOn) before?.leave();
    this.takeModelOff();
    this.scene = next;
    this.sceneOn = true;
    this.nameShared();
    for (const el of this.ctx.slots.root.querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = el.getAttribute(SCENE_ATTR) !== id;
    next.enter(query);
    next.frame(0);
    this.ctx.time.refresh();
    if (before && before !== next && before.opens !== next.opens) this.ctx.time.open(next.opens);
  }

  /** The shared switch and Space in the words of the scene shown. */
  private nameShared(): void {
    const { label, title } = this.scene.overlays?.() ?? { label: t('Сили'), title: t('Сили, кола тертя й навантаження') };
    const box = this.overlaysBox as HTMLElement;
    box.title = title;
    box.querySelector('.tool-label')!.textContent = label;
    this.keys[0]!.label = this.scene.spaceLabel?.() ?? this.spaceHeld;
  }

  private takeModelOff(): void {
    if (!this.model) return;
    this.ctx.stage.release(this.model);
    this.model.dispose();
    this.model = null;
  }

  // ---- What the page says ----

  private showTitle(): void {
    const { page, car, scene } = this;
    this.figuresShown = this.wantsFigures();
    const scenes = scenesHere(page.id);
    const { router } = this.ctx;
    const sceneHref = (id: BrakeSceneId): string => {
      // Another scene has other demonstrations.
      const { s: _s, demo: _demo, ...query } = router.current.query;
      return router.href({ ...router.current, query: id === scenes[0] ? query : { ...query, s: id } });
    };
    this.ctx.title.set({
      title: page.title(),
      sub: `${esc(car.name)}, ${esc(car.years.replace('-', '–'))}`,
      // One scene needs no choice.
      ...(scenes.length > 1 ? { modes: scenes.map((id) => ({ key: id, label: sceneModule(id)!.label(), href: sceneHref(id), current: id === scene.id })), modeLabel: t('Сцена') } : {}),
      actions: this.figuresShown ? [{ key: 'brk-figures', label: t('Показники'), run: () => this.toggleFigures() }] : [],
    });
    document.title = t('{title}. Анатомія авто', { title: page.title() });
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return window.innerWidth > PHONE && (window.innerWidth < BOTH_PANELS || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && window.innerWidth < BOTH_PANELS) panels.setOpen('right', false);
    panels.relayout();
  }

  // ---- The shell's shared places ----

  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, stage, tools } = this.ctx;
    // No engine turns here, and the section has no sound of its own yet.
    audio.suspend();
    const small = window.innerWidth <= PHONE;
    this.phone = small;
    const results = slots.results.parent;
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    const { body } = document;
    this.borrowed.push(
      this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Про гальма')),
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), t('Показники')),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${this.dashPx(small)}px`),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // No floor shadow on a phone: the shadow pass would draw every big body a second time.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !small),
    );
    const hint = slots.root.querySelector<HTMLElement>('#hint');
    if (hint) this.borrowed.push(this.borrow(() => hint.hidden, (v) => (hint.hidden = v), true));
    if (toggle) this.borrowed.push(this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Про гальма')));
    this.explode = 0;
    tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    const holder = document.createElement('template');
    holder.innerHTML = `<label class="tool brk-overlays"><span class="tool-label"></span><input type="checkbox" id="brk-overlays" /></label>`;
    const box = holder.content.firstElementChild!;
    this.overlaysBox = box;
    const check = box.querySelector('input')!;
    check.checked = this.overlaysOn;
    check.addEventListener('change', () => {
      this.overlaysOn = check.checked;
      this.model?.setOverlays(check.checked);
    });
    tools.add(box);
    this.borrowed.push(() => {
      box.remove();
      tools.explode(null);
    });
    keys.use(BRAKE_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true });
    panels.setOpen('right', !small && window.innerWidth >= BOTH_PANELS);
    panels.setOpen('left', !small);
    panels.relayout();
  }

  private dashPx(small: boolean): number {
    const height = dashHeight(212, small);
    if (this.present) document.body.style.setProperty('--dash-h', `${height}px`);
    return height;
  }

  /** Puts `value` in a shared place and gives back what was there on leaving. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }
}
