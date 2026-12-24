// The scene 'Pedal' (stage B5a, docs/research/brakes.md §1): from the foot to the road through the car's own hydraulics,
// live in the frame, for it is algebra alone (src/brakes/press.ts over hydraulics.ts). The foot opens pressed as hard as
// the sound brakes need to ask for 1 g, so the chain of forces stands beside the parts at once; whatever is then broken,
// let air into or given other pistons is judged by that same foot, and by the 500 N the standard lets a driver press.

import { modelKey } from '../../brake-designer/model-key.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import { tyreGrip } from '../../brakes/grip.ts';
import { noFaults } from '../../brakes/hydraulics.ts';
import { FMVSS_135, newPedalState, PedalChain, TEST_PEDAL, type HardestStop, type PedalCar } from '../../brakes/press.ts';
import type { BrakeRecord } from '../../brakes/record.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import { M, N, S } from '../../brakes/units.ts';
import { brakeCarOf } from '../../data/brake-cars.ts';
import { brakesOf } from '../../data/brake-records.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { t } from '../../i18n/t.ts';
import { PressModel, type PressFrame, type PressPlace } from '../../scene/brakes/press-model.ts';
import type { PanelSizes, StatusCard, Viewport } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { brief, chainLabels, circuitWheels, force, wheelName, type ChainInput } from './press-chain.ts';
import { PressLabels } from './press-labels.ts';
import { pressLegendHtml } from './press-legend.ts';
import { AIR_CM3, BREAKS, factoryPress, measureOf, pressFromQuery, pressQuery, writeFaults, type CircuitBreak, type PressSetup } from './press-setup.ts';
import { comparePlace, showCompared } from './compare.ts';
import { pressEstimates } from './record-facts.ts';
import type { SceneBody } from './lazy-scene.ts';
import { demoCardRect } from '../widgets/demo-cover.ts';
import { cardReachPx, SCENE_ATTR, type SceneDemo, type SceneHost } from './scene.ts';
import { factorySetup, setupFromQuery } from './setup.ts';
import { inG, num, surfaceName } from './words.ts';
import './press.css';

/** How fast the foot comes down and off, N/s [illustration: a panic stop is at its full force in 0.2–0.5 s]. */
const PRESS_N_S = 900;
const RELEASE_N_S = 1800;
/** The step of the foot's slider, N. */
const FOOT_STEP = 5;
const WRITE_EVERY_S = 0.06;
/** A new model for a moving slider waits this long, ms; the figures and labels do not. */
const REBUILD_AFTER_MS = 180;

/** Height of a wheel's label, on a phone with the strip of the status cards under it, and the least the model keeps of the stage's, px. */
const LABEL_PX = { desktop: 104, phone: 112 } as const;
const MODEL_MIN_PX = 180;
/** On a screen too low for that a wheel's label is one line, and the model takes what is left, but never less than this. */
const LOW = { labelPx: 36, modelMinPx: 100 } as const;
/** How far the camera stands off for that room: the system fills far less of its sphere than an engine does. */
const FIT = { desktop: 0.66, phone: 1 } as const;

const HOMES: Readonly<Record<'desktop' | 'phone', readonly [number, number, number]>> = { desktop: [-1, 0.32, 0.12], phone: [-1, 0.32, 0.3] };
/** Shares of the front axle further apart than this are two answers to one question, not rounding. */
const SHARE_DIFFERS = 0.02;
const PLACES = ['all', 'pedal', 'brake'] as const;
type Place = (typeof PLACES)[number];

const slider = (key: string, label: string): string => `<div class="brk-ctl">
      <label class="brk-ctl-head" for="brk-p-${key}"><span id="brk-p-${key}-name">${label}</span><output id="brk-p-${key}-value" for="brk-p-${key}"></output></label>
      <input type="range" id="brk-p-${key}" min="${AIR_CM3.min}" max="${AIR_CM3.max}" step="${AIR_CM3.step}" />
      <p class="brk-note" id="brk-p-${key}-note"></p>
    </div>`;

const segments = <T extends string>(id: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl" id="brk-p-${id}-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="brk-p-${id}" role="group" aria-label="${label}">${ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name(v)}</button>`).join('')}</div>
      <p class="brk-note" id="brk-p-${id}-note"></p>
    </div>`;

const figure = (id: string, title: string): string => `<h3>${title}</h3>
    <p class="brk-big"><b id="brk-p-${id}"></b></p>
    <p id="brk-p-${id}-note"></p>`;

/** Where the camera stands: it belongs with the foot's button, for a third row of tools would take the model's height. */
function closerHtml(): string {
  const name: Readonly<Record<Place, string>> = { all: t('Усе'), pedal: t('Педаль'), brake: t('Гальма') };
  return `<div class="brk-closer"><span>${t('Ближче')}</span><div class="segmented" id="brk-p-closer" role="group" aria-label="${t('Ближче')}">${PLACES.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name[v]}</button>`).join('')}</div></div>`;
}

const ROWS = ['bar', 'pad', 'torque', 'road'] as const;

export class PressScene implements SceneBody {
  private host!: SceneHost;
  private labels!: PressLabels;
  private pedal!: Pedal;
  private action!: ActionColumn;
  private card!: StatusCard;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  private record!: BrakeRecord;
  private car!: PedalCar;
  private factory!: PressSetup;
  private setup!: PressSetup;
  /** The tyres of the page, as its other scenes set them, on the standard's dry road. */
  private onRoad = '';

  private spec!: BrakeSpec;
  private chain!: PedalChain;
  /** The sound brakes the foot is measured on (measureOf). */
  private measure!: PedalChain;
  private model: PressModel | null = null;
  private built = '';
  private rebuildAt: number | null = null;
  private readonly faults = noFaults();
  private readonly state = newPedalState();
  private readonly judged = newPedalState();
  private readonly frameOf: PressFrame & { footN: N; time: S } = { state: this.state, footN: N(0), faults: this.faults, time: S(0) };

  /** The foot that asks the sound brakes for 1 g, and the one the button and Space press. */
  private fullStop: N = N(0);
  private held: N = N(0);
  /** The widget under the finger, 0 to 1 of the standard's 500 N; the button latched and Space held. */
  private under = 0;
  private latched = false;
  private key = false;
  private foot = 0;
  /** What stands on the page is of this foot; NaN after a change. */
  private written = NaN;
  private sinceWritten = 0;
  /** The labels know where the canvas is; a new layout asks for that anew. */
  private measured = false;
  /** How far the status card reaches where a long title has pushed it down beside the model. */
  private cardPx = 0;
  /** What the camera has come close to. */
  private place: Place = 'all';

  panel(): string {
    return `<h3>${t('Що зламалося')}</h3>
    <label class="brk-check"><input type="checkbox" id="brk-p-booster" /><span id="brk-p-booster-name"></span></label>
    <p class="brk-note brk-check-note" id="brk-p-booster-note"></p>
    ${segments<CircuitBreak>('broken', t('Обрив контуру'), BREAKS, () => '')}
    ${slider('airCm3', t('Повітря в першому контурі'))}`;
  }

  figures(): string {
    return `${comparePlace('brk-ab-press')}
    ${figure('left', t('Що лишилося від 1 g'))}
    ${figure('test', t('Чи досить 500 Н'))}
    ${figure('need', t('Нога, щоб просити 1 g'))}
    ${figure('travel', t('Хід педалі'))}
    ${pressLegendHtml()}
    <h3>${t('Що тут оцінка')}</h3>
    <p class="brk-note" id="brk-p-estimates"></p>`;
  }

  dash(): string {
    const name: Readonly<Record<(typeof ROWS)[number], string>> = { bar: t('Тиск, бар'), pad: t('На колодку, кН'), torque: t('Момент, Н·м'), road: t('На дорозі, кН') };
    return `${actionColumnHtml({ id: 'brk-p-action', label: t('Натиснути'), primaryId: 'brk-p-press', extra: closerHtml() })}
    <section class="dash-col pedal-col brk-pedal-col" id="brk-p-pedal-col">${pedalHtml({ aria: t('Педаль гальма'), name: t('Гальма') })}</section>
    <section class="dash-col brk-p-result">
      <label class="brk-ctl-head" for="brk-p-foot"><span>${t('Сила ноги')}</span><output id="brk-p-foot-value" for="brk-p-foot"></output></label>
      <input type="range" id="brk-p-foot" min="0" max="${TEST_PEDAL}" step="${FOOT_STEP}" aria-describedby="brk-p-line" />
      <p class="brk-z"><b id="brk-p-z"></b><span>${t('просять гальма')}</span></p>
      <p class="brk-p-line" id="brk-p-line"></p>
    </section>
    <section class="dash-col brk-now brk-p-now">
      <table class="brk-now-table">
        <thead><tr><td></td><th scope="col" id="brk-p-h-front"></th><th scope="col" id="brk-p-h-rear"></th></tr></thead>
        <tbody>${ROWS.map((row) => `<tr><th scope="row">${name[row]}</th><td id="brk-p-${row}-front"></td><td id="brk-p-${row}-rear"></td></tr>`).join('')}</tbody>
      </table>
    </section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    const { status, slots } = host.ctx;
    const labels = document.createElement('div');
    labels.className = 'brk-p-labels';
    labels.setAttribute(SCENE_ATTR, 'press');
    slots.status.add(labels);
    this.labels = new PressLabels(labels);
    this.pedal = new Pedal(host.el('brk-p-pedal-col'), {
      setThrottle: (value) => {
        this.under = value;
        // The arrows work the pedal without a touch: it takes over from the button all the same.
        if (value > 0 && this.latched) this.latch(false);
      },
      press: () => this.latch(false),
    });
    this.action = new ActionColumn(host.el('brk-p-action'), {
      primary: () => {
        if (!this.latched) this.someFoot();
        this.latch(!this.latched);
      },
    });
    this.card = status.card('brk-press');
    this.card.show(false);

    const foot = host.el<HTMLInputElement>('brk-p-foot');
    foot.addEventListener('input', () => {
      // The foot of 1 g need not stand on a step of the slider: the step nearest to it is that foot itself.
      const value = Number(foot.value);
      this.held = Math.abs(value - this.fullStop) <= FOOT_STEP / 2 ? this.fullStop : N(value);
      this.latch(true);
      this.written = NaN;
    });
    const air = host.el<HTMLInputElement>('brk-p-airCm3');
    air.addEventListener('input', () => this.edit({ airCm3: Number(air.value) }));
    host.el<HTMLInputElement>('brk-p-booster').addEventListener('change', (event) => this.edit({ boosterFailed: (event.target as HTMLInputElement).checked }));
    onSegment(host.el('brk-p-broken'), (v) => this.edit({ broken: v as CircuitBreak }));
    window.addEventListener('blur', () => (this.key = false));
    onSegment(host.el('brk-p-closer'), (v) => this.goTo(v as Place));
  }

  enter(query: Readonly<Record<string, string>>): void {
    const { host } = this;
    this.record = brakesOf(host.car.id)!;
    const radii = tyreRadiiM(host.car);
    this.factory = factoryPress(host.car.id);
    this.car = { ...brakeCarOf(host.car), radii: { front: M(radii.front), rear: M(radii.rear) }, mu: 1 };
    this.built = '';
    this.model = null;
    this.place = 'all';
    this.cardPx = 0;
    this.labels.besideCard(false);
    setSegment(host.el('brk-p-closer'), 'all');
    this.held = N(0);
    this.foot = 0;
    this.under = 0;
    this.open(query);
    this.held = this.fullStop;
    this.latch(true);
  }

  open(query: Readonly<Record<string, string>>): void {
    const { balance } = this.host.page;
    if (balance) {
      // The tyres are the page's: another scene may have set them. The road is not: the standard stops on a dry one, and
      // ice left by another scene would call sound brakes too weak.
      const { tyre } = setupFromQuery(query, factorySetup(this.host.car.id, balance));
      this.car = { ...this.car, mu: tyreGrip(this.host.car, tyre, 'dry').mu };
      this.onRoad = t('Шини: {tyre}; {road}, μ {n}.', { tyre: TYRE_NAMES[tyre], road: surfaceName('dry').toLowerCase(), n: num(this.car.mu, 2) });
    }
    this.setup = pressFromQuery(query, this.factory);
    // A slider of the page's panel may be moving: the figures follow it, and the model once it rests.
    this.apply(this.model === null);
    this.writeEstimates();
  }

  address(): { b: string | null } {
    return pressQuery(this.setup, this.factory, this.host.query.b);
  }

  leave(): void {
    this.latch(false);
    this.key = false;
    this.pedal.reset();
    this.card.show(false);
    if (this.rebuildAt !== null) window.clearTimeout(this.rebuildAt);
    this.rebuildAt = null;
    this.model = null;
  }

  press(on: boolean): void {
    this.key = on;
    if (!on) return;
    this.someFoot();
    this.latch(false);
  }

  readonly demo: SceneDemo = {
    play: (act) => {
      if (act.scene !== 'press') return;
      this.setup = { ...this.factory, brakes: this.host.brakes, ...act.setup };
      this.apply(true);
      this.held = this.fullStop;
      // The foot comes down anew, so that the pedal is seen to go.
      this.foot = 0;
      this.latch(true);
    },
    keep: () => {
      const { held, latched, under } = this;
      return () => {
        this.held = held;
        this.under = under;
        this.latch(latched);
      };
    },
  };

  /** The model stands between the page's title and the labels of the wheels, which stand over the tools. */
  cover({ height, small }: Viewport): PanelSizes['cover'] {
    this.measured = false;
    const { title, tools } = this.host.ctx.slots;
    const top = Math.ceil(title.parent.getBoundingClientRect().bottom) + 6;
    // On a phone the card of a demonstration is a sheet over the tools: the wheels and their labels stand over it.
    const sheet = small ? demoCardRect() : null;
    const under = Math.ceil(height - (sheet ?? tools.parent.getBoundingClientRect()).top);
    const label = small ? LABEL_PX.phone : LABEL_PX.desktop;
    // Under a wrapped row of tools the wheels would be out of sight, and their labels with them.
    const low = sheet !== null || (!small && height - top - under - label < MODEL_MIN_PX);
    this.labels.oneLine(low);
    const [room, least] = low ? [LOW.labelPx, LOW.modelMinPx] : [label, MODEL_MIN_PX];
    return { top, bottom: Math.min(under + room, Math.max(0, height - top - least)), right: this.cardPx };
  }

  /** A layout frames the whole system: a close look is taken again. */
  laidOut(): void {
    if (this.model && this.place !== 'all') this.goTo(this.place, 0);
  }

  /** A slider left at nothing would give the button and Space nothing to do. */
  private someFoot(): void {
    if (this.held === 0) this.held = this.fullStop;
  }

  /** The button: the foot stays down until it is pressed again. */
  private latch(on: boolean): void {
    this.latched = on;
    if (on) this.pedal.letGo();
    this.action.setLabel(on ? t('Відпустити') : t('Натиснути'), on);
  }

  private edit(change: Partial<PressSetup>): void {
    this.setup = { ...this.setup, ...change };
    this.apply(true);
    this.host.record(this.address());
  }

  /** Works out what follows from the setup alone. A new shape of the system is built at once or, under a moving slider, in a moment. */
  private apply(atOnce: boolean): void {
    const { setup } = this;
    const stood = this.held === this.fullStop;
    this.spec = brakesToSpec(setup.brakes);
    this.chain = new PedalChain(this.spec, this.car);
    writeFaults(setup, this.faults);
    // The measure of every fault: the foot of this kind of pedal on the brakes as the car was made.
    this.measure = new PedalChain(brakesToSpec(measureOf(setup.brakes)), this.car);
    this.fullStop = this.measure.footAsking(1);
    if (stood) this.held = this.fullStop;
    const key = modelKey(setup.brakes);
    // Whatever waits was for the setup before this one, even where the slider has come back to what stands.
    if (this.rebuildAt !== null) window.clearTimeout(this.rebuildAt);
    this.rebuildAt = null;
    if (key !== this.built) {
      this.rebuildAt = null;
      if (atOnce) this.build(key);
      else this.rebuildAt = window.setTimeout(() => this.build(key), REBUILD_AFTER_MS);
    }
    this.written = NaN;
    this.writePanel();
    this.writeFigures();
    this.writeCard();
  }

  private build(key: string): void {
    const { host } = this;
    const first = this.model === null;
    this.rebuildAt = null;
    this.built = key;
    this.model = new PressModel(this.spec);
    this.model.update(this.frameOf);
    host.show(this.model, { home: HOMES[host.phone ? 'phone' : 'desktop'], fitScale: FIT[host.phone ? 'phone' : 'desktop'], keepCamera: !first });
  }

  private goTo(place: Place, durationS?: number): void {
    this.place = place;
    setSegment(this.host.el('brk-p-closer'), place);
    const { stage } = this.host.ctx;
    if (place === 'all') stage.focusWhole({ durationS });
    else stage.focus(this.model!.boxOf(place satisfies PressPlace), { durationS });
  }

  frame(dt: number): void {
    const { model, host } = this;
    if (!model) return;
    this.pedal.frame(dt);
    const holding = this.latched || this.key;
    const target = holding ? this.held : this.under * TEST_PEDAL;
    // A page held still, and a visitor who asked for less motion, see the foot where it goes.
    const step = host.ctx.time.frozen || this.calm.matches ? Infinity : (target > this.foot ? PRESS_N_S : RELEASE_N_S) * dt;
    this.foot += Math.max(-step, Math.min(step, target - this.foot));
    if (holding || this.under === 0) this.pedal.show(Math.min(1, this.foot / TEST_PEDAL));

    this.chain.solve(this.foot as N, this.faults, this.state);
    const f = this.frameOf;
    f.footN = this.foot as N;
    f.time = ((f.time + dt) % 1000) as S;
    model.update(f);
    this.sinceWritten += dt;
    // The figures of a foot on its way are written a few times on it, and once where it stops.
    if (this.foot !== this.written && (this.foot === target || Number.isNaN(this.written) || this.sinceWritten >= WRITE_EVERY_S)) {
      this.written = this.foot;
      this.sinceWritten = 0;
      this.writeNow();
    }
    this.placeLabels(model);
  }

  private placeLabels(model: PressModel): void {
    const { stage } = this.host.ctx;
    if (!this.measured) {
      const reach = cardReachPx(this.host, this.card);
      if (reach !== this.cardPx) {
        // The card came down beside the model, or went: the model moves over, and asks here again.
        this.cardPx = reach;
        this.labels.besideCard(reach > 0);
        this.host.ctx.panels.relayout();
      }
      this.measured = true;
      const { slots } = this.host.ctx;
      const tools = slots.tools.parent.getBoundingClientRect().top;
      // A phone has its status cards as a strip over the tools.
      const cards = slots.root.querySelector(this.host.phone ? '#status-strip' : '#status-list')!.getBoundingClientRect();
      const sheet = this.host.phone ? demoCardRect() : null;
      this.labels.measure(stage.renderer.domElement, sheet ? sheet.top : this.host.phone && cards.height ? Math.min(tools, cards.top) : tools, this.host.phone || !cards.height ? null : cards);
    }
    this.labels.place(model, stage.camera, model.showsForces);
  }

  // ---- What the page says ----

  private get input(): ChainInput {
    return { spec: this.spec, chain: this.chain, setup: this.setup, state: this.state, footN: this.foot, radii: this.car.radii };
  }

  private writePanel(): void {
    const { host, setup, spec } = this;
    const { put } = host;
    const wire = spec.booster.kind === 'by-wire';
    const { kind } = spec.booster;
    host.el('brk-p-legend-air').hidden = kind !== 'vacuum' && kind !== 'line-vacuum';
    host.el<HTMLInputElement>('brk-p-airCm3').value = String(setup.airCm3);
    const failed = host.el<HTMLInputElement>('brk-p-booster');
    failed.checked = setup.boosterFailed;
    failed.disabled = kind === 'none';
    put('brk-p-booster-name', wire ? t('Насос відмовив') : t('Без підсилювача'));
    put('brk-p-booster-note', this.boosterNote());

    const broken = host.el('brk-p-broken');
    const diagonal = spec.circuits === 'diagonal';
    const names: Readonly<Record<CircuitBreak, string>> = { none: t('Немає'), first: diagonal ? t('Перший') : t('Передній'), second: diagonal ? t('Другий') : t('Задній') };
    for (const button of broken.querySelectorAll<HTMLElement>('button')) {
      const text = names[button.dataset.v as CircuitBreak];
      if (button.textContent !== text) button.textContent = text;
    }
    setSegment(broken, setup.broken);
    put(
      'brk-p-broken-note',
      diagonal
        ? t('Перший контур: {a}. Другий: {b}.', { a: circuitWheels(spec, 0), b: circuitWheels(spec, 1) })
        : t('Рідина витікає, і без тиску лишаються обидва колеса контуру.'),
    );

    put('brk-p-airCm3-name', diagonal ? t('Повітря в першому контурі') : t('Повітря в передньому контурі'));
    put('brk-p-airCm3-value', t('{n} см³', { n: brief(setup.airCm3) }));
    put('brk-p-airCm3-note', this.airNote());
  }

  private boosterNote(): string {
    const { booster } = this.spec;
    switch (booster.kind) {
      case 'by-wire':
        return t('Клапани відкривають прямий шлях: нога тисне на колеса сама.');
      case 'electromechanical':
        return t('Мотор із редуктором множить силу ноги на {n}, доки не дасть усе, що може.', { n: brief(booster.gain) });
      case 'line-vacuum':
        return t('У цього авто він лише в передньому контурі й множить тиск на {n}.', { n: brief(booster.gain) });
      case 'vacuum':
        return t('Вакуум двигуна тягне мембрану й множить силу ноги на {n}, доки не дасть усе, що може.', { n: brief(booster.gain) });
      case 'none':
        return t('Підсилювача в цього авто немає.');
    }
  }

  private airNote(): string {
    const { setup, spec } = this;
    if (setup.broken === 'first') return t('Цей контур порожній, тож повітря в ньому нічого не міняє.');
    if (spec.booster.kind === 'by-wire' && !setup.boosterFailed) return t('Насос дотисне й повітря, тож нога його не відчує. Вимкніть насос.');
    return t('Газ стискається: педаль іде далі, а поршень може дійти до упору. Так само діє пара від перегрітої рідини.');
  }

  /** What the car's brakes are judged by now: with a part of them lost the standard asks for less. */
  private get required(): number {
    return this.setup.boosterFailed || this.setup.broken !== 'none' ? FMVSS_135.failedG : FMVSS_135.soundG;
  }

  private writeFigures(): void {
    const { host, chain, faults, judged, fullStop } = this;
    const { put } = host;
    const left = chain.solve(fullStop, faults, judged).askedG;
    const travel = judged.line.pedalTravelM * 1000;
    const same = Math.abs(left - 1) < 0.005;
    put('brk-p-left', inG(left));
    put(
      'brk-p-left-note',
      same
        ? t('Нога {n} просить у гальм 1 g: силу, що дорівнює вазі авто.', { n: force(fullStop) })
        : t('Та сама нога {n}, що на справних заводських гальмах просить 1 g.', { n: force(fullStop) }),
    );

    const best = chain.hardest(TEST_PEDAL, faults);
    const slows = best.g;
    chain.solve(TEST_PEDAL, faults, judged);
    const { required } = this;
    const enough = slows >= required;
    const lost = required === FMVSS_135.failedG;
    put('brk-p-test', enough ? t('Так, {g}', { g: inG(slows) }) : t('Ні, {g}', { g: inG(slows) }));
    put(
      'brk-p-test-note',
      `${
        lost
          ? t('Американський стандарт FMVSS 135 дає водієві 500 Н і після відмови вимагає зупинки зі 100 км/год за 168 м: це {g}.', { g: inG(required) })
          : t('Американський стандарт FMVSS 135 дає водієві 500 Н і вимагає зупинки зі 100 км/год за 70 м: це {g}.', { g: inG(required) })
      } ${this.limitNote(best, judged.askedG)} ${this.onRoad}`,
    );

    const need = chain.footAsking(1, faults);
    put('brk-p-need', Number.isFinite(need) ? force(need) : t('жодна'));
    put(
      'brk-p-need-note',
      !Number.isFinite(need)
        ? t('Скільки не тисни, гальма цього не дадуть.')
        : need > TEST_PEDAL
          ? t('Це більше за 500 Н, які дозволяє стандарт.')
          : same
            ? t('Із запасом до 500 Н, які дозволяє стандарт.')
            : t('На заводських гальмах було {n}.', { n: force(fullStop) }),
    );

    const was = this.measure.solve(fullStop, noFaults(), judged).line.pedalTravelM * 1000;
    put('brk-p-travel', t('{n} мм', { n: num(travel) }));
    put(
      'brk-p-travel-note',
      Math.abs(travel - was) < 0.5
        ? t('Стільки проходить нога, доки гальма просять 1 g.')
        : t('Для тієї самої ноги було {n} мм: {why}', { n: num(was), why: travel > was ? t('педаль м’якша й провалюється глибше.') : t('педаль твердіша й коротша.') }),
    );
    put('brk-p-line', `${same ? t('Нога {n} просить 1 g.', { n: force(fullStop) }) : t('Нога {n} просила 1 g, тепер {g}.', { n: force(fullStop), g: inG(left) })} ${enough ? t('500 Н досить: {a} за потрібних {b}.', { a: inG(slows), b: inG(required) }) : t('500 Н замало: {a} за потрібних {b}.', { a: inG(slows), b: inG(required) })}`);
    host.el('brk-p-line').classList.toggle('bad', !enough);
    host.el('brk-p-test').classList.toggle('bad', !enough);
    this.writeCompared();
  }

  /** A under the same foot, with the same broken. */
  private writeCompared(): void {
    const { host, factory, faults, judged, fullStop } = this;
    const place = host.el('brk-ab-press');
    if (!host.a) {
      showCompared(place, null);
      return;
    }
    const { balance } = host.page;
    const mu = balance ? tyreGrip(host.car, setupFromQuery(host.a, factorySetup(host.car.id, balance)).tyre, 'dry').mu : this.car.mu;
    const figures = (chain: PedalChain): readonly string[] => {
      const { askedG, line } = chain.solve(fullStop, faults, judged);
      const need = chain.footAsking(1, faults);
      return [inG(askedG), t('{n} мм', { n: num(1000 * line.pedalTravelM) }), Number.isFinite(need) ? force(need) : t('жодна'), inG(chain.hardest(TEST_PEDAL, faults).g)];
    };
    const a = figures(new PedalChain(brakesToSpec(pressFromQuery(host.a, factory).brakes), { ...this.car, mu }));
    const now = figures(this.chain);
    const labels = [t('Нога {n} просить', { n: force(fullStop) }), t('Хід педалі від неї'), t('Нога, щоб просити 1 g'), t('За 500 Н авто гальмує')];
    showCompared(place, labels.map((label, i) => ({ label, a: a[i]!, now: now[i]! })));
  }

  /** What ends the hardest stop: the tyres under ABS, the first axle to lock without it, or the brakes. */
  private limitNote({ g, footN, locks }: HardestStop, asked: number): string {
    if (locks)
      return t('ABS у цього авто немає, тож тиснути можна лише {n}: далі заблокуються {wheels}.', { n: force(footN), wheels: locks === 'front' ? t('передні колеса') : t('задні колеса') });
    return asked > g + 0.005 ? t('Гальма просять {g}, та більше не тримають шини.', { g: inG(asked) }) : t('Стільки дають гальма, шини ще мають запас.');
  }

  /** What of the chain has no source, for a figure made of it is no better than it; and where the pistons split the force otherwise than the page's other scene. */
  private writeEstimates(): void {
    const { host, fullStop } = this;
    const { roadN } = this.measure.solve(fullStop, noFaults(), this.judged);
    const share = (roadN[0]! + roadN[1]!) / roadN.reduce((sum, f) => sum + f, 0);
    const other = host.page.balance?.frontForceShare;
    const words = [t('Без джерела, за оцінкою: {list}. Тому сила ноги, тиск, момент і хід педалі тут приблизні.', { list: pressEstimates(this.record).join(', ') })];
    if (other !== undefined && Math.abs(share - other) > SHARE_DIFFERS) words.push(t('З поршнями моделі передня вісь отримує {a} % сили, а на сцені «Між осями» {b} %, бо там розподіл виведено інакше. Обидва числа — оцінки.', { a: num(100 * share), b: num(100 * other) }));
    host.put('brk-p-estimates', words.join(' '));
  }

  /** The live figures of this foot. */
  private writeNow(): void {
    const { host, state, foot } = this;
    const { put } = host;
    this.labels.write(chainLabels(this.input));
    put('brk-p-z', inG(state.askedG));
    // The slider is the foot the button and Space press; under a finger on the pedal it follows that.
    const shown = this.under > 0 && !this.latched && !this.key ? foot : this.held;
    put('brk-p-foot-value', force(shown));
    const slider = host.el<HTMLInputElement>('brk-p-foot');
    const text = String(Math.round(shown / FOOT_STEP) * FOOT_STEP);
    if (slider.value !== text) slider.value = text;
    for (const end of ['front', 'rear'] as const) {
      const w = end === 'front' ? 1 : 3;
      put(`brk-p-h-${end}`, wheelName(end, this.spec));
      put(`brk-p-bar-${end}`, num(state.line.pressure[w]! / 1e5));
      put(`brk-p-pad-${end}`, num(state.padN[w]! / 1000, 1));
      put(`brk-p-torque-${end}`, num(state.torqueNm[w]!));
      put(`brk-p-road-${end}`, num(state.roadN[w]! / 1000, 1));
    }
    this.action.setStatus(foot > 0 ? t('Нога тисне') : host.phone ? t('Натисніть кнопку або тримайте педаль') : t('Тримайте пробіл або педаль'));
  }

  /** What is broken, in words: what still works and what the driver feels. */
  private writeCard(): void {
    const { setup, spec } = this;
    const wire = spec.booster.kind === 'by-wire';
    const lost = setup.broken === 'none' ? null : setup.broken === 'first' ? 0 : 1;
    const { line } = this.chain.solve(this.fullStop, this.faults, this.judged);
    // Air alone takes the stroke of its piston, unless a pump moves the fluid.
    const aired = setup.airCm3 > 0 && lost !== 0 && (!wire || setup.boosterFailed) && line.stroke[0]! >= spec.master.strokeM;
    this.card.show(setup.boosterFailed || lost !== null || aired);
    // The card comes and goes, over the model or under the labels of a phone.
    this.measured = false;
    if (line.floored) {
      this.card.set({ tone: 'bad', title: t('Педаль на підлозі'), text: t('Обидва поршні головного циліндра дійшли до упору: скільки не тисни, тиску майже немає.') });
      return;
    }
    if (lost !== null) {
      const words = [t('Гальмують лише {wheels}.', { wheels: circuitWheels(spec, lost === 0 ? 1 : 0) })];
      // With a pump the foot stands on its spring, and the pedal does not sink.
      if (!wire || setup.boosterFailed) words.push(t('Поршень пройшов порожній контур до упору, тож педаль провалилася.'));
      this.card.set({ tone: 'bad', title: t('Обрив: без тиску {wheels}', { wheels: circuitWheels(spec, lost) }), text: words.join(' ') });
      return;
    }
    if (aired) {
      this.card.set({ tone: 'bad', title: t('Повітря забрало хід поршня'), text: t('Поршень цього контуру дійшов до упору: тиск там більше не росте, а педаль провалилася.') });
      return;
    }
    // What a by-wire pedal does without its pump the labels say themselves.
    if (setup.boosterFailed)
      this.card.set(
        wire ? { tone: 'warn', title: t('Насос відмовив') } : { tone: 'warn', title: t('Підсилювач мовчить'), text: t('Гальма працюють самою ногою: педаль тверда, і тиснути треба значно сильніше.') },
      );
  }
}
