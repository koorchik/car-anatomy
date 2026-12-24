import type { GearboxArticle } from '../../drivetrain/catalogue.ts';
import type { GearboxTextEn } from './apply-gearbox.ts';
import type { GearboxId } from '../../data/ids.ts';

/** English for the CVT page, by record id. */
export const GEARBOX_CVT_EN: Readonly<Partial<Record<GearboxId, GearboxTextEn>>> = {
  cvt: {
    verifyNote:
      'The ratio range 3.581–0.570, the reverse 3.667 and the final drive 3.70 come from Subaru of America\'s specifications of the 2014 Forester 2.5i with the CVT; the EPA list agrees through its 26.9 rpm per mph at the top ratio. ' +
      'We took the name TR580, the chain instead of a belt and the 250 N·m torque rating from the English Wikipedia. ' +
      'Subaru does not publish the pulley sizes, the 165 mm centre distance, the 11° sheave angle, the chain\'s friction of 0.09 and clamping safety factor of 1.3, the rate of ratio change, the size and clamping force of the forward clutch or the losses: these are our estimates. That this clutch has three plates is from the service manual of the 2015 Forester. ' +
      'We derived the 40/28 reduction pair from one assumption: if both pulleys have the same smallest and largest radii, the variator spans ρ to 1/ρ, so 3.581/0.570 = ρ² gives a pair of √(3.581·0.570) = 1.4287. ' +
      'The reverse gearset is not drawn: its teeth are not in the sources.',
  },
};

/** English for the CVT page's article. */
export const GEARBOX_CVT_ARTICLE_EN: GearboxArticle = {
  lead:
    'A CVT has no gears: its ratio changes smoothly. Two pulleys, each of two cone-shaped sheaves, with a steel chain between them. When the primary pulley\'s sheaves close in, the chain climbs to a larger radius there and drops on the secondary, and the ratio falls. ' +
    'Subaru\'s Lineartronic TR580 in the Forester 2.5 varies its ratio from 3.581 to 0.570, a span of 6.3.',
  how:
    'The ratio of a CVT is the ratio of the radii the chain runs on at the two pulleys. The chain\'s length is fixed, so if it climbs on one pulley it must drop on the other: L = 2C·cos γ + π(r₁ + r₂) + 2γ(r₂ − r₁). ' +
    'The movable sheave of each pulley is a piston. Oil pressure on the secondary pulley clamps the chain so that it does not slip: F = S·T·cos λ/(2μ·r). More pressure on the primary shifts the ratio. ' +
    'The torque crosses by friction between the chain\'s pins and the sheaves, so the clamp needs a margin, but no more: extra pressure costs fuel. ' +
    'The control unit picks an engine speed, not a gear. At full throttle it holds the speed of peak power, and the car gathers speed because the ratio falls. That is why a CVT pulls away on one long note.',
  sound:
    'The chain hums at the rate its pins meet a pulley, but under the engine it is hardly heard. What you hear is the revs: at full throttle they rise to peak power and stay there while the car gathers speed. ' +
    'Many drivers dislike that, so in the Forester 2.0XT Subaru added manual modes of six and eight fixed ratios: the CVT holds a ratio and shifts between them like an automatic. The demonstration\'s "7 steps" mode does the same with our ratios.',
  pros: [
    'The engine can run at any speed at any road speed: at its lowest consumption or at its peak power',
    'Acceleration without breaks in pull and without shift jolts',
    'A wide span, 6.3, from one mechanism',
  ],
  cons: [
    'Friction carries the torque, so the chain must be clamped hard: the pump takes power, and the torque is limited',
    'Lower efficiency than a manual gearbox, especially at high revs',
    'Many find the steady revs while accelerating unnatural',
  ],
  cars: [
    'Subaru Forester SJ 2.5i: Lineartronic TR580',
    'Subaru Outback BS 2.5i: Lineartronic TR580',
    'Audi A4 B6 and B7 with front-wheel drive: multitronic 01J, also a LuK chain',
  ],
};
