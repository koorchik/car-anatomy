// Two cars side by side, #/drivetrains/pair[/<a>/<b>] (stage W6): the scene that compares two layouts of real cars. The page
// owns the pair, what acts on both alike (the pedal, the road, the hill), each car's rig (pair-rig.ts), one model of the
// stage with both cars and their marks (pair-model.ts), and the walk along the way of the torque.
//
// A pair opens under way: the first seconds, in which a car catches up with its engine and a clutch opens, are run ahead
// a few milliseconds a frame, so the figures and the shafts say at once what the layout does. «Restart» shows them.
// The rigs step on this thread with the engines held at one speed, so they are not heard.

import { Vector3 } from 'three';
import { carBodyById } from '../../../data/car-bodies.ts';
import { DRIVELINE_PAIRS, PAIR_CARS, pairOf, presetOf } from '../../../data/driveline-pairs.ts';
import { pairCar } from '../../../data/pair-cars.ts';
import { pairInputs } from '../../../scene/driveline/pair-inputs.ts';
import { newDrivelineFrame, type DrivelineFrame } from '../../../drive-layout/driveline-frame.ts';
import { PAIR_RANGES, PAIR_ROADS, PAIR_START, type PairCar, type PairDrive, type PairReadings, type PairRoad } from '../../../drive-layout/pair-rig.ts';
import { t } from '../../../i18n/t.ts';
import { BODY_PARTS } from '../../../scene/car/parts.ts';
import { PAIR_SIDES, PairModel, type PairLabelKind, type PairLayer, type PairSide } from '../../../scene/driveline/pair-model.ts';
import { DRIVELINE_PARTS } from '../../../scene/driveline/parts.ts';
import { registerParts } from '../../../scene/parts-registry.ts';
import type { FreezeOptions } from '../../../shell/freeze.ts';
import { parseRoute, type Route } from '../../../shell/routes.ts';
import type { PanelSizes, SectionContext, TimeCapabilities, Viewport } from '../../../shell/section.ts';
import { onSegment, setSegment } from '../../../shell/segmented.ts';
import { ActionColumn } from '../../widgets/action-column.ts';
import { dashHeight } from '../../widgets/dash-size.ts';
import { compareModes } from '../compare-modes.ts';
import { drivetrainKeys, PAIR_KEY_CONTEXTS } from '../keys.ts';
import { esc, pct } from '../words.ts';
import { aboutHtml, pairedCar, type PairedCar } from './about.ts';
import { dashHtml, labelsHtml, panelHtml, resultsHtml, toolsHtml } from './markup.ts';
import { pairHref } from '../pages.ts';
import { PairModes } from './modes.ts';
import { labelText, pairRow, pairWalk, shortName, stageLine, wayLine } from './words.ts';
import './pair.css';

const PHONE = 860;
/** A desktop narrower than this has room for one side panel: between two, the tools wrap and cover the noses compared here. */
const BOTH_PANELS = 1420;
const BODY_CLASS = 'section-drive-pair';
const PANEL_CLOSED = 'panel-closed';
/** From ahead and above: both noses side by side, the engines' reach and the shafts in one look. */
const HOME: readonly [number, number, number] = [0.07, 0.8, -1];
const HOME_PHONE: readonly [number, number, number] = [0.05, 1.5, -1];
const FIT = 1.04;
const FIT_PHONE = 1.05;
const GROUND_Y = -0.2;

const READABLE = 0.25;
/** The longest step of a slow frame, s. */
const MAX_STEP_S = 1 / 20;
const FIGURES_EVERY = 0.1;
/** What is run before the pair is shown, s of its own time, in slices, for at most so many milliseconds of a frame. */
const AHEAD_S = 6;
const AHEAD_SLICE_S = 0.05;
const AHEAD_MS = 14;
/** Whose place a caption gives way to. */
const LABEL_ORDER: readonly PairLabelKind[] = ['halfshaft-left', 'halfshaft-right', 'load-front', 'load-rear', 'engine', 'name'];
/** Rolling back faster than this, a car has not enough pull for the hill, m/s. */
const ROLLS_BACK = -0.3;
/** Going for this long without moving, s of its own time, a car does not start: longer than a rig holds it on the hill. */
const STUCK_S = 4;
const STANDS_MS = 0.05;
/** How long the walk stays on a step, and on the finished picture, s of the visitor's time. */
const STEP_S = 1.5;
const WHOLE_S = 4;

export class PairPage {
  private ctx!: SectionContext;
  private present = false;
  private ids: readonly [string, string] = ['', ''];
  private drive: PairDrive = { ...PAIR_START };
  private going = false;
  private model: PairModel | null = null;
  private cars!: Record<PairSide, PairCar>;
  private about!: Record<PairSide, PairedCar>;
  /** Left on its brakes because it rolled back. */
  private readonly held: Record<PairSide, boolean> = { a: false, b: false };
  /** How long a car that is told to go has stood still, s of its own time. */
  private readonly stoodS: Record<PairSide, number> = { a: 0, b: 0 };
  private readonly poses: Record<PairSide, DrivelineFrame> = { a: newDrivelineFrame(), b: newDrivelineFrame() };
  private read!: Record<PairSide, PairReadings>;
  private aheadS = 0;
  private since = Number.POSITIVE_INFINITY;
  /** The step of the way lit now; the number of stages shows the whole way; null: off. */
  private step: number | null = null;
  /** The walk goes on by itself. */
  private walking = false;
  private stepFor = 0;
  private explode = 0;
  private readonly layers: Record<PairLayer, boolean> = { sizes: true, loads: true };
  private tags: HTMLElement[] = [];
  private readonly spot = new Vector3();
  /** The captions' sizes, px, read once: they do not change with the camera. */
  private tagSizes: Array<readonly [number, number]> = [];
  /** Where the captions stand, px: x and y of each. */
  private tagSpots = new Float64Array(0);
  /** The top of the tool row, px of the captions' layer: on a low window it would cover the names. */
  private tagFloor = Number.POSITIVE_INFINITY;
  private action!: ActionColumn;
  private modes!: PairModes;
  private figuresShown = false;
  private homedFor: FreezeOptions | null = null;
  private readonly borrowed: Array<() => void> = [];
  private readonly shown = new Map<string, string>();
  private readonly found = new Map<string, HTMLElement>();
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  mount(ctx: SectionContext): void {
    this.ctx = ctx;
    const { slots } = ctx;
    registerParts(DRIVELINE_PARTS);
    registerParts(BODY_PARTS);
    slots.status.add(labelsHtml());
    slots.panel.add(panelHtml());
    slots.results.add(resultsHtml());
    slots.dash.add(dashHtml());
    this.action = new ActionColumn(this.el('dlx-action'), { primary: () => this.go(!this.going) });
    this.modes = new PairModes((id) => this.el(id), (side) => this.takeMode(side), this.reducedMotion);
    this.el('dlx-restart').addEventListener('click', () => this.restart());
    for (const key of ['throttle', 'grade'] as const) this.el<HTMLInputElement>(`dlx-${key}`).addEventListener('input', (event) => this.edit({ [key]: Number((event.target as HTMLInputElement).value) }));
    onSegment(this.el('dlx-road'), (road) => this.edit({ road: road as PairRoad }));
    this.el<HTMLInputElement>('dlx-lever').addEventListener('change', (event) => {
      for (const side of PAIR_SIDES) this.cars[side].setLever((event.target as HTMLInputElement).checked);
      this.write();
    });
    this.el('dlx-way').addEventListener('click', () => this.showWay(this.step === null));
    this.el('dlx-way-back').addEventListener('click', () => this.stepWay(-1));
    this.el('dlx-way-next').addEventListener('click', () => this.stepWay(1));
    PAIR_SIDES.forEach((side, i) =>
      this.el<HTMLSelectElement>(`dlx-car-${side}`).addEventListener('change', (event) => {
        const ids: [string, string] = [...this.ids];
        ids[i] = (event.target as HTMLSelectElement).value;
        ctx.router.push(parseRoute(pairHref(...ids)));
      }),
    );
    ctx.keys.bind(PAIR_KEY_CONTEXTS[0], drivetrainKeys({ toggle: () => this.go(!this.going) }, t('Їхати або стати')));
    ctx.view.onChange((mode) => {
      if (this.present) this.model?.setView(mode);
    });
  }

  enter(route: Route, _from: Route | null): void {
    const pair = pairOf(route.path);
    if (route.path.length && (route.path.length !== 2 || pair[0] !== route.path[0] || pair[1] !== route.path[1])) {
      // An address nobody can read: the default pair under its own.
      this.ctx.router.swap(parseRoute(pairHref(...pair)));
      return;
    }
    const arriving = !this.present;
    if (arriving) this.takePlaces();
    const another = pair[0] !== this.ids[0] || pair[1] !== this.ids[1];
    if (another || arriving) this.setPair(pair, arriving);
    this.showTitle();
    if (!arriving) return;
    this.ctx.time.refresh();
    this.ctx.time.open('readable');
  }

  leave(): void {
    if (!this.present) return;
    this.present = false;
    this.showWay(false);
    if (this.model) {
      this.ctx.stage.release(this.model);
      this.model.dispose();
      this.model = null;
    }
    this.ctx.keys.use([]);
    this.ctx.slots.partCard.hidden = true;
    for (const giveBack of this.borrowed.reverse()) giveBack();
    this.borrowed.length = 0;
  }

  layout({ width, small }: Viewport): PanelSizes {
    const { panels } = this.ctx;
    if (!small && width < BOTH_PANELS && panels.isOpen('left') && panels.isOpen('right')) panels.setOpen('left', false);
    return { right: 380, left: 320, dash: this.dashPx(small), rightLabel: t('Про пару') };
  }

  laidOut(): void {
    const tools = this.ctx.slots.root.querySelector<HTMLElement>('.view-tools');
    if (this.present && tools) this.tagFloor = tools.getBoundingClientRect().top - this.el('dlx-labels').getBoundingClientRect().top;
    if (this.present && this.model && this.figuresShown !== this.wantsFigures()) this.showTitle();
  }

  time(): TimeCapabilities {
    return {
      modes: ['readable', 'real', 'slowdown'],
      slowdown: [0.1, 0.05, 0.02],
      unavailable: { slow: t('Тут їде все авто, а не один двигун: сповільнює його «Уповільнення»') },
    };
  }

  frame(dt: number): void {
    if (!this.present || !this.model) return;
    const { stage, time } = this.ctx;
    const { frozen } = time;
    if (this.aheadS > 0) this.runAhead();
    else if (!frozen && dt > 0) {
      const factor = time.mode === 'readable' ? READABLE : time.factor;
      this.advance(Math.min(MAX_STEP_S, dt * factor));
    }
    if (!frozen) {
      this.followWay(dt);
      // The runs of the two modes go in real time: slowed for the shafts' sake, a gear would last half a minute.
      this.modes.frame(time.mode === 'slowdown' ? dt * time.factor : dt);
    }
    this.draw();
    this.since += dt;
    if (this.since >= FIGURES_EVERY && this.aheadS <= 0) {
      this.since = 0;
      this.writeFigures();
    }
    if (!frozen) this.homedFor = null;
    else if (frozen !== this.homedFor) {
      this.homedFor = frozen;
      stage.freeze({ quality: frozen.quality, orbit: frozen.orbit });
    }
    this.placeLabels();
  }

  /** The rigs and the model, for checks in the browser. */
  get state(): { cars: Record<PairSide, PairCar>; model: PairModel | null; ready: boolean; modes: PairModes } {
    return { cars: this.cars, model: this.model, ready: this.aheadS <= 0, modes: this.modes };
  }

  // ---- The pair ----

  private setPair(ids: readonly [string, string], arriving: boolean): void {
    this.showWay(false);
    this.ids = ids;
    const { stage, view, slots } = this.ctx;
    const phone = window.innerWidth <= PHONE;
    const [a, b] = ids;
    const largest = PAIR_CARS.map((id) => carBodyById(id)!);
    const before = this.model;
    this.model = new PairModel({ a: pairInputs(a), b: pairInputs(b) }, largest, phone ? 'low' : 'high');
    // The frame is the same for every pair, so another one keeps the visitor's camera.
    stage.setModel(this.model, { home: phone ? HOME_PHONE : HOME, fitScale: phone ? FIT_PHONE : FIT, keepCamera: !arriving && before !== null, keepScale: !arriving });
    stage.setGround({ y: GROUND_Y });
    this.model.setView(view.mode);
    this.model.setExplode(this.explode);
    for (const layer of ['sizes', 'loads'] as const) this.model.setLayer(layer, this.layers[layer]);
    slots.partCard.hidden = true;
    this.cars = { a: pairCar(a), b: pairCar(b) };
    this.about = { a: pairedCar(a, this.model.figures('a')), b: pairedCar(b, this.model.figures('b')) };
    this.read = { a: this.cars.a.readings(), b: this.cars.b.readings() };
    this.held.a = this.held.b = false;
    this.stoodS.a = this.stoodS.b = 0;
    this.el('dlx-about').innerHTML = aboutHtml(this.about.a, this.about.b);
    this.el('dlx-about').scrollTop = 0;
    PAIR_SIDES.forEach((side, i) => {
      this.el<HTMLSelectElement>(`dlx-car-${side}`).value = ids[i]!;
      this.put(`dlx-name-${side}`, this.name(side));
    });
    this.modes.setCars({ a: { id: a, name: this.name('a') }, b: { id: b, name: this.name('b') } });
    this.buildLabels();
    // With reduced motion nothing moves by itself.
    this.going = !this.reducedMotion;
    for (const side of PAIR_SIDES) {
      this.cars[side].setMode(this.modes.mode(side));
      this.cars[side].apply(this.drive);
      this.cars[side].go(this.going);
    }
    this.aheadS = this.going ? AHEAD_S : 0;
    this.since = Number.POSITIVE_INFINITY;
    this.write();
  }

  private name(side: PairSide): string {
    return shortName(this.about[side].car.name);
  }

  private edit(change: Partial<PairDrive>): void {
    const { throttle, grade } = PAIR_RANGES;
    const next = { ...this.drive, ...change };
    const within = (v: number, r: { min: number; max: number }): number => Math.min(r.max, Math.max(r.min, v));
    this.drive = { throttle: within(next.throttle, throttle), grade: within(next.grade, grade), road: PAIR_ROADS.includes(next.road) ? next.road : 'dry' };
    for (const side of PAIR_SIDES) {
      this.cars[side].apply(this.drive);
      this.tryAgain(side);
    }
    this.write();
    this.since = Number.POSITIVE_INFINITY;
  }

  /** A car has another mode: the same pedal now asks for more or less, and the clutch to its second axle follows. */
  private takeMode(side: PairSide): void {
    this.cars[side].setMode(this.modes.mode(side));
    this.edit({});
  }

  /** A car that rolled back starts again once something has changed. */
  private tryAgain(side: PairSide): void {
    if (!this.held[side]) return;
    this.held[side] = false;
    this.cars[side].restart();
    this.cars[side].go(this.going);
  }

  private go(on: boolean): void {
    this.going = on;
    for (const side of PAIR_SIDES) {
      if (on) this.tryAgain(side);
      this.stoodS[side] = 0;
      this.cars[side].go(on);
    }
    this.write();
  }

  /** From rest, so that the first seconds are seen. */
  private restart(): void {
    this.aheadS = 0;
    this.going = true;
    for (const side of PAIR_SIDES) {
      this.held[side] = false;
      this.stoodS[side] = 0;
      this.cars[side].restart();
      this.cars[side].go(true);
    }
    this.write();
  }

  private runAhead(): void {
    const until = performance.now() + AHEAD_MS;
    do {
      this.advance(AHEAD_SLICE_S);
      this.aheadS -= AHEAD_SLICE_S;
    } while (this.aheadS > 0 && performance.now() < until);
    if (this.aheadS > 0) return;
    this.aheadS = 0;
    this.since = Number.POSITIVE_INFINITY;
  }

  private advance(seconds: number): void {
    for (const side of PAIR_SIDES) {
      const car = this.cars[side];
      car.advance(seconds);
      if (!car.isGoing || this.held[side]) continue;
      const { v } = car.readings(this.read[side]);
      const stuck = this.stuck(side);
      this.stoodS[side] = Math.abs(v) < STANDS_MS ? this.stoodS[side] + seconds : 0;
      if (v <= ROLLS_BACK) {
        this.held[side] = true;
        car.go(false);
      } else if (stuck === this.stuck(side)) continue;
      this.write();
    }
  }

  /** Told to go, and neither climbing nor rolling back: the tyres or the pedal give just too little. */
  private stuck(side: PairSide): boolean {
    return this.stoodS[side] > STUCK_S;
  }

  private draw(): void {
    // Run ahead, the cars wait where they are for what comes.
    if (this.aheadS <= 0) {
      for (const side of PAIR_SIDES) {
        const pose = this.poses[side];
        this.cars[side].frame(pose);
        if (this.step === null) continue;
        // The way is shown by its own colours: the glow of the torque comes back after it.
        pose.glowFront = pose.glowRear = 0;
        (pose.glowWheels as number[]).fill(0);
      }
    }
    this.model!.update(this.poses);
  }

  // ---- The way of the torque ----

  private showWay(on: boolean): void {
    if (!this.model || (!on && this.step === null)) return;
    if (!on) this.setStep(null, false);
    // Nothing moves by itself for a visitor who asked for that: the whole way at once.
    else if (this.reducedMotion) this.setStep(this.model.stages, false);
    else this.setStep(0, true);
  }

  private stepWay(by: 1 | -1): void {
    const last = this.model!.stages;
    this.setStep(this.step === null ? (by > 0 ? 0 : last) : Math.min(last, Math.max(0, this.step + by)), false);
  }

  private setStep(step: number | null, walking: boolean): void {
    this.step = step;
    this.walking = walking;
    this.stepFor = 0;
    // Through the painted body the parts cannot be seen.
    if (step !== null && this.ctx.view.mode === 'solid') this.ctx.view.set('xray');
    this.model!.setWalk(step);
    this.write();
  }

  private followWay(dt: number): void {
    if (!this.walking || this.step === null) return;
    this.stepFor += dt;
    const whole = this.step >= this.model!.stages;
    if (this.stepFor < (whole ? WHOLE_S : STEP_S)) return;
    this.setStep(whole ? null : this.step + 1, !whole);
  }

  // ---- What the page says ----

  private write(): void {
    const { drive } = this;
    const text = { throttle: t('{n} %', { n: pct(drive.throttle) }), grade: drive.grade > 0 ? t('{n} % угору', { n: pct(drive.grade) }) : t('рівно') };
    for (const key of ['throttle', 'grade'] as const) {
      const input = this.el<HTMLInputElement>(`dlx-${key}`);
      if (Number(input.value) !== drive[key]) input.value = String(drive[key]);
      input.setAttribute('aria-valuetext', text[key]);
      this.put(`dlx-${key}-value`, text[key]);
    }
    setSegment(this.el('dlx-road'), drive.road);
    const levers = PAIR_SIDES.filter((side) => this.cars[side].lever !== null);
    this.el('dlx-lever-row').hidden = !levers.length;
    if (levers.length) {
      this.el<HTMLInputElement>('dlx-lever').checked = levers.every((side) => this.cars[side].lever);
      this.put('dlx-lever-name', t('{car}: друга вісь увімкнена', { car: this.name(levers[0]!) }));
    }
    this.action.setLabel(this.going ? t('Стоп') : t('Їхати'), this.going);
    const rolled = PAIR_SIDES.filter((side) => this.held[side] || (this.going && this.stuck(side))).map((side) => this.name(side));
    this.action.setStatus(rolled.length ? t('Не рушає на цей ухил: {cars}', { cars: rolled.join(', ') }) : this.going ? '' : t('Обидва стоять на гальмах'));
    const way = this.el('dlx-way');
    way.setAttribute('aria-pressed', String(this.step !== null));
    this.put('dlx-way', this.step === null ? t('Показати шлях') : t('Сховати шлях'));
    this.writeWay();
  }

  private writeWay(): void {
    // Beside its buttons, where it covers neither car; a phone's dash scrolls, so there it is a card over the stage.
    const card = this.ctx.status.card('dlx-way-card');
    const { step, model } = this;
    const on = this.present && step !== null && model !== null;
    card.show(on && window.innerWidth <= PHONE);
    this.el('dlx-caption').hidden = !on;
    // The walk's words take the room of the two modes while it goes on.
    this.modes.giveWay(on && window.innerWidth > PHONE);
    if (!on) return;
    const names = [this.name('a'), this.name('b')] as const;
    const whole = step >= model.stages;
    const title = whole ? t('Увесь шлях') : t('Крок {n} з {all}', { n: step + 1, all: model.stages });
    const text = whole ? wayLine(names, this.ids) : stageLine({ name: names[0], steps: model.stepsAt('a', step) }, { name: names[1], steps: model.stepsAt('b', step) });
    // Its folded strip says the title only, and the caption is the point.
    card.set({ title: `${title}. ${text}` });
    this.put('dlx-caption-title', title);
    this.put('dlx-caption-text', text);
  }

  private writeFigures(): void {
    for (const side of PAIR_SIDES) {
      const r = this.cars[side].readings(this.read[side]);
      const row = pairRow(r, this.about[side].driveline);
      for (const key of ['front', 'prop', 'losses', 'speed'] as const) this.put(`dlx-${key}-${side}`, row[key]);
    }
  }

  private showTitle(): void {
    this.figuresShown = this.wantsFigures();
    const preset = presetOf(...this.ids);
    const title = t('Дві схеми поруч');
    this.ctx.title.set({
      title,
      sub: PAIR_SIDES.map((side) => esc(`${this.name(side)}, ${this.about[side].car.years.replace('-', '–')}`)).join(' · '),
      modes: compareModes('pair'),
      walk: pairWalk(preset),
      actions: [
        ...DRIVELINE_PAIRS.map((p) => ({ key: `dlx-${p.id}`, label: p.label(), pressed: p === preset, chips: t('Готові пари'), run: () => this.ctx.router.push(parseRoute(pairHref(p.a, p.b))) })),
        ...(this.figuresShown ? [{ key: 'dlx-figures', label: t('Показники'), run: () => this.toggleFigures() }] : []),
      ],
    });
    document.title = t('{title}. Анатомія авто', { title });
  }

  /** A narrow desktop has room for one side panel: the left one waits behind a button of the title. */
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

  // ---- The captions over the stage ----

  private buildLabels(): void {
    this.tags = this.model!.labels.map(({ side, kind }) => {
      const tag = document.createElement('span');
      tag.className = 'dlx-label';
      tag.dataset.kind = kind;
      tag.textContent = kind === 'name' ? this.name(side) : labelText(kind, this.model!.figures(side));
      return tag;
    });
    this.el('dlx-labels').replaceChildren(...this.tags);
    this.tagSizes = this.tags.map((tag) => [tag.offsetWidth, tag.offsetHeight]);
    this.tagSpots = new Float64Array(2 * this.tags.length).fill(Number.NaN);
  }

  private placeLabels(): void {
    const { stage } = this.ctx;
    const { labels } = this.model!;
    const { tags, tagSizes, tagSpots } = this;
    const box = this.el('dlx-labels').getBoundingClientRect();
    const canvas = stage.renderer.domElement.getBoundingClientRect();
    for (const kind of LABEL_ORDER) {
      const seen = kind === 'name' || this.model!.shows(kind.startsWith('load') ? 'loads' : 'sizes');
      for (let i = 0; i < labels.length; i++) {
        if (labels[i]!.kind !== kind) continue;
        const tag = tags[i]!;
        if (tag.hidden === seen) tag.hidden = !seen;
        if (!seen) continue;
        const at = this.spot.copy(labels[i]!.at).project(stage.camera);
        const [w, h] = tagSizes[i]!;
        let x = canvas.left - box.left + ((at.x + 1) / 2) * canvas.width;
        let y = canvas.top - box.top + ((1 - at.y) / 2) * canvas.height;
        const floor = kind === 'name' ? this.tagFloor - h / 2 - 2 : Number.POSITIVE_INFINITY;
        // On a small screen two captions may fall on one place: the later one goes under the earlier. Where only the tools
        // are under it, a name moves aside from its own car's caption, but never so far that it could name the other car.
        const before = LABEL_ORDER.indexOf(kind);
        for (let k = 0; k < labels.length; k++) {
          const order = LABEL_ORDER.indexOf(labels[k]!.kind);
          if (tags[k]!.hidden || order > before || (order === before && k >= i)) continue;
          const [pw, ph] = tagSizes[k]!;
          const px = tagSpots[2 * k]!;
          const py = tagSpots[2 * k + 1]!;
          if (Math.abs(x - px) >= (w + pw) / 2 || Math.abs(Math.min(y, floor) - py) >= (h + ph) / 2) continue;
          const under = py + (h + ph) / 2 + 1;
          if (under <= floor) y = under;
          else if (labels[k]!.side === labels[i]!.side) {
            const aside = px + (x < px ? -1 : 1) * ((w + pw) / 2 + 4);
            if (Math.abs(aside - x) < w / 2) x = aside;
          }
        }
        y = Math.min(y, floor);
        // A still camera writes nothing.
        if (Math.abs(x - tagSpots[2 * i]!) < 0.05 && Math.abs(y - tagSpots[2 * i + 1]!) < 0.05) continue;
        tagSpots[2 * i] = x;
        tagSpots[2 * i + 1] = y;
        tag.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
      }
    }
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    let el = this.found.get(id);
    if (!el) {
      el = this.ctx.slots.root.querySelector<HTMLElement>(`#${id}`)!;
      this.found.set(id, el);
    }
    return el as T;
  }

  private put(id: string, text: string): void {
    if (this.shown.get(id) === text) return;
    this.shown.set(id, text);
    this.el(id).textContent = text;
  }

  // ---- The shell's shared places ----

  private takePlaces(): void {
    this.present = true;
    const { slots, audio, keys, panels, stage, tools } = this.ctx;
    // Two engines held at one speed say nothing: the page is silent.
    audio.suspend();
    const small = window.innerWidth <= PHONE;
    const results = slots.results.parent;
    const toggle = slots.root.querySelector<HTMLElement>('#panel-toggle-closed');
    const hint = slots.root.querySelector<HTMLElement>('#hint');
    const { body } = document;
    this.borrow(() => slots.panelTitle.textContent ?? '', (v) => (slots.panelTitle.textContent = v), t('Про пару'));
    this.borrow(() => results.hidden, (v) => (results.hidden = v), false);
    this.borrow(() => results.getAttribute('aria-label') ?? '', (v) => results.setAttribute('aria-label', v), t('Показники'));
    // The body's classes are another section's modes but for the shell's own.
    this.borrow(() => body.className, (v) => (body.className = v), [BODY_CLASS, ...(body.classList.contains(PANEL_CLOSED) ? [PANEL_CLOSED] : [])].join(' '));
    this.borrow(() => body.style.getPropertyValue('--dash-h'), (v) => (v ? body.style.setProperty('--dash-h', v) : body.style.removeProperty('--dash-h')), `${this.dashPx(small)}px`);
    this.borrow(() => stage.fitScale, (v) => (stage.fitScale = v), stage.fitScale);
    this.borrow(() => stage.orbit, (v) => stage.setOrbit(v), false);
    // No floor shadow on a phone: the shadow pass would draw every big body a second time.
    this.borrow(() => stage.shadows, (v) => stage.setShadows(v), !small);
    if (hint) this.borrow(() => hint.hidden, (v) => (hint.hidden = v), true);
    if (toggle) this.borrow(() => toggle.textContent ?? '', (v) => (toggle.textContent = v), t('Про пару'));
    this.explode = 0;
    tools.explode((x) => {
      this.explode = x;
      this.model?.setExplode(x);
    });
    const holder = document.createElement('template');
    holder.innerHTML = toolsHtml();
    const box = holder.content.firstElementChild!;
    for (const check of box.querySelectorAll<HTMLInputElement>('[data-layer]')) {
      const layer = check.dataset.layer as PairLayer;
      check.checked = this.layers[layer];
      check.addEventListener('change', () => {
        this.layers[layer] = check.checked;
        this.model?.setLayer(layer, check.checked);
      });
    }
    tools.add(box);
    this.borrowed.push(() => {
      box.remove();
      tools.explode(null);
    });
    keys.use(PAIR_KEY_CONTEXTS);
    panels.frame({ kind: 'catalogue', settings: true, left: true, about: t('Про пару') });
    panels.setOpen('right', !small && window.innerWidth >= BOTH_PANELS);
    panels.setOpen('left', !small);
    panels.relayout();
  }

  private dashPx(small: boolean): number {
    const height = dashHeight(168, small);
    if (this.present) document.body.style.setProperty('--dash-h', `${height}px`);
    return height;
  }

  /** Puts `value` in a shared place, to give back on leaving what was there. */
  private borrow<T>(get: () => T, set: (v: T) => void, value: T): void {
    const before = get();
    set(value);
    this.borrowed.push(() => set(before));
  }
}
