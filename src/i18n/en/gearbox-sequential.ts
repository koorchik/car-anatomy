import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';
import type { GearboxId } from '../../data/ids.ts';

/** English for the sequential page, by record id. */
export const GEARBOX_SEQUENTIAL_EN: Readonly<Partial<Record<GearboxId, GearboxTextEn>>> = {
  sequential: {
    verifyNote:
      'Four constant-mesh speeds and a chain to the rear wheel are confirmed by the website of Atlas Honda, which still builds the CG125. The ratios 2.769 / 1.722 / 1.272 / 1.000, with teeth of 13/36, 18/31, 22/28 and 25/25, are printed in Hartford’s service manual (1999) for a copy of this engine. We found no Honda manual ' +
      'for the four-speed transmission; Haynes covers the five-speed CG125s sold in Britain, and their first gear is the same, 13/36. The primary reduction 4.055 (73/18) and the 15- and 41-tooth sprockets come from the same table in Hartford’s manual; Haynes gives the same primary for the British CG125s up to 1985, while ' +
      'later five-speed bikes have 3.333 and other sprockets. The 2 mm and 1.5 mm modules, the 49 mm center distance, the dog rings and the drum’s tracks are our reconstruction.',
  },
};

/** English for the sequential page's article. */
export const GEARBOX_SEQUENTIAL_ARTICLE_EN: GearboxArticle = {
  lead:
    'A dog box with a shift drum sits in nearly every motorcycle. Gears are engaged not by synchronizers but by a few big dogs that drop into windows in the side of a gear. ' +
    'Your foot cannot pick just any gear: each press turns the drum one detent, so you can go only one gear up or down. The Honda CG125 has four speeds with neutral between first ' +
    'and second.',
  how:
    'Two parallel shafts: the input shaft behind the clutch and the output shaft with the front sprocket. Every gear pair is always in mesh; the gear on the output shaft spins freely until a dog ring locks it to the shaft. Forks move the rings, and pins ' +
    'in the drum’s tracks move the forks. The tracks are curved so that one detent takes one ring out of its gear to the middle and the other from the middle into the new gear. There is no synchronizer, so the impact itself matches the speeds of dog and ' +
    'gear: the dogs drop in and the speed difference is gone in an instant. The impact’s energy is ½·J·Δω², so the bigger the difference, the louder the clunk. Under load the dogs are clamped and cannot come out. For a clutchless upshift the ignition is ' +
    'cut for a few tens of milliseconds: the torque falls away, the dogs slip out, the drum turns, and the engine, slowed by the new gear, pulls again.',
  sound:
    'Most of the sound is the engine itself: each gear pulls to high revs, then comes a short dip on the cut, after which the revs drop to suit the new gear. The dogs clunk on every shift, ' +
    'and you hear it even on a road bike, most of all when first is selected from neutral: the clutch is pulled in, but the input shaft is still spinning.',
  pros: [
    'Quick shifts: the drum’s turn and the dogs going in take a few tens of milliseconds',
    'No wrong gear: the drum only leads to the next one',
    'Dogs do not wear by friction as synchronizers do, and the gearbox is narrow and light',
  ],
  cons: [
    'The dogs hit if the revs do not match, so without a cut or the clutch the shift is harsh',
    'To get from fourth to first you have to go through every gear in turn',
    'In a car this mechanism is costly and noisy, so in cars it has stayed in racing',
  ],
  cars: [
    'Honda CG125: four speeds, neutral between first and second',
    'Nearly every motorcycle with a manual gearbox: the same scheme with five or six speeds',
    'Race cars with Hewland and Xtrac gearboxes: dogs and a drum turned by a lever or an actuator',
  ],
};
