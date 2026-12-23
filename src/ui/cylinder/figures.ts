// The figures of a cycle that the page speaks of: the line under the charts says them, each with the cycle before it, and
// every control of the panel has to move one of them or say why it does not (tests/cylinder-setup.test.ts). Pure.

import type { Knock } from '../../combustion/knock.ts';
import { t } from '../../i18n/t.ts';
import type { CrankDegrees } from '../../shared/units.ts';
import type { CylinderCycle, CylinderRun } from './run.ts';
import { angleText, bar, celsius, fmt, percent } from './words.ts';

/** Numbers alone, for the test. A knock that is not there is a share of 0, a limit that is nowhere the earliest spark. */
export function figuresOf(run: CylinderRun): Record<'work' | 'efficiency' | 'exhaust' | 'peak' | 'knock' | 'limit' | 'air' | 'residual' | 'pumping', number> {
  const { sums } = run.shown!.record;
  return {
    work: sums.netWork,
    efficiency: sums.efficiency,
    exhaust: sums.exhaustTemperature,
    peak: sums.peakPressure,
    knock: run.shown!.knock?.share ?? 0,
    limit: run.sparks?.limit ?? -90,
    air: sums.air,
    residual: sums.residual,
    pumping: sums.pumpingPressure,
  };
}

/** What a knock is, in one sentence; `spark` tells a charge that did not even wait for it. */
export function knockText(knock: Knock | null, spark: CrankDegrees): string {
  if (!knock) return t('Стуку немає.');
  if (knock.angle < spark) return t('Стук: заряд спалахує сам ще до іскри.');
  return t('Стук: {n} % заряду {angle}.', { n: fmt(knock.share * 100), angle: angleText(knock.angle) });
}

export interface LinePart {
  text: string;
  bad?: boolean;
}

/** What the lower loop takes from the work the gas has given, or adds to it: the strokes that change the gas. */
export const loopShare = ({ record }: CylinderCycle): number => record.sums.pumpingPressure / record.sums.grossPressure;

/** 'takes 23 %' of the lower loop, or what it adds where the inlet presses harder than the exhaust. */
export function loopText(cycle: CylinderCycle): string {
  const share = loopShare(cycle);
  if (Math.abs(share) < 0.005) return t('нижня петля майже нічого не забирає');
  if (share >= 1 || share < -1) return t('нижня петля забирає все, що дала верхня');
  return share > 0 ? t('нижня петля забирає {n} % роботи', { n: fmt(share * 100) }) : t('нижня петля додає {n} % роботи', { n: fmt(-share * 100) });
}

const capital = (text: string): string => text[0]!.toLocaleUpperCase() + text.slice(1);

/**
 * The line under the charts: each figure with the pale cycle's in brackets where it differs, its unit said once. `short` is
 * a phone's: the figures now, which the chart beside them has room for. `loop` speaks of the gas exchange, for the chart that
 * shows its loop close by.
 */
export function resultLine(run: CylinderRun, short = false, loop = false): LinePart[] {
  const { shown, before, searching } = run;
  if (!shown) return [{ text: t('Рахую цикл…') }];
  const now = shown.record.sums;
  const { knock } = shown;
  const share = run.share(shown);
  // Hardly any air has come in: shares of so little say nothing.
  if (now.burnt < 0.5 && now.residual > 0.5) return [{ text: t('Горіти майже нічому: у циліндрі здебільшого старий газ.'), bad: true }];
  const air = (c: CylinderCycle): string => percent(c.record.sums.air / run.factoryAir!);
  const looking = { text: t('Шукаю найкращу іскру…') };
  if (short) {
    const work = percent(share ?? 1);
    if (loop && run.factoryAir) return [{ text: t('Робота {work}, повітря {air}, {loop}.', { work, air: air(shown), loop: loopText(shown) }) }];
    return [
      { text: t('Робота {work}, вихлоп {t}.', { work, t: celsius(now.exhaustTemperature) }) },
      searching ? looking : { text: knock ? t('Стук: {n} % заряду.', { n: fmt(knock.share * 100) }) : t('Стуку немає.'), bad: knock !== null },
    ];
  }
  const old = before?.record.sums;
  const oldShare = run.share(before);
  /** The figure now, with the pale cycle's in brackets. */
  const was = (value: string, before: string | undefined): string => (before === undefined || before === value ? value : t('{value} (було {before})', { value, before: before.slice(0, before.lastIndexOf(' ')) }));
  if (loop && share !== null && run.factoryAir) {
    return [
      { text: t('Робота {n} від заводської.', { n: was(percent(share), oldShare === null ? undefined : percent(oldShare)) }) },
      { text: t('Повітря {n}.', { n: was(air(shown), before ? air(before) : undefined) }) },
      { text: `${capital(loopText(shown))}.` },
      { text: t('Старого газу {n}.', { n: was(percent(now.residual), old && percent(old.residual)) }) },
      ...(searching ? [looking] : knock ? [{ text: knockText(knock, shown.record.operating.spark), bad: true }] : []),
    ];
  }
  return [
    ...(share === null ? [] : [{ text: t('Робота {n} від заводської.', { n: was(percent(share), oldShare === null ? undefined : percent(oldShare)) }) }]),
    { text: t('ККД {n}.', { n: was(percent(now.efficiency), old && percent(old.efficiency)) }) },
    { text: t('Вихлоп {t}.', { t: was(celsius(now.exhaustTemperature), old && celsius(old.exhaustTemperature)) }) },
    { text: t('Пік {p} {angle}.', { p: was(bar(now.peakPressure), old && bar(old.peakPressure)), angle: angleText(now.peakAngle) }) },
    searching ? looking : { text: knockText(knock, shown.record.operating.spark), bad: knock !== null },
  ];
}

/** 'More work by 4 %', the way the demonstrations compare two cycles. */
export function workChange(of: CylinderCycle, than: CylinderCycle): string {
  const n = Math.round(100 * (of.record.sums.netWork / than.record.sums.netWork - 1));
  if (n === 0) return t('роботи стільки ж');
  return n > 0 ? t('роботи більше на {n} %', { n: fmt(n) }) : t('роботи менше на {n} %', { n: fmt(-n) });
}

export function exhaustChange(of: CylinderCycle, than: CylinderCycle): string {
  const n = Math.round(of.record.sums.exhaustTemperature - than.record.sums.exhaustTemperature);
  if (n === 0) return t('вихлоп такий самий');
  return n > 0 ? t('вихлоп гарячіший на {n} °C', { n: fmt(n) }) : t('вихлоп холодніший на {n} °C', { n: fmt(-n) });
}
