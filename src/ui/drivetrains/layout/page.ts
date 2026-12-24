// The pages of the layouts, #/drivetrains/<layout>[/<car>]?s=<scene> (stage V5b1): one page for every row of pages.ts.
// It owns what the scenes share: the car with its records, the 3D (stage.ts), the visitor's setup, the panels, the title
// and the address. The scene shown (scenes.ts) steps its rig and draws; another scene keeps the car and the setup.
// Another layout starts from its car as made; so does another car of the same layout, but on the road the visitor set.
// The scenes step on this thread with the engine held at its speed, so it is not heard: the page's voice is that of the
// tyres and the driveline (voice.ts).

import { centreLevelsOf } from '../../../data/centre-levels.ts';
import { cgHeightOf, layoutLabel, layoutPage, sceneOff, scenesOf, setAgainst, type DriveLayoutPage, type SceneId } from '../../../data/drive-layouts.ts';
import { hasMotors, layoutRecords, type LayoutRecords } from '../../../data/electric-records.ts';
import { fourShaftScales, fourStockOf } from '../../../drive-layout/awd-flow.ts';
import { editDriveline, type DrivelineChange, type DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { electricShaftScales, electricStockOf, type ElectricRecords } from '../../../drive-layout/electric-flow.ts';
import { shaftScales, stockOf } from '../../../drive-layout/flow-rig.ts';
import { oneAxleDrive, twoAxleDrive, type DrivelineRecords } from '../../../drivetrain/driveline.ts';
import { electricBodyOf, electricDriveOf } from '../../../drivetrain/electric.ts';
import { t } from '../../../i18n/t.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import { BODY_PARTS } from '../../../scene/car/parts.ts';
import { DRIVELINE_PARTS } from '../../../scene/driveline/parts.ts';
import { shoeOf } from '../../../tyres/shoes.ts';
import type { CarBody, Vec3 } from '../../../vehicle/car.ts';
import type { OverlayLayer } from '../../../scene/driveline/overlays.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import { parseRoute, type Route } from '../../../shell/routes.ts';
import type { PanelSizes, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { dashHeight } from '../../widgets/dash-size.ts';
import { demoCardCover, demoSheetCover } from '../../widgets/demo-cover.ts';
import { shoeName } from '../../widgets/shoe.ts';
import { compareHref, layoutCompared, layoutShown } from '../catalogue.ts';
import { drivetrainKeys, LAYOUT_KEY_CONTEXTS } from '../keys.ts';
import { FIRST_LAYOUT, type OpenLayoutId } from '../open-layouts.ts';
import { LAYOUT_ROWS, layoutHref, layoutOfRoute, pairHref } from '../pages.ts';
import { esc, j1952Name } from '../words.ts';
import { layoutArticleHtml } from './article.ts';
import { FourPanel } from './awd-panel.ts';
import { ElectricPanel } from './electric-panel.ts';
import { linkedParts, pageLinks } from './links.ts';
import { labelsHtml, panelHtml, resultsHtml, toolsHtml } from './markup.ts';
import { SCENE_ATTR, type LayoutScene } from './scene.ts';
import { SCENE_MODULES, sceneModule } from './scenes.ts';
import { SetupPanel, type PanelHost } from './setup-panel.ts';
import { LayoutStage } from './stage.ts';
import { SceneVoice } from './voice.ts';
import './layout.css';
import './awd.css';
import './split.css';
import './electric.css';

const PHONE = 860;
/** A desktop narrower than this has room for one side panel. */
const BOTH_PANELS = 1200;
const BODY_CLASS = 'section-drive-layout';
const PANEL_CLOSED = 'panel-closed';
/** The page's title and the cards of state seldom move: they are measured once in so many frames. */
const COVERS_EVERY = 12;
/** How a page with an engine opens: up a gentle hill, where the power goes on flowing once the car has caught up with it. */
const OPENING = { grade: 0.1 };

export class LayoutPages implements PanelHost {
  ctx!: SectionContext;
  page!: DriveLayoutPage;
  /** The car shown: with a gearbox, or with motors on its axles. */
  private made!: LayoutRecords;
  setup!: DrivelineSetup;
  stock!: DrivelineSetup;
  stage!: LayoutStage;
  readonly voice = new SceneVoice();
  /** By the key of its module: one scene may have a module for each group of pages. */
  private readonly scenes = new Map<string, LayoutScene>(SCENE_MODULES.map((m) => [m.key, m.make()]));
  private scene!: LayoutScene;
  private panel!: SetupPanel;
  private fourPanel!: FourPanel;
  private electricPanel!: ElectricPanel;
  private present = false;
  private readonly borrowed: Array<() => void> = [];
  private readonly shown = new Map<string, string>();
  private readonly found = new Map<string, HTMLElement>();
  private joints: readonly [Vec3, Vec3] | null = null;
  private explode = 0;
  /** What stands over the stage, four numbers a rectangle, px from the canvas's corner, and the frames until it is measured anew. */
  private readonly covers: number[] = [];
  private coversIn = 0;
  private overlaysOn = true;
  private figuresShown = false;
  private homedFor: FreezeOptions | null = null;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    this.voice.follow(ctx.audio.level);
    const { slots } = ctx;
    registerParts(DRIVELINE_PARTS);
    registerParts(BODY_PARTS);
    const { scenes } = this;
    slots.status.add(labelsHtml());
    slots.panel.add(panelHtml(scenes));
    slots.results.add(resultsHtml(scenes));
    for (const [key, scene] of scenes) {
      const dash = document.createElement('template');
      dash.innerHTML = scene.dash();
      for (const col of Array.from(dash.content.children)) {
        col.setAttribute(SCENE_ATTR, key);
        slots.dash.add(col);
      }
    }
    this.panel = new SetupPanel(this);
    this.fourPanel = new FourPanel(this);
    this.electricPanel = new ElectricPanel(this);
    for (const scene of scenes.values()) scene.mount(this);
    this.el('dlp-legend').addEventListener('change', (event) => {
      const box = event.target as HTMLInputElement;
      if (box.dataset.layer) this.stage.setLayer(box.dataset.layer as OverlayLayer, box.checked);
    });
    const toggle = (): void => {
      // The key is the gesture the browser lets the sound start from.
      this.voice.wake();
      this.scene.toggle();
    };
    ctx.keys.bind(LAYOUT_KEY_CONTEXTS[0], drivetrainKeys({ toggle, mute: () => this.voice.toggleMute() }, t('Їхати або стати')));
    ctx.view.onChange((mode) => {
      if (this.present) this.stage.setView(mode);
    });
  }

  enter(route: Route, _from: Route | null): void {
    const at = layoutOfRoute(route);
    if (!at) {
      // A layout whose page is still to come is raced in the comparison; one whose car the comparison has not either, or
      // that nobody knows, opens the first page.
      const layout = layoutPage(route.path[0] ?? '');
      this.ctx.router.swap(parseRoute(layout && layoutShown(layout.id) ? compareHref(layout.car) : layoutHref(FIRST_LAYOUT)));
      return;
    }
    const { id, car } = at;
    const arriving = !this.present;
    const another = !this.page || id !== this.page.id || car !== this.car.id;
    if (another) this.setCar(id, car);
    // An address without the tyres keeps those on: only a link that names them, or the panel, changes them.
    if (route.query.t !== undefined && shoeOf(route.query.t) !== (this.setup.tyre ?? 'weather')) {
      const tyre = shoeOf(route.query.t);
      if (another || arriving) this.setup = editDriveline(this.setup, { tyre }, this.stock);
      else this.edit({ tyre });
    }
    if (arriving) this.takePlaces();
    if (another || arriving) this.buildModel();
    const scenes = this.scenesHere();
    const asked = route.query.s as SceneId | undefined;
    this.showScene(asked !== undefined && scenes.includes(asked) && sceneOff(asked, car) === null ? asked : scenes[0]!, another || arriving);
    this.writeTyre();
    this.showTitle();
    // An old address of this page (routes.ts, movedAwd) becomes the one it has now, in the same history entry.
    this.ctx.router.replace({});
    if (arriving) {
      this.ctx.time.refresh();
      // Most scenes last a second or two: they open slowed down, and the visitor's own choice waits for the next section.
      this.ctx.time.open(this.scene.opens ?? 'readable');
    }
  }

  leave(): void {
    // Only passed through, on the way to where an unknown address leads: nothing was taken.
    if (!this.present) return;
    this.present = false;
    this.scene.leave();
    this.voice.leave();
    this.joints = null;
    this.stage.hide(this.ctx.stage);
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed.length = 0;
  }

  layout({ width, small }: Viewport): PanelSizes {
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    const cover = !this.scene?.demo ? {} : small ? demoSheetCover() : demoCardCover(panels.isOpen('left') ? 320 : 0, small);
    if (this.present) this.stage?.fitBeside(this.ctx.stage, 'cover' in cover);
    return { right: 380, left: 320, dash: dashHeight(212, small), rightLabel: t('Про привід'), ...cover };
  }

  laidOut(): void {
    // The first layout of an arrival comes before its scene.
    if (!this.present || !this.scene) return;
    const closeUp = this.scene.closeUp?.();
    // A new size frames the whole model anew.
    if (closeUp) this.stage.look(this.ctx.stage, closeUp);
    this.scene.laidOut?.();
    if (this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    return this.scene?.time() ?? { modes: ['readable', 'real'] };
  }

  frame(dt: number): void {
    if (!this.present) return;
    const { stage, time } = this.ctx;
    const { frozen } = time;
    this.scene.frame(frozen ? 0 : dt);
    this.voice.send(frozen ? 0 : dt);
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
      const closeUp = this.scene.closeUp?.();
      if (closeUp) this.stage.look(stage, closeUp);
    }
    const labels = this.el('dlp-shafts').getBoundingClientRect();
    const canvas = stage.renderer.domElement.getBoundingClientRect();
    if (this.coversIn-- <= 0) this.measureCovers(canvas);
    this.stage.label(stage.camera, { left: canvas.left - labels.left, top: canvas.top - labels.top, width: canvas.width, height: canvas.height }, this.covers);
  }

  /** Where the page's title with its buttons and the shell's cards of state stand over the stage. */
  private measureCovers(canvas: DOMRect): void {
    this.coversIn = COVERS_EVERY;
    this.covers.length = 0;
    for (const el of document.querySelectorAll('.engine-name :is(h1, p, a, button), #status-cards .status-card')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0) this.covers.push(r.left - canvas.left, r.top - canvas.top, r.right - canvas.left, r.bottom - canvas.top);
    }
  }

  // ---- For the scenes ----

  get car(): CarBody {
    return this.made.car;
  }

  get records(): DrivelineRecords {
    if (hasMotors(this.made)) throw new Error(`${this.made.car.id} has motors: a scene of its page reads \`electric\``);
    return this.made;
  }

  get electric(): ElectricRecords | null {
    return hasMotors(this.made) ? this.made : null;
  }

  edit(change: DrivelineChange): void {
    const was = this.setup;
    this.setup = editDriveline(was, change, this.stock);
    this.stage.setFrontShare(this.setup.frontShare);
    this.writePanel();
    this.scene.edited(was);
    if (this.setup.tyre !== was.tyre) {
      this.writeTyre();
      // The title's links to the other scenes carry the tyres too.
      this.showTitle();
    }
  }

  /** The tyres into the address: a plain one has the car on its own. */
  private writeTyre(): void {
    const { t: _t, ...query } = this.ctx.router.current.query;
    const { tyre } = this.setup;
    this.ctx.router.replace({ query: tyre ? { ...query, t: tyre } : query });
  }

  get current(): LayoutScene | undefined {
    return this.scene;
  }

  sceneSet(): void {
    this.panel.write();
  }

  setInnerJoints(joints: readonly [Vec3, Vec3] | null): void {
    if (JSON.stringify(joints) === JSON.stringify(this.joints)) return;
    this.joints = joints;
    this.buildModel(true);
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

  // ---- The car ----

  private setCar(id: OpenLayoutId, car: string): void {
    // Two cars of one layout are there to be set against each other: the road, the grade and the torque at the input stay.
    const kept = this.page?.id === id ? { grounds: this.setup.grounds, grade: this.setup.grade, input: this.setup.input, ...(this.setup.tyre ? { tyre: this.setup.tyre } : {}) } : null;
    this.joints = null;
    this.page = layoutPage(id)!;
    const made = (this.made = layoutRecords(car));
    const road = kept ?? (hasMotors(made) ? {} : OPENING);
    const cg = cgHeightOf(made.car).m;
    this.stock = hasMotors(made) ? electricStockOf(made, cg) : made.driveline.driven === 'both' ? fourStockOf(made, cg, centreLevelsOf(made.car.id)) : stockOf(made, cg);
    this.setup = editDriveline(this.stock, road, this.stock);
    this.writePanel();
    this.el('dlp-about').textContent = '';
    this.loadArticle(id, car);
  }

  private loadArticle(id: OpenLayoutId, car: string): void {
    const about = this.el('dlp-about');
    const { made } = this;
    const code = LAYOUT_ROWS[id].article();
    this.ctx.loading.part(code, () => this.loadArticle(id, car));
    code.then(
      (article) => {
        // The visitor may have gone on to another car while the article came.
        if (this.page.id !== id || this.car.id !== car) return;
        about.innerHTML = layoutArticleHtml({ article, records: made, stock: this.stock, links: pageLinks(made), compareHref: layoutCompared(car) ? compareHref(car) : null });
        about.scrollTop = 0;
      },
      // The shell has said so, and asks for it again (ctx.loading).
      () => undefined,
    );
  }

  private buildModel(keep = false): void {
    const { made } = this;
    this.stage?.dispose();
    const phone = window.innerWidth <= PHONE;
    const scales = hasMotors(made)
      ? electricShaftScales(electricDriveOf(electricBodyOf(made.car), made.driveline))
      : made.driveline.driven === 'both' ? fourShaftScales(twoAxleDrive(made)) : shaftScales(oneAxleDrive(made));
    const centres = this.scenesHere().filter((id) => sceneOff(id, made.car.id) === null).flatMap((id) => this.scenes.get(sceneModule(id, this.page.id)!.key)!.centres ?? []);
    this.stage = new LayoutStage({ records: made, parts: linkedParts(pageLinks(made)), phone, labels: this.el('dlp-shafts'), centres, ...scales, ...(this.joints ? { innerJoints: this.joints } : {}) });
    this.stage.show(this.ctx.stage, { keep });
    this.stage.setFrontShare(this.setup.frontShare);
    for (const box of this.el('dlp-legend').querySelectorAll<HTMLInputElement>('[data-layer]')) this.stage.setLayer(box.dataset.layer as OverlayLayer, box.checked);
    this.stage.setOverlays(this.overlaysOn);
    this.stage.setView(this.ctx.view.mode);
    this.stage.setExplode(this.explode);
    this.ctx.slots.partCard.hidden = true;
  }

  private showScene(id: SceneId, anew: boolean): void {
    const { key } = sceneModule(id, this.page.id)!;
    const next = this.scenes.get(key)!;
    if (this.scene === next && !anew) return;
    const before = this.scene as LayoutScene | undefined;
    if (before && before !== next) {
      before.leave();
      this.setInnerJoints(null);
    }
    this.scene = next;
    // A model just built stands as the page frames it; a scene that looks closer, or the one after it, frames it anew.
    if (next.closeUp || (!anew && before?.closeUp)) this.stage.aim(this.ctx.stage, next.closeUp?.() ?? null);
    for (const el of this.ctx.slots.root.querySelectorAll<HTMLElement>(`[${SCENE_ATTR}]`)) el.hidden = el.getAttribute(SCENE_ATTR) !== key;
    this.scene.enter();
    this.writePanel();
    this.scene.frame(0);
    this.ctx.time.refresh();
    // A scene with a pace of its own opens at it, and the next one at its own again.
    if (before && before !== next && before.opens !== next.opens) this.ctx.time.open(next.opens ?? 'readable');
  }

  /** The scenes of this page that have what plays them, in the registry's order. */
  private scenesHere(): SceneId[] {
    const { id } = this.page;
    return scenesOf(id).filter((scene) => sceneModule(scene, id) !== undefined);
  }

  /** The panel's controls, or a line in their place while the scene sets the car itself. */
  private writePanel(): void {
    this.panel.write();
    this.fourPanel.write();
    this.electricPanel.write();
    const bySteps = this.scene?.bySteps === true;
    const note = this.el('dla-by-step');
    note.hidden = !bySteps;
    this.el('dlp-setup-own').hidden = bySteps;
    const own = bySteps ? undefined : this.scene?.ownDevices?.();
    if (own !== undefined) {
      this.el('dla-panel').hidden = true;
      note.hidden = false;
      note.textContent = own;
    }
    if (!bySteps) return;
    this.el('dla-panel').hidden = this.el('dle-panel').hidden = true;
    note.innerHTML = t('Тут дорогу й пристрої задає сама сцена. Свої налаштування пробуйте в сцені {link}.', { link: `<a href="${esc(layoutHref(this.page.id, this.car.id))}">${t('«Потік потужності»')}</a>` });
  }

  // ---- What the page says ----

  private showTitle(): void {
    const { page, car, scene } = this;
    this.figuresShown = this.wantsFigures();
    const scenes = this.scenesHere();
    const { router } = this.ctx;
    const sceneHref = (id: SceneId): string => {
      // Another scene has other demonstrations.
      const { s: _s, demo: _demo, ...query } = router.current.query;
      return router.href({ ...router.current, query: id === scenes[0] ? query : { ...query, s: id } });
    };
    this.ctx.title.set({
      title: layoutLabel(page.id),
      sub: `${esc(car.name)}, ${esc(car.years.replace('-', '–'))}${page.j1952 ? ` · ${j1952Name(page.j1952)}` : ''}${scene.shoes && this.setup.tyre ? ` · ${esc(t('шини: {name}', { name: shoeName(this.setup.tyre).toLowerCase() }))}` : ''}`,
      // One scene needs no choice.
      ...(scenes.length > 1
        ? { modes: scenes.map((id) => ({ key: id, label: sceneModule(id, page.id)!.label(), href: sceneHref(id), current: id === scene.id, ...(sceneOff(id, car.id) === null ? {} : { disabled: sceneOff(id, car.id)! }) })), modeLabel: t('Сцена') }
        : {}),
      actions: [
        ...(this.figuresShown ? [{ key: 'dl-figures', label: t('Показники'), run: () => this.toggleFigures() }] : []),
        ...(page.group === 'awd' ? [{ key: 'dl-pair', label: t('Поставити поруч…'), run: () => router.push(parseRoute(pairHref(car.id, setAgainst(car.id)[0]!))) }] : []),
      ],
    });
    document.title = t('{title}. Анатомія авто', { title: layoutLabel(page.id) });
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
    // The site's own sound waits; this page's is heard from the same place.
    audio.suspend();
    this.voice.enter(audio.current?.listenPosition);
    const small = window.innerWidth <= PHONE;
    const results = slots.results.parent;
    const { body } = document;
    this.borrowed.push(
      this.borrow(() => results.hidden, (v) => (results.hidden = v), false),
      // The body's classes are another section's modes but for the shell's own.
      this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale),
      this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // No floor shadow on a phone: the shadow pass would draw every big body a second time.
      this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !small),
    );
    const hint = slots.root.querySelector<HTMLElement>('#hint');
    if (hint) this.borrowed.push(this.borrow(() => hint.hidden, (v) => (hint.hidden = v), true));
    this.explode = 0;
    tools.explode((x) => {
      this.explode = x;
      this.stage.setExplode(x);
    });
    const holder = document.createElement('template');
    holder.innerHTML = toolsHtml();
    const box = holder.content.firstElementChild!;
    const check = box.querySelector('input')!;
    check.checked = this.overlaysOn;
    check.addEventListener('change', () => {
      this.overlaysOn = check.checked;
      this.stage.setOverlays(check.checked);
    });
    tools.add(box);
    this.borrowed.push(() => {
      box.remove();
      tools.explode(null);
    });
    keys.use(LAYOUT_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true });
    panels.setOpen('right', !small && window.innerWidth >= BOTH_PANELS);
    panels.setOpen('left', !small);
    panels.relayout();
  }

  /** Puts `value` in a shared place and gives back what was there on leaving. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): () => void {
    const before = get();
    set(value);
    return () => set(before);
  }
}
