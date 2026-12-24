// The twist-beam page's axle (stage P6a): a page whose axle is a twist beam has no corner of its own, so the page reads
// the beam from its design (beamSpec) and lends the corner scenes and the setup panel the beam's heave twin, the same
// car on trailing arms with the beam's bushes (heaveTwin): in heave a twist beam is exactly those arms (solve-twist-
// beam.ts). The travel scene's slider of where the beam joins the arms moves only the shear centre (beamAt), as the
// template does, so it builds no chassis per step.

import { Degrees, Metres, Millimetres } from '../shared/units.ts';
import type { AxleSpec, TwistBeamLinkage } from '../suspension/spec.ts';
import { TwistBeamAxle } from '../suspension/beam-kinematics.ts';
import { shearCentreOf, type TwistBeamIntent } from '../suspension/templates/twist-beam.ts';
import { catalogueChassis } from './catalogue.ts';
import { resolveChassis } from './constraints.ts';
import { typicalAxle } from './defaults.ts';
import { onTyre } from './tyre-fit.ts';
import { axleOf, withAxle, type AxleEnd, type ChassisDesign } from './design.ts';

/** The twist beam at one end of a design, as the catalogue builds it, and the diameter of the bar inside, mm (0: none). Throws when
 *  that axle is not a twist beam. */
export function beamSpec(design: ChassisDesign, end: AxleEnd): { axle: AxleSpec<TwistBeamLinkage>; barMm: Millimetres } {
  const spec = catalogueChassis(design);
  const axle = end === 'F' ? spec.front : spec.rear;
  if (axle.axle.linkage.kind !== 'twist-beam') throw new Error(`The ${end} axle of ${design.car ?? 'the design'} is not a twist beam`);
  return { axle: axle.axle as AxleSpec<TwistBeamLinkage>, barMm: Millimetres((axle.swayBar?.diameterM ?? 0) * 1000) };
}

/**
 * The same car with its twist beam at `end` swapped for trailing arms whose axis runs through the beam's bushes, on
 * the same track, tyres, bar and unsprung mass: the beam in heave. A design whose axle is not a twist beam comes back
 * as it is.
 */
export function heaveTwin(design: ChassisDesign, end: AxleEnd): ChassisDesign {
  const a = axleOf(design, end);
  if (a.layout !== 'twist-beam') return design;
  return resolveChassis(
    withAxle(design, end, {
      ...onTyre(typicalAxle('trailing-arm', end), a),
      trackMm: a.trackMm,
      barMm: a.barMm,
      barWallMm: a.barWallMm,
      unsprungKg: a.unsprungKg,
      camberDeg: a.camberDeg,
      toeDeg: a.toeDeg,
      pivotArmMm: a.beamArmMm,
      pivotYMm: Millimetres(a.trackMm / 2 - a.beamBushInMm),
      pivotDzMm: a.beamBushDzMm,
    }),
  );
}

/** The intent a twist beam's spec was built from, read back from its points. */
export function beamIntent(spec: AxleSpec<TwistBeamLinkage>): TwistBeamIntent {
  const W = spec.wheelCentre;
  const { bush, shearCentre } = spec.linkage;
  const armM = bush[0] - W[0];
  const beamPos = 1 - shearCentre[0] / armM;
  const intent: TwistBeamIntent = {
    beamPos,
    shearCentreDzM: Metres(0),
    armM: Metres(armM),
    pivotYM: Metres(bush[1]),
    pivotZM: Metres(bush[2]),
    trackM: spec.track,
    wheelCentreZM: Metres(W[2]),
    camberDeg: Degrees(0),
    toeDeg: Degrees(0),
    torsionNmPerRad: spec.linkage.torsionNmPerRad,
  };
  intent.shearCentreDzM = Metres(shearCentre[2] - shearCentreOf(intent)[2]);
  return intent;
}

/** The beam with its cross member moved to `beamPos` (0 at the bushes, 1 at the wheels): only the shear centre moves. */
export function beamAt(spec: AxleSpec<TwistBeamLinkage>, beamPos: number): AxleSpec<TwistBeamLinkage> {
  const p = Math.min(1, Math.max(0, beamPos));
  const intent = beamIntent(spec);
  if (Math.abs(intent.beamPos - p) < 1e-12) return spec;
  return { ...spec, linkage: { ...spec.linkage, shearCentre: shearCentreOf({ ...intent, beamPos: p }) } };
}

/** The roll centre at rest for each place of the beam, m above the road. */
export function rollCentreByBeamPos(spec: AxleSpec<TwistBeamLinkage>, positions: readonly number[]): number[] {
  return positions.map((p) => new TwistBeamAxle(beamAt(spec, p)).rollCentre());
}

/** The design with its twist beam at `end` moved to `beamPos`, as the designer holds it. */
export const withBeamPos = (design: ChassisDesign, end: AxleEnd, beamPos: number): ChassisDesign =>
  resolveChassis(withAxle(design, end, { beamPos: Math.round(Math.min(1, Math.max(0, beamPos)) * 100) / 100 }));
