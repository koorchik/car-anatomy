// Page manual-rwd, the manual gearbox with a countershaft: BMW M3 E30 (1986–1989, European car) with the Getrag 265/5 dogleg.
//
// What is published (docs/gearbox-model.md, the BMW M3 E30 section):
// - ratios 3.717 / 2.403 / 1.766 / 1.263 / 1.000, reverse 4.234, and the teeth of the constant-mesh pair (38 : 23), of
//   every speed (36 : 16, 32 : 22, 31 : 29, 26 : 34) and of reverse (41 : 16): BMW Motorsport's FISA homologation forms
//   N-5327 and A-5327 of the M3, p. 6 (primary). The forms print driven : driver. They mark a synchroniser on first to
//   fifth and none on reverse, and draw the gate with R opposite 1, 2 opposite 3 and 4 opposite 5, one rail each. The
//   e9coupe.com forum's 2.404 and 1.264, which this record had, are not what these teeth give;
// - centre distance 76 mm and a 380 N·m rating: auto motor und sport on the Getrag 265 (secondary). The published
//   teeth span 76 mm with modules of 2.25 and 2.5 mm at 25–31°, as a car's box would.
//
// Reconstructed (ours): the modules and so the helix angles, the reverse idler (19 teeth), reverse as a spur train
// whose 16-tooth gear is shifted by 0.1 against undercut and engages with dogs, face widths, hands and the sleeves'
// order along the shaft.

import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_MANUAL_RWD_ARTICLE_EN, GEARBOX_MANUAL_RWD_EN } from '../../i18n/en/gearbox-manual-rwd.ts';
import { locale } from '../../i18n/locale.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';
import { GETRAG_420G_M3_E46 } from './manual-rwd-e46.ts';
import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';

const GETRAG_265_M3: GearboxRecord = {
  id: 'manual-rwd',
  name: GEARBOX_PAGE_NAMES['manual-rwd']!,
  car: 'bmw-m3-e30',
  layout: {
    kind: 'layshaft',
    desc: {
      id: 'manual-rwd',
      centreMm: 76,
      pressureAngle: 20,
      counterHand: 'right',
      main: { teeth: [23, 38], module: 2.25, faceWidth: 20 },
      speeds: [
        { teeth: [16, 36], module: 2.5, faceWidth: 24 },
        { teeth: [22, 32], module: 2.5, faceWidth: 20 },
        { teeth: [29, 31], module: 2.25, faceWidth: 18 },
        { teeth: [34, 26], module: 2.25, faceWidth: 16 },
        'direct',
      ],
      reverse: { teeth: [16, 19, 41], module: 2.25, helix: 0, faceWidth: 16, shift: [0.1, 0, 0], side: 1, engage: 'dog' },
      sleeves: [
        { id: '4-5', front: 5, back: 4 },
        { id: '2-3', front: 3, back: 2 },
        { id: '1-R', front: 1, back: 'R' },
      ],
      sleeveWidth: 20,
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.717, 2.403, 1.766, 1.263, 1.0], reverse: 4.234, ratedTorqueNm: 380, centreMm: 76 },
  verifyNote:
    'Передаточні числа 3,717 / 2,403 / 1,766 / 1,263 / 1,000, задній хід 4,234 і зубці всіх пар (головна 23/38, передачі 16/36, 22/32, 29/31 і 34/26, задній хід 16/41) — з омологаційних форм FISA N-5327 і A-5327, які BMW Motorsport подала на M3. ' +
    'Синхронізатори форма позначає на передачах з першої по п’яту, а на задньому ході позначки немає, тож у моделі його вмикають кулачки. Пари на кулісі, R і 1, 2 і 3, 4 і 5, теж звідти. ' +
    'Міжосьову відстань 76 мм і розрахунковий момент 380 Н·м наводить стаття auto motor und sport про цю коробку. ' +
    'Модулі 2,25 і 2,5 мм — наша оцінка; кути нахилу 25–31° випливають із них і з міжосьової. Проміжної шестерні заднього ходу форма не називає, у нас вона має 19 зубців. ' +
    'Ширини вінців, напрям нахилу зубців і порядок муфт уздовж вала — теж оцінка.',
  sources: [
    'https://historicdb.fia.com/sites/default/files/car_attachment/1601058002/homologation_form_number_5327_group_n.pdf',
    'https://historicdb.fia.com/sites/default/files/car_attachment/1662735601/homologation_form_number_5327_group_a.pdf',
    'https://www.auto-motor-und-sport.de/test/bmw-m3-e30/technische-daten/',
    'https://www.auto-motor-und-sport.de/oldtimer/getrag-5-gang-265-275-dogleg-schaltgetriebe-erster-gang-hinten-links/',
    'http://www.m3-klassik.de/m3_daten.htm',
    'https://en.wikipedia.org/wiki/BMW_M3_(E30)',
  ],
  unverified: [
    'published.centreMm',
    'published.ratedTorqueNm',
    'module',
    'helix',
    'faceWidth',
    'counterHand',
    'reverse.idler',
    'sleeves',
  ],
};

// The article (stage K1b). The layout: research §3.1; Getrag 265 in the BMW E12, E28, E24 and E23 and its dogleg
// pattern: auto motor und sport (the record's sources); the TR-6060 in the Corvette C6: Tremec (tr6060-mz6.ts);
// helical against spur pairs: NASA TM-106511, research §18.1.
const ARTICLE: GearboxArticle = {
  lead:
    'Механічна коробка з проміжним валом стоїть за поздовжнім двигуном задньопривідного авто. Первинний вал входить у неї з боку зчеплення, вторинний виходить з другого боку на тій самій осі, а під ними лежить проміжний вал. ' +
    'Шестерні всіх передач увесь час у зачепленні, а передачу вмикає муфта синхронізатора: вона з’єднує одну з них із вторинним валом.',
  how:
    'Головна пара постійно крутить проміжний вал від первинного. Кожна шестерня проміжного вала зачеплена з шестернею своєї передачі, а та сидить на вторинному валу вільно, на голчастому підшипнику. ' +
    'Тому в нейтралі крутиться все, крім самого вторинного вала. Непряма передача йде через два зачеплення, і її число — добуток чисел головної пари й пари передачі. ' +
    'Пряма передача з’єднує первинний вал із вторинним напряму, без жодного зачеплення. Задній хід іде через проміжну шестерню на окремій осі: третє зачеплення розвертає напрям. ' +
    'У Getrag 265 BMW M3 E30 пряма п’ята, а перша стоїть на кулісі ліворуч і назад, окремо від решти (схема «dogleg»), тож друга й третя лежать на одній прямій.',
  sound:
    'Шестерні передач косозубі: зуб входить у зачеплення поступово, а не вдаряє всією шириною, тому такі пари тихіші за прямозубі. На стенді NASA косозуба пара була тихішою за прямозубу в середньому на 9 дБ. ' +
    'Найтихіша пряма передача: жодна пара не передає моменту. Завивання шестерень чути в режимі «В авто» (демонстрація «Звук зубців»), а одну пару окремо — у лабораторії «Зроби шестерню».',
  pros: [
    'Пряма передача обходиться без зачеплень: найменші втрати й найтихіша робота',
    'Вали співвісні, тож коробка вузька й лягає в тунель за поздовжнім двигуном',
    'Шестерні постійно в зачепленні, а перемикає лише муфта: просто й міцно',
  ],
  cons: [
    'Непряма передача втрачає на двох зачепленнях, а не на одному',
    'Усі пари стоять одна за одною вздовж вала, тому коробка довга',
    'Поперечному двигуну з переднім приводом не пасує: там стоїть двовальна коробка',
  ],
  cars: [
    'BMW M3 (E30), 1986–1989: Getrag 265/5',
    'BMW серій E12, E28, E24 і E23: інші версії Getrag 265',
    'BMW M3 (E46), 2000–2006: Getrag S6S420G, шість передач, з педаллю зчеплення або як робот SMG II',
    'Chevrolet Corvette C6: Tremec TR-6060, шість передач',
  ],
};

export const MANUAL_RWD: GearboxPage = { id: 'manual-rwd', base: GETRAG_265_M3, variants: [GETRAG_420G_M3_E46], article: ARTICLE };

if (locale === 'en') applyGearboxEnglish(MANUAL_RWD, GEARBOX_MANUAL_RWD_EN, GEARBOX_MANUAL_RWD_ARTICLE_EN);
