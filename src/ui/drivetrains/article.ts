// The comparison's article: why the driven axle decides the start, the textbook's table for the section's cars and what
// this model leaves out. The table is computed here from the closed forms, so it cannot drift from the page's maths; the
// test of launch-bound.ts holds the same forms to the research's own numbers.

import { DRIVE_LAYOUTS, factorySplitOf } from '../../data/drive-layouts.ts';
import { carById } from '../../data/cars.ts';
import { textbookIdealShare, textbookLimitG } from '../../drive-layout/launch-bound.ts';
import { t } from '../../i18n/t.ts';
import { CG_HEIGHT_ESTIMATE_M } from '../../vehicle/car.ts';
import { num, esc } from './words.ts';

/** The columns of the textbook's table: front drive, rear drive and two fixed splits. */
const COLUMNS = [1, 0, 0.5, 0.41] as const;
/** Friction of a dry road and of snow, as the textbook takes them for any tyre. */
const TABLE_MU = [1, 0.3] as const;

function table(mu: number): string {
  const rows = DRIVE_LAYOUTS.map(({ car: id }) => {
    const { name, drive, body } = carById(id)!;
    const car = { frontShare: body.frontShare, wheelbaseM: body.wheelbaseM, cgHeightM: body.cgHeightM ?? CG_HEIGHT_ESTIMATE_M };
    const own = COLUMNS.indexOf((drive === 'fwd' ? 1 : drive === 'rwd' ? 0 : factorySplitOf(id)) as (typeof COLUMNS)[number]);
    const cells = COLUMNS.map((s, i) => `<td${i === own ? ' class="own"' : ''}>${num(textbookLimitG(car, mu, s), 2)}</td>`).join('');
    return `<tr><th scope="row">${esc(name)}</th>${cells}<td>${num(textbookIdealShare(car, mu), 2)}</td></tr>`;
  }).join('');
  return `<table class="dl-textbook">
      <caption>${mu === 1 ? t('Сухо, μ = 1') : t('Сніг, μ = 0,3')}</caption>
      <thead><tr><th scope="col">${t('Авто')}</th><th scope="col">${t('перед')}</th><th scope="col">${t('зад')}</th><th scope="col">50:50</th><th scope="col">41:59</th><th scope="col">s<sub>f</sub>*</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

export const articleHtml = (): string => `
    <p class="lead">${t('Двигун той самий, шини ті самі, різниця лише в тому, які колеса штовхають. На старті цього досить, щоб одне авто поїхало вдвічі сильніше за інше.')}</p>
    <h3>${t('Чому це так')}</h3>
    <p>${t('Шина тягне тим сильніше, чим дужче її притиснуто до дороги. Коли авто прискорюється, вага переходить на задню вісь: на m·a·h/L, де h — висота центра мас, а L — база. Передні колеса втрачають притиск саме тоді, коли він потрібен передньому приводу, а задні його отримують.')}</p>
    <p>${t('Повний привід штовхає обома осями. Але незмінний поділ моменту вичерпує одну вісь раніше за другу, і тоді зайве зчеплення другої пропадає. Ідеальний поділ s<sub>f</sub>* — той, за якого обидві осі доходять до межі разом. Він залежить від дороги: на сухому вага переходить сильно й ідеал зсувається назад, на снігу майже не переходить.')}</p>
    <p>${t('Перевага повного тримається, доки авто впирається в шини. Щойно межею й для іншого приводу стає потужність, він тягне так само. Тому в потужного авто повний привід веде довше, а на мокрому й на снігу — довше, ніж на сухому.')}</p>
    <h3>${t('Формули з підручника')}</h3>
    <p>${t('Скільки g дає кожен привід, якщо вважати, що μ у всіх шин однаковий. Виділено власний привід авто.')}</p>
    ${TABLE_MU.map(table).join('')}
    <p class="note">${t('Підручникові числа: μ поверхні, одна висота центра мас ({h} м; у M3 E30 виміряна). Доріжки на сцені рахують інакше: на шинах моделі, у яких μ падає з навантаженням, і з висотою центра мас цього авто. Тому їхні межі інші.', { h: num(CG_HEIGHT_ESTIMATE_M, 2) })}</p>
    <h3>${t('Чого тут немає')}</h3>
    <ul>
      <li>${t('Перемикань, зчеплення й буксування: колеса стоять рівно на піку тертя, а коробка ідеальна. Це межа, а не заїзд. Повний заїзд із коробкою рахує модель розділу коробок передач, і цифра 0–100 на доріжці свого приводу взята звідти.')}</li>
      <li>${t('Самоблокувальних диференціалів і муфт справжніх авто. Доріжка «Повний» тримає незмінний поділ, як вільний міжосьовий диференціал, у якого ще не буксує жодне колесо. Доріжка «Повний ідеальний» — межа замкненої формули для заблокованого міжосьового.')}</li>
      <li>${t('Підвіски: клювання й присідання змінюють лише позу кузова, а не те, скільки ваги переходить на задню вісь.')}</li>
      <li>${t('Ширших задніх шин: на обох осях стоїть та сама шина моделі, підібрана під середнє навантаження колеса. У Porsche 718 GT4 і 911 задні ширші, тож справжня задня вісь тримає трохи краще.')}</li>
      <li>${t('Різниці у втратах: до коліс доходить {n} % потужності в кожному приводі (оцінка), а справжній повний губить трохи більше.', { n: 90 })}</li>
    </ul>`;
