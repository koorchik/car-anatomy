// The gearboxes of the four-wheel-drive cars (stages K16a, K16b; the last three W3): records outside GEARBOX_PAGES,
// since the drivetrains section shows the cars' drivelines rather than a gearbox. What the visitor reads as unchecked is in
// the articles of their layouts (src/data/drive-layouts/); what is checked and what is ours is said here and in `unverified`.
//
// Subaru TY856 of the WRX STI (VA, MY2015–2018), a longitudinal two-shaft transaxle with the front final drive in its
// case and the centre differential behind the gears (Subaru of America's 2015 press kit, primary: a "specially
// reinforced 6-speed manual", planetary centre differential 41:59). Ratios 3.636 / 2.235 / 1.521 / 1.137 / 0.971 /
// 0.756, reverse 3.545 and final drive 3.90 from the same press kit's specifications sheet (primary,
// media.subaru.com download 559), as Wikipedia's list of Subaru transmissions gives them for the TY856UW6AA (which
// gives third as 1.590 for MY2019–2021). The final drive 3.90 is also the EPA test car list's axle ratio of the 2015
// car (primary). Reconstructed (ours): every tooth, module and helix at an estimated
// 80 mm between the shafts; third 23/35 = 1.5217 and fourth 29/33 = 1.1379 are the nearest pairs with 15–35° helix,
// since 1.521 and 1.137 themselves need more than 70 teeth on a gear; first 11/40 needs a profile shift against
// undercut. The front pinion and crown wheel 10/39 give 3.900 exactly; their module, the reverse's compound idler,
// face widths, hands and the sleeves' order are estimates.
//
// Toyota H151F of the Land Cruiser 100 with the 1HD-FTE (Europe, HDJ100R-GNMEZW): a countershaft box with a direct
// fourth. Ratios 4.081 / 2.294 / 1.490 / 1.000 / 0.881 and reverse 4.313 from Toyota's New Car Features NCF147E,
// Appendix: Major Technical Specifications (primary). Reconstructed (ours): at an estimated 90 mm between the shafts
// only a handful of main pairs give all four indirect ratios to three places with 15–35° helices; we took 17/22, the
// coarsest module. No reverse pair through an idler gives 4.313 with that main pair: 15/50 gives 4.314. Modules, face
// widths, hands and the sleeves' order are estimates.

import type { GearboxRecord } from '../../drivetrain/catalogue.ts';
import type { DctDesc } from '../../drivetrain/layouts/dct.ts';
import { applyGearboxNotesEnglish } from '../../i18n/en/apply-gearbox.ts';
import { GEARBOX_AWD_EN } from '../../i18n/en/gearbox-awd.ts';
import { locale } from '../../i18n/locale.ts';

export const SUBARU_TY856: GearboxRecord = {
  id: 'subaru-ty856',
  name: 'Subaru TY856',
  car: 'subaru-wrx-sti-va',
  layout: {
    kind: 'transaxle',
    desc: {
      id: 'subaru-ty856',
      centreMm: 80,
      // The output (drive pinion) shaft below the main shaft, as in Subaru's longitudinal boxes.
      outputDeg: 180,
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [11, 40], module: 2.75, faceWidth: 24, shift: [0.3, -0.3] },
        { teeth: [17, 38], module: 2.5, faceWidth: 22 },
        { teeth: [23, 35], module: 2.5, faceWidth: 20 },
        { teeth: [29, 33], module: 2.25, faceWidth: 19 },
        { teeth: [34, 33], module: 2.25, faceWidth: 18 },
        { teeth: [41, 31], module: 2, faceWidth: 18 },
      ],
      reverse: { teeth: [17, 34, 22, 39], module: 2.25, helix: 0, faceWidth: 18, side: 1, engage: 'synchro' },
      sleeves: [
        { id: '1-2', shaft: 'output', front: 1, back: 2 },
        { id: '3-4', shaft: 'input', front: 3, back: 4 },
        { id: '5-6', shaft: 'input', front: 5, back: 6 },
        { id: 'R', shaft: 'output', front: 'R', back: null },
      ],
      sleeveWidth: 20,
      final: { kind: 'bevel', teeth: [10, 39], module: 5, faceWidth: 30, shift: 0.5, side: -1 },
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [3.636, 2.235, 1.521, 1.137, 0.971, 0.756], reverse: 3.545, ratedTorqueNm: null, centreMm: null, finalDrive: 3.9 },
  sources: [
    'https://media.subaru.com/pressrelease/575/1/2015-subaru-wrx-sti',
    'https://media.subaru.com/download.do?id=559',
    'https://en.wikipedia.org/wiki/List_of_Subaru_transmissions',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'shift', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.shift', 'final.side'],
};

export const TOYOTA_H151F: GearboxRecord = {
  id: 'toyota-h151f',
  name: 'Toyota H151F',
  car: 'toyota-land-cruiser-100',
  layout: {
    kind: 'layshaft',
    desc: {
      id: 'toyota-h151f',
      centreMm: 90,
      pressureAngle: 20,
      counterHand: 'right',
      main: { teeth: [17, 22], module: 4, faceWidth: 26 },
      speeds: [
        { teeth: [13, 41], module: 3, faceWidth: 28, shift: [0.3, -0.3] },
        { teeth: [22, 39], module: 2.75, faceWidth: 26 },
        { teeth: [33, 38], module: 2.25, faceWidth: 24 },
        'direct',
        { teeth: [47, 32], module: 2, faceWidth: 22 },
      ],
      reverse: { teeth: [15, 22, 50], module: 2.5, helix: 0, faceWidth: 22, shift: [0.12, 0, 0], side: 1, engage: 'synchro' },
      sleeves: [
        { id: '3-4', front: 4, back: 3 },
        { id: '1-2', front: 2, back: 1 },
        { id: '5-R', front: 5, back: 'R' },
      ],
      sleeveWidth: 22,
      meshEfficiency: 0.99,
    },
  },
  published: { ratios: [4.081, 2.294, 1.49, 1.0, 0.881], reverse: 4.313, ratedTorqueNm: null, centreMm: null },
  sources: ['https://lc100e.github.io/pdf/ncf/ncf147e/m_ap_0306.pdf'],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'shift', 'counterHand', 'centreMm', 'reverse', 'sleeves'],
};

// Toyota GR Yaris six-speed manual (2020, the 261 PS car), a transverse box with two output shafts, each with its own
// pinion on the one ring gear: 3.941 for first to fourth, 3.350 for fifth, sixth and reverse. Ratios 3.538 / 2.238 /
// 1.535 / 1.162 / 1.081 / 0.902, reverse 3.831 and both final drives from Toyota's specifications of the 2024
// facelift, whose column "Reference: GR Yaris 2020 Manual Transmission" gives the car of this record (primary), and
// from Motorsport Australia's recognition document 3-22-005 of the GR Yaris Rallye. The record draws one output shaft:
// fifth, sixth and reverse are toothed for their overall ratios over 3.941 (secondFinalDrive), so the core and the 3D
// see the real overall ratios. Reconstructed (ours): every tooth, module and helix at an estimated 78 mm between the
// shafts; third 43/28 = 1.5357 is the nearest pair with a 15–35° helix; the final pair 17/67 = 3.9412; reverse through
// a compound idler 17 → 29 and 22 → 42.

export const TOYOTA_GR_YARIS_6MT: GearboxRecord = {
  id: 'toyota-gr-yaris-6mt',
  name: 'Toyota GR Yaris 6MT',
  car: 'toyota-gr-yaris',
  layout: {
    kind: 'transaxle',
    desc: {
      id: 'toyota-gr-yaris-6mt',
      centreMm: 78,
      outputDeg: 216,
      pressureAngle: 20,
      inputHand: 'right',
      speeds: [
        { teeth: [13, 46], module: 2.5, faceWidth: 22, shift: [0.3, -0.3] },
        { teeth: [21, 47], module: 2, faceWidth: 20 },
        { teeth: [28, 43], module: 2, faceWidth: 18 },
        { teeth: [37, 43], module: 1.75, faceWidth: 17 },
        { teeth: [37, 34], module: 2, faceWidth: 16 },
        { teeth: [30, 23], module: 2.75, faceWidth: 15 },
      ],
      reverse: { teeth: [17, 29, 22, 42], module: 2.25, helix: 0, faceWidth: 16, side: 1, engage: 'synchro' },
      sleeves: [
        { id: '1-2', shaft: 'output', front: 1, back: 2 },
        { id: '3-4', shaft: 'input', front: 3, back: 4 },
        { id: '5-6', shaft: 'input', front: 5, back: 6 },
        { id: 'R', shaft: 'output', front: 'R', back: null },
      ],
      sleeveWidth: 18,
      final: { kind: 'helical', teeth: [17, 67], module: 2.75, faceWidth: 26, centreMm: 128, deg: 261 },
      meshEfficiency: 0.99,
    },
  },
  published: {
    ratios: [3.538, 2.238, 1.535, 1.162, 1.081, 0.902],
    reverse: 3.831,
    ratedTorqueNm: null,
    centreMm: null,
    finalDrive: 3.941,
    secondFinalDrive: { ratio: 3.35, speeds: [5, 6, 'R'] },
  },
  sources: [
    'https://cdn.uc.assets.prezly.com/f64bd841-53eb-419f-8818-d44d4706f17e/-/inline/no/GR%20Yaris%202024_DPL_Specs%20sheet.pdf',
    'https://motorsport.org.au/wp-content/uploads/docs/default-source/sporting-technical/group-3e/3-22-005-toyota-yaris-gr.pdf',
    'https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf',
    'https://media.toyota.co.uk/?p=11533',
  ],
  unverified: ['teeth', 'module', 'helix', 'faceWidth', 'shift', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.centreMm'],
};

// The seven-speed dual-clutch boxes of the longitudinal cars (stage W3): Audi's S tronic 0B5 of the first Q5, its
// successor in the Q5 45 TFSI and the Macan's PDK. All three stand behind an engine ahead of the front axle and carry the
// front final drive in their case, and each hands the torque over behind itself, to centre gears or to a coupling, before
// any of it reaches that final drive: `outputAhead`.
//
// What is published:
// - 0B5: every pair's teeth, 48:13, 47:21, 53:34, 47:40, 43:47, 38:51 and 37:60, reverse 53:18, and the final drives, in
//   front a spur pair 35:31 and a bevel pair 33:8, 4.657 together, at the rear 42:9: Audi's workshop manual of the first
//   Q5, "Allocation of gearbox to engine", 2.0 TFSI of 155 kW, read on workshop-manuals.com (primary). Odd speeds on the solid shaft behind
//   K1, even ones and reverse on the hollow one behind K2, the gears 4, 6, 2, R, 1, 3, 7, 5 from the front back: Audi's
//   press text of 2008 (a copy of it, so secondary).
// - Q5 45 TFSI: 3.188 / 2.190 / 1.517 / 1.057 / 0.738 / 0.557 / 0.433, reverse 2.750, final drive 5.302: Audi's data sheet of
//   April 2024 (primary). That the box is the 0CJ: Audi's service bulletin on quattro ultra (primary).
// - Macan 2.0: 3.69 / 2.15 / 1.41 / 1.03 / 0.79 / 0.63 / 0.52, reverse 2.94, rear axle 4.67: Porsche's data sheet of August
//   2021 (primary). The front pair in the case is not published; ours is chosen for the car's tyres
//   (src/data/drivelines/porsche-macan-95b.ts).
//
// Reconstructed (ours): that all seven speeds and reverse stand on one output shaft, straight below the input; the 90 mm
// between them; every module and helix, and the teeth of the last two boxes; the order of their gears, taken from the
// 0B5; the sleeves; the clutch plates, the 992's PDK's. One output shaft does hold every published ratio: gear-pick.ts at
// 90 mm and helices of 18-30° gives the 0CJ's and the Macan's to within 0.4 %, and the 0B5's own teeth span the same 90 mm
// with standard modules and helices of 19-32°. The layout has one bevel pair where the 0B5 has a spur pair ahead of it, so
// that box shows 42:9, 4.667, the nearest pair to 4.657 with a crown wheel of up to 60 teeth. The sleeves stand so
// that the reverse shaft has a free place on either side of its two gears and a gear on the pinion's shaft, for a shaft to
// the front axle beside the box, has one behind the crown wheel.

/** What the three boxes share: the layout and the clutches, all of it ours but the order of the gears (Audi's, for the 0B5). */
const ONE_SHAFT = {
  outputs: [{ centreMm: 90, deg: 180 }],
  pressureAngle: 20,
  inputHand: 'right',
  sleeves: [
    { id: 'N-4', output: 0, front: null, back: 4 },
    { id: '6-2', output: 0, front: 6, back: 2 },
    { id: 'R-1', output: 0, front: 'R', back: 1 },
    { id: '3-7', output: 0, front: 3, back: 7 },
    { id: '5-N', output: 0, front: 5, back: null },
  ],
  sleeveWidth: 18,
  stack: ['N-4', 4, 6, '6-2', 2, 'R', 'R-1', 1, 3, '3-7', 7, 5, '5-N'],
  clutches: { odd: { rIn: 85, rOut: 110.5, faces: 8, clampN: 7100 }, even: { rIn: 62, rOut: 84, faces: 10, clampN: 7600 } },
  meshEfficiency: 0.99,
} satisfies Partial<DctDesc>;

const ONE_SHAFT_UNVERIFIED = ['teeth', 'module', 'helix', 'faceWidth', 'shift', 'inputHand', 'outputs', 'stack', 'sleeves', 'clutches', 'final.teeth', 'final.module', 'final.shift'];

export const AUDI_0B5: GearboxRecord = {
  id: 'audi-0b5',
  name: 'Audi S tronic (0B5)',
  car: 'audi-q5-8r',
  layout: {
    kind: 'dct',
    desc: {
      ...ONE_SHAFT,
      id: 'audi-0b5',
      speeds: [
        { teeth: [13, 48], module: 2.75, faceWidth: 28, output: 0, shift: [0.3, -0.3], cones: 3 },
        { teeth: [21, 47], module: 2.5, faceWidth: 26, output: 0, cones: 3 },
        { teeth: [34, 53], module: 1.75, faceWidth: 22, output: 0, cones: 2 },
        { teeth: [40, 47], module: 1.75, faceWidth: 20, output: 0 },
        { teeth: [47, 43], module: 1.75, faceWidth: 18, output: 0 },
        { teeth: [51, 38], module: 1.75, faceWidth: 18, output: 0 },
        { teeth: [60, 37], module: 1.75, faceWidth: 18, output: 0 },
      ],
      reverse: { shares: 2, teeth: [21, 18, 53], output: 0, module: 2.75, faceWidth: 20, side: -1, cones: 2 },
      final: { kind: 'bevel', teeth: [9, 42], module: 4.5, faceWidth: 28, shift: 0.5, side: -1, outputAhead: true },
    },
  },
  published: { ratios: [3.692, 2.238, 1.559, 1.175, 0.915, 0.745, 0.617], reverse: 2.944, ratedTorqueNm: null, centreMm: null, finalDrive: 4.657 },
  verifyNote:
    'Числа зубців усіх семи передач (48:13, 47:21, 53:34, 47:40, 43:47, 38:51, 37:60) і заднього ходу (53:18) — з керівництва Audi з ремонту першого Q5, для двигуна 2.0 TFSI на 155 кВт. ' +
    'Передню головну передачу там складають дві пари, циліндрична 35:31 і конічна 33:8, разом 4,657. Наша модель коробки має лише одну конічну пару, тож показує 42:9 (4,667), а авто їде з числом 4,657. ' +
    'Що непарні передачі сидять на суцільному валу, а парні й задня на порожнистому, і порядок шестерень 4, 6, 2, R, 1, 3, 7, 5 — з тексту Audi 2008 року, який ми читали в копії. ' +
    'Модулі, кути нахилу, міжосьова 90 мм, один вторинний вал, шестерня заднього вала, що зачіплюється з другою передачею, муфти й диски зчеплень — наша реконструкція.',
  sources: [
    'https://workshop-manuals.com/audi/q5_mk1/7_speed_dual_clutch_gearbox_0b5_s_tronic/technical_data/allocation_of_gearbox_to_engine/',
    'https://www.audiblog.nl/2008/07/q5-in-detail',
  ],
  unverified: ['reverse.shaftGear', ...ONE_SHAFT_UNVERIFIED.filter((f) => f !== 'teeth')],
};

export const AUDI_0CJ: GearboxRecord = {
  id: 'audi-0cj',
  name: 'Audi S tronic (0CJ)',
  car: 'audi-q5-fy',
  layout: {
    kind: 'dct',
    desc: {
      ...ONE_SHAFT,
      id: 'audi-0cj',
      speeds: [
        { teeth: [16, 51], module: 2.5, faceWidth: 28, output: 0, shift: [0.2, -0.2], cones: 3 },
        { teeth: [21, 46], module: 2.5, faceWidth: 26, output: 0, cones: 3 },
        { teeth: [29, 44], module: 2.25, faceWidth: 22, output: 0, cones: 2 },
        { teeth: [35, 37], module: 2.25, faceWidth: 20, output: 0 },
        { teeth: [42, 31], module: 2.25, faceWidth: 18, output: 0 },
        { teeth: [52, 29], module: 2, faceWidth: 18, output: 0 },
        { teeth: [44, 19], module: 2.5, faceWidth: 18, output: 0 },
      ],
      reverse: { shares: 2, teeth: [33, 28, 49], output: 0, module: 3, faceWidth: 20, side: -1, cones: 2 },
      final: { kind: 'bevel', teeth: [10, 53], module: 3.75, faceWidth: 28, shift: 0.5, side: -1, outputAhead: true },
    },
  },
  published: { ratios: [3.188, 2.19, 1.517, 1.057, 0.738, 0.557, 0.433], reverse: 2.75, ratedTorqueNm: null, centreMm: null, finalDrive: 5.302 },
  verifyNote:
    'Передаточні числа 3,188 / 2,190 / 1,517 / 1,057 / 0,738 / 0,557 / 0,433, задній хід 2,750 і головна передача 5,302 — з паспорта Audi Q5 45 TFSI quattro S tronic (квітень 2024). ' +
    'Код коробки 0CJ називає сервісний бюлетень Audi про quattro ultra. ' +
    'Зубців, валів і порядку шестерень Audi не публікує. Усе це наша реконструкція за зразком попередньої коробки 0B5: один вторинний вал, міжосьова 90 мм. П’ять передач і задній хід вона відтворює з точністю до 0,1 %, шосту до 0,2 %, сьому (19/44) до 0,3 %, а головна 53/10 дає 5,300.',
  sources: [
    'https://uploads.audi-mediacenter.com/system/production/car_motorizations/1120/file_de/cea98844230377952a6f24d0db8d613766f88572/TD-Audi-Q5-45-TFSI-quattro-S_tronic-195kW-MHEV_240402.pdf',
    'https://static.nhtsa.gov/odi/tsbs/2018/MC-10153124-9999.pdf',
  ],
  unverified: ONE_SHAFT_UNVERIFIED,
};

export const PORSCHE_MACAN_PDK: GearboxRecord = {
  id: 'porsche-macan-pdk',
  name: 'Porsche Macan PDK',
  car: 'porsche-macan-95b',
  layout: {
    kind: 'dct',
    desc: {
      ...ONE_SHAFT,
      id: 'porsche-macan-pdk',
      speeds: [
        { teeth: [13, 48], module: 2.75, faceWidth: 28, output: 0, shift: [0.3, -0.3], cones: 3 },
        { teeth: [20, 43], module: 2.5, faceWidth: 26, output: 0, cones: 3 },
        { teeth: [22, 31], module: 3, faceWidth: 22, output: 0, cones: 2 },
        { teeth: [30, 31], module: 2.75, faceWidth: 20, output: 0 },
        { teeth: [29, 23], module: 3, faceWidth: 18, output: 0 },
        { teeth: [35, 22], module: 3, faceWidth: 18, output: 0 },
        { teeth: [48, 25], module: 2.25, faceWidth: 18, output: 0 },
      ],
      reverse: { shares: 2, teeth: [24, 20, 49], output: 0, module: 3, faceWidth: 20, side: -1, cones: 2 },
      final: { kind: 'bevel', teeth: [13, 61], module: 3.25, faceWidth: 28, shift: 0.5, side: -1, outputAhead: true },
    },
  },
  published: { ratios: [3.69, 2.15, 1.41, 1.03, 0.79, 0.63, 0.52], reverse: 2.94, ratedTorqueNm: null, centreMm: null },
  verifyNote:
    'Передаточні числа 3,69 / 2,15 / 1,41 / 1,03 / 0,79 / 0,63 / 0,52, задній хід 2,94 і головна передача задньої осі 4,67 — з технічних даних Porsche для Macan (серпень 2021). ' +
    'Числа передньої головної пари, зубців, валів і порядку шестерень Porsche не публікує. Реконструкція наша: один вторинний вал, міжосьова 90 мм, порядок шестерень, як у коробці Audi 0B5. Вона відтворює кожну передачу до опублікованого знака. Передню пару 61/13 (4,69) ми підібрали так, щоб обидві осі на своїх шинах крутилися майже однаково.',
  sources: ['https://newsroom.porsche.com/dam/jcr:b47ff7c0-5982-4f32-8831-b3eda1ad486e/PAG_Macan_TD_EN.pdf'],
  unverified: ONE_SHAFT_UNVERIFIED,
};

/** The AWD cars' gearboxes: their cars are on the layout pages of the drivetrains section. */
export const AWD_GEARBOXES: GearboxRecord[] = [SUBARU_TY856, TOYOTA_H151F, TOYOTA_GR_YARIS_6MT, AUDI_0B5, AUDI_0CJ, PORSCHE_MACAN_PDK];

if (locale === 'en') applyGearboxNotesEnglish(AWD_GEARBOXES, GEARBOX_AWD_EN);
