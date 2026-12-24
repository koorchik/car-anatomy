// Demonstration 15, dogs and the drum (gearbox plan, demonstrations): captions that follow the scripted run's phase,
// every figure from the model at that moment. The drum turns one detent, the forks follow its tracks, only the next
// gear can come; the shift up is a flat shift on the ignition cut, and the dogs clunk harder the bigger Δω.

import type { SequentialControl } from '../../../drivetrain/control/sequential.ts';
import type { DrivetrainSolver } from '../../../drivetrain/solver.ts';
import { RPM_PER_RAD_S } from '../../../shared/units.ts';
import type { DogKnock } from '../../../vehicle/bike-load.ts';
import { numberLocale } from '../../../i18n/locale.ts';
import { t } from '../../../i18n/t.ts';

const num = (v: number, digits = 0): string => v.toLocaleString(numberLocale, { maximumFractionDigits: digits, minimumFractionDigits: digits });

export interface DemoMoment {
  control: SequentialControl;
  solver: DrivetrainSolver;
  rpm: number;
  kmh: number;
  knock: DogKnock | undefined;
  /** The last knock happened just now. */
  recentKnock: boolean;
  shiftRpm: number;
}

export function demoCaption(m: DemoMoment): { title: string; text: string } {
  const c = m.control;
  const target = c.spec.detents[c.target]!.name;
  if (m.recentKnock && m.knock) {
    return {
      title: t('Кулачки зайшли на {gear}-й', { gear: m.knock.gear }),
      text: t('Різниця швидкостей кулачка й шестерні була {rpm} об/хв. Удар забрав ½·J·Δω² = {j} Дж: швидкості стали однакові за мить, і цей стук чути. Що більша Δω, то він гучніший.', { rpm: num(m.knock.slip * RPM_PER_RAD_S), j: num(m.knock.energyJ, 2) }),
    };
  }
  if (c.busy && c.phase === 'cut') {
    return {
      title: t('{from}→{to}: відсічка запалювання', { from: c.name, to: target }),
      text: t('Зчеплення не чіпаємо. Запалювання вимкнено на 50 мс: момент спадає, кулачки виходять із вікон, а барабан за 30 мс повертається на одну позицію. Його доріжки ведуть пальці вилок: одне кільце йде в середину, інше — на нову передачу.'),
    };
  }
  if (c.busy) {
    return {
      title: t('{from}→{to}: зчеплення вичавлене', { from: c.name, to: target }),
      text: t('З нейтралі першу вмикають, вичавивши зчеплення. Первинний вал ще крутиться, тож кулачки першої все одно клацають, але тихо: маса, що крутиться разом із валом, мала.'),
    };
  }
  if (c.phase === 'launch' || c.phase === 'closing') {
    return {
      title: t('Рушання на першій'),
      text: t('Зчеплення ковзає й тримає двигун на {rpm} об/хв, доки мотоцикл не набере швидкість. Далі воно замикається й більше не знадобиться: вгору перемикаємо без нього.', { rpm: num(m.rpm) }),
    };
  }
  const gear = c.name;
  if (gear === c.spec.detents[c.spec.detents.length - 1]!.name) {
    return {
      title: t('Четверта, остання на барабані'),
      text: t('Далі барабан не провернеться: доріжки скінчилися. {kmh} км/год на {rpm} об/хв. Щоб повернутися на першу, треба пройти всі передачі по черзі.', { kmh: num(m.kmh), rpm: num(m.rpm) }),
    };
  }
  return {
    title: t('Розгін на {gear}-й', { gear }),
    text: t('Повний газ: {kmh} км/год, {rpm} об/хв. На {shift} об/хв мотоцикліст штовхне важіль угору, і барабан переведе вилки лише на сусідню передачу.', { kmh: num(m.kmh), rpm: num(m.rpm), shift: num(m.shiftRpm) }),
  };
}
