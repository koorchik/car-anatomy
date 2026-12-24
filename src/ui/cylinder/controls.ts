// The controls of the page: what each sets, how it reads and what it has to say. The panel has them all, a phone's dash those
// of the demonstration open (control.ts draws them). Pure: the test 'no control is dead' moves each and looks at the figures.

import { OCTANE_CHECKED } from '../../combustion/knock.ts';
import { FUELS } from '../../designer/fuels.ts';
import { t } from '../../i18n/t.ts';
import type { BarGauge, CrankDegrees, CrankRpm, Millimetres } from '../../shared/units.ts';
import type { PageControl } from './kind.ts';
import type { CylinderRun } from './run.ts';
import { BOOST, compressionRange, EVENTS, lambdaRange, LIFT, PETROLS, rpmRange, RPM_STEP, SPARK_FROM, SPARK_TO, THROTTLE, type CylinderSetup, type LiftKey, type ValveKey } from './setup.ts';
import { angleText, bar, eventText, fmt, jetsCaption } from './words.ts';

export type ControlSpec = PageControl<CylinderSetup, CylinderRun>;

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
  range: (run) => compressionRange(run.engine),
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
  range: (run) => lambdaRange(run.engine),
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
    return sparks && sparks.limit === null ? t('Стуку тут немає, тож між бензинами різниці не видно: вище октанове число лише відсуває стук.') : null;
  },
};

const direct: ControlSpec = {
  key: 'direct',
  label: t('Куди впорскувати'),
  options: [t('у канал'), t('у циліндр')],
  range: () => ({ from: 0, to: 1, step: 1 }),
  value: (run) => Number(run.setup.direct),
  mark: () => null,
  text: (value) => (value ? t('у циліндр') : t('у канал')),
  with: (setup, value) => ({ ...setup, direct: value === 1 }),
  note: (run) => (run.carburettor && !run.setup.direct ? t('У самого цього двигуна карбюратор: паливо потрапляє в канал разом із повітрям.') : null),
};

/** Richer than this the pre-chamber of the measured engine helped less and less, and the model's as much as ever. */
const TOO_RICH = 0.95;
const prechamber: ControlSpec = {
  key: 'prechamber',
  label: t('Чим підпалювати'),
  options: [t('свічка'), t('передкамера')],
  range: () => ({ from: 0, to: 1, step: 1 }),
  value: (run) => Number(run.setup.prechamber),
  mark: () => null,
  text: (value) => (value ? t('передкамера') : t('свічка')),
  with: (setup, value) => ({ ...setup, prechamber: value === 1 }),
  note: ({ setup }) => {
    if (!setup.prechamber) return null;
    return setup.lambda < TOO_RICH ? `${jetsCaption()} ${t('З багатою сумішшю справжня передкамера допомагає мало, а в цій моделі — забагато.')}` : jetsCaption();
  },
};

const rpm: ControlSpec = {
  key: 'rpm',
  label: t('Оберти'),
  range: (run) => ({ ...rpmRange(run.engine), step: RPM_STEP }),
  value: (run) => run.setup.rpm,
  mark: (run) => run.factory.rpm,
  text: (value) => t('{rpm} об/хв', { rpm: fmt(value) }),
  // The engine's own valves go with its revs and its throttle: its phasers move by themselves.
  with: (setup, value, run) => run.drivenAt(setup, { rpm: value as CrankRpm }),
  note: () => null,
};

/** Less than this in front of the valves the slider does not offer. */
const LEAST_INLET = 0.3e5;

const throttle: ControlSpec = {
  key: 'throttle',
  label: t('Дросель'),
  ends: [t('прикрито'), t('відкрито')],
  range: (run) => {
    const open = run.inletAt({ ...run.setup, throttle: 1 });
    return { ...THROTTLE, from: open ? Math.max(THROTTLE.from, Math.ceil((100 * LEAST_INLET) / open) / 100) : THROTTLE.from };
  },
  value: (run) => run.setup.throttle,
  mark: () => 1,
  text: (value, run) => {
    const inlet = run.inletAt({ ...run.setup, throttle: value });
    return inlet === null ? '' : t('{p} перед клапанами', { p: bar(inlet, 2) });
  },
  with: (setup, value, run) => run.drivenAt(setup, { throttle: value }),
  note: (run) => {
    const inlet = run.inletAt(run.setup);
    const boost = run.boostAt(run.setup);
    if (inlet === null || run.setup.throttle < 1 || inlet < 1.07e5 * (1.013 + boost)) return null;
    if (boost > 0) return t('Тиск понад наддув замінює те, що в справжньому двигуні додають хвилі в трубах: самих хвиль у моделі немає.');
    return t('Наддуву тут немає. Тиск понад атмосферний замінює те, що в справжньому двигуні додають хвилі в трубах: самих хвиль у моделі немає.');
  },
};

const boost: ControlSpec = {
  key: 'boost',
  label: t('Наддув'),
  range: () => BOOST,
  value: (run) => run.boostAt(run.setup),
  mark: (run) => (run.boosted ? run.boostAt({ ...run.setup, boost: null }) : null),
  text: (value) => (value === 0 ? t('немає') : t('+{p} бар', { p: fmt(value, 2) })),
  with: (setup, value) => ({ ...setup, boost: value as BarGauge }),
  note: (run) => {
    if (run.boostAt(run.setup) === 0) return null;
    if (run.boosted && !run.turbocharged) return t('Нагнітач крутиться від колінвала. Роботу на це тут не відраховано.');
    if (run.boosted) return t('Тиск перед турбіною й тепло, яке інтеркулер лишає в повітрі, — з моделі потужності цього двигуна.');
    return `${t('Сам цей двигун наддуву не має.')} ${t('Турбіна тримає у вихлопі такий самий тиск, як дає на впуску; повітря після неї охолоджено.')}`;
  },
};

const valveEvent = (key: ValveKey, onDial: 'intake' | 'exhaust', centre: 'top' | 'bottom', label: string): ControlSpec => ({
  key,
  onDial,
  label,
  range: () => ({ ...EVENTS[key], step: 1 }),
  value: (run) => run.setup[key],
  mark: (run) => run.gearAt(run.setup).valves[key],
  text: (value) => eventText(value, centre),
  with: (setup, value) => ({ ...setup, [key]: value as CrankDegrees }),
  note: () => null,
});

const valveLift = (key: LiftKey, label: string): ControlSpec => ({
  key,
  label,
  range: (run) => ({ ...LIFT, to: Math.min(LIFT.to, Math.ceil(run.factory[key] * 1.3)) }),
  value: (run) => run.setup[key],
  mark: (run) => run.gearAt(run.setup).valves[key],
  text: (value) => t('{n} мм', { n: fmt(value, 1) }),
  with: (setup, value) => ({ ...setup, [key]: value as Millimetres }),
  note: () => null,
});

export const CONTROLS: readonly ControlSpec[] = [
  spark,
  throttle,
  boost,
  compression,
  fuel,
  direct,
  lambda,
  prechamber,
  rpm,
  valveEvent('exhaustOpens', 'exhaust', 'bottom', t('Випуск відкривається')),
  valveEvent('exhaustCloses', 'exhaust', 'top', t('Випуск закривається')),
  valveEvent('intakeOpens', 'intake', 'top', t('Впуск відкривається')),
  valveEvent('intakeCloses', 'intake', 'bottom', t('Впуск закривається')),
  valveLift('exhaustLift', t('Підйом випускних')),
  valveLift('intakeLift', t('Підйом впускних')),
];
