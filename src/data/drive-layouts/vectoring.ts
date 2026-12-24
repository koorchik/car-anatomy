// The article of the page «Torque vectoring by clutches» (#/drivetrains/vectoring), on the Ford Focus RS Mk3. Its sources,
// read for docs/research/drivetrains.md §6.7 and for the car's records: Ford's infographic of February 2015 (the transfer
// unit, two seven-plate clutches and no rear differential, up to 70 % to the rear and all of that to either wheel, 100
// times a second, 55 % and 90 % in a left turn); GKN's release of October 2015 (each wheel by itself, the rear wheels
// driven faster than the front, what a brake does instead); autorevue.at for the 1.8 % of Ford's engineer (secondary);
// Acura's page on SH-AWD; Audi's on its sport differential. The two radii are the formula's (vectoring-limits.ts), which
// tests/drive-layout-vector.test.ts holds the words to. English: src/i18n/en/drivetrains-vectoring.ts.

import { t } from '../../i18n/t.ts';
import type { LayoutArticle } from '../drive-layouts.ts';

export const VECTORING_ARTICLE: LayoutArticle = {
  lead: () =>
    t('Заднього диференціала немає. Кожне заднє колесо отримує момент через свою муфту, і в повороті більше дістається зовнішньому: воно штовхає авто в поворот.'),
  how: () =>
    t('Передні колеса тягнуть напряму. Від роздавального редуктора назад іде кардан, який завжди крутиться разом із передньою віссю. У задньому блоці він крутить корпус двох муфт. Стиснута муфта тягне своє колесо, лише поки корпус крутиться швидше за нього. Зовнішнє колесо в повороті біжить швидше за внутрішнє, тому задню передачу зроблено трохи швидшою за передню. Цей запас і дає муфті змогу штовхати саме зовнішнє колесо.'),
  why: () =>
    t('Звичайний диференціал ділить момент порівну й авто не повертає. Якщо зовнішнє колесо штовхає сильніше за внутрішнє, різниця сил на плечі в половину колії дає момент рискання, і авто крутиться в поворот без додаткового кута керма. Те саме можуть гальма, коли тримають внутрішнє колесо, але вони забирають швидкість.'),
  car: () =>
    t('Ford показує лівий поворот: назад іде 55 % моменту, з них 90 % на зовнішнє колесо. Межа — 70 % на задню вісь, і все це може отримати одне колесо. Розподіл рахують 100 разів на секунду. Блок зробила GKN, його назва Twinster. За словами інженера Ford, задню вісь передано на 1,8 % швидше. Цього запасу вистачає не скрізь: за формулою без ковзання шин на радіусах приблизно від 5 до 37 м зовнішнє колесо переганяє корпус муфт, і штовхати його вони не можуть. Подивіться на це у сцені «Вектор у повороті».'),
  verify: () =>
    t('Випередження 1,8 % узято з преси, яка цитує інженера Ford, а не з документа Ford. Найбільший момент кожної муфти 1500 Н·м і запізнення 0,06 с — оцінки. Закон керування Ford не публікує: тут муфти стискаються, поки можуть штовхати зовнішнє колесо, і відпускають, коли воно переганяє корпус. Висота центра мас 0,55 м виходить з імовірності перекидання, яку NHTSA опублікувало для Focus RS. Оцінено також поділ ваги 59:41, розміри валів і зчеплення, інерцію коліс. Підвіска в 3D типова для такої компоновки.'),
  pros: [
    () => t('Повертає авто тягою, а не гальмом: швидкість лишається'),
    () => t('Одне колесо може отримати весь момент задньої осі'),
    () => t('Муфти можна відпустити зовсім, і авто їде як передньопривідне'),
  ],
  cons: [
    () => t('На середніх радіусах зовнішнє колесо переганяє корпус муфт, і штовхати його нічим'),
    () => t('Муфта з випередженням завжди трохи ковзає під навантаженням і гріється'),
    () => t('Без газу зовнішнє колесо отримує хіба те, що забере в передніх: муфта лише передає момент двигуна'),
  ],
  others: [
    () => t('Acura SH-AWD: теж дві муфти на задній осі, до 70 % моменту назад. Випередження було понад 5 % у першому поколінні, 1,7 % у другому й 2,7 % у третьому та четвертому'),
    () => t('Спортивний диференціал Audi: звичайний диференціал і накладальний ступінь на кожне колесо, який крутиться на 10 % швидше. Найбільша різниця між колесами 1800 Н·м'),
    () => t('Porsche 718 Cayman GT4: механічний самоблок, а в повороті гальмо притримує внутрішнє заднє колесо'),
  ],
  seeAlso: ['hang-on', 'centre-lsd', 'mr'],
  sources: [
    'https://www.drive.gr/sites/default/files/node-files/attachments/news/2015/03/ford_focus_rs_awd.pdf',
    'https://prnewswire.com/news-releases/gkn-supplies-innovative-awd-system-to-ford-focus-rs-300158736.html',
    'https://autorevue.at/autowelt/ford-focus-rs-allradantrieb-technik',
    'https://acuranews.com/en-US/releases/acura-super-handling-all-wheel-drive',
    'https://www.audi-technology-portal.de/en/drivetrain/quattro_en/sport-differential',
    'https://newsroom.porsche.com/dam/jcr:9d3bf006-e826-425e-9e0f-ed340ac1dca4/Press_Kit_2020_718_Spyder_Cayman_GT4.pdf.PDF',
  ],
};
