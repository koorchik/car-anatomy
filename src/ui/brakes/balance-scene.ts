// The scene 'Between the axles' (stage B1a, docs/research/brakes.md §5): the page's car brakes at a pedal, live in the
// frame, for it is algebra alone (src/brakes/balance.ts). The weight goes over to the front, the friction circles follow
// it, and the axle that is asked for more than its circle locks and marks the road. The chart in the dash shows the same
// force against the ideal one.
//
// The road runs under the car at a steady speed: the scene holds one moment of the braking for as long as the pedal is
// held. What is drawn and not worked out is marked [illustration].

import { axleLoads, brakeForces, brakingState, criticalDecelG, idealDecelG, idealFrontShare, lockPoints, newBalanceState, type AxleForces, type BalanceState, type BrakeCar, type BrakeSplit, type LockPoints, type TyreGrip } from '../../brakes/balance.ts';
import { tyreGrip } from '../../brakes/grip.ts';
import { brakeCarOf } from '../../data/brake-cars.ts';
import { brakesOf } from '../../data/brake-records.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import type { PageBalance } from '../../data/brakes.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { PeakSlip } from '../../drive-layout/overlay-frame.ts';
import { t } from '../../i18n/t.ts';
import { BalanceModel } from '../../scene/brakes/balance-model.ts';
import type { StatusCard, TimeCapabilities } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import { G } from '../../vehicle/constants.ts';
import { SURFACE_IDS, SURFACE_MU, type SurfaceId } from '../../vehicle/surface.ts';
import { tyreFor } from '../../vehicle/tyre.ts';
import { TYRE_MU } from '../../vehicle/tyre-data.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { BalanceChart, balanceChartHtml, chartLines } from './balance-chart.ts';
import { balanceLegendHtml } from './balance-legend.ts';
import { balanceNotesHtml } from './balance-notes.ts';
import type { BrakeScene, SceneHost } from './scene.ts';
import { factorySetup, loadedCar, SETUP_RANGES, setupFromQuery, setupQuery, splitOf, tyresOf, VALVES, type BrakeSetup, type SetupNumber, type ValveKind } from './setup.ts';
import { axleName, inG, num, pct, surfaceName, valveName } from './words.ts';

/** The pedal at the floor asks for this, g: past what any road tyre holds, as a car without ABS would lock its wheels [illustration]. */
export const FULL_PEDAL_G = 1.8;
/** The road's speed under the car, m/s: 100 km/h [illustration]. */
const ROAD_MS = 100 / 3.6;
/** Between these a wheel's turning is read by the readable mode's rule, rpm. */
const WHEEL_RPM = { slow: 60, fast: 1800 } as const;
/** How fast the foot comes down and off, g/s [illustration]. */
const PRESS_G_S = 1.3;
const RELEASE_G_S = 3.2;
/** The button and Space go this much past the first lock, so that one axle is locked and the other not yet. */
const PAST_LOCK = 1.015;
/** The nose goes down this much at 1 g, rad, and follows with this lag, s [illustration: twice what a stiff car does]. */
const PITCH_PER_G = 3 * (Math.PI / 180);
const PITCH_LAG_S = 0.16;

/** What the button and Space hold: just past the first lock, but short of the second when there is one to be seen. */
export function holdDemandG({ first, front, rear }: LockPoints): number {
  if (first === null) return FULL_PEDAL_G;
  const [at, next] = first === 'front' ? [front!, rear] : [rear!, front];
  return Math.min(FULL_PEDAL_G, at * PAST_LOCK, next === null ? Infinity : (at + next) / 2);
}

const slider = (key: SetupNumber, label: string): string => {
  const { min, max, step } = SETUP_RANGES[key];
  return `<div class="brk-ctl" id="brk-${key}-ctl">
      <label class="brk-ctl-head" for="brk-${key}"><span>${label}</span><output id="brk-${key}-value" for="brk-${key}"></output></label>
      <input type="range" id="brk-${key}" min="${min}" max="${max}" step="${step}" />
      <p class="brk-note" id="brk-${key}-note"></p>
    </div>`;
};

const buttons = <T extends string>(ids: readonly T[], name: (v: T) => string): string => ids.map((v) => `<button type="button" data-v="${v}" aria-pressed="false">${name(v)}</button>`).join('');

const segments = <T extends string>(id: string, label: string, ids: readonly T[], name: (v: T) => string): string => `<div class="brk-ctl">
      <span class="brk-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="${id}" role="group" aria-label="${label}">${buttons(ids, name)}</div>
      <p class="brk-note" id="${id}-note"></p>
    </div>`;

export class BalanceScene implements BrakeScene {
  readonly id = 'balance' as const;
  readonly opens = 'readable' as const;
  private host!: SceneHost;
  private chart!: BalanceChart;
  private pedal!: Pedal;
  private action!: ActionColumn;
  private card!: StatusCard;
  private model: BalanceModel | null = null;
  private page!: PageBalance;
  private brakes!: BrakeSpec;
  private factory!: BrakeSetup;
  private setup!: BrakeSetup;
  private made!: BrakeCar;
  /** With the boot loaded. */
  private car!: BrakeCar;
  private twin: BrakeCar | null = null;
  private split!: BrakeSplit;
  private grip!: TyreGrip;
  /** What the rubber alone holds on the road chosen, over the load: less than grip.mu on gravel, where a wedge of stones adds to it. */
  private rollingMu = 1;
  private points!: LockPoints;
  private peak!: PeakSlip;
  private readonly state: BalanceState = newBalanceState();
  private readonly wanted: AxleForces = { front: 0, rear: 0 };
  private wheelRadiusM = 0.34;
  /** The pedal under the finger, 0 to 1; the button latched and Space held. */
  private foot = 0;
  private latched = false;
  private key = false;
  /** What the brakes are asked for now, g. */
  private demandG = 0;
  private pitch = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  panel(): string {
    return `${slider('frontShare', t('Частка сили на передній осі'))}
    ${segments('brk-valve', t('На задніх гальмах'), VALVES, valveName)}
    ${slider('kneeG', t('Регулятор стримує від'))}
    ${segments('brk-surface', t('Дорога'), SURFACE_IDS, surfaceName)}
    ${segments<TyreId>('brk-tyre', t('Шини'), [], (id) => TYRE_NAMES[id])}
    ${slider('bootKg', t('Вантаж над задньою віссю'))}
    <button type="button" class="btn" id="brk-factory">${t('Як із заводу')}</button>`;
  }

  figures(): string {
    return `<h3>${t('Де розподіл ідеальний')}</h3>
    <p class="brk-big"><b id="brk-cross"></b></p>
    <p id="brk-cross-note"></p>
    <h3>${t('Що зірветься першим без ABS')}</h3>
    <p class="brk-big"><b id="brk-first"></b></p>
    <p id="brk-first-note"></p>
    <div id="brk-notes"></div>
    ${balanceLegendHtml()}`;
  }

  dash(): string {
    return `${actionColumnHtml({ id: 'brk-action', label: t('Гальмувати'), primaryId: 'brk-brake' })}
    <section class="dash-col pedal-col brk-pedal-col" id="brk-pedal-col">${pedalHtml({ aria: t('Педаль гальма'), name: t('Гальма') })}</section>
    ${balanceChartHtml()}
    <section class="dash-col brk-now">
      <p class="brk-z"><b id="brk-z"></b><span>${t('сповільнення')}</span></p>
      <table class="brk-now-table">
        <thead><tr><td></td><th scope="col">${t('Спереду')}</th><th scope="col">${t('Ззаду')}</th></tr></thead>
        <tbody>
          <tr><th scope="row">${t('Вага, %')}</th><td id="brk-w-front"></td><td id="brk-w-rear"></td></tr>
          <tr><th scope="row">${t('Сила гальм, %')}</th><td id="brk-f-front"></td><td id="brk-f-rear"></td></tr>
          <tr><th scope="row">${t('Ідеально, %')}</th><td id="brk-i-front"></td><td id="brk-i-rear"></td></tr>
          <tr class="brk-use"><th scope="row">${t('Зчеплення зайнято')}</th><td><meter id="brk-u-front" min="0" max="1"></meter><span id="brk-ut-front"></span></td><td><meter id="brk-u-rear" min="0" max="1"></meter><span id="brk-ut-rear"></span></td></tr>
        </tbody>
      </table>
    </section>`;
  }

  mount(host: SceneHost): void {
    this.host = host;
    const { root } = host.ctx.slots;
    this.chart = new BalanceChart(root);
    // Inside its own column: the dash also holds the pedals of the sections visited before, with the same ids.
    this.pedal = new Pedal(host.el('brk-pedal-col'), {
      setThrottle: (value) => {
        this.foot = value;
      },
      press: () => this.latch(false),
    });
    this.action = new ActionColumn(host.el('brk-action'), { primary: () => this.latch(!this.latched) });
    this.card = host.ctx.status.card('brk-lock');
    this.card.show(false);
    for (const key of Object.keys(SETUP_RANGES) as SetupNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-${key}`);
      input.addEventListener('input', () => {
        // The car's own figure need not stand on a step of the slider: the step nearest to it is the figure itself.
        const value = Number(input.value);
        const own = this.factory[key];
        this.edit({ [key]: Math.abs(value - own) < SETUP_RANGES[key].step / 2 ? own : value });
      });
    }
    // A window that loses the focus never hears the key go up.
    window.addEventListener('blur', () => (this.key = false));
    onSegment(host.el('brk-valve'), (v) => this.edit({ valve: v as ValveKind }));
    onSegment(host.el('brk-surface'), (v) => this.edit({ surface: v as SurfaceId }));
    onSegment(host.el('brk-tyre'), (v) => this.edit({ tyre: v as TyreId }));
    host.el('brk-factory').addEventListener('click', () => this.edit(this.factory));
  }

  enter(query: Readonly<Record<string, string>>): void {
    const { host } = this;
    const { balance } = host.page;
    if (!balance) throw new Error(`${host.page.id}: the page has no split between its axles`);
    this.page = balance;
    this.brakes = brakesOf(host.car.id)!.spec;
    this.made = brakeCarOf(host.car);
    this.factory = factorySetup(this.made, balance);
    this.twin = balance.twin ? brakeCarOf(carBodyById(balance.twin.car)!) : null;
    const radii = tyreRadiiM(host.car);
    this.wheelRadiusM = (radii.front + radii.rear) / 2;
    this.model = new BalanceModel(host.car, this.brakes, { phone: host.phone });
    // From the right side, a little above: both axles with their arrows, the nose to the right.
    host.show(this.model, { home: [0.94, 0.36, -0.2], fitScale: host.phone ? 0.98 : 0.8 });
    this.demandG = 0;
    this.pitch = 0;
    // Of its own car, and the shared ones.
    host.el('brk-tyre').innerHTML = buttons(tyresOf(balance.tyre), (id) => TYRE_NAMES[id]);
    host.el('brk-notes').innerHTML = balanceNotesHtml(host.page.id, balance, this.made, host.car);
    host.el('brk-legend-twin').hidden = this.twin === null;
    this.open(query);
  }

  open(query: Readonly<Record<string, string>>): void {
    this.setup = setupFromQuery(query, this.factory);
    this.apply();
  }

  leave(): void {
    this.latch(false);
    this.key = false;
    this.pedal.reset();
    this.card.show(false);
    this.model = null;
  }

  press(on: boolean): void {
    this.key = on;
    if (on) this.latch(false);
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'], unavailable: { slow: t('Тут їде все авто, а не один двигун') } };
  }

  /** The button: brakes until it is pressed again. */
  private latch(on: boolean): void {
    this.latched = on;
    if (on) this.pedal.letGo();
    this.action.setLabel(on ? t('Відпустити') : t('Гальмувати'), on);
  }

  private edit(change: Partial<BrakeSetup>): void {
    this.setup = { ...this.setup, ...change };
    this.apply();
    this.host.record(setupQuery(this.setup, this.factory, this.host.ctx.router.current.query.b));
  }

  /** Works out what follows from the setup alone, and writes it. */
  private apply(): void {
    const { setup, host } = this;
    const { car: record } = host;
    this.car = loadedCar(this.made, setup);
    this.split = splitOf(setup);
    this.grip = tyreGrip(record, setup.tyre, setup.surface);
    this.rollingMu = TYRE_MU[setup.tyre] * SURFACE_MU[setup.surface];
    this.points = lockPoints(this.car, this.split, this.grip, FULL_PEDAL_G);
    this.peak = new PeakSlip(tyreFor(record, setup.tyre).set);
    this.model!.setSurface(setup.surface);
    const rest = axleLoads(this.car, 0);
    this.model!.setLoad(setup.bootKg, rest.front, rest.rear);
    this.chart.draw(chartLines(this.car, this.split, this.grip.mu, this.twin, FULL_PEDAL_G), this.page.twin?.name ?? null);
    this.writePanel();
    this.writeFigures();
  }

  frame(dt: number): void {
    const { model, host } = this;
    if (!model) return;
    this.pedal.frame(dt);
    const holding = this.latched || this.key;
    const target = holding ? holdDemandG(this.points) : this.foot * FULL_PEDAL_G;
    const step = (target > this.demandG ? PRESS_G_S : RELEASE_G_S) * dt;
    this.demandG += Math.max(-step, Math.min(step, target - this.demandG));
    // With no foot on it the pedal follows the brakes, up with them once they are let go.
    if (holding || this.foot === 0) this.pedal.show(this.demandG / FULL_PEDAL_G);

    const state = brakingState(this.car, this.split, this.grip, this.points, this.demandG, this.state);
    brakeForces(this.car, this.split, this.demandG, this.wanted);
    this.pitch += (state.z * PITCH_PER_G - this.pitch) * (1 - Math.exp(-dt / PITCH_LAG_S));

    // One pace of the site for what turns in 'Readable'; still for a visitor who asked the system for less motion.
    let speed = this.calm.matches ? 0 : ROAD_MS;
    if (host.ctx.time.mode === 'readable') {
      const rpm = (ROAD_MS / this.wheelRadiusM) * (30 / Math.PI);
      speed *= readableDegreesPerSecond(rpm, WHEEL_RPM.slow, WHEEL_RPM.fast) / (6 * rpm);
    }
    this.fillOverlay();
    model.update({ advanceM: speed * dt, pitch: this.pitch });
    const weight = this.car.massKg * G;
    const locked = state.frontLocked || state.rearLocked;
    this.chart.move([this.wanted.front, this.wanted.rear], [state.frontForceN / weight, state.rearForceN / weight], locked);
    this.writeNow();
  }

  /** The state of the axles on the four wheels, as the overlays draw it. */
  private fillOverlay(): void {
    const { state } = this;
    const f = this.model!.overlay;
    const share = SURFACE_MU[this.setup.surface];
    for (let i = 0; i < 4; i++) {
      const front = i < 2;
      const load = (front ? state.frontLoadN : state.rearLoadN) / 2;
      const force = (front ? state.frontForceN : state.rearForceN) / 2;
      const peak = (front ? state.frontPeakN : state.rearPeakN) / 2;
      const locked = front ? state.frontLocked : state.rearLocked;
      const rolling = this.rollingMu * load;
      f.fz[i] = load;
      f.fx[i] = -force;
      f.dx[i] = peak;
      // The wedge holds along the road alone.
      f.dy[i] = rolling;
      f.locked[i] = locked ? 1 : 0;
      f.kappaPeak[i] = this.peak.at(load, share);
      // Before the peak of the rubber's friction the slip grows with the force and faster and faster [illustration: a
      // brush tyre's shape]; past it, on gravel, the wedge of stones takes the rest, in step with the slip.
      const use = rolling > 0 ? Math.min(1, force / rolling) : 0;
      const wedge = this.grip.mu > this.rollingMu ? Math.max(0, (force - rolling) / (peak - rolling)) : 0;
      const kappa = f.kappaPeak[i]! * (1 - Math.sqrt(1 - use * use) * (1 - use / 2)) * use;
      f.kappa[i] = locked ? -1 : -(kappa + (1 - kappa) * wedge);
      f.brakeW[i] = locked ? 0 : force * ROAD_MS;
    }
  }

  // ---- What the page says ----

  private writePanel(): void {
    const { host, setup, factory } = this;
    const { put } = host;
    for (const key of Object.keys(SETUP_RANGES) as SetupNumber[]) {
      const input = host.el<HTMLInputElement>(`brk-${key}`);
      const text = String(setup[key]);
      if (input.value !== text) input.value = text;
    }
    put('brk-frontShare-value', t('{n} %', { n: pct(setup.frontShare) }));
    put('brk-frontShare-note', setup.frontShare === factory.frontShare ? this.page.how() : t('у цього авто {n} %', { n: pct(factory.frontShare) }));
    host.el('brk-kneeG-ctl').hidden = setup.valve !== 'limiter';
    put('brk-kneeG-value', inG(setup.kneeG));
    put('brk-kneeG-note', t('за цією точкою ззаду росте лише третина тиску. Точку й третину вибрано для прикладу'));
    put(
      'brk-valve-note',
      {
        none: this.brakes.booster.kind === 'line-vacuum' ? t('клапана немає, а підсилювач допомагає лише переднім гальмам') : t('тиск спереду й ззаду однаковий завжди'),
        limiter: t('пружинний клапан, як у старих авто'), ebd: t('електроніка стежить за ковзанням і дає задній осі майже стільки, скільки тримають її шини') }[setup.valve],
    );
    put('brk-bootKg-value', t('{n} кг', { n: num(setup.bootKg) }));
    put('brk-bootKg-note', t('з ним ідеальна крива піднімається: задні колеса тримають більше'));
    const mu = this.rollingMu;
    const { slideMu } = this.grip;
    put(
      'brk-surface-note',
      slideMu > mu
        ? t('шина тримає {n} від ваги, що на неї тисне, а заблокована нагортає перед собою клин каміння й тримає {locked}', { n: num(mu, 2), locked: num(slideMu, 2) })
        : t('шина тримає {n} від ваги, що на неї тисне', { n: num(mu, 2) }),
    );
    const dryMu = num(mu / SURFACE_MU[setup.surface], 2);
    put(
      'brk-tyre-note',
      setup.surface === 'dry'
        ? t('на сухому μ {n}: спільне число сайту для таких шин', { n: dryMu })
        : t('на сухому μ {n}. Мокре, сніг, лід і гравій поки забирають у всіх шин однакову частку, тож переваги зимових і шипованих тут ще не видно', { n: dryMu }),
    );
    setSegment(host.el('brk-valve'), setup.valve);
    setSegment(host.el('brk-surface'), setup.surface);
    setSegment(host.el('brk-tyre'), setup.tyre);
    const button = host.el<HTMLButtonElement>('brk-factory');
    button.disabled = (Object.keys(factory) as Array<keyof BrakeSetup>).every((key) => setup[key] === factory[key]);
  }

  private writeFigures(): void {
    const { put } = this.host;
    const { points } = this;
    const g = idealDecelG(this.car, this.split);
    put('brk-cross', g !== null ? inG(g) : t('ніде'));
    put('brk-cross-note', this.crossingNote(g));
    const { first } = points;
    // The deceleration of that moment, not the pedal: behind a valve the car slows less than the foot asks.
    put('brk-first', first === null ? t('нічого') : t('{axle}, на {g}', { axle: axleName(first), g: inG(points.bestG) }));
    put(
      'brk-first-note',
      first === null
        ? t('Навіть педаль до підлоги не блокує коліс.')
        : first === 'front'
          ? t('Авто їде прямо, але не слухається керма. Задні шини ще мали запас, який лишився невикористаним.')
          : t('Заблоковане заднє колесо не тримає вбік, і найменший поштовх розвертає авто. Тому американський стандарт FMVSS 135 вимагає, щоб передні блокувалися раніше.'),
    );
  }

  /** What the ideal point `g` means for the brakes as they are set, or why there is none. */
  private crossingNote(g: number | null): string {
    const { valve, kneeG, frontShare } = this.setup;
    if (valve === 'ebd') return t('EBD тримає задню вісь трохи нижче від ідеальної кривої, тож задні шини завжди зайнято менше за передні.');
    // Under the front's share of the weight at rest the rear is busier from the lightest touch.
    const rearFirst = criticalDecelG(this.car, frontShare) <= 0;
    if (g === null)
      return rearFirst
        ? t('Спереду сили менше, ніж ваги навіть у спокої: задні шини зайнято більше за будь-якого гальмування.')
        : t('Ззаду завжди менше сили, ніж могли б узяти задні шини: передні зайнято більше за будь-якого гальмування.');
    if (rearFirst) return t('Тут обидві осі віддають однакову частку зчеплення. Гальмуєте слабше — більше зайнято задні шини, сильніше — передні.');
    if (valve === 'limiter' && g <= kneeG) return t('Регулятор спрацьовує запізно: одразу за цією точкою задні шини вже зайнято більше за передні.');
    return t('Лише тут обидві осі віддають однакову частку зчеплення. Гальмуєте слабше — більше зайнято передні шини, сильніше — задні.');
  }

  private writeNow(): void {
    const { host, state, demandG } = this;
    const { put } = host;
    const pair = (id: string, front: number): void => {
      put(`${id}-front`, num(100 * front));
      put(`${id}-rear`, num(100 - Math.round(100 * front)));
    };
    const braking = demandG > 0.005;
    put('brk-z', inG(state.z));
    pair('brk-w', state.frontLoadN / (state.frontLoadN + state.rearLoadN));
    if (braking) {
      const { front, rear } = this.wanted;
      pair('brk-f', front / (front + rear));
      // For the braking asked for, as the chart's point: once an axle is locked the car itself slows less.
      pair('brk-i', Math.min(1, idealFrontShare(this.car, front + rear)));
    } else for (const id of ['brk-f-front', 'brk-f-rear', 'brk-i-front', 'brk-i-rear']) put(id, '—');
    for (const end of ['front', 'rear'] as const) {
      const locked = end === 'front' ? state.frontLocked : state.rearLocked;
      const [force, peak] = end === 'front' ? [state.frontForceN, state.frontPeakN] : [state.rearForceN, state.rearPeakN];
      const use = peak > 0 ? Math.min(1, force / peak) : 0;
      host.el<HTMLMeterElement>(`brk-u-${end}`).value = locked ? 1 : use;
      host.el(`brk-u-${end}`).classList.toggle('locked', locked);
      put(`brk-ut-${end}`, locked ? t('блок') : t('{n} %', { n: num(100 * use) }));
    }
    this.action.setStatus(!braking ? host.phone ? t('Натисніть кнопку або тримайте педаль') : t('Тримайте пробіл або педаль') : state.rearLocked || state.frontLocked ? t('Колеса заблоковано') : t('Усі колеса котяться'));
    this.writeCard();
  }

  private writeCard(): void {
    const { frontLocked, rearLocked } = this.state;
    this.card.show(frontLocked || rearLocked);
    if (!frontLocked && !rearLocked) return;
    // What would come next in the real car.
    const next = this.brakes.abs
      ? t('Справжнє авто цього не допустить: ABS відпустить гальма. Тут її вимкнено.')
      : t('ABS у цьому авто немає, тож колеса стоятимуть, доки водій не послабить педаль.');
    const [title, text] =
      frontLocked && rearLocked
        ? [t('Заблоковано всі чотири'), t('Авто ковзає й не слухається керма.')]
        : rearLocked
          ? [t('Першими заблокувалися задні'), t('Вони вже не тримають авто вбік, тож воно готове розвернутися.')]
          : [t('Першими заблокувалися передні'), t('Авто їде прямо, але не повертає.')];
    this.card.set({ tone: rearLocked ? 'bad' : 'warn', title, text: `${text} ${next}` });
  }
}
