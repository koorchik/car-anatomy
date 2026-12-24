// What the scene «Water» puts on a type's page: its controls with the speed and the water first, the figures beside the
// same tyre new and worn, the dash with the chart, the car from above over the stage, and its part of the article.

import { TYRE_TESTS, type Span, type TyreTest } from '../../data/tyre-tests.ts';
import { ROAD_WATER } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import { mpsToKmh, type KmPerH, type Millimetres } from '../../shared/units.ts';
import { PUDDLE } from '../../tyres/chain.ts';
import { nominalPressure } from '../../tyres/shod.ts';
import { TYRE_TYPES } from '../../tyres/types.ts';
import { spinUpSpeed } from '../../tyres/water.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { sourceHtml } from './evidence.ts';
import { settingHtml } from './setup-panel.ts';
import { COMPARE_CARS } from './state.ts';
import { ROLLS } from './state-code.ts';
import { floatTests, type FloatTest } from './water-chart.ts';
import { CHART_TESTS } from './water-reading.ts';
import { esc, mm, num } from './words.ts';

export const waterSetupHtml = (): string => `<div class="ty-ctl" id="tyw-rolls">
      <span class="ty-ctl-head"><span aria-hidden="true">${t('Швидкість')}</span><output></output></span>
      <input type="range" min="${ROLLS.min}" max="${ROLLS.max}" step="${ROLLS.step}" aria-label="${t('Швидкість')}" />
      <p class="ty-note"></p>
    </div>
    ${settingHtml('water')}
    ${settingHtml('tread')}
    ${settingHtml('front')}
    ${settingHtml('pressure')}
    <h3>${t('Що ще')}</h3>
    ${settingHtml('temperature')}
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="tyw-car"><span>${t('Яке авто')}</span></label>
      <select id="tyw-car">${COMPARE_CARS.map((car) => `<option value="${car.id}">${esc(car.name)}</option>`).join('')}</select>
    </div>
    <button type="button" class="btn" id="tyw-reset">${t('Скинути')}</button>`;

export const WATER_FIGURES = ['floats', 'dry', 'length', 'carried', 'friction'] as const;
export type WaterFigure = (typeof WATER_FIGURES)[number];

const FIGURE_WORDS: Readonly<Record<WaterFigure, () => string>> = {
  floats: () => t('Спливає, км/год'),
  dry: () => t('Суха частина плями, %'),
  length: () => t('Її довжина, мм'),
  carried: () => t('Частка ваги на воді, %'),
  friction: () => t('Тертя, що лишилося'),
};

export const waterFiguresHtml = (): string => `<h3>${t('Ця шина на воді')}</h3>
    <table class="ty-table" id="tyw-figures">
      <thead><tr><th scope="col"></th><th scope="col">${t('Зараз')}</th><th scope="col">${t('Нова')}</th><th scope="col">${t('Стерта')}</th></tr></thead>
      <tbody>${WATER_FIGURES.map((row) => `<tr data-row="${row}"><th scope="row">${FIGURE_WORDS[row]()}</th><td data-cell="now"></td><td data-cell="new"></td><td data-cell="worn"></td></tr>`).join('')}</tbody>
    </table>
    <p class="ty-note">${t('Усі числа тут — оцінка моделі. Стерта — це протектор 1,6 мм, найменший, який дозволяє закон.')}</p>
    <p class="ty-note" id="tyw-horne"></p>
    <p class="ty-note" id="tyw-rear"></p>`;

export function waterDashHtml(): string {
  const [{ water }] = CHART_TESTS as readonly [FloatTest];
  return `${actionColumnHtml({ id: 'tyw-action', label: t('Розігнати'), primaryId: 'tyw-go' })}
    <section class="dash-col ty-chart-col tyw-chart-col">
      <h4><b>${t('Суха частина плями, %')}</b> <span id="tyw-chart-text"></span></h4>
      <div class="ty-chart-box"><canvas id="tyw-chart" role="img" aria-label="${t('Суха частина плями залежно від швидкості: падає дедалі крутіше й зникає на швидкості спливання')}"></canvas></div>
      <p class="ty-curve-key tyw-key"><span style="--c:var(--bone)">${t('зараз')}</span><span class="tyw-new">${t('нова')}</span><span class="tyw-worn">${t('стерта')}</span><span style="--c:${ROAD_WATER.wedge}">${t('літні шини, виміряно у воді {mm}', { mm: mm(water) })}</span></p>
    </section>`;
}

/** The car from above: a column of the dash, or a band over the stage (WaterScene.placeWay). */
export const wayHtml = (): string => `<section class="tyw-way dash-col" aria-label="${t('Куди їде авто')}">
      <canvas id="tyw-way" role="img" aria-label="${t('Авто згори: кермо повернуто в поворот')}"></canvas>
      <p id="tyw-way-text"></p>
    </section>`;

export const LOOKS = ['below', 'aside'] as const;
export type Look = (typeof LOOKS)[number];
const LOOK_WORDS: Readonly<Record<Look, () => string>> = { below: () => t('Знизу'), aside: () => t('Збоку') };

/** From where the wheel is seen: a switch of the tool row. */
export const looksHtml = (): string => `<div class="segmented" id="tyw-look" role="group" aria-label="${t('Звідки дивитися')}">${LOOKS.map((look) => `<button type="button" data-v="${look}" aria-pressed="false">${LOOK_WORDS[look]()}</button>`).join('')}</div>`;

/** The measured case the law misses: a low profile, of which it knows nothing. Its source names no depth of the water. */
export function missedCase(): { size: string; measured: number; model: number; source: TyreTest['source'] } {
  const row = TYRE_TESTS.find((test) => test.id === 'golf-aquaplaning-225')!;
  if (row.figure.kind !== 'aquaplaning') throw new Error(`${row.id} measured no floating`);
  const type = TYRE_TYPES[row.type];
  const tyre = { width: parseTyreSize(row.size!).widthMm, pressure: nominalPressure(row.type), tread: type.tread.value, grooves: type.grooves.value };
  return { size: row.size!, source: row.source, measured: row.figure.kmh[0], model: mpsToKmh(spinUpSpeed(tyre, PUDDLE)) };
}

/** And a test of nearly the same size that errs the other way: no law of width, pressure and tread can hold both. */
export function otherCase(): { size: string; water: Millimetres; measured: Span<KmPerH>; model: number; source: TyreTest['source'] } {
  const { test, water, kmh } = floatTests('allseason')[0]!;
  const type = TYRE_TYPES[test.type];
  const tyre = { width: parseTyreSize(test.size!).widthMm, pressure: nominalPressure(test.type), tread: type.tread.value, grooves: type.grooves.value };
  return { size: test.size!, water, source: test.source, measured: kmh, model: mpsToKmh(spinUpSpeed(tyre, water)) };
}

export function waterAboutHtml(): string {
  const { size, measured, model, source } = missedCase();
  const other = otherCase();
  const [{ test, water, kmh }] = CHART_TESTS as readonly [FloatTest];
  return `<h3>${t('Що видно під склом')}</h3>
    <p>${t('Колесо котиться по мокрому склу. Канавки приймають воду, яку вичавлюють блоки, і женуть її назад. Поки вони встигають, пляма стоїть на дорозі. Що швидше котиться колесо, то менше на це часу: перед плямою росте водяний клин і заходить під неї спереду.')}</p>
    <p>${t('Тиск води росте як квадрат швидкості. Тому суха частина плями спершу меншає повільно, а що ближче до спливання, то швидше. Далі шина їде по воді: це аквапланування. Кермо крутиться легко, а авто їде прямо.')}</p>
    <h3>${t('Що вирішує')}</h3>
    <ul>
      <li>${t('Протектор. З того, що залежить від водія, глибина канавок важить найбільше: стерта шина пускає під себе воду, яку нова відвела б.')}</li>
      <li>${t('Ширина. Ширша шина спливає раніше: води перед нею більше, а пляма коротша.')}</li>
      <li>${t('Тиск. За правилом Horne швидкість спливання росте як корінь із тиску: на 20 % нижчий тиск забирає близько 10 % швидкості.')}</li>
      <li>${t('Вода. Доки її не більше, ніж вміщають канавки, шині вона майже не заважає. Кожен міліметр понад це знижує швидкість спливання.')}</li>
    </ul>
    <h3>${t('Звідки числа й чого модель не враховує')}</h3>
    <p>${t('Правило з коренем із тиску вивів Horne для гладкої шини на глибокій воді. Залежність від ширини й глибини — з формули Gengenbach. Дві сталі ми підібрали самі, тож швидкість спливання тут — оцінка.')}</p>
    <ul>
      <li>${t('Синій відрізок на графіку виміряли: літні шини {size} у воді {mm} спливали на {from}–{to} км/год.', { size: test.size!, mm: mm(water), from: num(kmh[0]), to: num(kmh[1]) })} ${sourceHtml(test)}.</li>
      <li>${t('В одному виміряному випадку модель помиляється приблизно на {off} км/год: шина {size} спливла на {measured} км/год, а модель дає {model}. Низького профілю формула не враховує. Глибини води в тому тесті не названо, ми рахували для {mm} мм.', { off: num(model - measured), size, measured: num(measured), model: num(model), mm: num(PUDDLE) })} ${sourceHtml({ source })}.</li>
      <li>${t('Інший тест каже навпаки: всесезонні {size} спливали у воді {mm} лише на {from}–{to} км/год, а модель дає {model}. Тести й між собою не сходяться.', { size: other.size, mm: mm(other.water), from: num(other.measured[0]), to: num(other.measured[1]), model: num(other.model) })} ${sourceHtml(other)}.</li>
      <li>${t('Клин заходить під пляму рівною лінією, а бризки й висота клина намальовані. Яка частина плями суха, порахувала модель.')}</li>
      <li>${t('Задні колеса котяться слідом, з якого передні вже вигнали частину води. У моделі вони котяться по такій самій воді, як і передні.')}</li>
      <li>${t('Авто згори їде усталеною дугою, яку ще дають передні шини. Заносу й гальмування тут немає.')}</li>
    </ul>
    <p class="ty-curve-key"><span style="--c:${ROAD_WATER.dry}">${t('стоїть на дорозі')}</span><span style="--c:${ROAD_WATER.wedge}">${t('вода під гумою')}</span></p>`;
}
