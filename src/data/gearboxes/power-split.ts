// Page power-split: Toyota's power-split transaxle of the third-generation Prius (XW30, 2009–2015), known as the P410:
// the one example of the type (owner decision A2). Stage K15a gave the core and the car its numbers; stage K15b the
// page with its article, its English text and the verify note.
//
// What is published:
// - every tooth count: power-split set ring 78, planets 23, sun 30, four planets; MG2's reduction set ring 58,
//   planets 18, sun 22, five planets, its carrier fixed to the case; counter gears 54 → 55; final drive 24 → 77; the
//   reduction 2.636 and the ring-to-differential ratio (77/24)(55/54) = 3.27: ORNL/TM-2010/253, Table 2.6 (primary,
//   a teardown);
// - the differential ratio 3.267 (Toyota GB's 2009 launch pack, primary), which the teeth give as 3.2677;
// - MG2: 60 kW, 207 N·m, 13 500 rpm (ORNL Table 2.1 and Toyota); MG1: 42 kW (ORNL, Toyota); the rotors' masses and
//   diameters (ORNL Tables 2.7 and 2.9), from which the inertias here are a thick cylinder's; the stators and the
//   stacks' lengths (the same tables), and the order along the axis, MG1 between the bell housing and the gears (§2.3.1).
//
// Ours: the modules, helix angles and face widths, the sun's profile shift (30 + 2·23 = 76, not 78, so the sun must be
// shifted for all three to run on one carrier: research §2.2), the sets' places along the axis and where the counter
// shaft and the differential stand. MG1's torque and speed limits are not published for this generation: its torque is
// taken as what holds the engine at its peak (30/108 of 142 N·m) with a fifth in hand, its speed as 10 000 rpm.

import type { GearboxArticle, GearboxPage, GearboxRecord } from '../../drivetrain/catalogue.ts';
import { applyGearboxEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_POWER_SPLIT_ARTICLE_EN, GEARBOX_POWER_SPLIT_EN } from '../../i18n/en/gearbox-power-split.ts';
import { locale } from '../../i18n/locale.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';

export const TOYOTA_P410: GearboxRecord = {
  id: 'power-split',
  name: GEARBOX_PAGE_NAMES['power-split']!,
  car: 'toyota-prius-xw30',
  layout: {
    kind: 'power-split',
    desc: {
      id: 'power-split',
      pressureAngle: 20,
      split: { sun: 30, planet: 23, ring: 78, planets: 4, module: 1.5, helix: 20, faceWidth: 18, z: 50 },
      reduction: { sun: 22, planet: 18, ring: 58, planets: 5, module: 1.5, helix: 20, faceWidth: 18, z: 120 },
      counter: { teeth: [54, 55], module: 2.5, helix: 25, faceWidth: 24, z: 85 },
      final: { teeth: [24, 77], module: 3, helix: 22, faceWidth: 32, z: 40 },
      counterDirection: 110,
      diffDirection: 170,
      // Rotor inertias: ½·m·(r_o² + r_i²) of ORNL's 3.93 kg, 151.3/90 mm generator rotor and 6.7 kg, 160.4/51 mm motor rotor.
      mg1: { id: 'MG1', maxNm: 48, maxKw: 42, maxRpm: 10000, rotorInertia: 0.0152 },
      mg2: { id: 'MG2', maxNm: 207, maxKw: 60, maxRpm: 13500, rotorInertia: 0.0237 },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [], reverse: null, ratedTorqueNm: null, centreMm: null, finalDrive: 3.267 },
  verifyNote:
    'Усі зубці обох планетарних рядів, проміжної пари й головної передачі, а також кількість сателітів узято з розбирання коробки в звіті ORNL/TM-2010/253 (таблиця 2.6). Вони дають число від коронної до диференціала 3,268, а Toyota пише 3,267. ' +
    'Потужність, момент і оберти MG2 (60 кВт, 207 Н·м, 13 500 об/хв) і потужність MG1 (42 кВт) дають ORNL і Toyota. Момент MG1 (48 Н·м) і його межу обертів (10 000 об/хв) для цього покоління не опубліковано: ми взяли момент, що тримає двигун на його найбільшому моменті з запасом у п’яту частину, і оберти з запасом. ' +
    'Модуль, кут нахилу й ширина зубців, зміщення профілю сонячної шестерні (30 + 2·23 = 76, а не 78, тож без зміщення сонячна, сателіти й коронна не стали б на одне водило), точні місця рядів і моторів уздовж осі — наша оцінка; порядок (MG1 між дзвоном картера й рядами, MG2 за ними) і розміри пластин обох моторів дає те саме розбирання ORNL. ' +
    'Керування (коли запускати двигун, на яких обертах його тримати, скільки брати з батареї) Toyota не публікує. Ми написали своє за тим, що каже Toyota: рушання й рух до 70 км/год на електриці, двигун на сильній педалі, обмеження 180 км/год.',
  sources: [
    'https://citelec.vub.ac.be/EVS24/files/proceedings/EVS-24-740055.pdf',
    'https://info.ornl.gov/sites/publications/Files/Pub26762.pdf',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/Prius-gen3-UK-launch-pack-2009.pdf',
    'https://web.archive.org/web/20101226001731/http://pressroom.toyota.com/pr/tms/toyota/document/10_Prius_Product_Info_final.pdf',
  ],
  unverified: ['module', 'helix', 'faceWidth', 'shift', 'z', 'counterDirection', 'diffDirection', 'mg1.maxNm', 'mg1.maxRpm', 'rotorInertia'],
};

// The article (stage K15b). Research §12: the Willis relation 30·ω_MG1 + 78·ω_ring = 108·ω_engine, the 72/28 split of
// the engine's torque, MG1's reaction, the circulating power when MG1 turns backward, no reverse gear (MG2 turns
// backward) (prius.ecrostech.com); Toyota's launch pack for electric driving below 70 km/h, the 100 kW system and the
// battery; ORNL for the Prius 2004 and the Camry 2007, Wikipedia (secondary) for the P610.
const ARTICLE: GearboxArticle = {
  lead:
    'Гібрид із розподілом потужності не має ні передач, ні зчеплення, ні гідротрансформатора. Двигун, генератор MG1 і колеса з’єднує один планетарний ряд, і оберти двигуна не прив’язані до швидкості авто: їх задає MG1. ' +
    'Тяговий мотор MG2 тягне колеса сам або разом із двигуном, а на гальмуванні повертає енергію в батарею.',
  how:
    'Двигун крутить водило планетарного ряду, MG1 сидить на сонячній шестерні, а коронна йде до коліс. Швидкості трьох частин зв’язує одна рівність: 30·ω_MG1 + 78·ω_корон = 108·ω_дв. ' +
    'На номограмі це три осі, і три точки завжди лежать на одній прямій: якщо коронна стоїть разом з авто, а двигун крутиться, MG1 крутиться вперед у 3,6 раза швидше за двигун; якщо двигун стоїть, а авто їде, MG1 крутиться назад. ' +
    'Момент двигуна ділиться в тій самій пропорції: 72 % іде на коронну, 28 % на сонячну, і MG1 мусить тримати ці 28 %, інакше двигун просто розкрутить його. Тримаючи, MG1 виробляє струм, який іде в MG2 або в батарею. ' +
    'Що сильніше MG1 гальмує, то нижче оберти двигуна, тож MG1 разом із MG2 працює як безступінчаста передача. Коли авто їде швидше, ніж дозволяють оберти двигуна, MG1 переходить через нуль і крутиться назад: тепер він сам бере струм і працює двигуном. ' +
    'Заднього ходу немає: MG2 просто крутиться в інший бік, ніж під час руху вперед. Стартера теж немає: двигун розкручує MG1.',
  sound:
    'На рушанні й на малій швидкості чути лише тихе завивання моторів та інвертора, двигун стоїть. Коли він заводиться, оберти не йдуть за швидкістю авто: на сильній педалі двигун одразу виходить на високі оберти й тримає їх, поки авто розганяється, як на варіаторі. ' +
    'На цій сторінці чути двигун 2ZR-FXE; мотори й шестерні поки беззвучні.',
  pros: [
    'Двигун працює на вигідних обертах за будь-якої швидкості, а на малій стоїть зовсім',
    'Механічно проста: два планетарні ряди без муфт і гальм, жодного перемикання',
    'MG2 повертає енергію гальмування в батарею',
  ],
  cons: [
    'Частина потужності двигуна проходить через MG1 і MG2 як електрика й губиться в моторах та інверторі',
    'Коли MG1 крутиться назад на високій швидкості, потужність циркулює колом, і втрати ростуть',
    'Найбільша швидкість обмежена обертами MG2 і MG1',
  ],
  cars: [
    'Toyota Prius третього покоління (XW30, 2009–2015): Toyota P410',
    'Toyota Prius другого покоління (2004): MG2 прямо на коронній, без редукторного ряду, головна передача 4,113',
    'Toyota Camry Hybrid 2007: редукторний ряд MG2 2,478, головна передача 3,542',
    'Toyota Prius четвертого покоління: коробка P610 з паралельними валами замість редукторного ряду',
  ],
};

export const POWER_SPLIT: GearboxPage = { id: 'power-split', base: TOYOTA_P410, variants: [], article: ARTICLE };

if (locale === 'en') applyGearboxEnglish(POWER_SPLIT, GEARBOX_POWER_SPLIT_EN, GEARBOX_POWER_SPLIT_ARTICLE_EN);
