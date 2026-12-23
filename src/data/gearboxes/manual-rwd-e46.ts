// A variant of page manual-rwd: the Getrag S6S420G of the BMW M3 E46 (2000–2006), one record with two controls, the
// driver's lever and clutch pedal or the SMG II actuator (stage K17b): BMW built the M3 with either on the same box.
//
// What is published:
// - ratios 4.227 / 2.528 / 1.669 / 1.226 / 1.000 / 0.828 and reverse 3.746: BMW's technical training for the E46 M3
//   (ST041, the technical data table) and again in the drivetrain chapter of the E92 M3's training (ST709), primary;
// - that SMG II is the same S6S420G with a hydraulic unit, an actuator at the back of the box, a clutch slave cylinder
//   with a travel sensor and a dry single-plate SAC clutch, and that a shift runs as clutch out, gear change with the
//   synchroniser, clutch in, with the engine's torque taken away and given back by the DME: BMW ST041, the SMG II
//   chapter (primary). The chapter gives no times.
// - 80 ms for the fastest SMG II shifts: BMW's press release on the second-generation SMG (2001), as quoted by a
//   search engine and the car press; we could not open the release itself, so the figure stays unverified.
//
// Reconstructed (ours): with the main pair 29/39 every ratio is met to the three places BMW prints, on any centre
// distance from 80 to 90 mm (gear-pick.ts over modules of 1.75–3.5 mm and helices of 15–35°); 84 mm is an estimate.
// Reverse 14/39 through an idler gives 3.746 too; at a 25° helix the 14-tooth gear is not undercut (a spur one would
// be), so reverse is taken as helical and synchronised, as in many six-speeds. Motorsport Australia's recognition
// document of the M3 has an "N" for the synchroniser of reverse: one letter in a form the federation fills in itself,
// so the synchroniser stays until a BMW repair manual settles it. Face widths, hands, the sleeves' order and the gate
// are estimates, and so is how the seven steps share the 80 ms (control/amt.ts).

import type { GearboxRecord } from '../../drivetrain/catalogue.ts';
import { GEARBOX_PAGE_NAMES } from '../gearbox-names.ts';

export const GETRAG_420G_M3_E46: GearboxRecord = {
  id: 'manual-rwd/bmw-m3-e46',
  name: GEARBOX_PAGE_NAMES['manual-rwd/bmw-m3-e46']!,
  car: 'bmw-m3-e46',
  layout: {
    kind: 'layshaft',
    desc: {
      id: 'manual-rwd/bmw-m3-e46',
      centreMm: 84,
      pressureAngle: 20,
      counterHand: 'right',
      main: { teeth: [29, 39], module: 2.25, faceWidth: 22 },
      speeds: [
        { teeth: [21, 66], module: 1.75, faceWidth: 24 },
        { teeth: [25, 47], module: 2, faceWidth: 24 },
        { teeth: [29, 36], module: 2.25, faceWidth: 21 },
        { teeth: [34, 31], module: 2.25, faceWidth: 19 },
        'direct',
        { teeth: [52, 32], module: 1.75, faceWidth: 17 },
      ],
      reverse: { teeth: [14, 22, 39], module: 2.5, helix: 25, faceWidth: 18, side: 1, engage: 'synchro' },
      sleeves: [
        { id: '5-6', front: 5, back: 6 },
        { id: '3-4', front: 3, back: 4 },
        { id: '1-2', front: 1, back: 2 },
        { id: 'R', front: null, back: 'R' },
      ],
      sleeveWidth: 20,
      meshEfficiency: 0.99,
      gateForward: 'front',
    },
  },
  published: { ratios: [4.227, 2.528, 1.669, 1.226, 1.0, 0.828], reverse: 3.746, ratedTorqueNm: null, centreMm: null },
  amt: {
    name: 'SMG II',
    // The fastest program (S6): 80 ms with the clutch open, from the old gear out to the new one in; the split is ours.
    timing: { torqueDownS: 0.02, clutchOpenS: 0.015, neutralS: 0.015, syncS: 0.05, engageS: 0.015, clutchCloseS: 0.04, torqueUpS: 0.05 },
    maxSleeveN: 3000,
  },
  verifyNote:
    'Передаточні числа 4,227 / 2,528 / 1,669 / 1,226 / 1,000 / 0,828 і задній хід 3,746 — з навчальних матеріалів BMW для M3 E46 (ST041) і ще раз з матеріалів для M3 E92 (ST709). ' +
    'Ті самі матеріали кажуть, що SMG II — це та сама коробка S6S420G з гідравлічним блоком, приводом перемикання ззаду на картері й робочим циліндром зчеплення з датчиком ходу, і описують перемикання: зчеплення розмикається, поки двигун скидає момент, привід перемикає передачу через синхронізатор, зчеплення замикається, і двигун повертає момент. Часу вони не дають. ' +
    '80 мс на найшвидше перемикання SMG II наводять пресреліз BMW 2001 року за переказом пошуковика й автомобільна преса; сам реліз ми відкрити не змогли. Як ці 80 мс діляться між кроками — наша оцінка. ' +
    'Зубці, модулі й кути нахилу — наша реконструкція: з головною парою 29/39 усі числа збігаються з трьома знаками BMW на будь-якій міжосьовій від 80 до 90 мм, а 84 мм — оцінка. ' +
    'Задній хід 14/39 через проміжну шестерню теж дає 3,746; з нахилом зубців 25° шестерню на 14 зубців не підрізає, тож задній хід узято косозубим. Чи має задній хід синхронізатор, точно не відомо: у моделі він є, а картка, яку австралійська автоспортивна федерація склала на це авто, позначає, що немає. Ширини вінців, напрям нахилу, порядок муфт і схема куліси — оцінка. ' +
    'Головна передача авто 3,62, як у тій самій картці й у запчастинах для заводського диференціала M3; ST041 друкує 3,64.',
  sources: [
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/1%20M3%20Complete%20Vehicle.pdf',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST041%20M3%20Complete%20Vehicle/5%20SMG.pdf',
    'https://archive.org/download/BMWTechnicalTrainingDocuments/ST709%204th%20Generation%20M3%20Complete%20Vehicle/05_4th%2520Generation%2520M3%2520Drivetrain.pdf',
    'https://motorsport.org.au/wpblob0fe832abcb/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-18-007-bmw-e46-m3.pdf',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'counterHand', 'centreMm', 'reverse', 'sleeves', 'gateForward', 'amt.timing', 'amt.maxSleeveN'],
};
