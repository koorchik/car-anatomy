// The manual gearboxes of the four-wheel-drive cars (stage K16a): records without a page until stage K16b builds the
// `awd` page on them. The visitor-facing note (verifyNote) comes with that page; what is checked and what is ours is
// said here and in `unverified`.
//
// Subaru TY856 of the WRX STI (VA, MY2015–2018), a longitudinal two-shaft transaxle with the front final drive in its
// case and the centre differential behind the gears (Subaru of America's 2015 press kit, primary: a "specially
// reinforced 6-speed manual", planetary centre differential 41:59). Ratios 3.636 / 2.235 / 1.521 / 1.137 / 0.971 /
// 0.756, reverse 3.545 and final drive 3.900 from Wikipedia's list of Subaru transmissions for the TY856UW6AA
// (secondary; the same list gives third as 1.590 for MY2019–2021). The final drive 3.90 is also the EPA test car
// list's axle ratio of the 2015 car (primary). Reconstructed (ours): every tooth, module and helix at an estimated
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
    'https://en.wikipedia.org/wiki/List_of_Subaru_transmissions',
    'https://www.epa.gov/sites/default/files/2016-07/15tstcar.csv',
  ],
  unverified: ['published.ratios', 'published.reverse', 'teeth', 'module', 'helix', 'faceWidth', 'shift', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.shift', 'final.side'],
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

/** The AWD cars' gearboxes, until stage K16b gives them a page. */
export const AWD_GEARBOXES: GearboxRecord[] = [SUBARU_TY856, TOYOTA_H151F];
