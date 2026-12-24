// What the scene «Patch» puts on a type's page: its controls with the four that lead the picture first, the figures beside
// the car's own tyre with the curves folded under them, the dash and its part of the article.

import { SLIDE_COLOR, STICK_COLOR } from '../../scene/suspension/patch-paint.ts';
import { SUSPENSION_FORCE } from '../../scene/palette.ts';
import { t } from '../../i18n/t.ts';
import { actionColumnHtml } from '../widgets/action-column.ts';
import { curvesHtml } from './patch-curves.ts';
import { settingHtml } from './setup-panel.ts';
import { COMPARE_CARS } from './state.ts';
import { ALONG, CAMBER, LOAD, SLIP } from './state-code.ts';
import { esc } from './words.ts';

const slider = (key: string, label: string, { min, max, step }: { min: number; max: number; step: number }, note = ''): string => `<div class="ty-ctl" data-wheel="${key}">
      <span class="ty-ctl-head"><span aria-hidden="true">${label}</span><output></output></span>
      <input type="range" min="${min}" max="${max}" step="${step}" aria-label="${label}" />
      <p class="ty-note">${note}</p>
    </div>`;

const switchHtml = (id: string, label: string, options: ReadonlyArray<readonly [string, string]>): string => `<div class="ty-ctl">
      <span class="ty-ctl-head"><span>${label}</span></span>
      <div class="segmented" id="${id}" role="group" aria-label="${label}">${options.map(([value, text]) => `<button type="button" data-v="${value}" aria-pressed="false">${text}</button>`).join('')}</div>
    </div>`;

export const patchSetupHtml = (): string => `${slider('load', t('Навантаження на колесо'), LOAD)}
    ${settingHtml('front')}
    ${settingHtml('rear')}
    ${settingHtml('pressure')}
    ${slider('camber', t('Розвал'), CAMBER)}
    <h3>${t('Як котиться')}</h3>
    ${slider('slip', t('Кут відведення'), SLIP, t('Кут між тим, куди дивиться колесо, і тим, куди воно котиться: жовта й біла лінії на дорозі.'))}
    ${slider('along', t('Поздовжнє ковзання'), ALONG, t('Мінус гальмує, плюс розганяє.'))}
    <h3>${t('Яка гума')}</h3>
    ${settingHtml('temperature')}
    ${settingHtml('tread')}
    ${settingHtml('profile')}
    ${switchHtml('typ-carcass', t('Каркас'), [['radial', t('Радіальний')], ['bias', t('Діагональний')]])}
    <p class="ty-note" id="typ-carcass-note"></p>
    <button type="button" class="btn" id="typ-xray">${t('Показати розріз')}</button>
    <h3>${t('Чиє колесо')}</h3>
    ${switchHtml('typ-axle', t('Вісь'), [['0', t('Переднє')], ['1', t('Заднє')]])}
    <div class="ty-ctl">
      <label class="ty-ctl-head" for="typ-car"><span>${t('Яке авто')}</span></label>
      <select id="typ-car">${COMPARE_CARS.map((car) => `<option value="${car.id}">${esc(car.name)}</option>`).join('')}</select>
    </div>
    <button type="button" class="btn" id="typ-reset">${t('Скинути')}</button>`;

export const FIGURES = ['print', 'area', 'friction', 'holds', 'across', 'along', 'moment', 'stick', 'sag', 'spring'] as const;
export type FigureRow = (typeof FIGURES)[number];

const FIGURE_WORDS: Readonly<Record<FigureRow, () => string>> = {
  print: () => t('Пляма, мм'),
  area: () => t('Площа плями, см²'),
  friction: () => t('Тертя на межі'),
  holds: () => t('Втримає вбік, кН'),
  across: () => t('Тягне вбік зараз, кН'),
  along: () => t('Тягне вздовж, кН'),
  moment: () => t('Вирівнює, Н·м'),
  stick: () => t('Прилипло, %'),
  sag: () => t('Просіла, мм'),
  spring: () => t('Жорсткість, кН/м'),
};

export const patchFiguresHtml = (): string => `<h3>${t('Ця шина й заводська')}</h3>
    <table class="ty-table" id="typ-figures">
      <thead><tr><th scope="col"></th><th scope="col">${t('Зараз')}</th><th scope="col">${t('Заводська')}</th></tr></thead>
      <tbody>${FIGURES.map((row) => `<tr data-row="${row}"><th scope="row">${FIGURE_WORDS[row]()}</th><td data-cell="now"></td><td data-cell="made"></td></tr>`).join('')}</tbody>
    </table>
    <p class="ty-note">${t('Заводська: розмір авто, звичайний тиск, новий протектор, рівне колесо й дорога 20 °C під тим самим навантаженням.')}</p>
    <p class="ty-heat"><i aria-hidden="true" id="typ-heat"></i><span id="typ-heat-text"></span></p>
    ${curvesHtml()}`;

export const patchDashHtml = (): string => `${actionColumnHtml({ id: 'typ-action', label: t('Навантажити'), primaryId: 'typ-go' })}
    <section class="dash-col ty-chart-col typ-print-col">
      <h4><b>${t('Пляма згори')}</b> <span id="typ-print-text"></span></h4>
      <div class="ty-chart-box"><canvas id="typ-print" role="img" aria-label="${t('Пляма контакту згори: рух праворуч, зелена зона зчеплення від передньої кромки, червона зона ковзання від задньої, пунктиром пляма заводської шини')}"></canvas></div>
      <p class="ty-curve-key"><span style="--c:${STICK_COLOR}">${t('прилипло')} <b id="typ-stick"></b></span><span style="--c:${SLIDE_COLOR}">${t('ковзає')} <b id="typ-slide"></b></span><span class="typ-dashed">${t('заводська')}</span></p>
    </section>
    <section class="dash-col ty-chart-col">
      <h4><b>${t('Сила, яку втримає шина, кН')}</b></h4>
      <div class="ty-chart-box"><canvas id="typ-holds" role="img" aria-label="${t('Найбільша бічна сила залежно від навантаження: росте, але дедалі повільніше')}"></canvas></div>
    </section>
    <section class="dash-col ty-chart-col">
      <h4><b>${t('Тертя на межі')}</b></h4>
      <div class="ty-chart-box"><canvas id="typ-friction" role="img" aria-label="${t('Тертя залежно від навантаження: падає')}"></canvas></div>
    </section>`;

export const patchAboutHtml = (): string => `<h3>${t('Що видно під склом')}</h3>
    <p>${t('Вагу авто тримає повітря в шині, тож площу плями задають навантаження й тиск. Ширша шина не дає більшої плями: вона дає коротшу й ширшу тієї самої площі. Більшою пляму роблять вага й нижчий тиск.')}</p>
    <p>${t('Гума входить у пляму спереду недеформованою. Поки вона прилипла, її тягне вбік дедалі сильніше, а ззаду тиск падає, і вона зривається. Що більший кут, то далі вперед заходить зона ковзання, а коли вона займе всю пляму, сила вже не росте.')}</p>
    <p>${t('Що дужче притиснуто шину, то довша пляма й то менше тертя на кожен ньютон ваги. Сила росте, але повільніше за вагу. Через це авто, вага якого лягає переважно на два колеса, тримає гірше за те, в якого її розподілено на всі чотири.')}</p>
    <h3>${t('Що робить розвал')}</h3>
    <p>${t('Нахилене колесо тисне одним краєм: з того боку пляма довша, з другого коротша. Скільки сили це додає дорожній шині, у відкритих вимірах ми не знайшли. Тож число про розвал у «Кривих» — властивість нашого набору кривих, а не факт про шини.')}</p>
    <h3>${t('Чого модель не знає')}</h3>
    <p>${t('Намальована пляма — картинка щіткової моделі, у якій гума гнеться, мов щетина щітки, а не відбиток справжньої шини. Сили рахує інша модель, Magic Formula, і обидві мають ту саму жорсткість і той самий пік.')}</p>
    <ul>
      <li>${t('Різницю між краями плями під нахилом тут, мабуть, завищено: справжній каркас піддається й частину її вирівнює.')}</li>
      <li>${t('Ширина плями — вісім десятих ширини шини: це оцінка.')}</li>
      <li>${t('Тиск тут міняє пляму, просідання й гостроту відгуку, а межу зчеплення ні: у тесті на стенді дорожня шина з тиском на 20 % вищим тримала майже стільки ж. Жорсткість росте з тиском: +10 % тиску дають +8 % жорсткості, це оцінка.')}</li>
      <li>${t('Колір гуми показує, чи протектор у робочому вікні температур цього типу. Тут його температура залежить від дороги, а на треку гуму гріє саме ковзання.')}</li>
      <li>${t('Стерта шина на сухому тримає трохи більше: нижчі блоки менше гнуться. На мокрому все навпаки.')}</li>
      <li>${t('Вибір каркаса міняє лише розріз: сил діагональної шини модель не має.')}</li>
      <li>${t('Навіть без ковзання криві дають поздовжню силу в кілька відсотків навантаження й невеликий момент. Це зсув, який лишився в наборі кривих від підгонки, а не справжня тяга.')}</li>
    </ul>
    <p class="ty-curve-key"><span style="--c:${SUSPENSION_FORCE.tyre}">${t('сила дороги на шину')}</span><span style="--c:${SUSPENSION_FORCE.weight}">${t('навантаження')}</span></p>`;
