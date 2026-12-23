// The figures of a diesel's cycle that the page speaks of; figures.ts has the petrol one's. Pure.

import { fireRise } from '../../combustion/diesel.ts';
import type { CycleRecord } from '../../combustion/cycle.ts';
import { t } from '../../i18n/t.ts';
import type { DieselRun } from './diesel-run.ts';
import { was } from './figures.ts';
import type { LinePart } from './kind.ts';
import { angleText, bar, celsius, fmt, percent } from './words.ts';

/** Numbers alone, for the test 'no control is dead'. Fuel that never lights waits longer than any does. */
export function dieselFigures(run: DieselRun): Record<'work' | 'efficiency' | 'exhaust' | 'peak' | 'delay' | 'rise', number> {
  const { sums, diesel } = run.shown!.record;
  return {
    work: sums.netWork,
    efficiency: sums.efficiency,
    exhaust: sums.exhaustTemperature,
    peak: sums.peakPressure,
    delay: diesel!.delay ?? 99,
    rise: fireRise(run.shown!.record).rate,
  };
}

/** How long the first fuel waited, '0.34 ms'; null when it never lit. */
export const delayText = ({ diesel }: CycleRecord): string | null => (diesel?.delay == null ? null : t('{n} мс', { n: fmt(diesel.delay, 2) }));
/** How fast the pressure grows from the fire alone, '5.4 bar per degree'. */
export const riseText = (r: CycleRecord): string => t('{n} бар/°', { n: fmt(fireRise(r).rate / 1e5, 1) });

export function dieselLine(run: DieselRun, short = false): LinePart[] {
  const { shown, before } = run;
  if (!shown) return [{ text: t('Рахую цикл…') }];
  const { record } = shown;
  const now = record.sums;
  const share = run.share(shown);
  const wait = delayText(record);
  const unlit = { text: t('Паливо не спалахнуло.'), bad: true };
  if (short) return [{ text: t('Робота {work}, вихлоп {t}.', { work: percent(share ?? 1), t: celsius(now.exhaustTemperature) }) }, wait === null ? unlit : { text: t('Паливо чекало {t}.', { t: wait }) }];
  const old = before?.record;
  const oldShare = run.share(before);
  const lit = wait === null ? null : { wait: was(wait, (old && delayText(old)) ?? undefined), rise: was(riseText(record), old?.diesel?.ignition == null ? undefined : riseText(old)) };
  return [
    ...(share === null ? [] : [{ text: t('Робота {n} від заводської.', { n: was(percent(share), oldShare === null ? undefined : percent(oldShare)) }) }]),
    { text: t('ККД {n}.', { n: was(percent(now.efficiency), old && percent(old.sums.efficiency)) }) },
    { text: t('Вихлоп {t}.', { t: was(celsius(now.exhaustTemperature), old && celsius(old.sums.exhaustTemperature)) }) },
    { text: t('Пік {p} {angle}.', { p: was(bar(now.peakPressure), old && bar(old.sums.peakPressure)), angle: angleText(now.peakAngle) }) },
    ...(lit ? [{ text: t('Паливо чекало {t}.', { t: lit.wait }) }, { text: t('Вогонь піднімає тиск на {n}.', { n: lit.rise }) }] : [unlit]),
  ];
}
