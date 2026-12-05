import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';

/** English for the dual-clutch page, by record id. */
export const GEARBOX_DCT_EN: Record<string, GearboxTextEn> = {
  dct: {
    verifyNote:
      'The ratios 4.89 / 3.17 / 2.15 / 1.56 / 1.18 / 0.94 / 0.76 / 0.61, the reverse 3.99, the final drive 3.39 with its constant pair of 0.92 and the clutch diameters of 221 and 168 mm come from Porsche\'s technical specifications of the 911 Carrera T with PDK. ' +
      'That the odd gears and reverse sit on clutch I and the even gears on clutch II is Porsche\'s. ' +
      'Porsche does not describe the shafts, so we took two output shafts and a reverse shaft after the VW DQ250. The teeth, modules, helix angles, centre distances, the order of the gears along the shafts, the number of plates and their clamping force are our reconstruction, which gives every ratio to the published digit. ' +
      'The constant pair 23/25 gives 0.92, the crown wheel and pinion 18/61 give 3.39.',
  },
  'dct/vw-dq250-golf-gtd': {
    verifyNote:
      'The layout comes from VW\'s self-study program 308: two concentric wet clutches, K1 on the solid shaft with 1st, 3rd, 5th and reverse, K2 on the hollow shaft with 2nd, 4th and 6th; two output shafts (1–4 on the first, 5, 6 and reverse on the second); a separate reverse shaft; shared gears 1/R and 4/6; triple-cone synchronizers on 1–3, single-cone on 4–6, double-cone on reverse; 350 N·m. ' +
      'Program 308 gives no ratios. The ratios 3.46 / 2.05 / 1.30 / 0.90 / 0.91 / 0.76 and the two final drives 4.12 (for 1–4) and 3.04 (for 5, 6 and reverse) come from secondary sources and are tied to no particular car; we did not check them against ETKA or VW service data for the Golf GTD. ' +
      'Gearbox catalogues give reverse as 3.987, with this same set of ratios (3.462 / 2.050 / 1.300 / 0.902 / 0.914 / 0.756) and the final drives 4.118 and 3.043, for a Passat B6 2.0 TDI, but we saw only their search snippets, not the pages themselves; our pairs give 3.99. ' +
      'The teeth, modules, helix angles, centre distances, shaft angles, the order of the gears along the shafts, the clutch plates and their clamping force are our reconstruction. The shared 4/6 gear has 41 teeth: then 37/41 gives 0.90 and 31/41 gives 0.76, and the second pair reaches its shaft through a profile shift. ' +
      'The Golf GTD has a stronger version of the EA288, which the site\'s engine catalogue lacks: the page\'s sound and lab run on the 150 hp 2.0 TDI EA288 (CRBC), so the torques in its shifts are lower than a GTD\'s.',
  },
  'dct/porsche-718-cayman-gt4': {
    verifyNote:
      'That seventh gear of the 718 Cayman GT4\'s PDK is shorter, 0.71 instead of the 0.62 of the other 718s with PDK, and that the torque rises to 430 N·m with PDK, is Porsche\'s. ' +
      'The ratios 3.91 / 2.29 / 1.65 / 1.30 / 1.08 / 0.88, the reverse 3.55 and the overall final drive 3.62 come from an owners\' forum quoting Porsche\'s data; we found no Porsche technical specifications for the GT4 with PDK itself. The first six ratios and reverse equal those of the 991-generation 911\'s seven-speed PDK in Porsche\'s 2013 data, so they are likely. ' +
      'Porsche does not say how 3.62 splits between a constant pair and the crown wheel and pinion: we took the constant pair 23/25 = 0.92, as in the eight-speed PDK, and a 59/15 crown wheel and pinion, which together give 3.62. ' +
      'We took the clutch diameters of 202 and 153 mm from the 991\'s PDK. The shafts, teeth, modules, helix angles, centre distances and the order of the gears are our reconstruction.',
  },
};

/** English for the dual-clutch page's article. */
export const GEARBOX_DCT_ARTICLE_EN: GearboxArticle = {
  lead:
    'A dual-clutch transmission is two manual gearboxes in one case: one with the odd gears, the other with the even ones. Each has its own clutch, and while one drives the car, the next gear is already engaged in the other. ' +
    'A shift is not a trip through neutral but a swap: one clutch lets go, the other clamps, and the pull never breaks. Volkswagen calls such a box DSG, Porsche calls it PDK.',
  how:
    'The engine turns the basket of the two clutches. The outer one (K1) joins it to the solid inner input shaft, which carries the gears of the odd speeds and reverse; the inner one (K2) joins it to the hollow shaft around it with the even speeds. ' +
    'From there it is a manual gearbox: the gears are always in mesh, the loose gears turn on the output shafts, and synchronizer sleeves lock them to the shaft. But hydraulics move the sleeves, not the driver, and the sleeves of both halves can be engaged at once. ' +
    'The control unit guesses the next gear: in 2nd it has engaged 3rd already, and the odd shaft turns at 3rd\'s speed with K1 open. An upshift: K1 clamps and takes over the torque, K2 lets go when its torque reaches zero, then K1 slips and pulls the engine down to the new speed. ' +
    'To keep the box short, the speeds are split between two output shafts, and one input gear can drive two speeds: the DQ250 shares its 1/R and 4/6 gears. Reverse runs through a separate reverse shaft.',
  sound:
    'On a full-throttle upshift the control unit cuts the ignition for an instant so the engine sheds its revs faster: the exhaust gives a short "brap". ' +
    'On a downshift the box blips the throttle itself, as a driver who rev-matches. If the gear needed is not ready (a sudden kickdown past the next gear), the sleeve must come out and the synchronizer match the speeds first, so the pause is longer.',
  pros: [
    'The pull never breaks: torque passes from one clutch to the other',
    'Shifts in fractions of a second and does it the same way every time',
    'A manual\'s mechanism: lower losses than a planetary automatic with its torque converter',
  ],
  cons: [
    'Complex and expensive: two clutches, mechatronics, hydraulics',
    'A gear the control unit did not expect takes noticeably longer to engage',
    'Pulling away and creeping in traffic mean a slipping clutch: dry clutches heat up and wear, so powerful boxes have wet ones',
  ],
  cars: [
    'Porsche 911 Carrera T (992): the eight-speed PDK',
    'Porsche 718 Cayman GT4: the seven-speed PDK with a shorter seventh',
    'Volkswagen Golf GTD (Mk7): the six-speed DQ250 DSG with wet clutches',
    'Volkswagen Golf with the DQ200: a seven-speed DSG with dry clutches for engines up to 250 N·m',
  ],
};
