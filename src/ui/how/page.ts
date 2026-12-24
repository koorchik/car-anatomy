// «How a car works» (#/how[/<step>]), the beginner's route: ten steps from a drop of fuel to the wheel on one real car
// (steps.ts), the third page of the car section, which CarHost mounts and hides like the builder. The page is light: it
// draws the TitleBlock and the card of the step at once, and the 3D (scene.ts, a chunk with the car's models) comes
// after the card is on the screen.
//
// Moving between steps is another address (router.push), so Back returns to the step before; the car stays on the stage
// and only the camera flies. The card is the shell's card of a demonstration (stepCardHtml): under the TitleBlock on a
// wide screen, a sheet at the bottom of a phone, where a swipe turns the steps. ← → and ItemNav walk the steps too
// (TitleState.walk). «About the route» on the right is closed until the visitor asks.
//
// The first six steps have a control in the card (controls.ts, stage H3): it writes into the route's state (live.ts), and
// the 3D reads that state and works the engine and the car on the lift by it. The next three have theirs in
// road-controls.ts, and road.ts plays them recorded runs. The last one puts another car on the stage and has the doors
// into the catalogues in place of «Other ways» (whole.ts). Whether the engine is heard is one wish for both (HowLive.muted).
//
// Under the step's words the card has the row «Other ways» (others.ts): the ways deeper into the site, each with the way
// back to this step. The last step's buttons end with the ways on from the route (onward.ts). The page stays mounted
// while the visitor is there, so the step waits as it was left.
//
// The card is as tall as its tallest step, so its buttons stay under the finger, and the page is laid out once: a new
// layout frames the whole car again (Stage.resize), which between two steps would be a jump.

import { withDictionaries } from '../../i18n/dictionaries.ts';
import { lowLayout, narrowStage } from '../../shell/phone.ts';
import { t } from '../../i18n/t.ts';
import { allLabel } from '../../shell/catalogue-table.ts';
import { CARD_ROOMS, takes, type CardRoom } from '../../shell/demo-room.ts';
import { demoStepAfter, stepCardHtml } from '../../shell/demos.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { SECTIONS } from '../../shell/registry.ts';
import { CONTEXT_KEYS, type SectionId } from '../../shell/routes.ts';
import type { PanelSizes, Route, SectionContext, StatusCard, TimeCapabilities, TitleState, ViewRefusals, Viewport } from '../../shell/section.ts';
import { HowControls, stepExtraHtml } from './controls.ts';
import { howKeyContext, howKeys } from './how-keys.ts';
import { drives, HowLive, isLive } from './live.ts';
import { onward } from './onward.ts';
import { addAll, allSection, othersHtml } from './others.ts';
import type { HowScene } from './scene.ts';
import type { HowRoad } from './road.ts';
import { fullestReading, RoadControls, roadControlsHtml, roadFigures, roadKeys, writeRoadFigures } from './road-controls.ts';
import { HUMP_FACTOR, isRoadStep, newRoadChoice, newRoadReading, ROAD_READY_FROM, ROAD_STEP_IDS, roadTime } from './road-steps.ts';
import { HOW_CAR, HOW_STEPS, HOW_STEP_IDS, howHref, howRoute, howStepAt, type HowStep, type HowStepId } from './steps.ts';
import { TurnDials, type DialRoom } from './turn-dials.ts';
import { DOOR_SECTIONS, doorLabel, doorsHtml, overviewDoor, standsWords, wholeHtml, type DoorSection } from './whole.ts';
import './how.css';
import { isCarId, type CarId } from '../../data/ids.ts';

const BODY_CLASS = 'section-how';
/** The shell's class for a closed right panel, which its layout keeps on <body> whatever the section. */
const PANEL_CLOSED = 'panel-closed';
const PANEL_W = 380;
/** Stands in for 'All engines: 132' while the card is measured. */
const WIDEST_ALL = '0'.repeat(22);
/** The same for the number on a door of the last step. */
const WIDEST_COUNT = 888;
/** The camera has flown to the next step by then (Stage.focus). */
const LANDED_MS = 900;
/** The row of tools over the sheet of a phone, with the gap under it, px. */
const TOOLS_H = 62;
/** A swipe over the card: this far, and at least twice as far across as along. */
const SWIPE_PX = 50;

/** The 3D and what the panel says about the numbers, each after its English: the cards of the car's parts come with it. The loader starts it (car/load.ts). */
export const loadScene = () =>
  Promise.all([
    withDictionaries(['how', 'car', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'gearbox-records', 'driving'], () => import('./scene.ts')),
    withDictionaries(['how', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'gearbox-records'], () => import('./about.ts')),
    withDictionaries(['how', 'car-common', 'engine-common', 'suspension-common', 'engine-records', 'gearbox-records'], () => import('./figures.ts')),
  ]);

/** The steps whose part stands inside a closed engine, gearbox or axle: the whole car shows a wall there. */
const INSIDE: ReadonlySet<HowStepId> = new Set(['fuel', 'piston', 'crank', 'clutch', 'gears', 'differential']);
/** The steps told on a wheel, which the mechanism draws as a bare circle. */
const ON_WHEEL: ReadonlySet<HowStepId> = new Set(['differential', 'tyre', 'brakes']);

/** The views that show nothing of what a step speaks of. */
export const refusedViews = (id: HowStepId): ViewRefusals => ({
  ...(INSIDE.has(id) ? { solid: t('Те, про що йдеться на цьому кроці, сховане всередині: ззовні його не видно.') } : {}),
  ...(ON_WHEEL.has(id) ? { mechanism: t('У цьому вигляді від колеса видно лише обвід, а на цьому кроці важливо бачити його цілим.') } : {}),
});

/** Steps 7 to 9 on the road; its runs come from a worker (road-runner.ts). */
const loadRoad = () => withDictionaries(['how', 'car-common', 'engine-common', 'suspension-common'], () => import('./road.ts'));

/** The TitleBlock of a step: the route's name, its car, and the steps on both sides. */
export function howTitle(at: number): TitleState {
  const link = (step: HowStep | undefined) => (step ? { href: howHref(step.id), title: step.title() } : undefined);
  return {
    title: t('Як працює авто'),
    sub: t('Десять кроків від краплі пального до колеса на BMW M3 (E30)'),
    walk: {
      prev: link(HOW_STEPS[at - 1]),
      next: link(HOW_STEPS[at + 1]),
      onCard: true,
      words: {
        prev: t('Попередній'),
        next: t('Наступний'),
        prevItem: t('Попередній крок'),
        nextItem: t('Наступний крок'),
        either: t('Попередній або наступний крок'),
        other: t('інший крок'),
      },
    },
  };
}

/**
 * The card of step `at`; `all` is 'All engines: 132' of its section once that is known. The last step has doors instead,
 * with the numbers `count` knows by now, one of them to the car on the stage.
 */
export const howCardHtml = (at: number, all?: string, car = HOW_CAR, count: (section: DoorSection) => number | undefined = () => undefined): string =>
  stepCardHtml({
    name: t('Як працює авто'),
    at,
    count: HOW_STEPS.length,
    counter: t('Крок {n} з {count}', { n: at + 1, count: HOW_STEPS.length }),
    footCounter: true,
    body: true,
    title: HOW_STEPS[at]!.title(),
    text: HOW_STEPS[at]!.text(),
    more: HOW_STEPS[at]!.id === 'whole' ? doorsHtml(car, count) : othersHtml(HOW_STEPS[at]!, all),
    onward: onward(car),
  });

/** Which way a finger that moved this far turns the steps: a swipe to the left goes on, as a page is turned. */
export function swipeMove(dx: number, dy: number): 'prev' | 'next' | null {
  if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) < 2 * Math.abs(dy)) return null;
  return dx < 0 ? 'next' : 'prev';
}

const panelHtml = (): string => `<div class="panel-scroll how-panel" id="how-panel" tabindex="0">
    <p>${t('Увесь маршрут, від першого кроку до останнього, показано на одному авто: BMW M3 (E30). Його двигун, коробка, довгий вал до задніх коліс (кардан) і диференціал стоять один за одним, тож шлях сили — одна лінія. Зчеплення тут із педаллю, а циліндрів чотири.')}</p>
    <p>${t('На останньому кроці замість нього можна поставити інше.')}</p>
    <p>${t('Більшість сучасних авто влаштовані інакше: двигун стоїть упоперек, а сила йде на передні колеса.')}</p>
    <div id="how-from"></div>
  </div>`;

export class HowPage {
  private ctx!: SectionContext;
  private card!: HTMLElement;
  private at = 0;
  /** The controls of the first six steps: their state, which outlives the card and the 3D, and their hands. */
  private live!: HowLive;
  private controls!: HowControls;
  /** Engine turns for one of the wheels, once the car's data is here. */
  private turns: ((gear: string) => number) | null = null;
  private shown = false;
  private small = false;
  private scene: HowScene | null = null;
  private loading: Promise<void> | null = null;
  /**
   * Says that the 3D is on its way or did not come. The stage's cards are the section's, not the page's (CarHost claims
   * only what a page mounts with), so the page takes its own off when it leaves.
   */
  private notice: StatusCard | null = null;
  /** The engine and a wheel in the picture of the gearbox's step, the room they have, and how long that step has been shown, s. */
  private dials!: TurnDials;
  private dialRoom: DialRoom = { left: 0, right: 0, top: 0, bottom: 0 };
  private onStep = 0;
  /** The visitor has seen the car whole before the first flight. */
  private opened = false;
  private borrowed: Array<() => void> = [];
  /** What its height was measured at (measuredAt). */
  private measured = '';
  /** What the card has taken of the window so that no step scrolls (demo-room.ts). */
  private room: CardRoom = 'own';
  /** 'All engines: 132' of each section asked for, and its number; undefined while its catalogue is on its way. */
  private readonly all = new Map<SectionId, { label: string; count: number } | undefined>();
  /** The car the visitor has put on the last step is being built, or could not be. */
  private swap: 'waiting' | 'failed' | null = null;
  /** Steps 7 to 9: what the visitor has chosen, the controls on the card, the runs once their chunk has come, and a press that waits for it. */
  private readonly choice = newRoadChoice();
  private roadControls: RoadControls | null = null;
  private road: HowRoad | null = null;
  private roadLoading: Promise<void> | null = null;
  private roadFailed = false;
  private pressed = false;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    ctx.slots.panel.add(panelHtml());
    const card = document.createElement('section');
    card.className = 'demo-card how-card';
    card.id = 'how-card';
    card.setAttribute('aria-label', t('Крок маршруту'));
    card.setAttribute('aria-live', 'polite');
    ctx.slots.status.add(card);
    this.card = card;
    const dials = document.createElement('div');
    dials.className = 'how-dials';
    dials.setAttribute('aria-hidden', 'true');
    dials.hidden = true;
    card.before(dials);
    this.dials = new TurnDials(dials);
    card.addEventListener('click', (event) => {
      const move = (event.target as Element).closest<HTMLButtonElement>('[data-demo-move]')?.dataset.demoMove;
      if (move === 'prev' || move === 'next') this.go(move);
    });
    this.live = new HowLive(ctx.audio.level);
    this.controls = new HowControls(this.live, { sound: () => this.scene?.sound(), turns: (gear) => this.turns?.(gear) ?? null });
    const { controls } = this;
    const keys = howKeys({
      gas: (on) => controls.gas(on),
      ignition: () => controls.ignition(),
      mute: () => controls.mute(!this.live.muted),
      clutch: (on) => controls.clutch(on),
      shift: (direction) => controls.shift(direction),
    });
    for (const [step, bindings] of Object.entries(keys)) ctx.keys.bind(howKeyContext(step as HowStepId), bindings);
    let down: { id: number; x: number; y: number } | null = null;
    card.addEventListener('pointerdown', (event) => {
      // A slider or another control of the step takes the finger itself.
      const control = (event.target as Element).closest('input, [role="slider"], .how-gas, .how-others, .how-doors');
      down = event.pointerType !== 'mouse' && !control ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null;
    });
    card.addEventListener('pointerup', (event) => {
      if (down?.id !== event.pointerId) return;
      const move = swipeMove(event.clientX - down.x, event.clientY - down.y);
      down = null;
      if (move) this.go(move);
    });
    card.addEventListener('pointercancel', () => (down = null));
    ctx.view.onChange((mode) => this.scene?.setView(mode));
    for (const step of ROAD_STEP_IDS) ctx.keys.bind(howKeyContext(step), roadKeys(step, () => this.press()));
    // The card is on the screen before the site's font may be: its tallest step is measured again in the font that came.
    document.fonts.addEventListener('loadingdone', () => {
      const [room, height] = [this.room, card.style.minHeight];
      this.measured = '';
      this.measure();
      if (this.shown && (card.style.minHeight !== height || this.room !== room)) ctx.panels.relayout();
    });
    window.__how = { page: this, stage: ctx.stage };
  }

  /** The 3D, for checks in the browser; null until its chunk has come. */
  get view(): HowScene | null {
    return this.scene;
  }

  private go(move: 'prev' | 'next'): void {
    const to = demoStepAfter(this.at, HOW_STEPS.length, move)!;
    if (to !== this.at) this.ctx.router.push(howRoute(HOW_STEPS[to]!.id));
  }

  enter(route: Route, _from: Route | null): void {
    const at = howStepAt(route.path);
    // The way back to a step ends here, whatever address the visitor came by.
    const context = CONTEXT_KEYS.some((key) => route.query[key] !== undefined);
    if (context || route.path.length !== 1 || route.path[0] !== HOW_STEP_IDS[at]) this.ctx.router.replace({ ...howRoute(HOW_STEPS[at]!.id), query: { car: null, ret: null } });
    const first = !this.shown;
    const moved = at !== this.at;
    const from = HOW_STEPS[this.at]!.id;
    this.at = at;
    if (first || moved) this.onStep = 0;
    // The card of a part the visitor clicked speaks of the picture before: here it would lie over the step's own part.
    if (moved) this.ctx.slots.partCard.hidden = true;
    const { id } = HOW_STEPS[at]!;
    if (isLive(id)) this.live.enter(id);
    if (first) this.show();
    // A part inside its housing is seen in the X-ray, whatever the step before was looked at in.
    this.ctx.view.refuse(refusedViews(id));
    this.draw();
    this.ctx.time.refresh();
    if (first || moved) this.startRoadStep();
    // The car is driven in real time from the first step that drives it; a visitor who has slowed it down there keeps that.
    if (drives(id) && (first || (moved && !drives(from)))) this.ctx.time.open('real');
    if (this.scene) {
      if (first) this.stand();
      else if (moved) this.scene.show(HOW_STEPS[at]!);
      // The card was drawn before the stage: the route's own car may be back on it.
      if (id === 'whole') this.wholeStands(null);
      this.readyRoad();
    } else {
      void (this.loading ??= this.bring());
      this.notice?.show(true);
    }
  }

  /** The step's words: the TitleBlock, the tab's title and the card. */
  private draw(): void {
    const step = HOW_STEPS[this.at]!;
    this.ctx.title.set(howTitle(this.at));
    document.title = t('{title}. Анатомія авто', { title: `${step.title()}. ${t('Як працює авто')}` });
    // A button pressed keeps the focus over the drawing, or the other one once it has gone inactive at an end.
    const pressed = this.card.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.demoMove : undefined;
    this.card.innerHTML = howCardHtml(this.at, this.all.get(allSection(step))?.label, this.carShown, (section) => this.all.get(section)?.count);
    const extra = this.card.querySelector<HTMLElement>('.demo-card-extra')!;
    extra.innerHTML = this.extraHtml(this.at);
    this.controls.mount(step.id, extra);
    this.roadControls = isRoadStep(step.id)
      ? new RoadControls(extra, this.choice, { chosen: () => this.road?.chosen(), press: () => this.press(), sound: (on) => this.setSound(on) })
      : null;
    if (step.id === 'whole') this.wireWhole(extra);
    this.card.scrollTop = 0;
    this.watchText();
    if (pressed) {
      const button = (move: string) => this.card.querySelector<HTMLButtonElement>(`[data-demo-move="${move}"]:not(:disabled)`);
      (button(pressed) ?? button(pressed === 'next' ? 'prev' : 'next'))?.focus();
    }
    if (this.scene) this.countFor(step);
  }

  /** Whether the step's words go on below their edge, where a phone draws no scrollbar: the last line then fades out (how.css). */
  private textSize: ResizeObserver | null = null;

  private watchText(): void {
    this.textSize ??= new ResizeObserver(() => this.tellMore());
    this.textSize.disconnect();
    const text = this.card.querySelector('.demo-card-text')!;
    this.textSize.observe(text);
    text.addEventListener('scroll', () => this.tellMore(), { passive: true });
  }

  private tellMore(): void {
    const text = this.card.querySelector('.demo-card-text');
    text?.toggleAttribute('data-more', text.scrollHeight - text.clientHeight - text.scrollTop > 2);
  }

  /** The car on the last step: the route's own until the 3D has come. */
  private get carShown(): CarId {
    return this.scene?.shown.car.id ?? HOW_CAR;
  }

  /** The last step's control: another car, built while the present one turns on the stage. */
  private wireWhole(extra: HTMLElement): void {
    this.swap = null;
    const group = extra.querySelector<HTMLElement>('[data-act="car"]')!;
    onSegment(group, (id) => {
      if (!this.scene || !isCarId(id)) return;
      setSegment(group, id);
      this.swap = 'waiting';
      this.sayWhole();
      this.scene.putCar(id).then(
        (there) => there && this.wholeStands(null),
        (error: unknown) => {
          console.error(error);
          this.wholeStands('failed');
        },
      );
    });
    this.sayWhole();
  }

  /** The car asked for stands on the stage, or the one before it still does. */
  private wholeStands(swap: 'failed' | null): void {
    const group = this.card.querySelector<HTMLElement>('[data-act="car"]');
    if (!group) return;
    this.swap = swap;
    setSegment(group, this.carShown);
    this.sayWhole();
    // The last door and the ways on are of the car shown. The links themselves stay: the visitor may be on one by now.
    const overview = this.card.querySelector<HTMLAnchorElement>('[data-door="overview"]');
    if (overview) overview.href = overviewDoor(this.carShown);
    const ways = onward(this.carShown);
    this.card.querySelectorAll<HTMLAnchorElement>('.demo-card-foot.onward a').forEach((a, i) => (a.href = ways[i]!.href));
  }

  /** The sentence about the car shown, or what the visitor waits for. */
  private sayWhole(): void {
    const at = this.card.querySelector<HTMLElement>('.how-stands');
    if (!at) return;
    for (const b of this.card.querySelectorAll<HTMLButtonElement>('[data-act="car"] button')) b.disabled = !this.scene;
    at.textContent = this.swap === 'waiting' ? t('Збираю авто…') : this.swap === 'failed' ? t('Не вдалося поставити це авто.') : this.scene ? standsWords(this.scene.shown.car) : '';
  }

  /** The numbers a step's card has: of its section's catalogue, or of every door's. */
  private countFor(step: HowStep): void {
    if (step.id === 'whole') for (const section of DOOR_SECTIONS) this.count(section);
    else this.count(allSection(step));
  }

  /**
   * 'All engines: 132' for the row's end, from the section's catalogue, as the home page's cards have it: once the camera
   * has landed and the page is idle, for a catalogue takes the main thread for a moment, and after the 3D, which the
   * visitor is waiting for. A catalogue that does not come leaves the row its chips.
   */
  private count(section: SectionId): void {
    if (this.all.has(section)) return;
    this.all.set(section, undefined);
    const fetch = (): void => {
      SECTIONS.find((s) => s.id === section)!
        .catalogue()
        .then((catalogue) => {
          const count = catalogue.count();
          const label = allLabel(catalogue.words, count);
          this.all.set(section, { label, count });
          const step = HOW_STEPS[this.at]!;
          const door = this.card.querySelector(`[data-door="${section}"]`);
          if (door) door.textContent = doorLabel(section as DoorSection, count);
          else if (step.id !== 'whole' && allSection(step) === section) addAll(this.card.querySelector('.how-others')!, step, label);
        })
        .catch((error: unknown) => {
          this.all.delete(section);
          console.error(error);
        });
    };
    setTimeout(() => ('requestIdleCallback' in window ? requestIdleCallback(fetch, { timeout: 1200 }) : fetch()), LANDED_MS);
  }

  /** Under the step's text: the thing to try, once its control is on the page, and the control. */
  private extraHtml(at: number): string {
    const step = HOW_STEPS[at]!;
    const control = isRoadStep(step.id) ? roadControlsHtml(step.id, this.choice, !this.live.muted) : step.id === 'whole' ? wholeHtml(this.carShown) : '';
    return stepExtraHtml(step) + control;
  }

  /** The step's own start: its keys, and on the road its speed and its sound. */
  private startRoadStep(): void {
    const { id } = HOW_STEPS[this.at]!;
    const road = isRoadStep(id);
    this.pressed = false;
    this.ctx.keys.use([howKeyContext(id)]);
    // The hump is over in a tenth of a second: slowed down from the start, the other two in their own time.
    if (!road) return;
    this.ctx.time.open(id === 'spring' ? 'slowdown' : 'real', HUMP_FACTOR);
    // An engine started on the steps before goes on being heard, one silenced there stays silent.
    this.road?.setSound(!this.live.muted);
  }

  private press(): void {
    if (this.road) {
      this.road.press();
      return;
    }
    this.pressed = true;
    // A chunk that did not come is asked for again.
    this.readyRoad();
  }

  /** From the road's own switch, which may come before the runs have. */
  private setSound(on: boolean): void {
    this.live.mute(!on);
    this.road?.setSound(on);
  }

  /** The runs of the steps on the road, worked out from the step before them on. */
  private readyRoad(): void {
    if (this.at < ROAD_READY_FROM || !this.scene) return;
    if (this.road) this.road.ready(HOW_STEPS[this.at]!.id);
    else void (this.roadLoading ??= this.bringRoad());
  }

  private async bringRoad(): Promise<void> {
    this.roadFailed = false;
    try {
      const { HowRoad } = await loadRoad();
      this.road = this.scene!.bringRoad(HowRoad, this.choice);
      this.road.setSound(!this.live.muted);
      if (!this.shown) return;
      this.road.ready(HOW_STEPS[this.at]!.id);
      if (this.pressed) this.road.press();
      this.pressed = false;
    } catch (error) {
      console.error(error);
      this.roadLoading = null;
      this.roadFailed = true;
    }
  }

  /** What the card shows of the run now, before the runs have come too. */
  private read(): void {
    const { id } = HOW_STEPS[this.at]!;
    if (!this.roadControls || !isRoadStep(id)) return;
    if (this.road?.reading.step === id) this.roadControls.update(this.road.reading);
    else this.roadControls.update({ ...newRoadReading(id), state: this.roadFailed ? 'failed' : this.pressed ? 'waiting' : 'idle' });
  }

  /** The 3D's chunk, after the card has been painted: building the car takes the main thread for a moment. */
  private async bring(): Promise<void> {
    const notice = (this.notice ??= this.ctx.status.card('how-loading'));
    notice.set({ text: t('Збираю авто…') });
    try {
      const [[scene, about, figures]] = await Promise.all([loadScene(), painted()]);
      this.scene = new scene.HowScene(this.ctx, this.live);
      this.turns = figures.howTurns();
      this.ctx.slots.root.querySelector('#how-from')!.innerHTML = about.whereFromHtml(figures.howFigures());
      if (this.shown) this.stand();
      this.sayWhole();
      this.countFor(HOW_STEPS[this.at]!);
    } catch (error) {
      console.error(error);
      this.loading = null;
      notice.set({ text: t('Не вдалося завантажити модель. Тексти кроків можна читати й без неї.'), tone: 'bad' });
      return;
    }
    notice.show(false);
  }

  /** The car on the stage at the step shown: whole first for a visitor who comes to the route, then the flight. */
  private stand(): void {
    const scene = this.scene!;
    scene.layout(this.small, narrowStage());
    scene.enter(!this.opened, HOW_STEPS[this.at]!);
    scene.show(HOW_STEPS[this.at]!, this.opened ? 0 : undefined);
    this.opened = true;
    this.readyRoad();
  }

  private show(): void {
    this.shown = true;
    const { stage, slots, audio, panels, view } = this.ctx;
    audio.suspend();
    const canvas = stage.renderer.domElement;
    const results = slots.results.parent;
    const body = document.body;
    this.borrowed = [
      borrow(() => document.title, (v) => (document.title = v)),
      borrow(() => canvas.getAttribute('aria-label') ?? '', (v) => canvas.setAttribute('aria-label', v), t('Тривимірна модель авто на кроці маршруту. Перетягуй, щоб обертати, коліщатком наближай, клацни деталь, щоб дізнатися, що це.')),
      borrow(() => results.hidden, (v) => (results.hidden = v), true),
      borrow(() => stage.fitScale, (v) => (stage.fitScale = v)),
      borrow(() => stage.orbit, (v) => stage.setOrbit(v), false),
      // As in the overview: no floor shadow on a phone, which would draw every big body a second time.
      borrow(() => stage.shadows, (v) => stage.setShadows(v), !this.small),
      borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' ')),
      // The route is read on its card; what stands behind the numbers waits, closed, on the right.
      borrow(() => panels.isOpen('right'), (v) => panels.setOpen('right', v), false),
    ];
    // Inside a car seen whole there is nothing to see: the route opens in the X-ray and gives the view back unless the
    // visitor has chosen another meanwhile.
    if (view.mode === 'solid') {
      view.set('xray');
      this.borrowed.push(() => {
        if (view.mode === 'xray') view.set('solid');
      });
    }
    slots.partCard.hidden = true;
    panels.frame({ kind: 'catalogue', about: t('Про маршрут') });
  }

  leave(_to: Route): void {
    if (!this.shown) return;
    this.shown = false;
    this.scene?.leave();
    this.road?.rest();
    this.controls.leave();
    this.live.leave();
    // The gas and its latch have ids the lift's dash uses too: they leave the page with the step.
    this.card.querySelector('.demo-card-extra')!.replaceChildren();
    this.roadControls = null;
    this.notice?.show(false);
    this.ctx.slots.partCard.hidden = true;
    this.ctx.view.refuse(null);
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed = [];
  }

  frame(dt: number): void {
    this.scene?.frame(dt);
    this.controls.frame(dt);
    this.read();
    this.turnDials(dt);
  }

  /** Once the camera has landed: on its way the shafts run across the picture. */
  private turnDials(dt: number): void {
    this.onStep += dt;
    const ends = this.onStep * 1000 > LANDED_MS ? this.scene?.shaftEnds() : null;
    if (!ends) return this.dials.hide();
    const { crank, wheel } = this.live.shown;
    this.dials.frame(dt, { engine: crank, wheel }, ends, this.dialRoom);
  }

  layout(viewport: Viewport): PanelSizes {
    this.small = viewport.small;
    if (this.shown) this.ctx.stage.setShadows(!viewport.small);
    this.scene?.layout(viewport.small, narrowStage(viewport.width, viewport.height));
    this.measure();
    // What stands on the dash of another page (the row of tools, the scale) stands on the sheet here. The car is framed
    // beside the card on a wide screen and on a phone held sideways, and under the TitleBlock over the sheet on an
    // upright phone.
    const sheet = viewport.small && !lowLayout(viewport.width, viewport.height);
    const dash = sheet && this.shown ? this.card.offsetHeight : 0;
    const title = this.ctx.slots.title.parent.getBoundingClientRect().bottom;
    const cover = !this.shown ? undefined : sheet ? { top: title } : { left: this.card.getBoundingClientRect().right };
    this.dialRoom = {
      left: cover?.left ?? 0,
      right: viewport.width - (!viewport.small && this.ctx.panels.isOpen('right') ? PANEL_W : 0),
      top: title,
      bottom: viewport.height - dash - (sheet ? TOOLS_H : 0),
    };
    return { right: PANEL_W, left: 0, dash, cover, cardRoom: this.shown ? this.room : undefined, rightLabel: t('Про маршрут') };
  }

  laidOut(): void {
    this.scene?.laidOut();
  }

  /**
   * Makes the card as tall as its tallest step in this window, and on a computer gives it as much of the window as that
   * step needs, a thing at a time (CARD_ROOMS): the line of the tools, then the width of two columns. The steps are tried
   * in a hidden copy: the card itself is a live region and may hold the focus.
   */
  private measure(): void {
    const { card } = this;
    const size = this.measuredAt;
    if (!this.shown || !card.offsetWidth || size === this.measured) return;
    this.measured = size;
    const trial = card.cloneNode(false) as HTMLElement;
    trial.removeAttribute('id');
    trial.removeAttribute('aria-live');
    trial.style.cssText = 'visibility: hidden; min-height: 0';
    card.after(trial);
    let tallest = 0;
    const { classList } = document.body;
    for (const room of this.small ? (['own'] as const) : CARD_ROOMS.filter((r) => r !== 'dash')) {
      this.room = room;
      classList.toggle('demo-beside', takes(room, 'tools'));
      classList.toggle('demo-wide', takes(room, 'wide'));
      trial.style.maxHeight = '';
      const most = parseFloat(getComputedStyle(trial).maxHeight);
      trial.style.maxHeight = 'none';
      tallest = this.tallest(trial);
      if (tallest <= most) break;
    }
    trial.remove();
    card.style.minHeight = `${tallest}px`;
    // The width it is measured at now, which the next layout finds.
    this.measured = this.measuredAt;
  }

  /** What the card's height depends on: its width, the window's height, and where the title over it ends. */
  private get measuredAt(): string {
    return `${this.card.offsetWidth} ${window.innerHeight} ${document.documentElement.style.getPropertyValue('--title-bottom')}`;
  }

  /** The height of the tallest step, tried in `trial`. */
  private tallest(trial: HTMLElement): number {
    let tallest = 0;
    for (let at = 0; at < HOW_STEPS.length; at++) {
      // With the longest of the counts, which come later than the card.
      trial.innerHTML = howCardHtml(at, WIDEST_ALL, HOW_CAR, () => WIDEST_COUNT);
      const extra = trial.querySelector<HTMLElement>('.demo-card-extra')!;
      extra.innerHTML = this.extraHtml(at);
      const { id } = HOW_STEPS[at]!;
      // With all a run may say: the card must not grow under the finger once the car has stopped.
      if (isRoadStep(id)) writeRoadFigures(extra, roadFigures(fullestReading(id)));
      tallest = Math.max(tallest, trial.offsetHeight);
    }
    return tallest;
  }

  time(): TimeCapabilities {
    const { id, motion } = HOW_STEPS[this.at]!;
    if (isRoadStep(id)) return roadTime(t('На дорозі показано записаний заїзд: у справжньому часі або сповільнено.'));
    if (motion === 'rest') return { modes: [] };
    if (drives(id)) {
      const why = t('Двигун і колеса крутяться разом зі звуком, тож сповільнити тут можна лише картинку: для цього є «Наочно».');
      return { modes: ['real', 'readable'], unavailable: { slow: why, slowdown: why } };
    }
    const why = t('На цьому кроці двигун крутиться сповільнено, щоб було видно кожен рух.');
    return isLive(id) ? { modes: ['slow'], unavailable: { readable: why, real: why, slowdown: why } } : { modes: ['readable'], unavailable: { slow: why, real: why, slowdown: why } };
  }
}

/** Two frames: the first draws what has just been written, the second comes after it is on the screen. */
const painted = (): Promise<void> => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done())));

/** Sets a shared value for as long as the page is shown, or only notes it; gives back what restores it. */
function borrow<T>(get: () => T, set: (value: T) => void, value?: T): () => void {
  const before = get();
  if (value !== undefined) set(value);
  return () => set(before);
}

declare global {
  interface Window {
    /** For checks in the browser console, like window.__car. */
    __how?: { page: HowPage; stage: SectionContext['stage'] };
  }
}
