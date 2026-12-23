// The controls of the page: what each sets, how it reads and what it has to say. The panel has them all, a phone's dash those
// of the demonstration open (control.ts draws them). Pure: the test 'no control is dead' moves each and looks at the figures.

import { OCTANE_CHECKED } from '../../combustion/knock.ts';
import { FUELS } from '../../designer/fuels.ts';
import { t } from '../../i18n/t.ts';
import type { CrankDegrees, CrankRpm } from '../../shared/units.ts';
import type { CylinderRun } from './run.ts';
import { COMPRESSION, LAMBDA, PETROLS, rpmRange, RPM_STEP, SPARK_FROM, SPARK_TO, type CylinderSetup } from './setup.ts';
import { angleText, fmt } from './words.ts';

export type ControlKey = 'spark' | 'compression' | 'lambda' | 'fuel' | 'rpm';

export interface ControlSpec {
  key: ControlKey;
  label: string;
  /** Words at the ends of the slider. */
  ends?: readonly [string, string];
  /** The fuels' names in place of a slider; the value is then a place in this list. */
  options?: readonly string[];
  range(run: CylinderRun): { from: number; to: number; step: number };
  /** Of the setup asked for; the spark's while the page keeps finding it is the one on show. */
  value(run: CylinderRun): number;
  /** Pointed at over the slider: the best spark, any other's own value as the engine left the factory. */
  mark(run: CylinderRun): number | null;
  text(value: number): string;
  with(setup: CylinderSetup, value: number): CylinderSetup;
  /** What the control has to say at this setup: a limit of the model, or why it changes nothing. */
  note(run: CylinderRun): string | null;
}

const spark: ControlSpec = {
  key: 'spark',
  label: t('Іскра'),
  ends: [t('раніше'), t('пізніше')],
  range: () => ({ from: SPARK_FROM, to: SPARK_TO, step: 1 }),
  value: (run) => (typeof run.setup.spark === 'number' ? run.setup.spark : run.spark),
  mark: ({ sparks }) => sparks?.best ?? null,
  text: angleText,
  with: (setup, value) => ({ ...setup, spark: value as CrankDegrees }),
  note: ({ sparks, shown }) => {
    if (!sparks || !shown) return null;
    if (sparks.limit === null) return t('Стуку тут немає за жодної іскри.');
    if (sparks.hopeless) return t('Тут стукає за будь-якої іскри: забагато тиску для цього палива.');
    if (sparks.limit > sparks.most) return t('Найбільше роботи дала б іскра {most}, але раніше за {limit} починається стук.', { most: angleText(sparks.most), limit: angleText(sparks.limit) });
    return t('Раніше за {limit} починається стук.', { limit: angleText(sparks.limit) });
  },
};

const compression: ControlSpec = {
  key: 'compression',
  label: t('Стиснення'),
  range: () => COMPRESSION,
  value: (run) => run.setup.compression,
  mark: (run) => run.factory.compression,
  text: (value) => fmt(value, 1),
  with: (setup, value) => ({ ...setup, compression: value }),
  note: () => null,
};

const lambda: ControlSpec = {
  key: 'lambda',
  label: t('Суміш'),
  ends: [t('багата'), t('бідна')],
  range: () => LAMBDA,
  value: (run) => run.setup.lambda,
  mark: (run) => run.factory.lambda,
  text: (value) => t('λ {n}', { n: fmt(value, 2) }),
  with: (setup, value) => ({ ...setup, lambda: value }),
  note: ({ shown }) => (shown && shown.record.sums.burnt < 0.97 ? t('Полум’я не встигає: до відкриття випуску згоряє {n} % заряду.', { n: fmt(shown.record.sums.burnt * 100) }) : null),
};

const fuel: ControlSpec = {
  key: 'fuel',
  label: t('Паливо'),
  options: PETROLS.map((id) => FUELS[id].name),
  range: () => ({ from: 0, to: PETROLS.length - 1, step: 1 }),
  value: (run) => PETROLS.indexOf(run.setup.fuel),
  mark: () => null,
  text: (value) => FUELS[PETROLS[value]!].name,
  with: (setup, value) => ({ ...setup, fuel: PETROLS[value]! }),
  note: ({ setup, sparks }) => {
    const { octane } = FUELS[setup.fuel];
    if (octane > OCTANE_CHECKED[1]) return t('Октанове число {n} тут умовне: формулу стуку перевіряли лише від {from} до {to}.', { n: octane, from: OCTANE_CHECKED[0], to: OCTANE_CHECKED[1] });
    return sparks && sparks.limit === null ? t('Стуку тут немає, тож між бензинами різниці не видно: октан лише відсуває стук.') : null;
  },
};

const rpm: ControlSpec = {
  key: 'rpm',
  label: t('Оберти'),
  range: (run) => ({ ...rpmRange(run.engine), step: RPM_STEP }),
  value: (run) => run.setup.rpm,
  mark: (run) => run.factory.rpm,
  text: (value) => t('{rpm} об/хв', { rpm: fmt(value) }),
  with: (setup, value) => ({ ...setup, rpm: value as CrankRpm }),
  note: () => null,
};

export const CONTROLS: readonly ControlSpec[] = [spark, compression, fuel, lambda, rpm];
