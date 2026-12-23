// Page sequential, the motorcycle's dog box: the four-speed gearbox of the Honda CG125 (owner decision A2: one example
// of the type; Hewland's racing boxes are deferred).
//
// What is checked:
// - four speeds, constant mesh, chain final drive, the 2.50-18 and 3.00-17 tyres, a 1204 mm wheelbase and 100 kg dry:
//   Atlas Honda's page of the CG125 it still builds (Honda's licensee; Wikipedia says the bike is unchanged from the
//   1980s Japanese one), the 4 speeds, 95 kg dry and 105 km/h also in the English Wikipedia (secondary);
// - the 14 and 45 tooth sprockets with a 428 chain of the 2006 CG125: JT Sprockets' catalogue (secondary).
//
// - first gear 13/36, 2.769: the Haynes manual 433 of the UK CG125 (specifications, p. 17 and 108). Its boxes have five
//   speeds, so only first gear is shared with this one.
//
// Not checked [Н]: the other three ratios, 1.722 / 1.272 / 1.000, agree in several secondary sources (research §3.4) but
// not against a Honda service manual: the copies online could not be opened (2026-12-05). The primary reduction is
// quoted as 3.333, 3.833 or 4.055 in different places; with the stock sprockets 3.333 comes nearest the published
// 105 km/h (the others give a top speed well under 90 km/h at the limiter), so the page takes it and says so. Teeth, module, centre distance, the dog
// rings and the drum's tracks are our reconstruction: Honda publishes none of them.

import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_SEQUENTIAL_ARTICLE_EN, GEARBOX_SEQUENTIAL_EN } from '../../i18n/en/gearbox-sequential.ts';
import { locale } from '../../i18n/locale.ts';
import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';

const CG125: GearboxRecord = {
  id: 'sequential',
  name: GEARBOX_PAGE_NAMES['sequential']!,
  // The page's motorcycle is a BikeRecord (src/data/bikes/), not a car: a named car must have a DriveCar.
  car: null,
  layout: {
    kind: 'sequential',
    desc: {
      id: 'sequential',
      centreMm: 49,
      module: 2,
      pressureAngle: 20,
      // 36/13 = 2.769, 31/18 = 1.722, 28/22 = 1.273, 24/24 = 1.000: the smallest teeth that give the quoted ratios.
      speeds: [
        { teeth: [13, 36], faceWidth: 12 },
        { teeth: [18, 31], faceWidth: 11 },
        { teeth: [22, 28], faceWidth: 10 },
        { teeth: [24, 24], faceWidth: 10 },
      ],
      rings: [
        { id: 'ring-12', front: 1, back: 2 },
        { id: 'ring-34', front: 3, back: 4 },
      ],
      ringWidth: 12,
      dogs: { teeth: 4, backlashDeg: 25, backCutDeg: 3 },
      drum: ['1', 'N', '2', '3', '4'],
      // 60/18 = 3.333.
      primary: { teeth: [18, 60], module: 2, faceWidth: 12 },
      spinLoss: { a: 0.1, b: 0.0003 },
      meshEfficiency: 0.985,
    },
  },
  published: { ratios: [2.769, 1.722, 1.272, 1.0], reverse: null, ratedTorqueNm: null, centreMm: null },
  verifyNote:
    'Чотири ступені з постійним зачепленням і ланцюг до заднього колеса підтверджує сторінка Atlas Honda, яка досі випускає CG125. ' +
    'Першу передачу, 36/13 = 2,769, дає посібник Haynes для британських CG125 із п’ятиступінчастою коробкою. Решта чисел, 1,722 / 1,272 / 1,000, збігаються в кількох вторинних джерелах, але з сервісним посібником Honda ми їх не звірили: його копії в мережі не відкрилися. ' +
    'Первинну передачу різні джерела називають 3,333, 3,833 або 4,055. Ми взяли 3,333: із зірочками 14 і 45 зубців лише вона підводить найбільшу швидкість близько до опублікованих 105 км/год, інші дають помітно менше 90 км/год. ' +
    'Зубці решти передач, модуль 2 мм, міжосьову 49 мм, кулачкові кільця й доріжки барабана Honda не публікує, це наша реконструкція.',
  sources: [
    'https://www.atlashonda.com.pk/cg-125-red/',
    'https://www.todomecanica.com/component/k2/download/2177_476f4008c01eacebfd887006d3e835cb.html',
    'https://en.wikipedia.org/wiki/Honda_CG125',
    'https://www.jtsprockets.com/catalogue/model/s166',
  ],
  unverified: ['published.ratios', 'primary', 'speeds', 'centreMm', 'module', 'rings', 'dogs', 'drum', 'spinLoss', 'meshEfficiency'],
};

// The article (stage K17a). Research §5: the drum, the dog clutch, few big dogs with wide windows and back-cut faces,
// flat shifts up with an ignition cut and blips down; motorcycles carry nearly all dog boxes in the world.
const ARTICLE: GearboxArticle = {
  lead:
    'Кулачкова коробка з барабаном стоїть майже в кожному мотоциклі. Передачу вмикають не синхронізатори, а кілька великих кулачків, що заходять у вікна на боці шестерні. ' +
    'Ногою не можна вибрати будь-яку передачу: кожен натиск повертає барабан на одну позицію, тож лише на одну вгору або вниз. Honda CG125 має чотири передачі й нейтраль між першою і другою.',
  how:
    'Два паралельні вали: первинний за зчепленням і вторинний із ведучою зірочкою. Кожна пара шестерень зачеплена завжди, шестерня на вторинному валу крутиться вільно, доки кулачкове кільце не з\'єднає її з валом. ' +
    'Кільця пересувають вилки, а вилки ведуть пальці в доріжках барабана. Доріжки зігнуті так, що поворот на одну позицію переводить одне кільце з передачі в середину, а інше з середини на нову передачу. ' +
    'Синхронізатора немає, тож швидкості кулачка й шестерні вирівнює сам удар: кулачки заходять, і різниця обертів зникає за мить. Енергія удару ½·J·Δω², тому чим більша різниця, тим гучніше клацає. ' +
    'Під навантаженням кулачки затиснуті, і вийти не можуть. На перемиканні вгору без зчеплення запалювання на кілька десятків мілісекунд вимикають: момент спадає, кулачки виходять, барабан повертається, і двигун, пригальмований новою передачею, знову тягне.',
  sound:
    'Головне в звуці — сам двигун: розгін на кожній передачі до високих обертів і короткий провал на відсічці, після якого оберти падають до нової передачі. ' +
    'Кулачки клацають на кожному перемиканні, і цей стук чути навіть на дорожньому мотоциклі, особливо коли з нейтралі вмикають першу: зчеплення вичавлене, а первинний вал ще крутиться.',
  pros: [
    'Швидке перемикання: поворот барабана й вхід кулачків триває кілька десятків мілісекунд',
    'Не можна помилитися передачею: барабан веде лише на сусідню',
    'Кулачки не зношуються тертям, як синхронізатори, і коробка вузька й легка',
  ],
  cons: [
    'Кулачки б\'ють, якщо оберти не збіглися, тож без відсічки чи зчеплення перемикання різке',
    'Щоб перейти з четвертої на першу, треба пройти всі передачі по черзі',
    'У машині такий механізм дорогий і шумний, тому там він лишився в перегонах',
  ],
  cars: [
    'Honda CG125: чотири передачі, нейтраль між першою і другою',
    'Майже всі мотоцикли з ручною коробкою: та сама схема з п\'ятьма чи шістьма передачами',
    'Перегонові авто з коробками Hewland і Xtrac: кулачки й барабан, який крутить важіль або привід',
  ],
};

export const SEQUENTIAL: GearboxPage = { id: 'sequential', base: CG125, variants: [], article: ARTICLE };

if (locale === 'en') applyGearboxEnglish(SEQUENTIAL, GEARBOX_SEQUENTIAL_EN, GEARBOX_SEQUENTIAL_ARTICLE_EN);
