// The controls of a diesel's cylinder; controls.ts has the petrol one's. Pure: tests/cylinder-diesel.test.ts moves each.

import { smokeLambda } from '../../designer/physics.ts';
import { t } from '../../i18n/t.ts';
import type { CrankDegrees, CrankRpm } from '../../shared/units.ts';
import type { DieselRun } from './diesel-run.ts';
import { dieselCompressionRange, dieselLambdaRange, ownStart, START, startOf, type DieselSetup } from './diesel-setup.ts';
import type { PageControl } from './kind.ts';
import { rpmRange, RPM_STEP } from './setup.ts';
import { angleText, fmt } from './words.ts';

type DieselControl = PageControl<DieselSetup, DieselRun>;

const start: DieselControl = {
  key: 'start',
  label: t('Початок упорскування'),
  ends: [t('раніше'), t('пізніше')],
  range: () => START,
  value: (run) => startOf(run, run.setup),
  mark: (run) => ownStart(run, run.setup),
  text: angleText,
  with: (setup, value, run) => ({ ...setup, start: value === ownStart(run, setup) ? 'own' : (value as CrankDegrees) }),
  note: (run) => {
    const { setup, shown } = run;
    const diesel = shown?.record.diesel;
    if (!diesel) return null;
    if (diesel.ignition === null) return t('Паливо не спалахує: повітря стиснуте надто слабко або вже розширюється.');
    if (diesel.mainIgnition === null) return t('Пілотна порція займається {angle}, а головна вже ні.', { angle: angleText(diesel.ignition) });
    if (diesel.mainIgnition !== diesel.ignition) {
      const lit = { first: angleText(diesel.ignition), angle: angleText(diesel.mainIgnition) };
      return setup.start === 'own' && startOf(run, setup) > 0 ? t('Пілотна порція займається {first}, головна {angle}. Її впорскують аж після ВМТ: пілотна вже горить, а пізніший вогонь тихіший.', lit) : t('Пілотна порція займається {first}, головна {angle}.', lit);
    }
    return t('Займається {angle}.', { angle: angleText(diesel.ignition) });
  },
};

const lambda: DieselControl = {
  key: 'lambda',
  label: t('Скільки палива'),
  ends: [t('більше палива'), t('менше палива')],
  range: (run) => dieselLambdaRange(run.engine),
  value: (run) => run.setup.lambda,
  mark: (run) => run.factory.lambda,
  text: (value) => t('λ {n}', { n: fmt(value, 2) }),
  with: (setup, value) => ({ ...setup, lambda: value }),
  note: ({ design, setup, shown }) => {
    if (setup.lambda < smokeLambda(design, setup.rpm) - 1e-9) return t('Паливу бракує повітря: справжній дизель тут чадить, а модель сажі не рахує.');
    if (shown?.record.diesel?.ignition != null && shown.record.sums.burnt < 0.97) return t('До відкриття випуску згоряє {n} % палива.', { n: fmt(shown.record.sums.burnt * 100) });
    return t('Повітря завжди стільки ж: дроселя тут немає, момент змінює лише кількість палива.');
  },
};

const compression: DieselControl = {
  key: 'compression',
  label: t('Стиснення'),
  range: (run) => dieselCompressionRange(run.engine),
  value: (run) => run.setup.compression,
  mark: (run) => run.factory.compression,
  text: (value) => fmt(value, 1),
  with: (setup, value) => ({ ...setup, compression: value }),
  note: () => null,
};

const rpm: DieselControl = {
  key: 'rpm',
  label: t('Оберти'),
  range: (run) => ({ ...rpmRange(run.engine), step: RPM_STEP }),
  value: (run) => run.setup.rpm,
  mark: (run) => run.factory.rpm,
  text: (value) => t('{rpm} об/хв', { rpm: fmt(value) }),
  with: (setup, value) => ({ ...setup, rpm: value as CrankRpm }),
  note: () => t('Двигун прогрітий. Холодного пуску модель не рахує.'),
};

const pilot: DieselControl = {
  key: 'pilot',
  label: t('Пілотна порція'),
  options: [t('Без неї'), t('Є')],
  range: () => ({ from: 0, to: 1, step: 1 }),
  value: (run) => (run.setup.pilot ? 1 : 0),
  mark: () => null,
  text: (value) => (value ? t('Є') : t('Без неї')),
  with: (setup, value) => ({ ...setup, pilot: value === 1 }),
  note: (run) => {
    if (run.setup.pilot && !run.opensTwice) return t('Насос справжнього двигуна двічі за цикл не впорскує: це лише приклад.');
    return run.setup.pilot ? t('Крапля палива займається першою, тож головна порція потрапляє вже у вогонь і не спалахує вся разом. Найкраще це видно на малих обертах.') : t('Усе паливо чекає, а тоді те, що встигло випаруватися, згоряє все відразу.');
  },
};

export const DIESEL_CONTROLS: readonly DieselControl[] = [start, lambda, pilot, compression, rpm];
