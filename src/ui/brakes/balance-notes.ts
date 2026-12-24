// What the balance scene of each page has to tell of its own car, under the figures of the left panel. Every number is
// worked out here from the car and its split; only the words belong to a page.

import { axleLoads, criticalDecelG, type BrakeCar } from '../../brakes/balance.ts';
import { tyreGrip } from '../../brakes/grip.ts';
import type { BrakePageId } from '../../data/brake-links.ts';
import type { PageBalance } from '../../data/brakes.ts';
import { t } from '../../i18n/t.ts';
import type { CarBody } from '../../vehicle/car.ts';
import { esc, inG, num, splitLabel } from './words.ts';

interface Note {
  title: string;
  text: string;
  small?: string;
}

/** The share of the weight left on the rear axle at `z`, 0 to 1. */
export function rearShareAt(car: BrakeCar, z: number): number {
  const { front, rear } = axleLoads(car, z);
  return rear / (front + rear);
}

const NOTES: Readonly<Record<BrakePageId, (page: PageBalance, car: BrakeCar, body: CarBody) => Note>> = {
  // Where the GT4's split comes from: the other car's curve.
  fixed: ({ twin, frontForceShare }, car) => ({
    title: t('Чому задні гальма завеликі'),
    text: t('Гальма прийшли з важчого ззаду {twin}: журнал auto motor und sport пише про «Eins-zu-eins-Adaption aus dem GT3» і що «die Hinterachsbremse ist im Verhältnis eigentlich zu groß», тобто задні гальма для цього авто насправді завеликі.', { twin: esc(twin!.name) }),
    small: t('Далі рахуємо ми, а не Porsche: розподіл {split}, ідеальний для {twin} на {at}, у цього авто ідеальний уже на {own}. Пунктир на графіку — ідеальна крива {twin}.', { split: splitLabel(frontForceShare), twin: esc(twin!.name), at: inG(twin!.idealAtG), own: inG(criticalDecelG(car, frontForceShare)) }),
  }),
  floating: ({ frontForceShare, tyre }, car, body) => ({
    title: t('Чому задню вісь доводиться стримувати'),
    text: t('Гальма ділять силу {split} завжди, а ідеально це лише на {own}. Шини, які авто носило тоді, за оцінкою сайту тримають на гальмуванні {grip}, тож на сильному гальмуванні першою зривається задня вісь. Тут допомагає клапан у задньому контурі або ABS: спробуйте регулятор у «Налаштувати».', { split: splitLabel(frontForceShare), own: inG(criticalDecelG(car, frontForceShare)), grip: inG(tyreGrip(body, tyre, 'dry').mu) }),
    small: t('Омологаційна форма FISA каже, що регулятор гальмівної сили у M3 є, але не пояснює, що це за пристрій і з якого тиску він діє.'),
  }),
  drum: ({ tyre }, car, body) => {
    const { mu } = tyreGrip(body, tyre, 'dry');
    return {
      title: t('Задні колеса майже нічого не важать'),
      text: t('Авто коротке й високе: база {base} м, а центр мас на висоті {height} м. На {grip} — стільки на гальмуванні, за оцінкою сайту, тримають шини тих років — без вантажу на задніх колесах лишається тільки {n} % ваги. Загальмувати ними майже нічого, і підсилювач допомагає лише переднім.', { base: num(car.wheelbaseM, 2), height: num(car.cgHeightM, 2), grip: inG(mu), n: num(100 * rearShareAt(car, mu)) }),
      small: t('Висота центра мас — оцінка, як і розподіл сили.'),
    };
  },
  blended: ({ tyre }, car, body) => {
    const { mu } = tyreGrip(body, tyre, 'dry');
    return {
      title: t('Мотори тут не гальмують'),
      text: t('Сцена рахує лише колодки. У справжньої Tesla мотори сповільнюють авто ще до педалі гальма, щойно водій відпускає педаль газу: це показує сцена «Рекуперація».'),
      small: t('Батарея лежить у підлозі, і центр мас низький: {height} м. Тому навіть на {grip} на задніх колесах лишається {n} % ваги.', { height: num(car.cgHeightM, 2), grip: inG(mu), n: num(100 * rearShareAt(car, mu)) }),
    };
  },
};

export function balanceNotesHtml(id: BrakePageId, page: PageBalance, car: BrakeCar, body: CarBody): string {
  const { title, text, small } = NOTES[id](page, car, body);
  return `<h3>${title}</h3>
      <p>${text}</p>${small ? `
      <p class="brk-note">${small}</p>` : ''}`;
}
