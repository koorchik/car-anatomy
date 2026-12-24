// The scene 'Between the axles' (stage B1a, docs/research/brakes.md §5): the page's car brakes at a pedal, live in the
// frame, for it is algebra alone (src/brakes/balance.ts). The weight goes over to the front, the friction circles follow
// it, and the axle that is asked for more than its circle locks and marks the road. The chart in the dash shows the same
// force against the ideal one.
//
// The road runs under the car at a steady speed: the scene holds one moment of the braking for as long as the pedal is
// held. What is drawn and not worked out is marked [illustration].

import { Box3, Vector3 } from 'three';
import { axleLoads, brakeForces, brakingState, criticalDecelG, idealDecelG, idealFrontShare, lockPoints, newBalanceState, type AxleForces, type BalanceState, type BrakeCar, type BrakeSplit, type LockPoints, type TyreGrip } from '../../brakes/balance.ts';
import { tyreGrip } from '../../brakes/grip.ts';
import { brakeCarOf, brakeTyresOf } from '../../data/brake-cars.ts';
import { modelKey } from '../../brake-designer/model-key.ts';
import { brakesToSpec } from '../../brake-designer/to-spec.ts';
import type { BrakeSpec } from '../../brakes/spec.ts';
import type { PageBalance } from '../../data/brakes.ts';
import { carBodyById } from '../../data/car-bodies.ts';
import { TYRE_NAMES } from '../../data/vehicle-names.ts';
import { PeakSlip } from '../../vehicle/peak-slip.ts';
import { t } from '../../i18n/t.ts';
import { BalanceModel } from '../../scene/brakes/balance-model.ts';
import { touchScreen } from '../../shell/key-words.ts';
import type { PanelSizes, StatusCard, TimeCapabilities } from '../../shell/section.ts';
import { onSegment, setSegment } from '../../shell/segmented.ts';
import { readableDegreesPerSecond } from '../../shell/time.ts';
import { tyreRadiiM } from '../../vehicle/car.ts';
import type { AxleTyres } from '../../vehicle/car-tyre.ts';
import { G } from '../../vehicle/constants.ts';
import { SURFACE_IDS, SURFACE_MU, type SurfaceId } from '../../vehicle/surface.ts';
import { BRAKING_OVER_CORNERING, TYRE_MU } from '../../vehicle/tyre-data.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import { ActionColumn, actionColumnHtml } from '../widgets/action-column.ts';
import { Pedal, pedalHtml } from '../widgets/pedal.ts';
import { aboveCurve, flatCard, FlatOut, type AxlePeaks } from './flat-out.ts';
import { FEET, FLAT_FACTORY, flatB, flatFromQuery, flatKmh, flatMax, flatRequest, type FlatSetup, type Foot } from './flat-setup.ts';
import { KMH_MIN, KMH_STEP } from './abs-setup.ts';
import { BalanceChart, balanceChartHtml, chartLines } from './balance-chart.ts';
import { balanceLegendHtml } from './balance-legend.ts';
import { balanceNotesHtml } from './balance-notes.ts';
import { comparePlace, showCompared } from './compare.ts';
import { cardReachPx, type BrakeScene, type SceneDemo, type SceneHost } from './scene.ts';
import { narrowStage } from '../../shell/phone.ts';
import { Rebuild } from './rebuild.ts';
import { BOOT_KG, factorySetup, loadedCar, pageShare, setupFromQuery, setupQuery, splitOf, type BrakeSetup } from './setup.ts';
import { tyresOf } from './tyre-list.ts';
import { axleName, inG, num, pct, surfaceName } from './words.ts';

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

/** 'Readable' in the event 'Flat out': a stop from 160 km/h in some 15 s. */
const FLAT_READABLE = 0.4;
/** A slider asks for a stop this long after its last step, ms. */
const ASK_AFTER_MS = 180;

/** What the camera frames in the event, scene units: the car turned any way, with room for its marks. */
const FLAT_ROOM = new Box3(new Vector3(-22, 0, -30), new Vector3(22, 10, 52));

/** What the button and Space hold: just past the first lock, but short of the second when there is one to be seen. */
export function holdDemandG({ first, front, rear }: LockPoints): number {
  if (first === null) return FULL_PEDAL_G;
  const [at, next] = first === 'front' ? [front!, rear] : [rear!, front];
  return Math.min(FULL_PEDAL_G, at * PAST_LOCK, next === null ? Infinity : (at + next) / 2);
}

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
  /** How far the event's card reaches over the car, px, and whether it has been measured since the last layout. */
  private cardPx = 0;
  private measured = false;
  private model: BalanceModel | null = null;
  private readonly rebuild = new Rebuild();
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
  private tyres!: AxleTyres;
  private peaks!: AxlePeaks;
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
  /** The event 'Flat out': the same car, brakes and road in a stop worked out on the free car. */
  private readonly flat = new FlatOut(() => {
    this.flatAbove = aboveCurve(this.car, this.split, this.flat.foundG);
  });
  private flatSetup: FlatSetup = FLAT_FACTORY;
  private flatAbove = false;
  private asking = 0;
  private readonly calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  panel(): string {
    return `${segments('brk-ebd', t('Електронний розподіл (EBD)'), ['off', 'on'] as const, (v) => (v === 'on' ? t('Увімкнено') : t('Вимкнено')))}
    ${segments('brk-surface', t('Дорога'), SURFACE_IDS, surfaceName)}
    ${segments<TyreId>('brk-tyre', t('Шини'), [], (id) => TYRE_NAMES[id])}
    <div class="brk-ctl">
      <label class="brk-ctl-head" for="brk-bootKg"><span>${t('Вантаж над задньою віссю')}</span><output id="brk-bootKg-value" for="brk-bootKg"></output></label>
      <input type="range" id="brk-bootKg" min="${BOOT_KG.min}" max="${BOOT_KG.max}" step="${BOOT_KG.step}" />
      <p class="brk-note" id="brk-bootKg-note"></p>
    </div>
    <h3>${t('Гальмування до упору')}</h3>
    <div class="brk-ctl">
      <label class="brk-ctl-head" for="brk-flat-kmh"><span>${t('Швидкість на початку')}</span><output id="brk-flat-kmh-value" for="brk-flat-kmh"></output></label>
      <input type="range" id="brk-flat-kmh" min="${KMH_MIN}" step="${KMH_STEP}" />
      <p class="brk-note">${t('що швидше, то далі встигає розвернутися авто із заблокованими задніми')}</p>
    </div>
    ${segments('brk-flat-foot', t('Нога тисне'), FEET, (v) => (v === 'to-lock' ? t('До першого блокування') : t('До підлоги')))}`;
  }

  figures(): string {
    return `${comparePlace('brk-ab-balance')}
    <h3>${t('Де розподіл ідеальний')}</h3>
    <p class="brk-big"><b id="brk-cross"></b></p>
    <p id="brk-cross-note"></p>
    <h3>${t('Що зірветься першим без ABS')}</h3>
    <p class="brk-big"><b id="brk-first"></b></p>
    <p id="brk-first-note"></p>
    <div id="brk-notes"></div>
    ${balanceLegendHtml()}`;
  }

  dash(): string {
    return `${actionColumnHtml({ id: 'brk-action', label: t('Гальмувати'), primaryId: 'brk-brake', more: [{ id: 'brk-flat', label: t('До упору'), pressed: false }] })}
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
      press: () => {
        this.endFlat();
        this.latch(false);
      },
    });
    this.action = new ActionColumn(host.el('brk-action'), { primary: () => (this.flat.on ? this.toggleFlat() : this.latch(!this.latched)) });
    host.el('brk-flat').addEventListener('click', () => (this.flat.on ? this.endFlat() : this.startFlat()));
    host.el<HTMLInputElement>('brk-flat-kmh').addEventListener('input', (event) => this.editFlat({ flatKmh: Number((event.target as HTMLInputElement).value) }));
    onSegment(host.el('brk-flat-foot'), (v) => this.editFlat({ flatFoot: v as Foot }));
    this.card = host.ctx.status.card('brk-lock');
    this.card.show(false);
    const boot = host.el<HTMLInputElement>('brk-bootKg');
    boot.addEventListener('input', () => this.edit({ bootKg: Number(boot.value) }));
    // A window that loses the focus never hears the key go up.
    window.addEventListener('blur', () => (this.key = false));
    onSegment(host.el('brk-ebd'), (v) => this.edit({ ebd: v === 'on' }));
    onSegment(host.el('brk-surface'), (v) => this.edit({ surface: v as SurfaceId }));
    onSegment(host.el('brk-tyre'), (v) => this.edit({ tyre: v as TyreId }));
  }

  enter(query: Readonly<Record<string, string>>): void {
    const { host } = this;
    const { balance } = host.page;
    if (!balance) throw new Error(`${host.page.id}: the page has no split between its axles`);
    this.page = balance;
    this.made = brakeCarOf(host.car);
    this.factory = factorySetup(host.car.id, balance);
    this.twin = balance.twin ? brakeCarOf(carBodyById(balance.twin.car)!) : null;
    const radii = tyreRadiiM(host.car);
    this.wheelRadiusM = (radii.front + radii.rear) / 2;
    this.rebuild.forget();
    this.model = null;
    this.demandG = 0;
    this.pitch = 0;
    // Of its own car, and the shared ones.
    host.el('brk-tyre').innerHTML = buttons(tyresOf(balance.tyre), (id) => TYRE_NAMES[id]);
    host.el('brk-notes').innerHTML = balanceNotesHtml(host.page.id, balance, this.made, host.car);
    host.el('brk-legend-twin').hidden = this.twin === null;
    this.open(query);
  }

  address(): Record<string, string | null> {
    return setupQuery(this.setup, this.factory, flatB(this.flatSetup, this.host.query.b) ?? undefined);
  }

  /** The car with the brakes set, built anew when something drawn of them changes. */
  private build(): void {
    const { host } = this;
    const first = this.model === null;
    this.model = new BalanceModel(host.car, this.brakes, { phone: host.phone });
    this.flat.redraw(this.model);
    this.dressModel();
    // From the right side, a little above: both axles with their arrows, the nose to the right.
    host.show(this.model, { home: [0.94, 0.36, -0.2], keepCamera: !first, fitScale: narrowStage() ? 0.98 : 0.8 });
  }

  /** The road and the load of the setup, on the model that stands. */
  private dressModel(): void {
    const { setup } = this;
    const rest = axleLoads(this.car, 0);
    this.model!.setSurface(setup.surface);
    this.model!.setLoad(setup.bootKg, rest.front, rest.rear);
  }

  open(query: Readonly<Record<string, string>>): void {
    this.setup = setupFromQuery(query, this.factory);
    this.flatSetup = flatFromQuery(query);
    this.apply();
    this.flatAgain();
  }

  leave(): void {
    window.clearTimeout(this.asking);
    this.flat.stop(this.model);
    this.showFlat();
    this.latch(false);
    this.key = false;
    this.pedal.reset();
    this.card.show(false);
    this.cardPx = 0;
    this.rebuild.forget();
    this.model = null;
  }

  press(on: boolean): void {
    if (this.flat.on) {
      if (on) this.toggleFlat();
      return;
    }
    this.key = on;
    if (on) this.latch(false);
  }

  readonly demo: SceneDemo = {
    play: (act) => {
      if (act.scene !== 'balance') return;
      this.setup = { ...this.factory, brakes: this.host.brakes, ...act.setup };
      this.flatSetup = FLAT_FACTORY;
      this.apply(true);
      if (act.does === 'flat-out') {
        window.clearTimeout(this.asking);
        this.startFlat();
        return;
      }
      this.endFlat();
      this.demandG = 0;
      this.latch(true);
    },
    keep: () => {
      const [flat, latched] = [this.flat.on, this.latched];
      return () => {
        if (flat) this.startFlat();
        else this.endFlat();
        this.latch(!flat && latched);
      };
    },
  };

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'], unavailable: { slow: t('Тут їде все авто, а не один двигун') } };
  }

  // ---- The event 'Flat out' ----

  /** The stop of the car as the panel has it, without electronics, played from its start. */
  startFlat(): void {
    const { host, flat, setup } = this;
    const anew = !flat.on;
    this.latch(false);
    this.key = false;
    flat.start(flatRequest(host.car.id, this.page, setup, this.flatSetup, host.car.published.vmaxKmh, FULL_PEDAL_G), FULL_PEDAL_G, () => this.model, this.calm.matches);
    if (!anew) return;
    this.showFlat();
    this.lookFromAbove();
  }

  /** From above, over the car's right side where the screen is wide and from behind where it is tall. */
  private lookFromAbove(durationS?: number): void {
    this.host.ctx.stage.focus(FLAT_ROOM, { direction: this.host.phone ? [0, 0.88, 0.47] : [0.5, 0.86, -0.05], durationS });
  }

  /** A new layout frames the whole model again: the event goes back to its own look. */
  laidOut(): void {
    this.measured = false;
    if (this.flat.on) this.lookFromAbove(0);
  }

  /** Under a long title the event's card comes down over the car, which then moves over. */
  cover(): PanelSizes['cover'] {
    return this.flat.on && this.cardPx > 0 ? { right: this.cardPx } : undefined;
  }

  private measure(): void {
    if (this.measured) return;
    this.measured = true;
    const px = cardReachPx(this.host, this.card);
    if (px === this.cardPx) return;
    this.cardPx = px;
    this.host.ctx.panels.relayout();
  }

  private endFlat(): void {
    if (!this.flat.on) return;
    window.clearTimeout(this.asking);
    this.flat.stop(this.model);
    this.demandG = 0;
    this.pitch = 0;
    this.showFlat();
    this.latch(false);
    if (this.cardPx > 0) this.host.ctx.panels.relayout();
    this.cardPx = 0;
    this.host.ctx.stage.focusWhole({ home: true });
  }

  private toggleFlat(): void {
    if (this.calm.matches) this.flat.step();
    else this.flat.clock.toggle();
  }

  private editFlat(change: Partial<FlatSetup>): void {
    this.flatSetup = { ...this.flatSetup, ...change };
    this.writeFlat();
    this.record();
    this.flatAgain();
  }

  /** The address: the panel's fields and the event's together, for a second change comes before the first is written. */
  private record(): void {
    this.host.record(this.address());
  }

  /** The panel has changed under the event: the new stop from its start, once the slider rests. */
  private flatAgain(): void {
    if (!this.flat.on) return;
    window.clearTimeout(this.asking);
    this.asking = window.setTimeout(() => this.startFlat(), ASK_AFTER_MS);
  }

  private showFlat(): void {
    this.host.el('brk-flat').setAttribute('aria-pressed', String(this.flat.on));
  }

  private writeFlat(): void {
    const { host, setup, flatSetup } = this;
    const { vmaxKmh } = host.car.published;
    const kmh = host.el<HTMLInputElement>('brk-flat-kmh');
    const now = flatKmh(flatSetup, setup.surface, vmaxKmh);
    kmh.max = String(flatMax(setup.surface, vmaxKmh));
    kmh.value = String(now);
    host.put('brk-flat-kmh-value', t('{n} км/год', { n: num(now) }));
    host.put('brk-flat-foot-note', flatSetup.flatFoot === 'to-lock' ? t('щойно стала перша вісь, нога трохи відпускає педаль: видно, що робить саме ця вісь') : t('блокуються всі чотири колеса, як у переляканого водія авто без ABS'));
    setSegment(host.el('brk-flat-foot'), flatSetup.flatFoot);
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
    this.record();
    this.flatAgain();
  }

  /** Works out what follows from the setup alone, and writes it. Other brakes are drawn at once or, under a moving slider, in a moment. */
  private apply(atOnce = false): void {
    const { setup, host } = this;
    const { car: record } = host;
    this.brakes = brakesToSpec(setup.brakes);
    this.car = loadedCar(this.made, setup);
    this.split = splitOf(setup, this.page);
    this.grip = tyreGrip(record, setup.tyre, setup.surface);
    this.rollingMu = TYRE_MU[setup.tyre] * BRAKING_OVER_CORNERING[setup.tyre] * SURFACE_MU[setup.surface];
    this.points = lockPoints(this.car, this.split, this.grip, FULL_PEDAL_G);
    this.tyres = brakeTyresOf(record, setup.tyre);
    this.peaks = [new PeakSlip(this.tyres[0].set), new PeakSlip(this.tyres[1].set)];
    this.rebuild.want(modelKey(setup.brakes), () => this.build(), atOnce);
    this.dressModel();
    const { a } = host;
    const then = a && setupFromQuery(a, this.factory);
    const lines = chartLines(this.car, this.split, this.grip.mu, this.twin, FULL_PEDAL_G);
    this.chart.draw(lines, this.page.twin?.name ?? null, then && chartLines(loadedCar(this.made, then), splitOf(then, this.page), this.grip.mu, null, FULL_PEDAL_G));
    this.writeCompared(then);
    this.writePanel();
    this.writeFlat();
    this.writeFigures();
  }

  frame(dt: number): void {
    const { model, host } = this;
    if (!model) return;
    this.pedal.frame(dt);
    if (this.flat.on) {
      this.frameFlat(dt);
      return;
    }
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

  /** A frame of the event: the chart, the table and the forces are the record's. */
  private frameFlat(dt: number): void {
    const { flat, model, setup, host, state } = this;
    const { clock, record, story } = flat;
    clock.frame(dt, host.ctx.time.mode === 'readable' ? FLAT_READABLE : 1);
    this.writeFlatAction();
    if (!record || !story) {
      this.card.show(false);
      return;
    }
    const share = SURFACE_MU[setup.surface];
    flat.frame(model!, state, this.tyres, share, this.peaks, PITCH_PER_G, FULL_PEDAL_G);
    this.demandG = flat.pointG;
    this.pedal.show(flat.askedG / FULL_PEDAL_G);
    brakeForces(this.car, this.split, this.demandG, this.wanted);
    const weight = this.car.massKg * G;
    this.chart.move([this.wanted.front, this.wanted.rear], [state.frontForceN / weight, state.rearForceN / weight], state.frontLocked || state.rearLocked);
    this.writeNow();
    this.card.show(true);
    const { vmaxKmh } = host.car.published;
    this.card.set(flatCard(record, story, clock.t, { above: this.flatAbove, faster: flatKmh(this.flatSetup, setup.surface, vmaxKmh) < flatMax(setup.surface, vmaxKmh), floored: flat.foundG > 0.999 * FULL_PEDAL_G }));
    this.measure();
  }

  private writeFlatAction(): void {
    const { clock, record, moment } = this.flat;
    const playing = clock.state === 'playing' || !record;
    this.action.setLabel(playing ? t('Пауза') : clock.state === 'done' ? t('Ще раз') : this.calm.matches ? t('Далі') : t('Продовжити'), playing);
    this.action.setStatus(!record ? t('Рахуємо…') : clock.state === 'done' ? (record.result.end === 'rollover' ? t('Авто перекинулося') : t('Авто стоїть')) : t('{n} км/год', { n: num(3.6 * Math.hypot(moment.u, moment.v)) }));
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
      f.kappaPeak[i] = this.peaks[front ? 0 : 1].at(load, share);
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
    const { host, setup } = this;
    const { put } = host;
    host.el<HTMLInputElement>('brk-bootKg').value = String(setup.bootKg);
    setSegment(host.el('brk-ebd'), setup.ebd ? 'on' : 'off');
    put('brk-ebd-note', setup.ebd ? t('електроніка стежить за ковзанням і дає задній осі майже стільки, скільки тримають її шини') : t('силу ділять лише розміри гальм'));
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
        ? t('на сухому μ {n}: стільки, за оцінкою сайту, такі шини тримають на гальмуванні', { n: dryMu })
        : t('на сухому μ {n}. Мокре, сніг, лід і гравій поки забирають у всіх шин однакову частку, тож переваги зимових і шипованих тут ще не видно', { n: dryMu }),
    );
    setSegment(host.el('brk-surface'), setup.surface);
    setSegment(host.el('brk-tyre'), setup.tyre);
  }

  /** What A does on the same road, beside what the car does now. */
  private writeCompared(then: BrakeSetup | null): void {
    const { host, page, setup } = this;
    const place = host.el('brk-ab-balance');
    if (!then) {
      showCompared(place, null);
      host.el('brk-legend-a').hidden = true;
      return;
    }
    host.el('brk-legend-a').hidden = false;
    const figures = (s: BrakeSetup): readonly string[] => {
      const [car, split] = [loadedCar(this.made, s), splitOf(s, page)];
      const { first, bestG } = lockPoints(car, split, tyreGrip(host.car, s.tyre, setup.surface), FULL_PEDAL_G);
      const ideal = idealDecelG(car, split);
      return [t('{n} %', { n: pct(pageShare(s.brakes, page)) }), ideal === null ? t('ніде') : inG(ideal), first === null ? t('нічого') : axleName(first), inG(bestG)];
    };
    const [a, now] = [figures(then), figures(setup)];
    const labels = [t('Частка сили на передній осі'), t('Де розподіл ідеальний'), t('Що зірветься першим без ABS'), t('Сповільнення тієї миті')];
    showCompared(place, labels.map((label, i) => ({ label, a: a[i]!, now: now[i]! })));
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
          : this.brakes.abs
            ? t('Заблоковане заднє колесо не тримає вбік, і найменший поштовх розвертає авто. У цьому авто до цього не доходить: ABS відпускає задні гальма. Від авто без ABS американський стандарт FMVSS 135 вимагає, щоб на сповільненнях від 0,15 до 0,8 g задні не блокувалися раніше за передні.')
            : t('Заблоковане заднє колесо не тримає вбік, і найменший поштовх розвертає авто. Тому американський стандарт FMVSS 135 вимагає від сучасних авто без ABS, щоб на сповільненнях від 0,15 до 0,8 g задні не блокувалися раніше за передні.'),
    );
  }

  /** What the ideal point `g` means for the brakes as they are set, or why there is none. */
  private crossingNote(g: number | null): string {
    const { valve, frontShare } = this.split;
    if (valve.kind === 'ebd') return t('EBD тримає задню вісь трохи нижче від ідеальної кривої, тож задні шини завжди зайнято менше за передні.');
    // Under the front's share of the weight at rest the rear is busier from the lightest touch.
    const rearFirst = criticalDecelG(this.car, frontShare) <= 0;
    if (g === null)
      return rearFirst
        ? t('Спереду сили менше, ніж ваги навіть у спокої: задні шини зайнято більше за будь-якого гальмування.')
        : t('Ззаду завжди менше сили, ніж могли б узяти задні шини: передні зайнято більше за будь-якого гальмування.');
    if (rearFirst) return t('Тут обидві осі віддають однакову частку зчеплення. Гальмуєте слабше — більше зайнято задні шини, сильніше — передні.');
    if (valve.kind === 'limiter' && g <= valve.kneeG) return t('Регулятор спрацьовує запізно: одразу за цією точкою задні шини вже зайнято більше за передні.');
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
    if (this.flat.on) return;
    this.action.setStatus(!braking ? host.phone || touchScreen() ? t('Натисніть кнопку або тримайте педаль') : t('Тримайте пробіл або педаль') : state.rearLocked || state.frontLocked ? t('Колеса заблоковано') : t('Усі колеса котяться'));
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
