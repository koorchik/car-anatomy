// The comparison's article: why the driven axle decides the start, the textbook's table for the section's cars and what
// the full run on the page leaves out, with the closed form beside it said apart. The table is computed here from the
// closed forms, so it cannot drift from the page's maths; the test of launch-bound.ts holds the same forms to the
// research's own numbers.

import { cgHeightOf, DRIVE_LAYOUTS, factorySplitOf } from '../../data/drive-layouts.ts';
import { carById } from '../../data/cars.ts';
import { textbookIdealShare, textbookLimitG } from '../../drive-layout/launch-bound.ts';
import { DRIVE_EFFICIENCY } from '../../drive-layout/launch-car.ts';
import { t } from '../../i18n/t.ts';
import { DRIVER_GRIP } from './maker-time.ts';
import { num, esc } from './words.ts';
import { FrictionCoefficient, Metres } from '../../shared/units.ts';

/** The columns of the textbook's table: front drive, rear drive and two fixed splits. */
const COLUMNS = [1, 0, 0.5, 0.41] as const;
/** Friction of a dry road and of snow, as the textbook takes them for any tyre. */
const TABLE_MU = [1, 0.3] as const;

function table(mu: number): string {
  const rows = DRIVE_LAYOUTS.map(({ car: id }) => {
    const record = carById(id)!;
    const { name, drive, body } = record;
    const car = { frontShare: body.frontShare, wheelbaseM: body.wheelbaseM, cgHeightM: Metres(cgHeightOf(record).m) };
    const own = COLUMNS.indexOf((drive === 'fwd' ? 1 : drive === 'rwd' ? 0 : factorySplitOf(id)) as (typeof COLUMNS)[number]);
    const cells = COLUMNS.map((s, i) => `<td${i === own ? ' class="own"' : ''}>${num(textbookLimitG(car, FrictionCoefficient(mu), s), 2)}</td>`).join('');
    return `<tr><th scope="row">${esc(name)}</th>${cells}<td>${num(textbookIdealShare(car, FrictionCoefficient(mu)), 2)}</td></tr>`;
  }).join('');
  return `<table class="dl-textbook">
      <caption>${mu === 1 ? t('Сухо, μ = 1') : t('Сніг, μ = 0,3')}</caption>
      <thead><tr><th scope="col">${t('Авто')}</th><th scope="col">${t('перед')}</th><th scope="col">${t('зад')}</th><th scope="col">50:50</th><th scope="col">41:59</th><th scope="col">s<sub>f</sub>*</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

export const articleHtml = (): string => `
    <p class="lead">${t('Двигун той самий, шини ті самі, різниця лише в тому, які колеса штовхають. На старті цього досить, щоб одне авто рушило з місця вдвічі різкіше за інше.')}</p>
    <h3>${t('Чому це так')}</h3>
    <p>${t('Шина тягне тим сильніше, чим дужче її притиснуто до дороги. Коли авто прискорюється, вага переходить на задню вісь: на m·a·h/L, де h — висота центра мас, а L — база. Передні колеса втрачають притиск саме тоді, коли він потрібен передньому приводу, а задні його отримують.')}</p>
    <p>${t('Повний привід штовхає обома осями. Але незмінний поділ моменту вичерпує одну вісь раніше за другу, і тоді зайве зчеплення другої пропадає. Ідеальний поділ s<sub>f</sub>* — той, за якого обидві осі доходять до межі разом. Він залежить від дороги: на сухому вага переходить сильно й ідеал зсувається назад, на снігу майже не переходить.')}</p>
    <p>${t('Перевага повного тримається, доки авто впирається в шини. Щойно межею й для іншого приводу стає потужність, він тягне так само. Тому в потужного авто повний привід веде довше, а на мокрому й на снігу — довше, ніж на сухому.')}</p>
    <h3>${t('Формули з підручника')}</h3>
    <p>${t('Скільки g дає кожен привід, якщо вважати, що μ у всіх шин однаковий. Виділено власний привід авто.')}</p>
    ${TABLE_MU.map(table).join('')}
    <p class="note">${t('Підручникові числа: μ поверхні однаковий для всіх шин. Доріжки на сцені пораховано на шинах моделі, у яких μ падає з навантаженням. Тому їхні межі інші. Висота центра мас там і тут та сама, своя в кожного авто.')}</p>
    <h3>${t('Чого тут немає')}</h3>
    <ul>
      <li>${t('Ваги зайвої осі й валів та втрат у них: у всіх доріжках авто важить однаково, тож справжній повний розганявся б трохи повільніше.')}</li>
      <li>${t('Живого водія: педалями керує програма. Вона в кожній доріжці рушає однаково обережно й тримає шини на {n} % їхньої межі.', { n: num(100 * DRIVER_GRIP) })}</li>
      <li>${t('Електроніки: немає ні протибуксувальної системи, ні електронної системи старту.')}</li>
      <li>${t('Самоблокувальних міжосьових диференціалів і муфт справжніх авто. У доріжки «Повний» міжосьовий вільний і поділ незмінний, а в «Повного ідеального» міжосьовий заблоковано: на прямій поділ тоді сам іде за навантаженням.')}</li>
      <li>${t('Своєї підвіски кожного авто: де її на сайті ще немає, стоїть типова, і про це сказано під доріжками.')}</li>
      <li>${t('Ширших задніх шин: на обох осях стоїть та сама шина моделі, підібрана під середнє навантаження колеса. У Porsche 718 GT4 і 911 задні ширші, тож справжня задня вісь тримає трохи краще.')}</li>
    </ul>
    <p class="note">${t('Стовпчик «Межа», швидкості під «Доки веде повний» і тонкі лінії графіка дає не заїзд, а проста формула. У ній коробка ідеальна, колеса завжди рівно на піку зчеплення, а доходить до них {n} % потужності за будь-якого привода (оцінка). Доки повна модель рахує заїзд, доріжки їдуть за цією формулою.', { n: num(100 * DRIVE_EFFICIENCY) })}</p>`;
