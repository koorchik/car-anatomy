// «Brakes and heat» of the brake designer (stage B8c): both brakes in their true size through ten stops, a long descent
// or laps of the site's track. The runs are the heat model's own (src/brakes/runs/); the long ones are played faster than
// life in 'Readable', and the wheels turn at the pace the site's other wheels do.

import { newHeatMoment, heatDuration, sampleHeat, type HeatRecord } from '../../../brakes/runs/heat-record.ts';
import { TRACK_LAPS } from '../../../brake-designer/evaluate.ts';
import { canLap, HEAT_RUNS, type HeatRunKind } from '../../../data/brake-design-runs.ts';
import { t } from '../../../i18n/t.ts';
import type { PairCorner } from '../../../scene/brakes/brake-pair.ts';
import type { TimeCapabilities } from '../../../shell/section.ts';
import { readableDegreesPerSecond } from '../../../shell/time.ts';
import type { ChartLine, ChartModel } from '../../drivetrains/layout/time-chart.ts';
import { num } from '../words.ts';
import { ReplayDeck, row } from './deck.ts';
import { RUN_NAMES, runNote } from './words.ts';

/** 'Readable' plays any run in about so long, s. */
const SHOWN_S = 25;
/** Between these a wheel's turning is read by the readable mode's rule, rpm. */
const WHEEL_RPM = { slow: 60, fast: 1800 } as const;
/** Points of the chart: a run has its own uneven samples. */
const POINTS = 420;

const HEATED = ['surface', 'bulk', 'hub', 'pad', 'fluid'] as const;

const temperature = (celsius: number): string => t('{n} °C', { n: num(celsius) });

export class HeatDeck extends ReplayDeck<HeatRunKind> {
  readonly id = 'heat' as const;
  readonly kind = 'pair' as const;
  readonly opens = 'readable' as const;
  protected readonly prefix = 'bkd-heat';
  protected readonly go = (): string => t('Нагріти');
  private chosen: HeatRunKind = 'stops';
  private readonly moment = newHeatMoment();

  protected what(): string {
    return `<h4>${t('Прогін')}</h4>
      <div class="bkd-chips" id="bkd-heat-kind" role="group" aria-label="${t('Прогін')}">${HEAT_RUNS.map((k) => `<button type="button" class="chip" data-v="${k}" aria-pressed="false">${RUN_NAMES[k]()}</button>`).join('')}</div>
      <p class="bkd-note" id="bkd-heat-note"></p>`;
  }

  protected now(): string {
    return `${row('bkd-heat-v', t('Швидкість'))}${row('bkd-heat-count', t('Прогін'))}${row('bkd-heat-foot', t('Нога'))}${row('bkd-heat-front', t('Спереду'))}${row('bkd-heat-rear', t('Ззаду'))}${row('bkd-heat-fluid', t('Гальмівна рідина'))}`;
  }

  override mount(host: Parameters<ReplayDeck<HeatRunKind>['mount']>[0]): void {
    super.mount(host);
    host.el('bkd-heat-kind').addEventListener('click', (event) => {
      const v = (event.target as HTMLElement).closest<HTMLElement>('button[data-v]')?.dataset.v as HeatRunKind | undefined;
      if (!v) return;
      this.chosen = v;
      this.drop();
      this.write();
    });
  }

  protected run(): HeatRunKind {
    return this.chosen;
  }

  protected problem(): string | null {
    return this.chosen === 'laps' && !canLap(this.host.shown().design.car) ? t('Для кіл потрібна модель двигуна, а для цього авто її на сайті немає.') : null;
  }

  protected duration(r: HeatRecord): number {
    return heatDuration(r);
  }

  protected rate(): number {
    return this.host.time.mode === 'readable' ? Math.max(1, this.end / SHOWN_S) : this.host.time.factor;
  }

  protected chartOf(own: HeatRecord, made: HeatRecord | null, unitS: number): ChartModel {
    const end = heatDuration(own);
    const m = newHeatMoment();
    const line = (r: HeatRecord, read: () => number): Float64Array =>
      Float64Array.from({ length: POINTS }, (_, i) => {
        const at = (end * i) / (POINTS - 1);
        if (at > heatDuration(r) + 1e-6) return Number.NaN;
        sampleHeat(r, at, m);
        return read();
      });
    const [front, rear] = [() => m.bulk[0]!, () => m.bulk[2]!];
    const lines: ChartLine[] = [
      ...(made
        ? [
            { name: '', colour: this.ink('--ignition'), values: line(made, front), width: 1.2, dashed: true },
            { name: '', colour: this.ink('--intake'), values: line(made, rear), width: 1.2, dashed: true },
          ]
        : []),
      { name: t('рідина'), colour: this.ink('--bone-dim'), values: line(own, () => Math.max(m.fluid[0]!, m.fluid[2]!)), width: 1.5 },
      { name: t('ззаду'), colour: this.ink('--intake'), values: line(own, rear) },
      { name: t('спереду'), colour: this.ink('--ignition'), values: line(own, front) },
    ];
    const { lostAt, standsAt } = own.result;
    const mark = lostAt !== null ? { t: lostAt / unitS, text: t('не тримає') } : standsAt !== null ? { t: standsAt / unitS, text: t('стоянка') } : null;
    return { sampleS: end / (POINTS - 1) / unitS, samples: POINTS, lines, endName: unitS > 1 ? t('хв') : t('с'), mark };
  }

  protected outcome(own: HeatRecord, made: HeatRecord | null): string {
    const { result } = own;
    if (this.chosen === 'stops') {
      const [a, b] = [result.stops[0]!, result.stops.at(-1)!].map((s) => num(s.metres, 1));
      const other = made?.result.stops.at(-1);
      return other ? t('Перше гальмування {a} м, десяте {b} м. З гальмами для порівняння десяте — {c} м.', { a: a!, b: b!, c: num(other.metres, 1) }) : t('Перше гальмування {a} м, десяте {b} м.', { a: a!, b: b! });
    }
    if (this.chosen === 'descent') return result.lostAt !== null ? t('Через {n} хв гальма вже не тримають авто.', { n: num(result.lostAt / 60) }) : t('Гальма втримали авто. За десять хвилин стоянки рідина нагрілася до {c} °C.', { c: num(result.fluidMax) });
    const last = result.laps.at(-1)!;
    return t('На п’ятому колі до {f} °C спереду й {r} °C ззаду.', { f: num(last.hottest[0]), r: num(last.hottest[1]) });
  }

  protected rest(): void {
    this.host.stage.rest();
  }

  protected pose(record: HeatRecord, dt: number, run: number): void {
    const { host, moment: m } = this;
    const { corners, pair } = host.stage;
    sampleHeat(record, this.at, m);
    const { radii } = host.shown().donor;
    for (let i = 0; i < 2; i++) {
      const c = corners[i]!;
      const w = 2 * i;
      const omega = m.v / (i === 0 ? radii.front : radii.rear);
      const rpm = (omega * 30) / Math.PI;
      // A wheel turns with the page's own seconds: the long runs go by many times faster than life.
      c.spin += host.time.mode === 'readable' ? (readableDegreesPerSecond(rpm, WHEEL_RPM.slow, WHEEL_RPM.fast) * Math.PI * dt) / 180 : omega * run;
      c.pressure = m.pressure[w]! as PairCorner['pressure'];
      c.mu = m.mu[w]!;
      const T = c.temperatures as unknown as Record<'surface' | 'bulk' | 'hub' | 'pad' | 'fluid', number>;
      for (const part of HEATED) T[part] = m[part][w]!;
    }
    pair?.update(corners);
  }

  /** The mean temperatures of the two brakes now, °C, for their captions; null while none is run. */
  get hot(): readonly [number, number] | null {
    return this.record ? [this.moment.bulk[0]!, this.moment.bulk[2]!] : null;
  }

  protected writeWhat(): void {
    const { host, chosen } = this;
    const { donor, compared } = host.shown();
    for (const b of host.el('bkd-heat-kind').querySelectorAll<HTMLElement>('button')) b.setAttribute('aria-pressed', String(b.dataset.v === chosen));
    host.put('bkd-heat-note', runNote(chosen, donor.from * 3.6));
    host.put('bkd-heat-title', this.made && compared ? t('Середня температура, °C. Пунктир — {name}', { name: compared.name }) : t('Середня температура, °C'));
    host.el('bkd-heat-chart').setAttribute('aria-label', t('Температура гальм і рідини від часу'));
  }

  protected writeNow(record: HeatRecord | null): void {
    const { host, moment: m, chosen } = this;
    if (!record) {
      for (const id of ['v', 'count', 'foot', 'front', 'rear', 'fluid']) host.put(`bkd-heat-${id}`, '—');
      return;
    }
    host.put('bkd-heat-clock', this.end > 600 ? t('{n} хв', { n: num(this.at / 60, 1) }) : t('{s} с', { s: num(this.at, 1) }));
    host.put('bkd-heat-v', t('{v} км/год', { v: num(m.v * 3.6) }));
    const count = m.count + 1;
    host.put('bkd-heat-count', chosen === 'stops' ? t('гальмування {n} з {of}', { n: num(count), of: num(record.result.stops.length) }) : chosen === 'laps' ? t('коло {n} з {of}', { n: num(count), of: num(TRACK_LAPS) }) : record.result.standsAt !== null && this.at >= record.result.standsAt ? t('стоїть') : t('униз'));
    host.put('bkd-heat-foot', m.floored ? t('до підлоги') : t('{n} Н', { n: num(m.pedalN) }));
    host.put('bkd-heat-front', temperature(m.bulk[0]!));
    host.put('bkd-heat-rear', temperature(m.bulk[2]!));
    host.put('bkd-heat-fluid', temperature(Math.max(m.fluid[0]!, m.fluid[2]!)));
  }

  time(): TimeCapabilities {
    return { modes: ['readable', 'real'], unavailable: { slow: t('Тут гріються гальма, а двигун не крутиться'), slowdown: t('Нагрів триває хвилини: сповільнювати його немає сенсу') } };
  }
}
