// «A stop of the whole car» of the brake designer (stage B8c): the free car of the suspensions' core with the design's
// brakes, hydraulics and electronics (src/brakes/runs/stop.ts), seen from its side, beside the same stop on the brakes
// it is compared with.

import { axleLoads } from '../../../brakes/balance.ts';
import { newStopMoment, sampleStop, stopDuration, type StopRecord } from '../../../brakes/runs/stop-record.ts';
import { PA_PER_BAR } from '../../../brakes/units.ts';
import { canStop } from '../../../data/brake-design-runs.ts';
import { carBodyById } from '../../../data/car-bodies.ts';
import { PeakSlip } from '../../../drive-layout/overlay-frame.ts';
import { t } from '../../../i18n/t.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { roadShare } from '../../../brakes/grip.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import type { ChartModel } from '../../drivetrains/layout/time-chart.ts';
import { num, surfaceName } from '../words.ts';
import { ReplayDeck, row } from './deck.ts';
import { runNote } from './words.ts';
import type { BodyCarId } from '../../../data/ids.ts';
import { Newtons } from '../../../shared/units.ts';
import { tableText } from './table-gap.ts';

/** A stop of three seconds takes ten in 'Readable'. */
const READABLE = 0.3;
/** Past this slip a wheel counts as locked, and draws its mark on the road. */
const LOCKED = -0.95;
const POINTS = 320;
/** Two ways this close are a tie, m. */
const TIE_M = 0.25;

/** Why a donor cannot make this run; null for one that can. */
export const stopProblem = (car: BodyCarId): string | null => (canStop(car) ? null : t('Підвіски цього авто на сайті ще немає, а без неї не розрахувати гальмування цілого авто. Перше й десяте гальмування є в таблиці.'));

export class StopDeck extends ReplayDeck<'stop'> {
  readonly id = 'stop' as const;
  readonly kind = 'car' as const;
  readonly opens = 'readable' as const;
  protected readonly prefix = 'bkd-stop';
  protected readonly go = (): string => t('Зупинити');
  private readonly moment = newStopMoment();
  private peak: { key: string; slip: PeakSlip; mu: number } | null = null;

  protected what(): string {
    return `<h4>${t('Гальмування на повну силу')}</h4><p class="bkd-note" id="bkd-stop-note"></p><p class="bkd-note" id="bkd-stop-road"></p>`;
  }

  protected now(): string {
    return `${row('bkd-stop-v', t('Швидкість'))}${row('bkd-stop-way', t('Проїхало'))}${row('bkd-stop-foot', t('Нога'))}${row('bkd-stop-front', t('Тиск спереду'))}${row('bkd-stop-rear', t('Тиск ззаду'))}${row('bkd-stop-locked', t('Заблоковано'))}`;
  }

  protected run(): 'stop' {
    return 'stop';
  }

  protected problem(): string | null {
    return stopProblem(this.host.shown().design.car);
  }

  protected duration(r: StopRecord): number {
    return stopDuration(r);
  }

  protected rate(): number {
    return this.host.time.mode === 'readable' ? READABLE : this.host.time.factor;
  }

  protected chartOf(own: StopRecord, made: StopRecord | null): ChartModel {
    const m = newStopMoment();
    const line = (r: StopRecord): Float64Array =>
      Float64Array.from({ length: POINTS }, (_, i) => {
        const at = (stopDuration(own) * i) / (POINTS - 1);
        if (at > stopDuration(r) + 1e-6) return Number.NaN;
        return 3.6 * sampleStop(r, at, m).u;
      });
    return {
      sampleS: stopDuration(own) / (POINTS - 1),
      samples: POINTS,
      lines: [...(made ? [{ name: '', colour: this.ink('--bone-dim'), values: line(made), width: 1.5, dashed: true }] : []), { name: '', colour: this.ink('--ignition'), values: line(own) }],
      endName: t('с'),
      mark: null,
    };
  }

  protected outcome({ result }: StopRecord, made: StopRecord | null): string {
    if (result.end === 'rollover') return t('Авто перекинулося.');
    if (result.end === 'time') return t('Авто не встигло зупинитися за відведений час.');
    const way = t('Зупинилося за {m} м.', { m: num(result.brakingM, 1) });
    if (made?.result.end !== 'stopped') return way;
    const gap = result.brakingM - made.result.brakingM;
    if (Math.abs(gap) < TIE_M) return `${way} ${t('Стільки ж, скільки з гальмами для порівняння.')}`;
    return `${way} ${gap > 0 ? t('На {n} м довше, ніж із гальмами для порівняння.', { n: num(gap, 1) }) : t('На {n} м коротше, ніж із гальмами для порівняння.', { n: num(-gap, 1) })}`;
  }

  /** The car stands on its road, and nothing pulls at it. */
  protected rest(): void {
    const { car } = this.host.stage;
    if (!car) return;
    const { surface, donor, tyre } = this.host.shown();
    car.setSurface(surface);
    const at = axleLoads(donor.body, 0);
    car.setLoad(0, at.front, at.rear);
    const f = car.overlay;
    for (const list of [f.fx, f.fy, f.kappa, f.brakeW, f.locked]) list.fill(0);
    const { mu, slip } = this.tyre();
    for (let w = 0; w < 4; w++) {
      f.fz[w] = (w < 2 ? at.front : at.rear) / 2;
      f.dx[w] = f.dy[w] = mu * f.fz[w]!;
      f.kappaPeak[w] = slip.at(Newtons(f.fz[w]!), roadShare(tyre, surface));
    }
    car.update({ advanceM: 0, pitch: 0 });
  }

  /** The tyres on the road of now. */
  private tyre(): { slip: PeakSlip; mu: number } {
    const { design, donor, tyre, surface } = this.host.shown();
    const key = `${design.car} ${tyre} ${surface}`;
    if (this.peak?.key !== key) {
      const record = carBodyById(design.car)!;
      this.peak = { key, slip: new PeakSlip(tyreFor(record, tyre).set), mu: donor.tyreG };
    }
    return this.peak;
  }

  protected pose(record: StopRecord, _dt: number, run: number): void {
    const { host, moment: m } = this;
    const { car } = host.stage;
    if (!car) return;
    // The road has gone as far since the last frame as the record's car has.
    const from = sampleStop(record, this.at - run, m).x;
    sampleStop(record, this.at, m);
    const f = car.overlay;
    const { slip, mu } = this.tyre();
    const { tyre, surface } = host.shown();
    const share = roadShare(tyre, surface);
    for (let w = 0; w < 4; w++) {
      const force = Math.hypot(m.fx[w]!, m.fy[w]!);
      f.fz[w] = m.fz[w]!;
      f.fx[w] = m.fx[w]!;
      f.fy[w] = m.fy[w]!;
      f.dx[w] = f.dy[w] = m.use[w]! > 0.05 ? force / m.use[w]! : mu * m.fz[w]!;
      f.kappa[w] = m.slip[w]!;
      f.kappaPeak[w] = slip.at(Math.max(1, m.fz[w]!) as Newtons, share);
      f.locked[w] = m.slip[w]! < LOCKED && m.u > 0.5 ? 1 : 0;
      f.brakeW[w] = Math.max(0, m.torqueNm[w]! * m.omega[w]!);
    }
    car.update({ advanceM: Math.max(0, m.x - from), pitch: m.pitch });
  }

  protected writeWhat(): void {
    const { host } = this;
    const { design, donor, surface, compared, tableM } = host.shown();
    const road = t('Дорога: {road}.', { road: surfaceName(surface) });
    const gap = this.record ? tableText(this.record, tableM, design.abs, surface) : '';
    // A phone's column has room for one of the two: what the run is before it, how it differs from the table after.
    host.put('bkd-stop-note', gap ? '' : runNote('stop', donor.from * 3.6));
    host.put('bkd-stop-road', gap ? `${road} ${gap}` : road);
    host.put('bkd-stop-title', this.made && compared ? t('Швидкість, км/год. Пунктир — {name}', { name: compared.name }) : t('Швидкість, км/год'));
    host.el('bkd-stop-chart').setAttribute('aria-label', t('Швидкість від часу'));
  }

  protected writeNow(record: StopRecord | null): void {
    const { host, moment: m } = this;
    if (!record) {
      for (const id of ['v', 'way', 'foot', 'front', 'rear', 'locked']) host.put(`bkd-stop-${id}`, '—');
      return;
    }
    host.put('bkd-stop-clock', t('{s} с', { s: num(this.at, 2) }));
    host.put('bkd-stop-v', t('{v} км/год', { v: num(m.u * 3.6) }));
    host.put('bkd-stop-way', t('{n} м', { n: num(m.x, 1) }));
    host.put('bkd-stop-foot', t('{n} Н', { n: num(m.pedalN) }));
    host.put('bkd-stop-front', t('{n} бар', { n: num(m.pressure[0]! / PA_PER_BAR) }));
    host.put('bkd-stop-rear', t('{n} бар', { n: num(m.pressure[2]! / PA_PER_BAR) }));
    const { locked } = host.stage.car!.overlay;
    const [f, r] = [locked[0]! + locked[1]! > 0, locked[2]! + locked[3]! > 0];
    host.put('bkd-stop-locked', f && r ? t('усі') : f ? t('передні') : r ? t('задні') : t('жодного'));
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real', 'slowdown'], slowdown: [0.1, 0.05, 0.02], unavailable: { slow: t('Тут їде все авто, а не один двигун') } };
  }
}
