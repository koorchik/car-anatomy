// The diesel's demonstration: air alone gets hot, the fuel waits, it lights by itself, and half of it burns just as well.
// Its words claim only what tests/cylinder-diesel.test.ts holds for every diesel the page walks through. Pure.

import { t } from '../../i18n/t.ts';
import { signedAngle } from '../../scene/cylinder/moment.ts';
import type { CrankDegrees } from '../../shared/units.ts';
import { delayText, riseText } from './diesel-figures.ts';
import type { DieselCycle, DieselRun } from './diesel-run.ts';
import { startOf, type DieselSetup } from './diesel-setup.ts';
import { exhaustChange, workChange } from './figures.ts';
import type { PageDemo } from './kind.ts';
import { angleText, bar, celsius, fmt, percent } from './words.ts';

/** Every step but the last watches one injection, so that the wait is all there is to see. */
const plain = (): Partial<DieselSetup> => ({ pilot: false });
const startsAt = (run: DieselRun): number => startOf(run, run.setup);
/** Where the fuel lights; until the cycle is there, about where it will. */
const lightsAt = (run: DieselRun): number => run.shown?.record.diesel?.ignition ?? startsAt(run) + 6;

/** The record's sample at an angle. */
const sampleOf = ({ record }: DieselCycle, angle: number): number => (Math.round(angle / record.step) + record.samples) % record.samples;
const fuelOf = ({ record }: DieselCycle): string => t('{n} мг', { n: fmt(record.sums.fuel * 1e6) });
const waited = (c: DieselCycle): string => delayText(c.record) ?? t('весь цикл');

export const DIESEL_DEMO: PageDemo<DieselSetup, DieselRun> = {
  id: 'diesel',
  title: t('Дизель: вогонь без свічки'),
  controls: ['start', 'lambda', 'pilot'],
  steps: [
    {
      title: t('Повітря розжарюється'),
      text: t('Дизель вдихає лише повітря, без палива. Стискає він його значно сильніше, ніж бензиновий двигун, тож повітря стає гарячішим, ніж треба, щоб паливо зайнялося само.'),
      setup: plain,
      along: (run) => ({ from: -180, to: startsAt(run) - 0.5, loop: false, pace: 0.5 }),
      draws: true,
      closeUp: false,
      found: (run, c) => {
        const i = sampleOf(c, startsAt(run));
        return t('Перед упорскуванням у циліндрі {p} і {t}.', { p: bar(c.record.pressure[i]!), t: celsius(c.record.freshTemperature[i]!) });
      },
    },
    {
      title: t('Паливо чекає'),
      text: t('Форсунка впорскує паливо струменями, але воно ще не горить. Краплі мають випаруватися, а пара — змішатися з гарячим повітрям і нагрітися.'),
      setup: plain,
      along: (run) => ({ from: startsAt(run) - 3, to: lightsAt(run) + 1, loop: true, pace: 0.03 }),
      closeUp: true,
      still: (run) => (lightsAt(run) - 1) as CrankDegrees,
      found: (run, c) => {
        const { diesel } = c.record;
        if (diesel?.ignition == null) return t('Паливо не спалахнуло.');
        // The last sample before the fire, so that none of it has burnt yet.
        const i = (Math.floor(signedAngle(diesel.ignition) / c.record.step) + c.record.samples) % c.record.samples;
        return t('Упорскування {start}, затримка {wait}. До займання випарувалося {n} впорснутого палива.', {
          start: angleText(startOf(run, c.setup)),
          wait: waited(c),
          n: percent(diesel.vaporised[i]! / Math.max(1e-12, diesel.injected[i]!)),
        });
      },
    },
    {
      title: t('Займається само'),
      text: t('Свічки тут немає. Те, що встигло випаруватися, спалахує все разом, тиск підскакує, і дизель гуркоче. Решта горить уздовж струменів: так швидко, як знаходить повітря.'),
      setup: plain,
      along: (run) => ({ from: startsAt(run) - 2, to: 70, loop: true, pace: 0.12 }),
      closeUp: true,
      still: (run) => (lightsAt(run) + 6) as CrankDegrees,
      found: (_, c) => t('Займання {angle}, вогонь піднімає тиск на {rise}, пік {p} {at}.', { angle: angleText(c.record.diesel?.ignition ?? 0), rise: riseText(c.record), p: bar(c.record.sums.peakPressure), at: angleText(c.record.sums.peakAngle) }),
    },
    {
      title: t('Половина палива горить так само добре'),
      text: t('Повітря стільки ж, палива вдвічі менше. Така бідна бензинова суміш не зайнялася б, а струмінь горить там, де зустрічає повітря. Тому дросель дизелю не потрібен.'),
      setup: (run) => ({ pilot: false, lambda: 2 * run.factory.lambda }),
      against: plain,
      along: (run) => ({ from: startsAt(run) - 2, to: 120, loop: true, pace: 0.2 }),
      closeUp: true,
      still: (run) => (lightsAt(run) + 6) as CrankDegrees,
      found: (_, a, b) =>
        t('{fuel} замість {before}: ККД {e} замість {f}, {w}, {t}.', {
          fuel: fuelOf(a),
          before: fuelOf(b!),
          e: percent(a.record.sums.efficiency),
          f: percent(b!.record.sums.efficiency),
          w: workChange(a, b!),
          t: exhaustChange(a, b!),
        }) + (a.record.sums.efficiency < b!.record.sums.efficiency ? ` ${t('Паливо горить не гірше, але прокачати те саме повітря коштує стільки ж роботи, а палива вдвічі менше.')}` : ''),
    },
  ],
};
