// The manual gearboxes of the four-wheel-drive cars (stages K16a, K16b): records outside GEARBOX_PAGES, since the
// drivetrains section shows the cars' drivelines rather than a gearbox. What the visitor reads as unchecked is in the
// articles of their layouts (src/data/drive-layouts/); what is checked and what is ours is said here and in `unverified`.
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
// 1.535 / 1.162 / 1.081 / 0.902, reverse 3.831 and both final drives from Toyota (GB)'s specifications of the 2024
// facelift (primary); the 2020 launch release gives none, so for the 2020 car they wait for its own sheet. The
// record draws one output shaft: fifth, sixth and reverse are toothed for their overall ratios over 3.941
// (secondFinalDrive), so the core and the 3D see the real overall ratios. Reconstructed (ours): every tooth, module
// and helix at an estimated 78 mm between the shafts; third 43/28 = 1.5357 is the nearest pair with a 15–35° helix;
// the final pair 17/67 = 3.9412; reverse through a compound idler 17 → 29 and 22 → 42.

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
  sources: ['https://media.toyota.co.uk/wp-content/uploads/sites/5/pdf/240704-GR-Yaris-Tech-Specs.pdf', 'https://media.toyota.co.uk/?p=11533'],
  unverified: ['published.ratios', 'published.reverse', 'published.finalDrive', 'teeth', 'module', 'helix', 'faceWidth', 'shift', 'inputHand', 'centreMm', 'outputDeg', 'reverse', 'sleeves', 'final.teeth', 'final.module', 'final.centreMm'],
};

/** The AWD cars' gearboxes: their cars are on the layout pages of the drivetrains section. */
export const AWD_GEARBOXES: GearboxRecord[] = [SUBARU_TY856, TOYOTA_H151F, TOYOTA_GR_YARIS_6MT];
