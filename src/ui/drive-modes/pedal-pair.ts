// The same pedal in two modes of one car, side by side (stage W10): two whole-car runs (drive-layout/k2-runs.ts, 'pedal')
// from a worker, played on one clock and started again when they end. Each side has a rev counter with the mark where its
// box shifts up, and the pull and the torque in the shaft to the car's second axle as bars on one scale, so the difference is
// seen and not read. Nothing here steps physics: the runs are recorded and kept (k2-runner.ts).

import { carEngineSpec } from '../../data/car-engine.ts';
import { carById } from '../../data/cars.ts';
import type { DriveModeSet } from '../../data/drive-modes.ts';
import { ownDriveline, type K2Request } from '../../data/k2-car.ts';
import { k2Duration, newK2Moment, sampleK2, type K2Record } from '../../drive-layout/k2-record.ts';
import { PEDAL_RUN } from '../../drive-layout/k2-runs.ts';
import { upshiftRpm } from '../../drive-layout/shift-marks.ts';
import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { k2Runs } from '../drivetrains/k2-runner.ts';
import { ModeGauge } from './gauge.ts';
import { modeSentence } from './words.ts';
import './pedal-pair.css';
import type { BodyCarId } from '../../data/ids.ts';
import { Seconds } from '../../shared/units.ts';

/** Seconds of the run that are played, and how long its last moment stays, of the visitor's time. The run itself is longer,
 *  so that the mark of the last gear played is known. */
const PLAY_S = 9;
const HOLD_S = 1.5;
/** What a visitor who asked for no motion sees: a moment when the modes are in different gears. */
const STILL_S = 3.5;
const FIGURES_EVERY = 0.1;
const DRY: K2Request['surfaceMu'] = [1, 1, 1, 1];

const num = (v: number, digits = 0): string => (Math.abs(v) < 0.5 * 10 ** -digits ? 0 : v).toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace('-', '−');

/** The two modes shown for the one chosen: the car's first beside it, and beside the first the car's last. */
export function modePair(set: DriveModeSet, chosen: string): readonly [string, string] {
  const first = set.modes[0]!.id;
  return [first, chosen === first ? set.modes[set.modes.length - 1]!.id : chosen];
}

/** The run of a car in a mode: a part of the pedal held on a dry flat road. */
export const pedalRequest = (car: BodyCarId, mode: string): K2Request => ({ car, lane: 'own', surfaceMu: DRY, mode, run: { kind: 'pedal' } });

interface Side {
  root: HTMLElement;
  gauge: ModeGauge;
  bars: Record<(typeof BARS)[number], HTMLElement>;
  marks: number[];
  record: K2Record | null;
}

/** The most of what both runs reach, so that the bars of the two sides have one scale. */
interface Scales {
  thrustN: number;
  shaftNm: number;
}

const BARS = ['thrust', 'shaft'] as const;

export class PedalPair {
  readonly element: HTMLElement;
  private readonly sides: readonly [Side, Side];
  private readonly moment = newK2Moment();
  private readonly reducedMotion: boolean;
  private key = '';
  private second: 'shaftFrontNm' | 'shaftRearNm' | null = null;
  private scales: Scales = { thrustN: 1, shaftNm: 1 };
  private clock = 0;
  private since = Number.POSITIVE_INFINITY;
  private readonly shown = new Map<HTMLElement, string>();

  constructor(reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;
    const root = document.createElement('div');
    root.className = 'dmp';
    const side = (): string => `<div class="dmp-side"><div class="dmp-dial"></div><div class="dmp-text"><b data-k="mode"></b>${BARS.map((k) => `<p data-row="${k}"><span data-k="${k}-name"></span> <span class="dmp-n" data-k="${k}"></span><i data-k="${k}-bar"></i></p>`).join('')}<p class="dmp-n" data-k="speed"></p></div></div>`;
    root.innerHTML = `<h4 data-k="title"></h4><div class="dmp-sides">${side()}${side()}</div><p class="dmp-wait" data-k="wait" aria-live="polite" hidden></p><p class="dmp-says" data-k="says"></p>`;
    this.element = root;
    const [a, b] = [...root.querySelectorAll<HTMLElement>('.dmp-side')].map((el): Side => {
      const gauge = new ModeGauge();
      const dial = el.querySelector<HTMLElement>('.dmp-dial')!;
      dial.append(gauge.element);
      dial.title = t('Оранжева риска показує, де коробка перемкне вгору');
      const bar = (k: string): HTMLElement => el.querySelector<HTMLElement>(`[data-k="${k}-bar"]`)!;
      return { root: el, gauge, bars: { thrust: bar('thrust'), shaft: bar('shaft') }, marks: [], record: null };
    });
    this.sides = [a!, b!];
  }

  /** Shows `car` (its short name `name`) in the mode chosen and the one it is set against. */
  show(car: BodyCarId, name: string, set: DriveModeSet, chosen: string): void {
    const modes = modePair(set, chosen);
    const key = [car, ...modes].join(' ');
    if (key === this.key) return;
    this.key = key;
    this.put(this.element, 'title', t('Та сама педаль, {n} %: {car}', { n: Math.round(100 * PEDAL_RUN.pedal), car: name }));
    this.put(this.element, 'says', modeSentence(set));
    this.wait(t('Рахуємо два заїзди…'));
    const link = ownDriveline(car)?.link;
    const primary = link?.kind === 'coupling' ? link.primary : null;
    this.second = primary && (primary === 'front' ? 'shaftRearNm' : 'shaftFrontNm');
    const redline = carEngineSpec(carById(car)!.engine)!.redlineRpm;
    this.sides.forEach((side, i) => {
      side.record = null;
      side.gauge.configure(redline);
      this.put(side.root, 'mode', set.modes.find((m) => m.id === modes[i])!.name);
      this.put(side.root, 'thrust-name', t('тяга'));
      this.put(side.root, 'shaft-name', primary === 'front' ? t('зад') : t('перед'));
      const row = side.root.querySelector<HTMLElement>('[data-row="shaft"]')!;
      row.hidden = !this.second;
      row.title = primary === 'front' ? t('Момент у валу до задньої осі') : t('Момент у валу до передньої осі');
    });
    // A mode picked while the runs of another still wait drops them.
    k2Runs.race(modes.map((mode) => pedalRequest(car, mode))).then(
      (records) => {
        if (this.key === key) this.take(records);
      },
      () => {
        if (this.key !== key) return;
        // Failed, or dropped for a race of another page that shares the runner: the next time the pair is shown asks again.
        this.key = '';
        this.wait(t('Заїзди не вдалося порахувати'));
      },
    );
  }

  /** Both runs are here and playing. */
  get ready(): boolean {
    return this.sides.every((s) => s.record !== null);
  }

  /** Puts the clock at a moment of the runs, s. */
  seek(seconds: number): void {
    this.clock = seconds;
    this.since = Number.POSITIVE_INFINITY;
    if (this.ready) this.draw();
  }

  frame(dt: number): void {
    if (!this.ready || (this.reducedMotion && this.since < Number.POSITIVE_INFINITY)) return;
    if (!this.reducedMotion) {
      this.clock += dt;
      if (this.clock > this.length + HOLD_S) this.clock = 0;
    }
    this.draw();
    this.since += dt;
  }

  private get length(): number {
    return Math.min(PLAY_S, ...this.sides.map((s) => k2Duration(s.record!)));
  }

  private take(records: readonly K2Record[]): void {
    const scales: Scales = { thrustN: 1, shaftNm: 1 };
    this.sides.forEach((side, i) => {
      const record = (side.record = records[i]!);
      side.marks = upshiftRpm(record);
      for (let at = 0; at < PLAY_S; at += 0.05) {
        const m = sampleK2(record, Seconds(at), this.moment);
        scales.thrustN = Math.max(scales.thrustN, thrust(m.fx));
        if (this.second) scales.shaftNm = Math.max(scales.shaftNm, m[this.second]);
      }
    });
    this.scales = scales;
    this.wait('');
    this.seek(this.reducedMotion ? STILL_S : 0);
  }

  private draw(): void {
    const at = Math.min(this.clock, this.length);
    const write = this.since >= FIGURES_EVERY;
    if (write) this.since = 0;
    for (const side of this.sides) {
      const m = sampleK2(side.record!, at as Seconds, this.moment);
      const gear = m.gear >= 0 ? m.gear : 0;
      side.gauge.update(m.rpm, side.record!.gears[gear] ?? '', side.marks[gear] ?? Number.NaN, num(Math.round(m.rpm / 50) * 50));
      const pull = thrust(m.fx);
      const shaft = this.second ? m[this.second] : 0;
      this.bar(side.bars.thrust, pull / this.scales.thrustN);
      this.bar(side.bars.shaft, shaft / this.scales.shaftNm);
      if (!write) continue;
      this.put(side.root, 'thrust', t('{n} кН', { n: num(pull / 1000, 1) }));
      this.put(side.root, 'shaft', t('{n} Н·м', { n: num(Math.round(shaft / 10) * 10) }));
      this.put(side.root, 'speed', t('{n} км/год', { n: num(3.6 * m.v) }));
    }
  }

  /** The line in place of the dials while there is nothing to play; '' puts them back. */
  private wait(text: string): void {
    const line = this.element.querySelector<HTMLElement>('[data-k="wait"]')!;
    line.textContent = text;
    line.hidden = !text;
    this.element.classList.toggle('dmp-waiting', !!text);
  }

  private bar(bar: HTMLElement, share: number): void {
    bar.style.setProperty('--x', Math.min(1, Math.max(0, share)).toFixed(3));
  }

  private put(root: HTMLElement, key: string, text: string): void {
    const el = root.querySelector<HTMLElement>(`[data-k="${key}"]`)!;
    if (this.shown.get(el) === text) return;
    this.shown.set(el, text);
    el.textContent = text;
  }
}

const thrust = (fx: Float64Array): number => fx[0]! + fx[1]! + fx[2]! + fx[3]!;
