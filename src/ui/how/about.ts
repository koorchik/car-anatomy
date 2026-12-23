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
      from: t('На один спалах на повному газі циліндр бере близько {ml} мл бензину. Крапля води з піпетки — приблизно 0,05 мл. Скільки повітря набирає циліндр — оцінка.', { ml: num(f.fuel * 1000, 2) }),
    },
    {
      words: t('дві тисячні секунди'),
      from: t('Дев\'ять десятих суміші згоряє за 37° повороту колінвала. На 3000 об/хв це {ms} мс. Кут — оцінка.', { ms: num(f.burn, 1) }),
    },
    {
      words: t('три таких авто'),
      from: t('Найсильніше газ тисне одразу після спалаху: приблизно на 65 бар більше, ніж повітря довкола. На поршень такого діаметра це сила, що дорівнює вазі {cars} таких авто з водієм. Тиск — оцінка.', { cars: num(f.carsOnPiston, 1) }),
    },
    {
      words: t('12 обертів і трохи більше ніж три'),
      from: t('Передаточне число першої передачі, помножене на число головної передачі (пари шестерень перед диференціалом), дає {first}. З п\'ятою передачею виходить {fifth}.', { first: num(f.turns.first, 1), fifth: num(f.turns.fifth, 2) }),
    },
    {
      words: t('майже 9 метрів'),
      from: t('Зовнішнє колесо їде по колу, радіус якого більший на відстань між колесами. Тож за повне коло різниця — ця відстань, помножена на 2π: {m} м. Наскільки крутий сам поворот, не має значення.', { m: num(f.outerFurther, 2) }),
    },
    {
      words: t('листівка'),
      from: t('На колесо припадає приблизно чверть ваги авто. Якщо тиск у шині {bar} бар, дороги торкається близько {cm} см² гуми, а листівка А6 має 155 см². Тиск — оцінка.', { bar: num(TYRE_PRESSURE, 1), cm: num(f.patchCm2) }),
    },
    {
      words: t('півтора літра води'),
      from: t('Енергії руху авто масою {kg} кг на швидкості {v} км/год вистачить, щоб нагріти {l} л води від 20 до 100 °C.', { kg: num(f.mass), v: num(STOP_FROM), l: num(f.boiled, 2) }),
    },
    {
      words: t('на снігу втричі довша'),
      from: t('У моделі сайту сніг тримає шину в {times} раза слабше, ніж сухий асфальт, тож і зупинка в стільки ж разів довша.', { times: num(f.snowLonger, 1) }),
    },
  ];
}

/** Where the controls of the first six steps stand in for something else, or show it simpler than it is. */
export function simplified(): Array<{ words: string; from: string }> {
  return [
    {
      words: t('пів краплі'),
      from: t('Разом із пальним удвічі меншає й повітря: суміш така сама, лише її вдвічі менше. Стрілка тим довша, що сильніше тисне газ, а як тиск спадає після спалаху, показано спрощено.'),
    },
    {
      words: t('педаль зчеплення'),
      from: t('Авто висить на підйомнику, і колеса не відчувають його ваги, тож замість неї їх злегка притримують гальма. Увімкнено четверту передачу: на ній двигун легше заглушити, ніж на першій. Проміжок біля диска намальовано більшим, ніж насправді.'),
    },
    {
      words: t('притримане колесо'),
      from: t('Диференціал ділить оберти між колесами: коли одне стоїть, друге крутиться вдвічі швидше. У диференціалі цього авто ще й труться пластини, і двигун мусить долати це тертя. Коли відпустити колесо, гальмо другого колеса вирівнює їхні оберти.'),
    },
    {
      words: t('усе авто'),
      from: t('На підйомнику двигун повільно крутить колеса на третій передачі: так видно, які колеса він рухає. Двигуна тут не чути. Світиться шлях сили від колінвала до цих коліс. На телефоні двигун може не світитися, а деякі частини, про які маршрут не розповідав, сховано.'),
    },
  ];
}

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const listHtml = (title: string, lines: Array<{ words: string; from: string }>): string =>
  `<h3>${esc(title)}</h3>
    <dl class="how-from">${lines.map(({ words, from }) => `<div><dt>${esc(words)}</dt><dd>${esc(from)}</dd></div>`).join('')}</dl>`;

/** What the runs of steps 7 to 9 are, and what in them is an illustration or left out. */
const onRoad = (): string[] => [
  t('На кроках про шину, пружину й гальмо показано заїзд, порахований наперед: двигун, коробку, підвіску й чотири шини розраховано разом. Метри до зупинки, швидкість авто й швидкість колеса взято просто з цього розрахунку, і в уповільненні вони ті самі.'),
  t('Світіння диска — ілюстрація: що більше тепла дістав диск за заїзд, то воно яскравіше. Справжній диск від однієї зупинки з 50 км/год лише теплішає. Коли колеса перестали крутитися, диск майже не гріється: тепло йде в шину й дорогу.'),
  t('Коли амортизатор прибрано, у моделі лишаються два відсотки його сили. Горб, газ і швидкості вибрали ми самі. ABS у моделі немає, хоча майже кожне сучасне авто її має.'),
];

export const whereFromHtml = (f: HowFigures): string =>
  `${listHtml(t('Звідки числа'), whereFrom(f))}
    ${listHtml(t('Що спрощено'), simplified())}
    <h3>${esc(t('Заїзди на дорозі'))}</h3>
    ${onRoad().map((p) => `<p>${esc(p)}</p>`).join('')}`;
