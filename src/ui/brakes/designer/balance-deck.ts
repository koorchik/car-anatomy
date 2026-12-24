// «Between the axles» of the brake designer (stage B8c): a foot on the design's own pedal, live in the frame. The
// hydraulics and the cold brakes give the forces of the axles (foot.ts), the weight goes over to the front, and the axle
// asked for more than its tyres hold locks. As on the pages of the types, no electronics: this is what they have to
// prevent. What is drawn and not worked out is marked [illustration].

import { axleLoads, type TyreGrip } from '../../../brakes/balance.ts';
import { PEDAL_MAX } from '../../../brakes/pedal.ts';
import { PA_PER_BAR } from '../../../brakes/units.ts';
import { ColdStatics } from '../../../brake-designer/statics.ts';
import { brakesToSpec } from '../../../brake-designer/to-spec.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { PeakSlip } from '../../../drive-layout/overlay-frame.ts';
import { t } from '../../../i18n/t.ts';
import type { StatusCard, TimeCapabilities } from '../../../shell/section.ts';
import { readableDegreesPerSecond } from '../../../shell/time.ts';
import { roadShare } from '../../../brakes/grip.ts';
import type { Newtons } from '../../../shared/units.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { TimeChart } from '../../drivetrains/layout/time-chart.ts';
import { ActionColumn, actionColumnHtml } from '../../widgets/action-column.ts';
import { Pedal, pedalHtml } from '../../widgets/pedal.ts';
import { inG, num } from '../words.ts';
import { row, type Deck, type DeckHost } from './deck.ts';
import { busyLines, firstLock, footState, gripOf, newFootState } from './foot.ts';

/** The road's speed under the car, m/s: 100 km/h [illustration]. */
const ROAD_MS = 100 / 3.6;
const WHEEL_RPM = { slow: 60, fast: 1800 } as const;
/** How fast the foot comes down and off, N/s [illustration]. */
const PRESS_N_S = 420;
const RELEASE_N_S = 1100;
/** The button and Space go this much past the first lock. */
const PAST_LOCK = 1.015;
/** The nose goes down this much at 1 g, rad, and follows with this lag, s [illustration]. */
const PITCH_PER_G = 3 * (Math.PI / 180);
const PITCH_LAG_S = 0.16;
const POINTS = 120;
/** The chart ends this much past what the tyres hold, and at this share of them, %. */
const PAST_TYRES = 1.1;
const MOST_BUSY = 140;
const FIGURES_EVERY = 0.1;

export class BalanceDeck implements Deck {
  readonly id = 'balance' as const;
  readonly kind = 'car' as const;
  readonly opens = 'readable' as const;
  private host!: DeckHost;
  private action!: ActionColumn;
  private pedal!: Pedal;
  private chart!: TimeChart;
  private card!: StatusCard;
  private statics!: ColdStatics;
  private grip: TyreGrip = { mu: 1, slideMu: 0.8 };
  private peak!: PeakSlip;
  private lock: ReturnType<typeof firstLock> = null;
  private readonly state = newFootState();
  private wheelRadiusM = 0.34;
  private footN = 0;
  /** The pedal under the finger, 0 to 1; the button latched and Space held. */
  private foot = 0;
  private latched = false;
  private key = false;
  private pitch = 0;
  private since = Number.POSITIVE_INFINITY;
  private present = false;
  private readonly calm = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  html(): string {
    return `${actionColumnHtml({ id: 'bkd-foot-action', label: t('Гальмувати'), primaryId: 'bkd-foot-go' })}
    <section class="dash-col pedal-col brk-pedal-col" id="bkd-foot-pedal">${pedalHtml({ aria: t('Педаль гальма'), name: t('Гальма') })}</section>
    <section class="dash-col bkd-chart-col bkd-balance-chart">
      <h4><span>${t('Використане зчеплення осі, %, залежно від сповільнення')}</span></h4>
      <canvas id="bkd-foot-chart" role="img" aria-label="${t('Яку частку зчеплення використовує кожна вісь за різного сповільнення')}"></canvas>
      <p class="bkd-note" id="bkd-foot-note"></p>
    </section>
    <section class="dash-col bkd-now"><h4>${t('Зараз')}</h4><dl class="bkd-rows">
      ${row('bkd-foot-z', t('Сповільнення'))}${row('bkd-foot-n', t('Нога'))}${row('bkd-foot-p', t('Тиск спереду й ззаду'))}${row('bkd-foot-w', t('Вага на передніх'))}${row('bkd-foot-front', t('Передні шини'))}${row('bkd-foot-rear', t('Задні шини'))}
    </dl></section>`;
  }

  mount(host: DeckHost): void {
    this.host = host;
    // Inside its own column: the dash also holds the pedals of the pages visited before, with the same ids.
    this.pedal = new Pedal(host.el('bkd-foot-pedal'), { setThrottle: (value) => void (this.foot = value), press: () => this.latch(false) });
    this.action = new ActionColumn(host.el('bkd-foot-action'), { primary: () => this.toggle() });
    this.card = host.card('bkd-lock');
    this.card.show(false);
    this.chart = new TimeChart(host.el<HTMLCanvasElement>('bkd-foot-chart'));
    new ResizeObserver(() => {
      this.chart.resize();
      this.since = Number.POSITIVE_INFINITY;
    }).observe(host.el('bkd-foot-chart'));
    window.addEventListener('blur', () => (this.key = false));
  }

  /** What follows from the design, the tyres and the road alone. */
  design(): void {
    const { host } = this;
    const { design, donor, tyre, surface } = host.shown();
    const record = carBodyById(design.car)!;
    const { radii, body } = donor;
    this.wheelRadiusM = (radii.front + radii.rear) / 2;
    this.statics = new ColdStatics(brakesToSpec(design), body, radii);
    this.grip = gripOf(donor, design.car, tyre, surface);
    this.peak = new PeakSlip(tyreFor(record, tyre).set);
    this.lock = firstLock(this.statics, body, this.grip);
    const most = PAST_TYRES * this.grip.mu;
    const lines = busyLines(this.statics, body, this.grip.mu, most, POINTS);
    for (const values of [lines.front, lines.rear]) values.forEach((v, i) => (values[i] = v > MOST_BUSY ? Number.NaN : v));
    const css = getComputedStyle(host.el('bkd-foot-chart'));
    const ink = (name: string): string => css.getPropertyValue(name).trim();
    const critical = this.statics.criticalG();
    this.chart.set({
      sampleS: most / (POINTS - 1),
      samples: POINTS,
      lines: [
        { name: t('спереду'), colour: ink('--ignition'), values: lines.front },
        { name: t('ззаду'), colour: ink('--intake'), values: lines.rear },
        { name: t('межа шин'), colour: ink('--bone-dim'), values: new Float64Array(POINTS).fill(100), width: 1, dashed: true },
      ],
      endName: t('g'),
      mark: critical !== null && critical > 0 && critical < most ? { t: critical, text: t('далі задні ближчі до межі') } : null,
    });
    host.put('bkd-foot-note', this.lockText());
    host.stage.car?.setSurface(surface);
    const rest = axleLoads(body, 0);
    host.stage.car?.setLoad(0, rest.front, rest.rear);
    this.since = Number.POSITIVE_INFINITY;
  }

  private lockText(): string {
    const { lock } = this;
    if (!lock) return t('Навіть сила 500 Н на педалі не блокує на цій дорозі жодної осі.');
    const at = { n: num(lock.footN), g: inG(lock.z) };
    return lock.axle === 0 ? t('Без ABS першими блокуються передні: {n} Н на педалі, {g}.', at) : t('Без ABS першими блокуються задні: {n} Н на педалі, {g}.', at);
  }

  enter(): void {
    this.present = true;
    this.footN = 0;
    this.pitch = 0;
    this.design();
  }

  /** The foot stays where it is: a slider may move while the car brakes. */
  built(): void {
    this.design();
  }

  leave(): void {
    if (!this.present) return;
    this.present = false;
    this.latch(false);
    this.key = false;
    this.pedal.reset();
    this.card.show(false);
  }

  toggle(): void {
    this.latch(!this.latched);
  }

  press(on: boolean): void {
    this.key = on;
    if (on) this.latch(false);
  }

  /** The button: brakes until it is pressed again. */
  private latch(on: boolean): void {
    this.latched = on;
    if (on) this.pedal.letGo();
    this.action.setLabel(on ? t('Відпустити') : t('Гальмувати'), on);
  }

  /** The foot and what comes of it, for checks in the browser. */
  get shown() {
    return { footN: this.footN, state: this.state, lock: this.lock };
  }

  frame(dt: number): void {
    const { host, state } = this;
    const { car } = host.stage;
    if (!car) return;
    this.pedal.frame(dt);
    const holding = this.latched || this.key;
    const target = holding ? Math.min(PEDAL_MAX, this.lock ? this.lock.footN * PAST_LOCK : PEDAL_MAX) : this.foot * PEDAL_MAX;
    const step = (target > this.footN ? PRESS_N_S : RELEASE_N_S) * dt;
    this.footN += Math.max(-step, Math.min(step, target - this.footN));
    if (holding || this.foot === 0) this.pedal.show(this.footN / PEDAL_MAX);
    const { donor, surface, tyre } = host.shown();
    footState(this.statics, donor.body, this.grip, this.footN, state);
    this.pitch += (state.z * PITCH_PER_G - this.pitch) * (1 - Math.exp(-dt / PITCH_LAG_S));
    let speed = this.calm ? 0 : ROAD_MS;
    if (host.time.mode === 'readable') {
      const rpm = (ROAD_MS / this.wheelRadiusM) * (30 / Math.PI);
      speed *= readableDegreesPerSecond(rpm, WHEEL_RPM.slow, WHEEL_RPM.fast) / (6 * rpm);
    }
    const f = car.overlay;
    for (let w = 0; w < 4; w++) {
      const a = w < 2 ? 0 : 1;
      f.fz[w] = state.load[a] / 2;
      f.fx[w] = -state.force[a] / 2;
      f.fy[w] = 0;
      f.dx[w] = f.dy[w] = state.peak[a] / 2;
      f.locked[w] = state.locked[a] ? 1 : 0;
      f.kappaPeak[w] = this.peak.at(f.fz[w]! as Newtons, roadShare(tyre, surface));
      // Before the peak the slip grows with the force and faster and faster [illustration: a brush tyre's shape].
      const use = state.peak[a] > 0 ? Math.min(1, state.force[a] / state.peak[a]) : 0;
      f.kappa[w] = state.locked[a] ? -1 : -f.kappaPeak[w]! * (1 - Math.sqrt(1 - use * use) * (1 - use / 2)) * use;
      f.brakeW[w] = state.locked[a] ? 0 : (state.force[a] / 2) * ROAD_MS;
    }
    car.update({ advanceM: speed * dt, pitch: this.pitch });
    this.since += dt;
    if (this.since < FIGURES_EVERY && Math.abs(target - this.footN) < 0.5) return;
    this.since = 0;
    // At what the foot asks for: a locked wheel gives less, and the car slows less than the chart's axis says.
    this.chart.draw((state.asked[0] + state.asked[1]) / Math.max(1, state.load[0] + state.load[1]));
    this.writeNow();
  }

  private writeNow(): void {
    const { host, state, footN } = this;
    const [fl, , rl] = this.statics.state.pressure;
    host.put('bkd-foot-z', inG(state.z));
    host.put('bkd-foot-n', t('{n} Н', { n: num(footN) }));
    host.put('bkd-foot-p', t('{a} / {b} бар', { a: num(fl! / PA_PER_BAR), b: num(rl! / PA_PER_BAR) }));
    host.put('bkd-foot-w', t('{n} %', { n: num((100 * state.load[0]) / Math.max(1, state.load[0] + state.load[1])) }));
    for (const a of [0, 1] as const) host.put(a === 0 ? 'bkd-foot-front' : 'bkd-foot-rear', state.locked[a] ? t('блок') : t('{n} %', { n: num((100 * state.force[a]) / Math.max(1, state.peak[a])) }));
    const [front, rear] = state.locked;
    this.action.setStatus(footN < 1 ? (host.phone ? t('Натисни кнопку або тримай педаль') : t('Тримай пробіл або педаль')) : front || rear ? t('Колеса заблоковано') : t('Усі колеса котяться'));
    this.card.show(front || rear);
    if (!front && !rear) return;
    const [title, text] =
      front && rear
        ? [t('Заблоковано всі чотири'), t('Авто ковзає й не слухається керма.')]
        : rear
          ? [t('Першими заблокувалися задні'), t('Вони вже не втримують авто від заносу, тож воно готове розвернутися.')]
          : [t('Першими заблокувалися передні'), t('Авто їде прямо, але не повертає.')];
    const next = host.shown().design.abs ? t('З ABS такого не буде: вона сама послабить гальма. Тут її вимкнено.') : t('ABS у цих гальмах немає, тож колеса стоятимуть, доки водій не послабить тиск на педаль.');
    this.card.set({ tone: rear ? 'bad' : 'warn', title, text: `${text} ${next}` });
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'], unavailable: { slow: t('Тут їде все авто, а не один двигун'), slowdown: t('Тут немає прогону, який можна сповільнити: на педаль тиснеш ти') } };
  }
}
