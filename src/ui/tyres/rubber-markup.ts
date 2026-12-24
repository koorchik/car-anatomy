// What the scene «Rubber» puts on a type's page: the road and the temperature that lead the picture, the friction with
// its best, the dash and the article of how rubber grips. The words of a state are here too (rubber-reading.ts names it).

import { RUBBER_SOURCES } from '../../data/rubber-sources.ts';
import { t } from '../../i18n/t.ts';
import { OVERLAY_WHITE, RUBBER_SCENE, SUSPENSION_FORCE } from '../../scene/palette.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { RUBBER_ROADS, type RubberSays } from './rubber-reading.ts';
import { settingHtml } from './setup-panel.ts';
import { RUBBER } from './state-code.ts';
import { esc, surfaceName } from './words.ts';

export const rubberSetupHtml = (): string => `<div class="ty-ctl">
      <span class="ty-ctl-head"><span>${t('На чому ковзає')}</span></span>
      <div class="segmented" id="typ-rubber-road" role="group" aria-label="${t('На чому ковзає')}">${RUBBER_ROADS.map((road) => `<button type="button" data-v="${road}" aria-pressed="false">${surfaceName(road)}</button>`).join('')}</div>
    </div>
    <div class="ty-ctl" id="typ-rubber-heat">
      <span class="ty-ctl-head"><span aria-hidden="true">${t('Температура гуми')}</span><output></output></span>
      <input type="range" min="${RUBBER.min}" max="${RUBBER.max}" step="${RUBBER.step}" aria-label="${t('Температура гуми')}" />
      <p class="ty-note"></p>
      <button type="button" class="btn" id="typ-rubber-usual">${t('Як у звичайній їзді')}</button>
    </div>
    <div id="typ-rubber-cold">${settingHtml('temperature')}
      <p class="ty-note">${t('Сніг і лід одразу охолоджують протектор, тому гума тут має температуру дороги.')}</p>
    </div>`;

export const RUBBER_ROWS = ['tread', 'friction', 'best', 'left', 'beside'] as const;
export type RubberRow = (typeof RUBBER_ROWS)[number];

export const rubberFiguresHtml = (): string => `<h3>${t('Скільки тримає')}</h3>
    <table class="ty-table" id="typ-rubber-figures"><tbody>${RUBBER_ROWS.map((row) => `<tr data-row="${row}"><th scope="row"></th><td></td></tr>`).join('')}</tbody></table>
    <p class="ty-note" id="typ-rubber-status"></p>
    <h3>${t('Що намальовано')}</h3>
    <p class="ty-curve-key typ-rubber-key"><span style="--c:${RUBBER_SCENE.touch}">${t('гума лежить на дорозі; стрілка — тертя')}</span><span style="--c:${SUSPENSION_FORCE.weight}">${t('навантаження')}</span><span style="--c:${OVERLAY_WHITE}">${t('куди ковзає блок')}</span><span id="typ-rubber-water" style="--c:${RUBBER_SCENE.water}">${t('вода')}</span></p>
    <p class="ty-note">${t('Довжина стрілки тертя — це довжина стрілки навантаження, помножена на число тертя. Форму гуми намальовано: чисел із картинки ми не беремо.')}</p>`;

export const rubberDashHtml = (): string => `${actionColumnHtml({ id: 'typ-rubber-action', label: t('Ковзнути'), primaryId: 'typ-rubber-go' })}
    <section class="dash-col typ-rubber-now">
      <h4><b>${t('Тертя цього типу')}</b></h4>
      <p class="typ-rubber-mu" id="typ-rubber-mu"></p>
      <p class="ty-heat"><i aria-hidden="true" id="typ-rubber-swatch"></i><span id="typ-rubber-at"></span></p>
    </section>
    <section class="dash-col ty-chart-col typ-rubber-chart-col">
      <h4><b>${t('Тертя залежно від температури')}</b> <span id="typ-rubber-chart-note"></span></h4>
      <div class="ty-chart-box"><canvas id="typ-rubber-chart" role="img" aria-label="${t('Тертя цього типу залежно від температури, точка — зараз')}"></canvas></div>
    </section>`;

/** What the block does now: the status card's title and its line, in the state's own words. */
export const SAYS: Readonly<Record<RubberSays, () => { title: string; text: string }>> = {
  peaks: () => ({ title: t('Гума холодна й тверда'), text: t('Блок лежить лише на верхівках камінців.') }),
  flows: () => ({ title: t('Гума в робочому вікні'), text: t('Вона обтікає камінці й повертається із запізненням: праворуч від кожного лишається западина.') }),
  smears: () => ({ title: t('Гума перегріта'), text: t('Вона розмазується по камінцях темною плівкою, і тертя падає.') }),
  packs: () => ({ title: t('Сніг у ламелях'), text: t('Надрізи тримають сніг, а він чіпляється за сніг на дорозі.') }),
  wedges: () => ({ title: t('Сніг між блоками'), text: t('Надрізів мало, зате проміжки між блоками широкі: сніг набивається в них і тримає.') }),
  slips: () => ({ title: t('Снігу нема за що триматися'), text: t('Надрізів у блоці майже немає, і він ковзає.') }),
  floats: () => ({ title: t('Між гумою й льодом вода'), text: t('Лід біля нуля трохи тане, і блок пливе на тонкій плівці.') }),
  bites: () => ({ title: t('Шип проходить крізь воду'), text: t('Гума пливе на плівці, а штифт дряпає м’який лід і тримає.') }),
  'hard-ice': () => ({ title: t('Лід сухий і твердий'), text: t('Води майже немає, і гума тримає краще. Шип у такий лід ледь заходить.') }),
};

/** Said with every state: what of the picture is true. */
export const SCALE_NOTE = (): string => t('Збільшено в сто разів. Напрям і форма відповідають механізму, а масштаб умовний.');

const source = ({ title, url }: { title: string; url: string }): string => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(title)}</a>`;
const from = (...of: ReadonlyArray<{ title: string; url: string }>): string => `<p class="ty-note">${t('Джерело: {source}', { source: of.map(source).join('; ') })}</p>`;

export const rubberAboutHtml = (): string => `<h3>${t('Чому гума тримається за камінці')}</h3>
    <p>${t('Дорога втискає камінці в гуму. Ковзнувши далі, блок мав би одразу повернути собі форму, але гума робить це із запізненням. Тому з того боку, де гума набігає, камінець тисне на неї сильніше, ніж там, де вона сходить, і ця різниця тягне блок назад. Запізнення називають гістерезисом.')}</p>
    <p>${t('Є й друга сила: молекули гуми прилипають до чистої дороги. На мокрому вона майже зникає, а камінці втискаються і крізь воду. Тож на мокрому гума тримає гірше, але тримає.')}</p>
    ${from(RUBBER_SOURCES.michelin, RUBBER_SOURCES.persson)}
    <h3>${t('Що робить температура')}</h3>
    <p>${t('На морозі гума твердне і врешті стає схожою на скло. Це склування: молекули вже не встигають рухатися за камінцями. Зимову суміш роблять такою, щоб вона склувалася на сильнішому морозі, а трекову — щоб працювала гарячою. Градусів для кожного типу ми не знайшли, тому їх тут немає.')}</p>
    <p>${t('Швидке ковзання для гуми — те саме, що холод: камінці змінюються так часто, що вона не встигає податися. Тож та сама гума м’яка, коли ковзає повільно, і твердіша, коли швидко.')}</p>
    <p>${t('Порівнюй тип сам із собою. На −10 °C зимова гума облягає камінці краще за літню, але на сухому асфальті все одно тримає менше: її високі блоки з надрізами гнуться.')}</p>
    ${from(RUBBER_SOURCES.michelin, RUBBER_SOURCES.window)}
    <h3>${t('Чому з навантаженням тертя падає')}</h3>
    <p>${t('Де камінець треться об гуму, вона на мить розігрівається набагато сильніше за весь протектор. Під більшою вагою пляма довша, тож кожен блок ковзає в ній довше й гріється дужче. Гума м’якшає, запізнення меншає, і на кожен ньютон ваги тертя виходить менше.')}</p>
    ${from(RUBBER_SOURCES.fortunato)}
    <h3>${t('Коли гуму рве й коли вона пухириться')}</h3>
    <p>${t('Якщо холодну шину змусити багато ковзати, її поверхня рветься й збирається в катишки. Це грейнінг: шина їде на власних крихтах і тримає гірше, доки вони не зітруться.')}</p>
    <p>${t('Блістеринг — навпаки, від перегріву. Гума перегрівається в глибині, здувається пухирями, а вони вириваються й лишають ямки.')}</p>
    ${from(RUBBER_SOURCES.graining, RUBBER_SOURCES.blistering)}
    <h3>${t('Сніг і лід')}</h3>
    <p>${t('На снігу працює сам сніг: ламелі набирають його, і він зчіплюється зі снігом на дорозі. На льоду біля нуля гума пливе на плівці води. Шип її проколює, тому там шипована шина тримає в півтора-два рази краще. На −14 °C лід сухий і твердий, і шип уже майже нічого не додає.')}</p>
    ${from(RUBBER_SOURCES.ice, RUBBER_SOURCES.michelin)}
    <h3>${t('Чого картинка не показує')}</h3>
    <ul>
      <li>${t('Наскільки глибоко сідає блок і як довго гума повертає собі форму — намальовано, а не пораховано. Правильний лише напрям: що відбувається, коли шина тепліша або холодніша за своє вікно.')}</li>
      <li>${t('Вікно температур на сухому — оцінка для кожного типу. Криву для конкретної гуми ми знайшли лише в гоночного сліка, а для дорожніх шин ні.')}</li>
      <li>${t('На снігу тертя тут не залежить від температури: скільки додає чи забирає градус, ніхто не опублікував.')}</li>
      <li>${t('Плівку води намальовано набагато товстішою за справжню.')}</li>
    </ul>`;
