// A corner of any template with the typical compact car over it, as the macpherson page's jtektCorner has: the
// reference quarter car of the research (400 and 40 kg, docs/research/suspensions.md) on the street tyre, the wheel
// centre at the tyre's loaded radius, and the «comfort» damper (ζ = 0.25, OptimumG) at the corner's own ride frequency.
// For the 3D and the model viewer until the pages give each layout its real car.

import { G, Hertz, Kilograms, Metres } from '../../shared/units.ts';
import type { AxleSpec, CornerSpec } from '../spec.ts';
import { Axle, newCornerSample } from '../kinematics.ts';
import { dampingFromZeta } from '../forces.ts';
import { TYRE_FILES, TYRE_VERTICAL } from '../../vehicle/tyre-data.ts';

/** @source suspension/typical-corner */
const SPRUNG_KG = 400;
/** @source suspension/typical-corner */
const UNSPRUNG_KG = 40;

/** Wheel centre height of the typical corner at rest on the street tyre, m: the template intents take it. */
export function typicalWheelCentreZM(): Metres {
  const tyre = TYRE_FILES[TYRE_VERTICAL.street];
  return Metres(tyre.freeRadiusM - ((SPRUNG_KG + UNSPRUNG_KG) * G) / tyre.ktNm);
}

/** The typical corner on `axle`: its spring as the template made it, the damper set for ζ = 0.25.
 *  @source suspension/typical-corner */
export function typicalCorner(axle: AxleSpec): CornerSpec {
  const tyre = TYRE_FILES[TYRE_VERTICAL.street];
  const a = new Axle(axle, { table: false });
  const s = newCornerSample();
  const h = 0.001;
  a.measureAt(Metres(0), s);
  const mr = s.mrSpring;
  const mrDamper = s.mrDamper;
  a.measureAt(Metres(h), s);
  const up = s.mrSpring;
  a.measureAt(Metres(-h), s);
  const dmr = (up - s.mrSpring) / (2 * h);
  // The wheel rate counts the preload through the changing motion ratio (F·dmr/dq), as resolveCorner does.
  const wheelRate = axle.spring.rate * mr * mr + ((SPRUNG_KG * G) / mr) * dmr;
  const rideRate = (wheelRate * tyre.ktNm) / (wheelRate + tyre.ktNm);
  const c = dampingFromZeta(0.25, Hertz(Math.sqrt(rideRate / SPRUNG_KG) / (2 * Math.PI)), Kilograms(SPRUNG_KG), mrDamper);
  return {
    axle: { ...axle, damper: { ...axle.damper, compression: c.compression, rebound: c.rebound, highRatio: c.highRatio } },
    sprungKg: Kilograms(SPRUNG_KG),
    unsprungKg: Kilograms(UNSPRUNG_KG),
    tyre: 'street',
    tyreRadiusM: null,
  };
}
