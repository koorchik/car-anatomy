import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';
import type { GearboxId } from '../../data/ids.ts';

/** English for the manual-rwd gearbox page, by record id. */
export const GEARBOX_MANUAL_RWD_EN: Readonly<Partial<Record<GearboxId, GearboxTextEn>>> = {
  'manual-rwd': {
    verifyNote:
      'The gear ratios 3.717 / 2.403 / 1.766 / 1.263 / 1.000, the 4.234 reverse and the tooth counts of every pair (constant mesh 23/38, the speeds 16/36, 22/32, 29/31 and 34/26, reverse 16/41) come from FISA homologation forms N-5327 and A-5327, which BMW Motorsport filed for the M3. ' +
      'The form marks synchronizers on first to fifth and none on reverse, so in the model dogs engage it. The pairs on the shift gate, R and 1, 2 and 3, 4 and 5, are from the form too. ' +
      'The 76 mm center distance and the 380 N·m torque rating come from an auto motor und sport article on this transmission. ' +
      'The 2.25 and 2.5 mm modules are our estimate; the 25–31° helix angles follow from them and the center distance. The form does not describe the reverse idler, which has 19 teeth here. ' +
      'The face widths, the helix hand and the order of the sleeves along the shaft are estimates too.',
  },
  'manual-rwd/bmw-m3-e46': {
    verifyNote:
      'The gear ratios 4.227 / 2.528 / 1.669 / 1.226 / 1.000 / 0.828 and the 3.746 reverse come from BMW’s technical training for the M3 E46 (ST041) and again from the training for the M3 E92 (ST709). The same training says that SMG II is the same S6S420G transmission with a hydraulic unit, a shift actuator on the back of the case and a clutch slave cylinder with a travel sensor, and describes a ' +
      'shift: the clutch disengages while the engine drops its torque, the actuator changes gear through the synchronizer, the clutch engages and the engine brings its torque back. It gives no times. The 80 ms for the fastest SMG II shift comes from BMW’s 2001 press release as a search engine quotes it and from the motoring press; we could not open the release itself. How these 80 ms split between ' +
      'the steps is our estimate. The tooth counts, modules and helix angles are our reconstruction: with a 29/39 constant-mesh pair every ratio matches BMW’s three places at any center distance from 80 to 90 mm, and 84 mm is an estimate. Reverse 14/39 through an idler gives 3.746 too; with a 25° helix the 14-tooth gear is not undercut, so reverse is taken as helical. According to the form ' +
      'Australia’s motorsport federation filled in for this car, first to sixth have synchronizers and reverse has none, so in the model dogs engage it. The face widths, the helix hand, the order of the sleeves and the shift pattern are estimates. The car’s final drive is 3.62, as the same form and the makers of parts for the factory M3 differential give it; ST041 prints 3.64.',
  },
};

/** English for the manual-rwd page's article. */
export const GEARBOX_MANUAL_RWD_ARTICLE_EN: GearboxArticle = {
  lead:
    'A manual transmission with a countershaft sits behind the longitudinal engine of a rear-wheel-drive car. The input shaft enters it from the clutch side, the output shaft leaves from the other end on the same axis, and the countershaft lies below them. ' +
    'The gears of every speed are always in mesh, and a synchronizer sleeve engages a speed by locking one of them to the output shaft.',
  how:
    'The constant-mesh pair keeps the countershaft turning from the input shaft. Each countershaft gear meshes with the gear of its speed, which turns freely on the output shaft on a needle bearing. ' +
    'So in neutral everything turns except the output shaft itself. An indirect speed runs through two meshes, and its ratio is the product of the ratios of the constant-mesh pair and the speed pair. ' +
    'Direct drive locks the input shaft to the output shaft with no mesh at all. Reverse runs through an idler on an axis of its own: the third mesh turns the direction around. In the BMW M3 E30’s Getrag ' +
    '265, fifth is direct and first sits to the left and back on the shift gate, apart from the rest (a dogleg pattern), so second and third lie on one straight line.',
  sound:
    'The speed gears are helical: a tooth comes into mesh gradually instead of striking across its whole width, so such pairs are quieter than straight-cut ones. On a NASA test rig a helical pair was about 9 dB quieter than a straight-cut one on average. ' +
    'Direct drive is the quietest: no pair carries torque. You can hear the gears whine in the “In the car” mode (the demonstration “The sound of the teeth”), and a single pair on its own in the “Make a gear” lab.',
  pros: [
    'Direct drive needs no mesh: the lowest losses and the quietest running',
    'The shafts are coaxial, so the transmission is narrow and fits the tunnel behind a longitudinal engine',
    'The gears are always in mesh and only a sleeve shifts: simple and strong',
  ],
  cons: [
    'An indirect speed loses power in two meshes instead of one',
    'All the pairs sit one behind another along the shaft, so the transmission is long',
    'It does not suit a transverse front-wheel-drive engine: that takes a two-shaft transmission',
  ],
  cars: [
    'BMW M3 (E30), 1986–1989: Getrag 265/5',
    'BMW E12, E28, E24 and E23 series: other versions of the Getrag 265',
    'BMW M3 (E46), 2000–2006: Getrag S6S420G, six speeds, with a clutch pedal or as the SMG II automated manual',
    'Chevrolet Corvette C6: Tremec TR-6060, six speeds',
  ],
};
