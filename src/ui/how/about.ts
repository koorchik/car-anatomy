// «About the route», the right panel of «How a car works»: which car it is, that it is a model, and where each number
// of the steps' words comes from (figures.ts). The derivations come with the 3D's chunk, which has the car's records;
// until then the panel has its first part only.

import { numberLocale } from '../../i18n/locale.ts';
import { t } from '../../i18n/t.ts';
import { STOP_FROM, TYRE_PRESSURE, type HowFigures } from './figures.ts';

const num = (value: number, digits = 0): string => value.toLocaleString(numberLocale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Each step with a number in its words: the words and how the number came about. */
export function whereFrom(f: HowFigures): Array<{ words: string; from: string }> {
  return [
    {
      words: t('одна крапля пального'),
      from: t('За один робочий хід на повному газі циліндр бере близько {ml} мл бензину. Крапля води з піпетки — приблизно 0,05 мл. Наповнення циліндра повітрям — оцінка.', { ml: num(f.fuel * 1000, 2) }),
    },
    {
      words: t('дві тисячні секунди'),
      from: t('Дев\'ять десятих суміші згоряє за 37° повороту колінвала. На 3000 об/хв це {ms} мс. Кут — оцінка.', { ms: num(f.burn, 1) }),
    },
    {
      words: t('три таких авто'),
      from: t('На піку газ тисне приблизно на 65 бар сильніше за повітря знадвору. На поршень такого діаметра це сила, з якою важать {cars} таких авто з водієм. Тиск — оцінка.', { cars: num(f.carsOnPiston, 1) }),
    },
    {
      words: t('12 обертів і трохи більше ніж три'),
      from: t('Число першої передачі, помножене на число головної передачі, дає {first}, число п\'ятої — {fifth}.', { first: num(f.turns.first, 1), fifth: num(f.turns.fifth, 2) }),
    },
    {
      words: t('майже 9 метрів'),
      from: t('Зовнішнє колесо їде по колу, радіус якого більший на відстань між колесами, тож різниця дорівнює 2π на цю відстань: {m} м. Сам радіус повороту на неї не впливає.', { m: num(f.outerFurther, 2) }),
    },
    {
      words: t('листівка'),
      from: t('На колесо припадає чверть ваги. Якщо в шині {bar} бар, дороги торкається близько {cm} см², а листівка А6 має 155 см². Тиск — оцінка.', { bar: num(TYRE_PRESSURE, 1), cm: num(f.patchCm2) }),
    },
    {
      words: t('півтора літра води'),
      from: t('Енергія авто масою {kg} кг на {v} км/год нагріває від 20 до 100 °C {l} л води.', { kg: num(f.mass), v: num(STOP_FROM), l: num(f.boiled, 2) }),
    },
    {
      words: t('на снігу втричі довша'),
      from: t('У моделі сайту сніг тримає шину в {times} раза слабше, ніж сухий асфальт, і в стільки ж разів довша зупинка.', { times: num(f.snowLonger, 1) }),
    },
  ];
}

/** Where the controls of the first six steps stand in for something else, or show it simpler than it is. */
export function simplified(): Array<{ words: string; from: string }> {
  return [
    {
      words: t('пів краплі'),
      from: t('Разом із пальним удвічі менше й повітря: заряд той самий, лише половинний. Полум\'я, колір газу й довжину стрілки взято з розрахунку одного циклу цього двигуна на 3000 об/хв. Крапель пораховано наперед одинадцять, і повзунок вибирає найближчу. Коротка стрілка є й наприкінці стискання: стиснутий газ теж тисне на поршень, який іде йому назустріч. Метал перед полум\'ям зроблено прозорим.'),
    },
    {
      words: t('педаль зчеплення'),
      from: t('Авто стоїть на підйомнику, тож замість його ваги задні колеса легко притримують гальма. Увімкнена четверта передача: на ній двигун легше заглушити, ніж на першій. Проміжок біля диска намальовано більшим, ніж він є.'),
    },
    {
      words: t('притримане колесо'),
      from: t('Диференціал ділить оберти між колесами: коли одне стоїть, друге крутиться вдвічі швидше. У цього авто в диференціалі є ще й тертя пластин, тож двигунові доводиться його долати. Коли колесо відпустити, гальмо другого вирівнює їхні оберти.'),
    },
    {
      words: t('усе авто'),
      from: t('На підйомнику двигун повільно крутить колеса на третій передачі: так видно, які з них ведучі. Двигуна тут не чути. Світиться шлях сили від колінвала до цих коліс. На телефоні двигун може не світитися, а частин, про які маршрут не розповідав, може не бути видно.'),
    },
  ];
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const listHtml = (title: string, lines: Array<{ words: string; from: string }>): string =>
  `<h3>${esc(title)}</h3>
    <dl class="how-from">${lines.map(({ words, from }) => `<div><dt>${esc(words)}</dt><dd>${esc(from)}</dd></div>`).join('')}</dl>`;

/** What the runs of steps 7 to 9 are, and what in them is an illustration or left out. */
const onRoad = (): string[] => [
  t('На кроках із шиною, пружиною й гальмами авто їде розрахунковим заїздом: двигун, коробка, підвіска й чотири шини рахуються разом, а сторінка показує записане. Метри до зупинки, швидкість авто й швидкість колеса взято просто із цього запису, і в уповільненні вони ті самі.'),
  t('Світіння диска — ілюстрація: воно тим яскравіше, чим більше тепла гальмо забрало за заїзд. Справжній диск від однієї зупинки з 50 км/год лише теплішає. Коли колеса стали, диск майже не гріється: тепло йде в шину й дорогу.'),
  t('Без амортизатора в моделі лишаються два відсотки його сили. Горб, газ і швидкості вибрали ми самі. ABS модель не має, хоча майже кожне сучасне авто її має.'),
];

export const whereFromHtml = (f: HowFigures): string =>
  `${listHtml(t('Звідки числа'), whereFrom(f))}
    ${listHtml(t('Що спрощено'), simplified())}
    <h3>${esc(t('Заїзди на дорозі'))}</h3>
    ${onRoad().map((p) => `<p>${esc(p)}</p>`).join('')}`;
