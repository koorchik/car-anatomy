// The pages of the types of tyre, #/tyres/<type>?s=<scene> (stage T3a): one page for every row of src/data/tyres.ts. It
// owns the tyre: its type from the address, its car and its settings (`c`, `y`, the same code as the comparison's), the
// panels with the article, the title, the strip of effects and the shell's places. The scene shown (type-scenes.ts)
// brings its model and draws the frame.

import './tyres.css';
import './type.css';
import { carBodyById } from '../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../data/tyre-names.ts';
import { tyrePage, type TyreSceneId } from '../../data/tyres.ts';
import { withDictionaries } from '../../i18n/dictionaries.ts';
import { t } from '../../i18n/t.ts';
import type { ModelOptions } from '../../scene/stage.ts';
import { kmhToMps } from '../../shared/units.ts';
import type { FreezeOptions } from '../../shell/freeze.ts';
import { modelOpening } from '../../shell/model-note.ts';
import { leftLabel } from '../../shell/panels.ts';
import { phoneLayout } from '../../shell/phone.ts';
import type { PanelSizes, Route, Section, SectionContext, TimeCapabilities, Viewport } from '../../shell/section.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { dashHeight } from '../widgets/dash-size.ts';
import { compareHref, typeOfRoute } from './catalogue.ts';
import { controlChain, type Control } from './chain-pick.ts';
import { ChainStrip } from './chain-strip.ts';
import type { TypeAct } from './demo-steps-type.ts';
import { demosOfPage } from './demo-list.ts';
import { besideDemo, LEFT_PX } from './demo-room.ts';
import { TyreDemoPlayer, type DemoStage } from './demo-player.ts';
import { TYRE_PAGE_KEY_CONTEXTS, tyreKeys } from './keys.ts';
import { stopHref } from './pages.ts';
import { patchStateOf } from './patch-reading.ts';
import type { MarksArticle } from './marks-article.ts';
import { roomForBoth, titleRoom } from './room.ts';
import { SetupPanel } from './setup-panel.ts';
import { allowed, queryOf, TELLING_KMH, type CompareState } from './state.ts';
import { SCENE_ATTR, type TypeHost, type TypeScene } from './type-scene.ts';
import { TYPE_SCENES, typeSceneModule } from './type-scenes.ts';
import { esc, sizeText } from './words.ts';
import { carOn } from './lanes.ts';

const BODY_CLASS = 'section-tyre';
const PANEL_CLOSED = 'panel-closed';
/** The address follows a slider only once it rests. */
const ADDRESS_MS = 300;

type Model = Parameters<TypeHost['show']>[0];

export class TypePage implements Omit<Section, 'id' | 'solidLabel'>, TypeHost, DemoStage<TypeAct> {
  ctx!: SectionContext;
  phone = false;
  private type!: TyreId;
  private state!: CompareState;
  private readonly scenes = new Map<TyreSceneId, TypeScene>(TYPE_SCENES.map((scene) => [scene.id, scene.make()]));
  private scene: TypeScene | null = null;
  private model: Model | null = null;
  /** One for each scene: two of them may have the same control. */
  private readonly setups = new Map<TyreSceneId, SetupPanel>();
  /** Space, in the words of the scene shown. */
  private readonly goKeys = tyreKeys({ go: () => this.scene?.go() });
  private chain!: ChainStrip;
  /** The control touched last, which the strip of effects tells of. */
  private touched: Control | null = null;
  present = false;
  private readonly demos = new TyreDemoPlayer<TypeAct>(this, () =>
    withDictionaries(['tyres-demos'], () => import('./demo-steps-type.ts')).then(({ stepsOf }) => ({ steps: (id) => stepsOf(id, this.type) })));
  private borrowed: Array<() => void> = [];
  /** The articles come after the page, in a chunk of their own. */
  private articles: typeof import('./type-article.ts') | null = null;
  private marks: MarksArticle | null = null;
  /** «What is written on a tyre» was asked for before it came. */
  private wantsMarks = false;
  private readonly found = new Map<string, HTMLElement>();
  private readonly written = new Map<string, string>();
  private explode = 0;
  private figuresShown = false;
  private addressTimer: ReturnType<typeof setTimeout> | undefined;
  private homedFor: FreezeOptions | null = null;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    const own = (part: 'setup' | 'about' | 'figures'): string => [...this.scenes].map(([id, scene]) => `<div ${SCENE_ATTR}="${id}">${scene[part]()}</div>`).join('');
    slots.panel.add(`<div class="panel-scroll" id="typ-setup" data-panel-tab="settings" tabindex="0">${own('setup')}</div>
  <div class="panel-scroll" id="typ-about" data-panel-tab="about" tabindex="0"><div id="typ-article"></div><p id="typ-links"></p>${own('about')}<section id="typ-alignment"></section><p class="ty-note">${modelOpening()}</p><section id="typ-marks"></section></div>`);
    withDictionaries(['tyres-types'], () => import('./type-article.ts')).then(
      (articles) => {
        this.articles = articles;
        this.marks = new articles.MarksArticle(this.el('typ-marks'));
        if (this.type) this.writeArticle();
        if (this.wantsMarks) this.showMarks();
      },
      (error: unknown) => console.error(error),
    );
    slots.results.add(`<div class="panel-scroll ty-results" id="typ-results" tabindex="0">${own('figures')}</div>`);
    for (const [id, scene] of this.scenes) {
      const dash = document.createElement('template');
      dash.innerHTML = scene.dash();
      for (const column of Array.from(dash.content.children)) {
        column.setAttribute(SCENE_ATTR, id);
        slots.dash.add(column);
      }
    }
    for (const own of this.el('typ-setup').querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) {
      this.setups.set(own.getAttribute(SCENE_ATTR) as TyreSceneId, new SetupPanel(own, { change: (change, control) => this.edit(change, control) }));
    }
    this.chain = new ChainStrip(ctx.status.card('tyre-chain'));
    for (const scene of this.scenes.values()) scene.mount(this);
    ctx.keys.bind(TYRE_PAGE_KEY_CONTEXTS[0], this.goKeys);
    ctx.view.onChange((mode) => {
      if (this.present) this.model?.setView(mode);
    });
  }

  enter(route: Route, _from: Route | null): void {
    const type = typeOfRoute(route);
    if (!type) {
      // What is no type at all opens the comparison; the address keeps the car and the settings.
      this.ctx.router.swap({ section: 'tyres', page: 'compare', path: [], query: route.query });
      return;
    }
    this.demos.moveOn();
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    clearTimeout(this.addressTimer);
    const another = this.type !== type;
    this.type = type;
    const scene = this.sceneOf(route.query.s);
    const anotherScene = scene !== this.scene;
    this.state = scene.stateOf?.(type, route.query) ?? patchStateOf(type, route.query);
    if (arriving) this.touched = null;
    if (another) {
      this.writeArticle();
      this.el('typ-about').scrollTop = 0;
    }
    this.showScene(scene, arriving);
    this.write();
    if (arriving) {
      this.ctx.time.refresh();
      this.ctx.time.open(this.scene!.opens);
    } else if (anotherScene) {
      // Its canvases were hidden, maybe through a change of the window, and it keeps other parts of the stage free. The
      // host lays the page out only when the page itself arrives.
      this.ctx.panels.relayout();
    }
    if (arriving || another) this.demos.offer(demosOfPage('catalogue', type));
    else this.demos.resume(route.query.demo);
  }

  leave(): void {
    // Only passed through, on the way to where an unknown address leads: nothing was taken.
    if (!this.present) return;
    clearTimeout(this.addressTimer);
    this.demos.moveOn();
    this.present = false;
    // Asked for and left before the articles came: they must not open a panel of the page shown by then.
    this.wantsMarks = false;
    this.scene?.leave();
    this.takeModelOff();
    this.scene = null;
    this.chain.show(null);
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  layout(viewport: Viewport): PanelSizes {
    const { width, height, small } = viewport;
    const { panels } = this.ctx;
    if (!small && !roomForBoth(width, height) && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    const own = this.scene?.cover?.(viewport);
    const left = titleRoom(viewport, panels.isOpen('left') ? LEFT_PX : 0, panels.isOpen('right') ? 380 : 0);
    const cover = besideDemo(this.ctx, viewport, left > 0 ? { ...own, left } : own);
    return { right: 380, left: LEFT_PX, dash: dashHeight(212, small), rightLabel: t('Про шини'), ...(cover ? { cover } : {}) };
  }

  laidOut(): void {
    if (!this.present || !this.scene) return;
    if (this.figuresShown !== this.wantsFigures()) this.showTitle();
    this.scene.laidOut();
  }

  time(): TimeCapabilities {
    return this.scene?.time() ?? { modes: ['real'] };
  }

  frame(dt: number): void {
    if (!this.present) return;
    this.demos.frame();
    const { stage, time: { frozen } } = this.ctx;
    this.scene!.frame(frozen ? 0 : dt);
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
  }

  // ---- For the scenes

  edit(change: Partial<CompareState>, control: Control | null = this.touched): void {
    this.demos.touched();
    this.touched = control;
    this.state = allowed({ ...this.state, ...change });
    this.scene!.change(this.state);
    this.write();
    clearTimeout(this.addressTimer);
    this.addressTimer = setTimeout(() => this.writeAddress(), ADDRESS_MS);
  }

  show(model: Model, options: ModelOptions): void {
    const { stage, view, slots } = this.ctx;
    this.model = model;
    model.setView(view.mode);
    model.setExplode(this.explode);
    stage.setModel(model, options);
    slots.partCard.hidden = true;
  }

  el<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) this.found.set(id, (el = this.ctx.slots.root.querySelector<HTMLElement>(`#${id}`)!));
    return el as T;
  }

  put(id: string, text: string): void {
    if (this.written.get(id) === text) return;
    this.written.set(id, text);
    this.el(id).textContent = text;
  }

  // ---- The demonstrations (demo-player.ts)

  keep(): () => void {
    this.writeAddress();
    const { state, scene, touched } = this;
    return () => {
      this.touched = touched;
      this.turn(scene!, state);
    };
  }

  perform({ scene, state }: TypeAct): void {
    this.touched = null;
    this.turn(this.scenes.get(scene)!, state);
  }

  /** Another scene or another state of this one, with nothing of its event left in play. The address keeps what it says. */
  private turn(scene: TypeScene, state: CompareState): void {
    this.state = state;
    scene.rest?.();
    this.showScene(scene, false);
    this.write();
  }

  // ---- The page and its scene

  /** The scene an address asks for; the page's first where it has no such one. */
  private sceneOf(asked: string | undefined): TypeScene {
    const [first, ...rest] = tyrePage(this.type)!.scenes;
    return this.scenes.get(rest.find((scene) => scene === asked) ?? first!)!;
  }

  private showScene(scene: TypeScene, arriving: boolean): void {
    const { id } = scene;
    if (this.scene === scene && !arriving) {
      this.scene.change(this.state);
      return;
    }
    this.scene?.leave();
    this.takeModelOff();
    this.scene = scene;
    for (const key of this.goKeys) key.label = this.scene.goLabel;
    for (const el of this.ctx.slots.root.querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = el.getAttribute(SCENE_ATTR) !== id;
    this.scene.enter(this.state);
    this.ctx.time.refresh();
  }

  private takeModelOff(): void {
    if (!this.model) return;
    this.ctx.stage.release(this.model);
    this.model.dispose();
    this.model = null;
  }

  private writeAddress(): void {
    clearTimeout(this.addressTimer);
    if (!this.present) return;
    const { query } = this.ctx.router.current;
    const own = this.scene!.queryOf?.(this.state) ?? queryOf(this.state);
    const { c, y } = own;
    // A scene that knows one road leaves the road of the address to the others.
    const g = this.scene!.ownRoad ? own.g : query.g;
    this.ctx.router.replace({ query: Object.fromEntries(Object.entries({ ...query, c, g, y }).filter((entry): entry is [string, string] => entry[1] !== undefined)) });
    this.showTitle();
  }

  // ---- What the page says

  private write(): void {
    const { state, scene } = this;
    // The wheel shown has one width; the other axle's keeps its own.
    this.setups.get(scene!.id)!.show(state, [state.axle === 0 ? 'rear' : 'front']);
    // On a dry road the chain has no word for the tread, and the scene does: a worn one holds a little more there.
    const touched = scene!.ownWords ? null : this.touched;
    const told = touched && (touched !== 'tread' || state.surface === 'wet');
    this.chain.show(told && !this.demos.playing ? controlChain(state, touched, scene!.chainSpeed?.(state) ?? kmhToMps(TELLING_KMH.dry)) : null);
    this.showAttackLink();
    this.showLinks();
    this.showTitle();
  }

  private writeArticle(): void {
    if (!this.articles) return;
    this.el('typ-article').innerHTML = this.articles.typeArticleHtml(this.type);
    this.el('typ-alignment').innerHTML = this.articles.alignmentHtml(this.type);
    this.marks!.setType(this.type);
    this.showAttackLink();
  }

  /** A track type's laps against the clock, on the page's car: the link stands in the article, which may come after the page. */
  private showAttackLink(): void {
    this.articles?.showAttackLink(this.el('typ-article').querySelector<HTMLElement>('#typ-attack'), this.type, this.state.car);
  }

  /** «What is written on a tyre», which every type's page carries under its own article. */
  private showMarks(): void {
    this.wantsMarks = !this.articles;
    this.ctx.panels.reveal('right', 'about');
    if (this.wantsMarks) return;
    const title = this.el('typ-marks-title');
    title.scrollIntoView({ block: 'start' });
    title.focus({ preventScroll: true });
  }

  /** This tyre beside the others, and its stopping distance, which is the brakes' page. */
  private showLinks(): void {
    const { state, type } = this;
    const { c, g, y } = queryOf(state);
    const stop = stopHref(state);
    // Snow or ice of the scene goes along, and the water of a wet road. From a dry one the comparison opens on its own: there the types differ least.
    const told = state.surface === 'dry' ? { c } : state.surface === 'wet' ? { c, y } : { c, g };
    const compare = compareHref(type, Object.fromEntries(Object.entries(told).filter((entry): entry is [string, string] => entry[1] !== undefined)));
    const html = [`<a href="${esc(compare)}">${t('Поруч з іншими типами в одному повороті')}</a>`, ...(stop ? [`<a href="${esc(stop)}">${t('Як вона гальмує')}</a>`] : [])].join(' · ');
    if (this.written.get('typ-links') === html) return;
    this.written.set('typ-links', html);
    this.el('typ-links').innerHTML = html;
  }

  private showTitle(): void {
    const { state, type, ctx: { router } } = this;
    this.figuresShown = this.wantsFigures();
    const { scenes } = tyrePage(type)!;
    const size = carOn(state, type).set.sizes[state.axle];
    const sceneHref = (id: TyreSceneId): string => {
      const { s: _s, demo: _demo, ...query } = router.current.query;
      return router.href({ ...router.current, query: id === scenes[0] ? query : { ...query, s: id } });
    };
    this.ctx.title.set({
      title: TYRE_NAMES[type],
      sub: [esc(carBodyById(state.car)!.name), state.axle === 0 ? t('переднє колесо') : t('заднє колесо'), sizeText(size)].join(' · '),
      ...(scenes.length > 1 ? { modes: scenes.map((id) => ({ key: id, label: typeSceneModule(id)!.label(), href: sceneHref(id), current: id === this.scene!.id })), modeLabel: t('Сцена') } : {}),
      actions: [
        ...(this.figuresShown ? [{ key: 'typ-figures-open', label: leftLabel(), run: () => this.toggleFigures() }] : []),
        { key: 'typ-marks-open', label: t('Що написано на шині'), run: () => this.showMarks() },
      ],
    });
    document.title = t('{title}. Анатомія авто', { title: TYRE_NAMES[type] });
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. A phone has it in the top bar. */
  private wantsFigures(): boolean {
    return !phoneLayout() && (!roomForBoth() || !this.ctx.panels.isOpen('left'));
  }

  private toggleFigures(): void {
    const { panels } = this.ctx;
    const open = !panels.isOpen('left');
    panels.setOpen('left', open);
    if (open && !roomForBoth()) panels.setOpen('right', false);
    panels.relayout();
  }

  // ---- The shell's shared places

  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, stage, tools, view } = this.ctx;
    // Nothing here sounds.
    audio.suspend();
    const small = phoneLayout();
    this.phone = small;
    const results = slots.results.parent;
    const { body } = document;
    const seen = view.mode;
    let looked = false;
    this.borrowed = [
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), leftLabel()),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // The road is glass and the floor lies out of sight under it.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), false),
    ];
    // The tread shows on the whole tyre only; a view the visitor has chosen here goes on with them.
    if (seen !== 'solid') {
      view.set('solid');
      const stop = view.onChange(() => (looked = true));
      this.borrowed.push(() => {
        stop();
        if (!looked) view.set(seen);
      });
    }
    this.explode = 0;
    tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    this.borrowed.push(() => tools.explode(null));
    slots.partCard.hidden = true;
    keys.use(TYRE_PAGE_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, first: 'settings' });
    panels.setOpen('right', !small);
    panels.setOpen('left', !small && roomForBoth());
    panels.relayout();
  }

  /** Puts `value` in a shared place and gives back what was there on leaving. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }
}
