// The camber a real car stands on. Makers set it, and hardly any publishes it, so a car of the catalogue takes a typical
// one: road cars leave the factory a little negative, the rear more than the front [estimate: −0.5° to −1.5° in
// workshop data]. Until this stage they all stood upright, and every one of them was then told that its outer tyre
// runs on its shoulder. An axle whose wheels stand square to its beam, its trailing arm or its shaft has none.
// Degrees; no text, no DOM.

import { Degrees, Metres, RAD_PER_DEG } from '../../shared/units.ts';
import type { LayoutId, Vec3 } from '../spec.ts';

/** @source suspension/static-camber */
const INDEPENDENT = { F: -0.7, R: -1.2 } as const;

/** Layouts that set a camber: the wheel hangs on links or on an arm made with it. */
const WITH_CAMBER: ReadonlySet<string> = new Set<LayoutId>(['macpherson', 'double-wishbone', 'multilink', 'semi-trailing', 'twist-beam']);

/** Typical static camber of a road car's axle, degrees (negative: the top leans in). */
export const typicalCamberDeg = (layout: string, end: 'F' | 'R'): Degrees => Degrees(WITH_CAMBER.has(layout) ? INDEPENDENT[end] : 0);

/** The spin axis turned to the static camber (negative: top in) and toe (positive: in), from the template's own. */
export function aligned(spin: Vec3, camberDeg: Degrees, toeDeg: Degrees): Vec3 {
  if (camberDeg === 0 && toeDeg === 0) return spin;
  const g = Math.asin(-spin[2]) + camberDeg * RAD_PER_DEG;
  const t = Math.atan2(spin[0], spin[1]) + toeDeg * RAD_PER_DEG;
  return [Math.cos(g) * Math.sin(t), Math.cos(g) * Math.cos(t), -Math.sin(g)];
}

/**
 * The track of the wheel centres of an axle whose track on the road is `trackM`: a wheel whose top leans in stands on
 * the road outboard of its centre, and a track is measured on the road (ISO 8855), where makers give it too.
 */
export const hubTrackM = (trackM: Metres, wheelCentreZM: Metres, camberDeg: Degrees, toeDeg = 0): Metres =>
  Metres(trackM + 2 * wheelCentreZM * Math.sin(camberDeg * RAD_PER_DEG) * Math.cos(toeDeg * RAD_PER_DEG));
