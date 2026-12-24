// The page of brakes that share the work with motors, on the Tesla Model 3 (docs/research/brakes.md §7), against the
// Prius XW30. The Tesla's regeneration and discs are its owner's manual's, the pairs its callipers are bled in its service
// manual's; that its pedal is hydraulic is press. Toyota's
// own description of the Prius's brake control (2010 Prius, New Car Features) was read for the research and stands
// nowhere open; Toyota's launch pack says that the system co-ordinates the two brakes, the recall notice filed with
// Japan's ministry names the accumulator, and a trade magazine shows the simulator on the model before it.
// English: src/i18n/en/brakes-blended.ts.

import { t } from '../../i18n/t.ts';
import { G, MetresPerS, Radians } from '../../shared/units.ts';
import { roadLoadCoeffs, roadLoadN } from '../../vehicle/road-load.ts';
import { brakeCarOf } from '../brake-cars.ts';
import type { BrakeArticle } from '../brakes.ts';
import { carBodyById } from '../car-bodies.ts';
import { figure } from './figures.ts';

/** A calm stop in a town, g, and the speed it is told for, km/h. */
const CALM = { g: 0.2, kmh: 100 } as const;

/** What the motors take from the wheels to slow the car so, kW: the air and the rolling tyres do their part unasked. */
export function calmPowerKw(): number {
  const car = carBodyById('tesla-model-3-lr-awd')!;
  const v = CALM.kmh / 3.6;
  return ((brakeCarOf(car).massKg * G * CALM.g - roadLoadN(roadLoadCoeffs(car), MetresPerS(v), Radians(0))) * v) / 1000;
}

export const BLENDED_ARTICLE: BrakeArticle = {
  lead: () => t('Мотор, що крутить колеса, може їх і гальмувати: тоді він стає генератором і повертає енергію в батарею. Колодкам лишається те, чого він не взяв.'),
  how: () =>
    t('Самими моторами не обійтися. Повна або холодна батарея приймає мало, мотор гальмує слабко, коли авто майже стоїть, а під час екстреного гальмування потрібно більше, ніж він може. Тому поруч завжди стоять звичайні диски. Лишається питання, хто ділить роботу між мотором і колодками. Тут є два підходи: у Tesla це робить водій двома педалями, а в Prius — електроніка, схована за однією педаллю.'),
  pros: [
    () => t('енергія повертається в батарею, а не гріє диски'),
    () => t('колодки й диски стираються повільніше'),
    () => t('за спокійної їзди досить однієї педалі газу'),
  ],
  cons: [
    () => t('повна чи холодна батарея бере менше, і мотор гальмує слабше'),
    () => t('диски рідко працюють, тож ржавіють'),
    () => t('якщо силу ділить електроніка, водій не має помічати, коли мотор передає роботу колодкам'),
  ],
  why: () => t('У цієї Model 3 мотор стоїть на кожній осі, а самі гальма звичайні: диски, скоби й рідина. На ній легко відокремити одне від одного.'),
  car: () =>
    t('Рекуперація прив’язана до педалі газу: водій відпускає її, і мотори сповільнюють авто. Щоб спокійно гальмувати на {g} g зі {v} км/год, вони мають забирати в коліс близько {kw} кВт, а ще трохи допомагає опір повітря. Педаль гальма окрема й гідравлічна: зусилля ноги доходить до колодок через рідину, а підсилює його електромотор. Цей мотор може притиснути колодки й сам: у режимі «Hold», коли авто зупинилося, або коли рекуперації бракує, якщо водій увімкнув налаштування «Apply Brakes When Regenerative Braking is Limited». ABS діє на всі чотири колеса, а електронний розподіл стримує задню вісь.', { g: figure(CALM.g, 1), v: figure(CALM.kmh), kw: figure(calmPowerKw()) }),
  more: [
    {
      title: () => t('А як у Prius'),
      text: () =>
        t('У Toyota Prius третього покоління (XW30) нога до колодок не дістає: це і є гальма по дроту. За педаллю стоїть симулятор ходу: ця пружина лише відтворює відчуття звичайних гальм. Тиск створюють насос і гідроакумулятор. Блок керування визначає, як сильно хоче загальмувати водій, замовляє це гальмування моторові й дізнається, скільки той справді дав. Решту він додає колодками: сила колодок — це потрібна сила мінус та, яку справді дала рекуперація. Якщо електроніка відмовить, клапани відкриють прямий шлях від педалі до скоб. Так це описує сервісна документація Toyota.'),
    },
  ],
  verify: () => t('Tesla публікує розміри дисків, але не розміри поршнів і не радіуси, тож розподіл сили між осями тут — оцінка. Не пише вона й про те, як розділено контури. У моделі вони діагональні, бо за сервісною інструкцією скоби прокачують парами навхрест. Про гідравлічну педаль пише преса, а не Tesla, і чи стоїть там саме Bosch iBooster, ми не звірили. Consumer Reports випробував гальма Model 3 ще до того, як з’явилася повнопривідна версія, тож його авто було, найімовірніше, задньопривідним. Документа Toyota про гальма Prius у відкритому доступі немає, тому посилання нижче підтверджують опис лише частково.'),
  others: [() => t('Toyota Prius XW30: рекуперація й колодки за однією педаллю')],
  seeAlso: [{ href: '#/gearboxes/power-split', label: () => t('Привід Toyota Prius із двома моторами') }],
};
