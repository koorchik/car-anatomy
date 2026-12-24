// Page sequential, the motorcycle's dog box: the four-speed gearbox of the Honda CG125 (owner decision A2: one example
// of the type; Hewland's racing boxes are deferred).
//
// What is checked:
// - four speeds, constant mesh, chain final drive, the 2.50-18 and 3.00-17 tyres, a 1204 mm wheelbase and 100 kg dry:
//   Atlas Honda's page of the CG125 it still builds (Honda's licensee; Wikipedia says the bike is unchanged from the
//   1980s Japanese one), the 4 speeds, 95 kg dry and 105 km/h also in the English Wikipedia (secondary);
// - the 14 and 45 tooth sprockets with a 428 chain of the 2006 CG125: JT Sprockets' catalogue (secondary).
//
// - the ratios 2.769 / 1.722 / 1.272 / 1.000 with the teeth 13/36, 18/31, 22/28 and 25/25: the service manual of 1999 of
//   Hartford, another maker's copy of the engine (no Honda manual of the four-speed box was found).
//
// Not settled: the primary reduction. Hartford prints 4.055 (18/73) with a 15/41 chain, Haynes for Honda's five-speed UK
// bikes 4.055 and, from 1985, 3.333 (21/70). With the 14/45 chain 3.333 comes nearest the published 105 km/h (4.055
// gives a top speed well under 90 km/h at the limiter), so the page takes it and says so. Fourth's 24/24, the primary's
// teeth, the module, the centre distance, the dog rings and the drum's tracks are our reconstruction.

import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_SEQUENTIAL_ARTICLE_EN, GEARBOX_SEQUENTIAL_EN } from '../../i18n/en/gearbox-sequential.ts';
import { locale } from '../../i18n/locale.ts';
import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';
import { statedOf } from '../../shared/stated.ts';
import { STATED } from '../stated/gearboxes.ts';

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
    'Числа 2,769 / 1,722 / 1,272 / 1,000 разом із зубцями 13/36, 18/31, 22/28 і 25/25 друкує сервісний посібник Hartford (1999) до копії цього двигуна. Посібника Honda до чотириступінчастої коробки ми не знайшли; Haynes описує п’ятиступінчасті CG125 для Британії, і перша в них та сама, 13/36. ' +
    'Первинна передача в Hartford 4,055, у Haynes 4,055 або, з 1985 року, 3,333. Ми взяли 3,333: із зірочками 14 і 45 зубців лише вона підводить найбільшу швидкість близько до опублікованих 105 км/год, а з 4,055 виходить помітно менше 90 км/год. У Hartford до 4,055 ідуть інші зірочки, 15 і 41, і загальне число майже те саме, що в нас. ' +
    'Зубці четвертої (24/24 замість 25/25) і первинної, модуль 2 мм, міжосьова 49 мм, кулачкові кільця й доріжки барабана — наша реконструкція.',
  ...statedOf(STATED, 'sequential'),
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
