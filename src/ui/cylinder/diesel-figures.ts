// The figures of a diesel's cycle that the page speaks of; figures.ts has the petrol one's. Pure.

import { fireRise } from '../../combustion/diesel.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import { t } from '../../i18n/t.ts';
import type { Milliseconds } from '../../shared/units.ts';
import type { DieselRun } from './diesel-run.ts';
import { capital, loopText, was } from './figures.ts';
import type { LinePart } from './kind.ts';
import { angleText, bar, celsius, fmt, percent } from './words.ts';

/** Numbers alone, for the test 'no control is dead'. Fuel that never lights waits longer than any does. */
export function dieselFigures(run: DieselRun): Record<'work' | 'efficiency' | 'exhaust' | 'peak' | 'delay' | 'wait' | 'rise', number> {
  const { sums, diesel } = run.shown!.record;
  return {
    work: sums.netWork,
    efficiency: sums.efficiency,
    exhaust: sums.exhaustTemperature,
    peak: sums.peakPressure,
    delay: diesel!.delay ?? 99,
    wait: mainWait(run.shown!.record) ?? 99,
    rise: fireRise(run.shown!.record).rate,
  };
}

/** How long the main injection waited for its fire, ms; null when it never lit. A pilot's own wait is no measure of it. */
export function mainWait({ diesel, operating }: CycleRecord): Milliseconds | null {
  const lit = diesel?.mainIgnition;
  return lit == null || !operating.injection ? null : (((lit - operating.injection.start) / (6 * operating.speed)) * 1000) as Milliseconds;
}
/** The same in words, '0.34 ms'. */
export function delayText(r: CycleRecord): string | null {
  const wait = mainWait(r);
  return wait === null ? null : t('{n} мс', { n: fmt(wait, 2) });
}
/** How fast the pressure grows from the fire alone, '5.4 bar per degree'. */
export const riseText = (r: CycleRecord): string => t('{n} бар/°', { n: fmt(fireRise(r).rate / 1e5, 1) });

/** The line under the charts; `loop` speaks of the gas exchange, as in figures.ts. */
export function dieselLine(run: DieselRun, short = false, loop = false): LinePart[] {
  const { shown, before } = run;
  if (!shown) return [{ text: t('Рахую цикл…') }];
  const { record } = shown;
  const now = record.sums;
  const share = run.share(shown);
  const wait = delayText(record);
  const { ignition = null } = record.diesel ?? {};
  // With a pilot it is the main injection's wait that the pilot shortens.
  const waited = (time: string): LinePart => ({ text: run.shown!.setup.pilot ? t('Головна порція чекала {t}.', { t: time }) : t('Паливо чекало {t}.', { t: time }) });
  const unlit = { text: ignition === null ? t('Паливо не спалахнуло.') : t('Головна порція не спалахнула.'), bad: true };
  if (short && !loop) return [{ text: t('Робота {work}, вихлоп {t}.', { work: percent(share ?? 1), t: celsius(now.exhaustTemperature) }) }, wait === null ? unlit : waited(wait)];
  const old = before?.record;
  const oldShare = run.share(before);
  if (loop) {
    return [
      ...(share === null ? [] : [{ text: t('Робота {n} від заводської.', { n: was(percent(share), short || oldShare === null ? undefined : percent(oldShare)) }) }]),
      { text: `${capital(loopText(shown))}.` },
      ...(short ? [] : [{ text: t('Старого газу {n}.', { n: was(percent(now.residual), old && percent(old.sums.residual)) }) }]),
      ...(wait === null ? [unlit] : []),
    ];
  }
  const lit = wait === null ? null : { wait: was(wait, (old && delayText(old)) ?? undefined), rise: was(riseText(record), old?.diesel?.ignition == null ? undefined : riseText(old)) };
  return [
    ...(share === null ? [] : [{ text: t('Робота {n} від заводської.', { n: was(percent(share), oldShare === null ? undefined : percent(oldShare)) }) }]),
    { text: t('ККД {n}.', { n: was(percent(now.efficiency), old && percent(old.sums.efficiency)) }) },
    { text: t('Вихлоп {t}.', { t: was(celsius(now.exhaustTemperature), old && celsius(old.sums.exhaustTemperature)) }) },
    { text: t('Пік {p} {angle}.', { p: was(bar(now.peakPressure), old && bar(old.sums.peakPressure)), angle: angleText(now.peakAngle) }) },
    ...(lit ? [waited(lit.wait), { text: t('Вогонь піднімає тиск на {n}.', { n: lit.rise }) }] : [unlit]),
  ];
}
