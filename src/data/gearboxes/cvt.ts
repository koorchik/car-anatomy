// Page cvt, the variator: Subaru's Lineartronic TR580, a chain CVT, in the Forester SJ 2.5i (owner decision A2: one
// example of the type; the Corolla's push belt, the Jatco JF016E and Nissan's toroidal Extroid are deferred).
//
// What is published:
// - the ratio range 3.581-0.570, the reverse 3.667 and the final drive 3.70 of the 2014 Forester 2.5i CVT: Subaru of
//   America's 2014 Forester specifications (primary); the EPA test car list agrees through its N/V 26.9 rpm per mph;
// - the Active All-Wheel Drive with an electronically managed transfer clutch, the CVT's adaptive control and a low
//   range in the 2.5i: the same press kit (primary);
// - the TR580's name, its chain and the 250 N·m rating: the English Wikipedia's list of Subaru transmissions
//   (secondary).
//
// Ours [estimates]: the pulleys' smallest radius, centre distance, sheave angle, the chain's friction and safety
// factor, the ratio rate, the reduction pair's teeth, the forward clutch, the converter's size and the losses. The
// reduction pair comes from one assumption: with pulleys that reach the same smallest and largest radii, the variator
// spans ρ to 1/ρ, and 3.581/0.570 = ρ² gives ρ = 2.5065 and a reduction of √(3.581·0.570) = 1.4287; 40/28 = 1.4286
// gives back 3.581 and 0.570.

import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_CVT_ARTICLE_EN, GEARBOX_CVT_EN } from '../../i18n/en/gearbox-cvt.ts';
import { locale } from '../../i18n/locale.ts';
import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { forwardClutch } from '../../drivetrain/layouts/cvt.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';

/** Peak torque of the FB25 (Subaru: 174 lb-ft) times the converter's stall ratio: what the forward clutch holds, N·m. */
const FORWARD_HOLD_NM = 235 * 1.81;

const TR580_FORESTER: GearboxRecord = {
  id: 'cvt',
  name: GEARBOX_PAGE_NAMES['cvt']!,
  // The page's car is the CVT car of src/data/cvt-cars/ (CVT_PAGE_CAR); the record names none, as the Prius's box does,
  // because a named car must have a DriveCar.
  car: null,
  layout: {
    kind: 'cvt',
    desc: {
      id: 'cvt',
      pressureAngle: 20,
      variator: { kind: 'chain', rMin: 30, rMax: 75.2, centre: 165, sheaveHalfAngle: 11, mu: 0.09, safety: 1.3, maxRate: 2 },
      secondaryDirection: 270,
      outputDirection: 200,
      pulleyZ: 140,
      pulleyInertia: 0.035,
      reduction: { teeth: [28, 40], module: 2.5, helix: 25, faceWidth: 24, z: 240 },
      forward: forwardClutch(FORWARD_HOLD_NM),
      spinLoss: { a: 3, b: 0.02 },
      meshEfficiency: 0.99,
      variatorEfficiency: 0.93,
    },
  },
  published: { ratios: [3.581, 0.57], reverse: 3.667, ratedTorqueNm: 250, centreMm: null },
  verifyNote:
    'Діапазон чисел 3,581–0,570, задній хід 3,667 і головну передачу 3,70 дає специфікація Subaru of America для Forester 2014 року з двигуном 2.5 і варіатором; список EPA підтверджує їх через 26,9 об/хв на милю за годину на найвищому числі. ' +
    'Назву TR580, ланцюг замість ременя й розрахунковий момент 250 Н·м ми взяли з англійської Вікіпедії. ' +
    'Розміри шківів, міжосьову 165 мм, кут щік 11°, тертя ланцюга 0,09 і запас притискання 1,3, швидкість зміни числа, гідротрансформатор, пакет муфти переднього ходу й втрати Subaru не публікує: це наша оцінка. ' +
    'Понижувальну пару 40/28 ми вивели з одного припущення: якщо обидва шківи мають однакові найменший і найбільший радіуси, варіатор дає від ρ до 1/ρ, і тоді 3,581/0,570 = ρ² дає пару √(3,581·0,570) = 1,4287. ' +
    'Ряд заднього ходу не намальовано: його зубців немає в джерелах.',
  sources: [
    'https://media.subaru.com/download.do?id=394',
    'https://media.subaru.com/pressrelease/716/1/2014-subaru-forester-press-kit',
    'https://www.epa.gov/sites/default/files/2016-07/14tstcar.csv',
    'https://en.wikipedia.org/wiki/List_of_Subaru_transmissions',
  ],
  unverified: ['name', 'published.ratedTorqueNm', 'variator', 'reduction', 'forward', 'spinLoss', 'variatorEfficiency', 'pulleyInertia'],
};

// The article (stage K14). Research §11: the push belt and the chain, the clamp F_s ≥ S_f·T·cos λ/(2μ·r_p), the open
// belt's length; LuK's chain (Audi multitronic): range about 6, 1 % of fuel from 6.0 to 6.5, over-clamping hurts.
const ARTICLE: GearboxArticle = {
  lead:
    'Варіатор не має передач: число змінюється плавно. Два шківи, кожен із двох конічних щік, і сталевий ланцюг між ними. Коли щоки первинного шківа сходяться, ланцюг піднімається на більший радіус, а на вторинному опускається, і число зменшується. ' +
    'Subaru Lineartronic TR580 у Forester із двигуном 2.5 змінює число від 3,581 до 0,570, тобто в 6,3 раза.',
  how:
    'Число варіатора — це відношення радіусів, на яких ланцюг лежить на двох шківах. Довжина ланцюга стала, тож якщо він піднімається на одному шківі, то мусить опуститися на другому: L = 2C·cos γ + π(r₁ + r₂) + 2γ(r₂ − r₁). ' +
    'Рухома щока кожного шківа — це поршень. Тиск оливи на вторинному шківі притискає ланцюг так, щоб він не ковзав: F = S·T·cos λ/(2μ·r). Більший тиск на первинному зсуває число. ' +
    'Момент передає тертя пальців ланцюга об щоки, тому притискати треба з запасом, але не більше: зайвий тиск коштує палива. ' +
    'Блок керування вибирає не передачу, а оберти двигуна. На повному газу він тримає оберти найбільшої потужності, а авто розганяється, бо число зменшується. Тому розгін на варіаторі звучить як одна протяжна нота.',
  sound:
    'Ланцюг гуде з частотою, з якою його пальці набігають на шків, але під двигуном цього майже не чути. Головне в звуці — оберти: на повному газу вони піднімаються до найбільшої потужності й стоять, поки авто розганяється. ' +
    'Багатьом водіям це не подобається, тому в Forester 2.0XT Subaru дала ручні режими на шість і вісім сталих чисел: варіатор тримає число й перемикає їх, як автомат. Режим «7 ступенів» у демонстрації робить те саме з нашими числами.',
  pros: [
    'Двигун може працювати на будь-яких обертах за будь-якої швидкості: на найменшій витраті або на найбільшій потужності',
    'Розгін без розривів тяги і без поштовхів перемикань',
    'Великий діапазон, 6,3 раза, з одного механізму',
  ],
  cons: [
    'Момент передає тертя, тому ланцюг треба сильно притискати: насос забирає потужність, а момент обмежений',
    'ККД нижчий, ніж у механічної коробки, особливо на великих обертах',
    'Звук сталих обертів на розгоні багатьом здається неприродним',
  ],
  cars: [
    'Subaru Forester SJ 2.5i: Lineartronic TR580',
    'Subaru Outback BS 2.5i: Lineartronic TR580',
    'Audi A4 B6 і B7 з передніми провідними колесами: multitronic 01J, теж ланцюг LuK',
  ],
};

/** The page's car, a CVT car (src/data/cvt-cars/) by its shared id. */
export const CVT_PAGE_CAR = 'subaru-forester-sj';

export const CVT: GearboxPage = { id: 'cvt', base: TR580_FORESTER, variants: [], article: ARTICLE };

if (locale === 'en') applyGearboxEnglish(CVT, GEARBOX_CVT_EN, GEARBOX_CVT_ARTICLE_EN);
