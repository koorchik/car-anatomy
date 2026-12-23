// The article of the page «Full-time four-wheel drive» (#/drivetrains/full-time), on the Toyota Land Cruiser 100. Its
// sources, read for docs/research/drivetrains.md §6.2 and §7.6 and for the car's records: Toyota's New Car Features
// NCF147E for the transfer case (H4/L4 1.000 / 2.488, a "straight bevel gear with diff. lock mechanism"), the finals
// 3.909, the axle loads and the clutch; Audi's Technology Portal for the first quattro; Porsche's history of its all-wheel drives
// for the 964. That straight bevel gears share the torque equally is derived. English:
// src/i18n/en/drivetrains-full-time.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const FULL_TIME_ARTICLE: LayoutArticle = {
  lead: () =>
    t('Двигун завжди крутить усі чотири колеса, а між осями стоїть звичайний диференціал. Щоб вісь на льоду не зупинила авто, водій може його заблокувати.'),
  how: () =>
    t('За коробкою передач стоїть роздавальна коробка. У ній дві пари шестерень, пряма передача й знижена, а після них міжосьовий диференціал. Його конічні шестерні віддають обом валам однаковий момент і дають їм крутитися з різною швидкістю: у повороті передні колеса проходять довший шлях, ніж задні. Від нього один кардан іде вперед, другий назад, і в кожному мосту є ще один диференціал. Зубчаста муфта поруч із міжосьовим з’єднує обидва вали намертво.'),
  why: () =>
    t('Авто без міжосьового на сухому асфальті закручує власні вали, тож повний привід доводиться щоразу вимикати. Диференціал знімає цю заборону: їхати на чотирьох колесах можна завжди. Плата за це відома: вільний диференціал рівняє обидві осі за слабшою. Якщо передні колеса стоять на льоду, задні отримують стільки ж, скільки тримає лід. Тому міжосьовий тут і блокується.'),
  car: () =>
    t('У Land Cruiser 100 роздавальна коробка HF2A: пряма передача 1,000 і знижена 2,488. На зниженій сила на колесах у 2,488 раза більша, а швидкість на тих самих обертах у стільки ж разів менша. Міжосьовий конічний, прямозубий, із блокуванням. Диференціали в мостах вільні, тож заблокований міжосьовий рятує від осі на льоду, але не від двох коліс по діагоналі: на це потрібні ще й блокування мостів або гальма.'),
  verify: () =>
    t('Не звірено: висота центра мас 0,72 м (оцінка за класом, NHTSA це авто не оцінювала), розміри валів та інерція коліс. Розмір шин узято з виноски в документі Toyota. Опір руху взято з рядка EPA того самого кузова з бензиновим V8, бо дизель із механікою в США не продавали.'),
  pros: [
    () => t('Повний привід працює завжди, і на сухому асфальті теж'),
    () => t('Заблокований міжосьовий віддає всю тягу осі, що тримає'),
    () => t('Знижена передача: повільно й сильно, без ковзання зчеплення'),
  ],
  cons: [
    () => t('Поки міжосьовий вільний, одне колесо в повітрі зупиняє все авто'),
    () => t('Блокувати й відпускати мусить водій. На сухому асфальті заблокований міжосьовий закручує вали'),
    () => t('Роздавальна коробка, два кардани й другий міст додають ваги і втрат'),
  ],
  others: [
    () => t('Audi quattro 1980 року: конічний міжосьовий 50:50, який водій блокує сам. Поки він заблокований, ABS не працює'),
    () => t('Porsche 911 Carrera 4 (964) 1988 року: планетарний міжосьовий, який ділить момент 31:69'),
  ],
  seeAlso: ['centre-lsd', 'hang-on', 'part-time'],
  sources: [
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0151.pdf',
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0170.pdf',
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ch_0171.pdf',
    'https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf',
    'https://www.audi-technology-portal.de/en/download?file=667',
    'https://newsroom.porsche.com/en/history/porsche-all-wheel-drive-milestones-lohner-porsche-cisitalia-racing-car-carrera-4-viscous-coupling-porsche-traction-management-ptm-911-turbo-15046.html',
  ],
};
