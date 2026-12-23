// The page of brakes that share the work with motors, on the Tesla Model 3 (docs/research/brakes.md §7), against the
// Prius XW30. The Tesla's regeneration and discs are its owner's manual's, the pairs its callipers are bled in its service
// manual's; that its pedal is hydraulic is press. Toyota's
// own description of the Prius's brake control (2010 Prius, New Car Features) was read for the research and stands
// nowhere open; Toyota's launch pack says that the system co-ordinates the two brakes, the recall notice filed with
// Japan's ministry names the accumulator, and a trade magazine shows the simulator on the model before it.
// English: src/i18n/en/brakes-blended.ts.

import { t } from '../../i18n/t.ts';
import { G } from '../../vehicle/constants.ts';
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
  return ((brakeCarOf(car).massKg * G * CALM.g - roadLoadN(roadLoadCoeffs(car), v, 0)) * v) / 1000;
}

export const BLENDED_ARTICLE: BrakeArticle = {
  lead: () => t('Мотор, що крутить колеса, може їх і гальмувати: тоді він стає генератором і повертає енергію в батарею. Колодкам лишається те, чого він не взяв.'),
  how: () =>
    t('Самими моторами не обійтися. Повна або холодна батарея приймає мало, майже на місці мотор гальмує слабко, а в екстреному гальмуванні потрібно більше, ніж він може. Тому поруч завжди стоять звичайні диски. Лишається питання, хто ділить роботу між мотором і колодками. Тут є два підходи: у Tesla це робить водій двома педалями, у Prius — електроніка за однією.'),
  pros: [
    () => t('енергія повертається в батарею, а не гріє диски'),
    () => t('колодки й диски стираються повільніше'),
    () => t('у спокійній їзді досить однієї педалі газу'),
  ],
  cons: [
    () => t('повна чи холодна батарея бере менше, і мотор гальмує слабше'),
    () => t('диски рідко працюють, тож ржавіють'),
    () => t('якщо силу ділить електроніка, водій не має помічати, коли мотор передає роботу колодкам'),
  ],
  why: () => t('У цієї Model 3 мотор стоїть на кожній осі, а самі гальма звичайні: диски, скоби й рідина. На ній легко відокремити одне від другого.'),
  car: () =>
    t('Рекуперація прив’язана до педалі газу: водій відпускає її, і мотори сповільнюють авто. Щоб спокійно гальмувати на {g} g зі {v} км/год, вони мають забирати в коліс близько {kw} кВт, а ще трохи допомагає опір повітря. Педаль гальма окрема й гідравлічна: зусилля ноги доходить до колодок через рідину, а підсилює його електромотор. ABS діє на всі чотири колеса, а електронний розподіл стримує задню вісь.', { g: figure(CALM.g, 1), v: figure(CALM.kmh), kw: figure(calmPowerKw()) }),
  more: [
    {
      title: () => t('А як у Prius'),
      text: () =>
        t('У Toyota Prius третього покоління (XW30) нога до колодок не дістає: це і є гальма за проводом. За педаллю стоїть симулятор ходу, пружина, яка лише повторює відчуття звичайних гальм, а тиск готують насос і акумулятор. Блок керування рахує, скільки гальмування просить водій, замовляє його моторові й дізнається, скільки той справді дав. Решту він додає колодками: сила колодок дорівнює запитаній мінус справжня рекуперація. Якщо електроніка відмовить, клапани відкриють прямий шлях від педалі до скоб. Так це описує сервісна документація Toyota.'),
    },
  ],
  verify: () => t('Tesla публікує розміри дисків, але не поршнів і не радіусів, тож розподіл сили між осями тут — оцінка. Не пише вона й про те, як розділено контури. У моделі вони діагональні, бо за сервісною інструкцією скоби прокачують парами навхрест. Про гідравлічну педаль пише преса, а не Tesla, і чи стоїть там саме Bosch iBooster, ми не звірили. Consumer Reports зупиняв Model 3 ще до того, як з’явилася повнопривідна, тож його авто було, найімовірніше, задньопривідним. Документа Toyota про гальма Prius у відкритому доступі немає, тому посилання нижче підтверджують опис лише частинами.'),
  others: [() => t('Toyota Prius XW30: рекуперація й колодки за однією педаллю')],
  seeAlso: [{ href: '#/gearboxes/power-split', label: () => t('Привід Toyota Prius із двома моторами') }],
  sources: ['https://service.tesla.com/docs/Model3/ServiceManual/en-us/GUID-242044A0-A455-4E05-A408-E9702C8BB268.html', 'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Prius-gen3-UK-launch-pack-2009.pdf', 'https://www.mlit.go.jp/common/001003914.pdf'],
  secondary: ['https://automotivetechinfo.com/wp-content/uploads/2022/04/Understanding-the-Toyota-Hybrid-Braking-System.pdf'],
};
