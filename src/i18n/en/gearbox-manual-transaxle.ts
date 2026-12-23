import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';

/** English for the manual-transaxle gearbox page, by record id. */
export const GEARBOX_MANUAL_TRANSAXLE_EN: Record<string, GearboxTextEn> = {
  'manual-transaxle': {
    verifyNote:
      'The gear ratios 3.625 / 2.115 / 1.529 / 1.125 / 0.911 / 0.734, the 3.757 reverse and the 4.111 final drive come from the Honda Europe specifications of the 2017 Civic Type R. ' +
      'The tooth counts, modules, helix angles and center distances are our reconstruction. Honda Europe cuts its figures off after the third place rather than rounding them: for the same car Honda in the US gives sixth as 0.735 and reverse as 3.758. Our 36/49 = 0.73469 and 3.7579 give both forms. ' +
      'The 18/74 final drive is suggested by the Civic Type R FL5 with its 3.842 = 73/19 final drive: the tooth sum is the same (92), so in the same case both pairs run on one center distance. ' +
      'No pair through a single reverse idler that fits between shafts 80 mm apart gives 3.757, so we took a compound idler (19 → 34 and 20 → 42). Whether it has a synchronizer is not certain: the model has one, while the form Australia’s motorsport federation filled in for this car marks none. ' +
      'The 80 mm center distance, the shaft positions, the face widths, the helix hand, the order of the sleeves (1–2 on the output shaft, 3–4 and 5–6 on the input shaft) and the place of the differential are estimates.',
  },
  'manual-transaxle/porsche-911-carrera-t-992': {
    verifyNote:
      'The gear ratios 3.91 / 2.29 / 1.58 / 1.18 / 0.94 / 0.79 / 0.62, the 3.55 reverse and the 3.56 final drive come from the Porsche technical specifications of the 911 Carrera T with the seven-speed manual transmission. ' +
      'The tooth counts, modules, helix angles and center distance are our reconstruction, which reproduces every ratio to the published place. ' +
      'The 9/32 final drive gives 3.556; the 991-generation 911 manual had a 3.44 = 31/9 final drive, so a 9-tooth pinion is plausible. ' +
      'The final drive is a bevel pair because the halfshafts run across the transmission’s shafts, but Porsche does not say whether it is a hypoid; we drew it as a straight bevel pair. ' +
      'A single reverse idler between shafts 85 mm apart gives 3.55 only with a very fine module, so we took a compound idler (18 → 25 and 18 → 46). ' +
      'The 85 mm center distance, the order of the sleeves, the face widths and the place of the differential are estimates.',
  },
  'manual-transaxle/luaz-969m': {
    verifyNote:
      'The gear ratios 3.8 / 2.12 / 1.41 / 0.96, the 4.15 reverse and the 4.125 final drive come from the articles of LuAZ chief designer L. Perel (1975, 1978). They describe the transmission of the LuAZ-969A, which the LuAZ-969M inherited. ' +
      'For the LuAZ-969M itself Ukrainian Wikipedia gives the same gears more precisely, 2.118 / 1.409 / 0.964, a 4.156 reverse and the 7.2 creeper gear, but we found no factory source for this very car. ' +
      'The tooth counts, modules, helix angles and center distance are our reconstruction, which gives these ratios. ' +
      'In the real transmission the creeper has several meshes in a case of its own at the back; their tooth counts were not published, so the model has one 10/72 pair with the same ratio. ' +
      'By the description all four speeds have synchronizers, while reverse and the creeper are engaged without them, at a standstill. ' +
      'The real car’s final drive has spiral teeth; we drew it as a straight bevel pair. ' +
      'The 1.294 hub reducers multiply the torque once more: they sit at the wheel hubs, so the transmission’s ratios leave them out, but the speeds in the table count them in. ' +
      'The order of the sleeves, the face widths and the place of the differential are estimates.',
  },
  'manual-transaxle/ford-focus-rs-mk3': {
    verifyNote:
      'The gear ratios 3.231 / 1.952 / 1.321 / 1.029 / 1.129 / 0.943, the two final drives 4.063 and 2.955 and the 1.423 × 3.231 reverse come from the Ford of Europe technical specifications of the Focus RS. ' +
      'Fifth, sixth and reverse run through the second final drive, 2.955, so the real transmission has two output shafts, each with its own pinion on a shared final drive gear. One 65-tooth gear gives both figures: 65/16 = 4.063 and 65/22 = 2.955. ' +
      'Here there is one output shaft, and fifth, sixth and reverse have tooth counts that give the same overall ratio with the first final drive. ' +
      'The tooth counts, modules, helix angles, the 82 mm center distance, the shaft positions, face widths, the order of the sleeves, the compound reverse idler (17 → 30 and 19 → 36) and the place of the differential are our reconstruction.',
  },
};

/** English for the manual-transaxle page's article. */
export const GEARBOX_MANUAL_TRANSAXLE_ARTICLE_EN: GearboxArticle = {
  lead:
    'A two-shaft manual transmission sits where the engine and the driven wheels are close together: beside the transverse engine of a front-wheel-drive car, or by the driven axle of a rear-engine car. ' +
    'It has only two shafts, the input shaft and the output shaft, and the final drive and the differential lie in the same case, so the halfshafts to the wheels leave the transmission itself.',
  how:
    'Each speed is one pair of gears: one on the input shaft, the other on the output shaft, and the gear ratio is the ratio of their tooth counts. ' +
    'As in a transmission with a countershaft, every pair is always in mesh, and one gear of each pair turns freely on its shaft until a synchronizer sleeve locks it to the shaft. ' +
    'The sleeves sit on both shafts: the input shaft gear of a low speed is made small, cut on the shaft itself, so the gear that turns freely is its mate on the output shaft. ' +
    'A gear on the engine end of the output shaft always turns the final drive gear on the differential case. In a transverse transmission this is a helical pair; when the shafts run along the car, as in the Porsche 911, it is a bevel pair, because the halfshafts run across. ' +
    'So in any gear two pairs light up: the speed pair and the final drive. There is no direct drive here. Reverse runs through an idler that turns the direction around.',
  sound:
    'The speed gears are helical, so the pairs are quieter than straight-cut ones. Mostly the loaded meshes whine, and here two pairs are always loaded: there is no quiet direct drive as in a transmission with a countershaft. ' +
    'The gears\' whine plays in the car, in the demonstration "The sound of the teeth".',
  pros: [
    'Each speed runs through one mesh, not two like an indirect speed in a transmission with a countershaft',
    'The transmission, the final drive and the differential share one case: no driveshaft and no separate axle',
    'It suits a transverse front-wheel-drive engine and a rear-engine car',
  ],
  cons: [
    'There is no direct drive: even in top gear the torque goes through two pairs',
    'The final drive cannot be changed apart from the transmission: it is in the same case',
    'A transverse engine and its transmission must fit between the wheels, so six speeds on two shafts are already tight',
  ],
  cars: [
    'Honda Civic Type R (FK8), 2017–2021: six speeds, a helical limited-slip differential',
    'Honda Civic Type R (FL5): the same gear set with a 3.842 final drive',
    'Porsche 911 Carrera T (992): seven speeds, a bevel final drive',
    'Ford Focus RS Mk3: six speeds, two pinions on one final drive gear, and a drive to the rear axle beyond them',
    'ZAZ-1102 Tavria: a transverse MeMZ-245, the transmission and the final drive in one case',
    'LuAZ-969M: the engine ahead of the front axle, four speeds and a 7.2 creeper gear for rough ground',
  ],
};
