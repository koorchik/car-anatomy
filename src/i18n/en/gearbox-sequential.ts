import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';

/** English for the sequential page, by record id. */
export const GEARBOX_SEQUENTIAL_EN: Record<string, GearboxTextEn> = {
  sequential: {
    verifyNote:
      'Four constant-mesh speeds and a chain to the rear wheel are confirmed by the page of Atlas Honda, which still builds the CG125. ' +
      'First gear, 36/13 = 2.769, is in the Haynes manual for the British CG125 with its five-speed transmission. The other ratios, 1.722 / 1.272 / 1.000, agree across several secondary sources, but we have not checked them against a Honda service manual: the copies online would not open. ' +
      'Sources give the primary reduction as 3.333, 3.833 or 4.055. We took 3.333: with the 14- and 45-tooth sprockets it is the only one that brings the top speed close to the published 105 km/h; the others give well under 90 km/h. ' +
      'Honda does not publish the teeth of the other gears, the 2 mm module, the 49 mm center distance, the dog rings or the drum\'s tracks: they are our reconstruction.',
  },
};

/** English for the sequential page's article. */
export const GEARBOX_SEQUENTIAL_ARTICLE_EN: GearboxArticle = {
  lead:
    'A dog box with a shift drum sits in nearly every motorcycle. Gears are engaged not by synchronizers but by a few big dogs that drop into windows in the side of a gear. ' +
    'The foot cannot pick any gear: each press turns the drum one detent, so only one gear up or down. The Honda CG125 has four speeds with neutral between first and second.',
  how:
    'Two parallel shafts: the mainshaft behind the clutch and the countershaft with the front sprocket. Every gear pair is always in mesh; the gear on the countershaft spins freely until a dog ring locks it to the shaft. ' +
    'Forks move the rings, and pins in the drum\'s tracks move the forks. The tracks are bent so that one detent takes one ring out of its gear to the middle and the other from the middle into the new gear. ' +
    'There is no synchronizer, so the impact itself matches the speeds of dog and gear: the dogs drop in and the speed difference is gone in an instant. The impact\'s energy is ½·J·Δω², so the bigger the difference, the louder the clunk. ' +
    'Under load the dogs are clamped and cannot come out. For a clutchless upshift the ignition is cut for a few tens of milliseconds: the torque falls away, the dogs slip out, the drum turns, and the engine, pulled down by the new gear, pulls again.',
  sound:
    'Most of the sound is the engine itself: each gear revs high, then a short dip on the cut, after which the revs drop to the new gear. ' +
    'The dogs clunk on every shift, and you hear it even on a road bike, most of all when first is selected from neutral: the clutch is pulled in, but the mainshaft is still spinning.',
  pros: [
    'Quick shifts: the drum\'s turn and the dogs going in take a few tens of milliseconds',
    'No wrong gear: the drum only leads to the next one',
    'Dogs do not wear by friction as synchronizers do, and the box is narrow and light',
  ],
  cons: [
    'The dogs hit if the revs do not match, so without a cut or the clutch the shift is harsh',
    'To get from fourth to first you have to go through every gear in turn',
    'In a car the mechanism is costly and noisy, so there it stayed in racing',
  ],
  cars: [
    'Honda CG125: four speeds, neutral between first and second',
    'Nearly every motorcycle with a manual gearbox: the same scheme with five or six speeds',
    'Race cars with Hewland and Xtrac gearboxes: dogs and a drum turned by a lever or an actuator',
  ],
};
