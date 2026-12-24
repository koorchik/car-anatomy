// The words of 'Who is first' on a car with a motor on each axle (electric-timeline-scene.ts, stage V8d): the names of
// the three carriers of the torque and what their runs show, read off the records. No DOM.

import { ICE_AT_S, END_S, lagOf, type Actuator, type ElectricTimelineFacts, type IcyWheel } from '../../../drive-layout/electric-timeline.ts';
import type { DrivelineSetup } from '../../../drive-layout/edit-driveline.ts';
import { t } from '../../../i18n/t.ts';
import { num } from '../words.ts';
import { KMH_PER_MPS } from '../../../shared/units.ts';


const NAMES: Readonly<Record<Actuator, () => string>> = {
  motor: () => t('Мотор'),
  plates: () => t('Диски PTM'),
  coupling: () => t('Ел. муфта'),
};

export const actuatorName = (who: Actuator): string => NAMES[who]();
export const ms = (s: number): string => t('{n} мс', { n: num(1000 * s) });
export const actuatorChip = (who: Actuator, setup: DrivelineSetup): string => `${actuatorName(who)}, ${ms(lagOf(who, setup))}`;

/** What one run shows, for a column of the table. */
export function factTexts(f: ElectricTimelineFacts): { pick: string; slip: string; spun: string; gain: string } {
  const whole = END_S - ICE_AT_S;
  return {
    pick: f.pickS === null ? '—' : ms(f.pickS),
    slip: num(KMH_PER_MPS * f.peakSlip),
    spun: f.spunS > whole - 0.02 ? t('досі') : ms(f.spunS),
    gain: `+${num(KMH_PER_MPS * f.gain, 1)}`,
  };
}

/** What happened, in one or two sentences. `took`: the other axle had something to take over. */
export function timelineResult(wheel: IcyWheel, facts: Readonly<Record<Actuator, ElectricTimelineFacts>>, took: boolean): string {
  const slip = (who: Actuator): string => num(KMH_PER_MPS * facts[who].peakSlip);
  if (facts.motor.peakSlip < 0.3) return t('Це колесо отримує менше, ніж тримає навіть лід, тож під ним нічого не змінюється. Дайте його осі більше: поділом «За навантаженням» або моментом її мотора.');
  const spins = t('Обід на льоду обганяє дорогу щонайбільше на {a} км/год із мотором, на {b} з дисками PTM і на {c} з муфтою.', { a: slip('motor'), b: slip('plates'), c: slip('coupling') });
  if (!took) return `${spins} ${t('Друга вісь не бере нічого: так вирішує вибрана програма, а не запізнення.')}`;
  const v = { a: factTexts(facts.motor).pick, b: factTexts(facts.plates).pick, c: factTexts(facts.coupling).pick };
  const picks = wheel === 2 ? t('Передня вісь підхоплює тягу через {a} з мотором, {b} з дисками PTM і {c} з муфтою.', v) : t('Задня вісь підхоплює тягу через {a} з мотором, {b} з дисками PTM і {c} з муфтою.', v);
  return `${picks} ${spins}`;
}
