// Another tyre on an axle of a design. The designer holds the heights of the links' ball joints, pivots and steering arm
// and of a solid axle's Panhard rod or Watt pivot above the road (the templates take them so, and a visitor reads them
// so), but the axle stands on its wheels: a taller tyre lifts every one of them with the hub (templates/tyre-height.ts).
// So a tyre is never written into an axle's fields alone: presets, the catalogue, the pages' cars and an edit all fit it
// here. A design from a link keeps the heights it was sent with.

import { heightsOn, type WheelStand } from '../suspension/templates/tyre-height.ts';
import { layoutDefaults, typicalAxle } from './defaults.ts';
import type { AxleEnd, AxleKey, AxleParams, DesignLayout } from './design.ts';
import { wheelCentreZM } from './geometry.ts';

export type TyreFields = Pick<AxleParams, 'tyreWidthMm' | 'tyreAspect' | 'rimIn'>;

const standOf = (a: TyreFields): WheelStand => ({ wheelCentreZM: wheelCentreZM(a), rimIn: a.rimIn });
const mm = (m: number): number => Math.round(m * 1e6) / 1e3;

/** The heights of `a` that move with the hub, on tyre `tyre`. */
export function heightsOnTyre(a: AxleParams, tyre: TyreFields): Pick<AxleParams, 'lowerPivotZMm' | 'lowerBallZMm' | 'upperBallZMm' | 'tieRodZMm' | 'lateralZMm'> {
  const from = standOf(a);
  const to = standOf(tyre);
  const h = heightsOn(
    { lowerPivotZM: a.lowerPivotZMm / 1000, lowerBallZM: a.lowerBallZMm / 1000, upperBallZM: a.upperBallZMm / 1000, tieRodZM: a.tieRodZMm / 1000 },
    from,
    to,
  );
  return {
    lowerPivotZMm: mm(h.lowerPivotZM),
    lowerBallZMm: mm(h.lowerBallZM),
    upperBallZMm: mm(h.upperBallZM),
    tieRodZMm: mm(h.tieRodZM),
    lateralZMm: mm(a.lateralZMm / 1000 + to.wheelCentreZM - from.wheelCentreZM),
  };
}

/** Heights are kept in micrometres, and a tyre changed there and back may leave one. @source suspension/numerics */
export const SAME_MM = 0.002;

type HeightKey = keyof ReturnType<typeof heightsOnTyre>;
/** The heights that move together: the lower arm's pivot follows its ball joint where the rim stops that. */
const HEIGHT_GROUPS: readonly (readonly HeightKey[])[] = [['lowerPivotZMm', 'lowerBallZMm'], ['upperBallZMm'], ['tieRodZMm'], ['lateralZMm']];

/**
 * The heights of an axle that is given another tyre in the panel. Points still at the layout's typical ones go to the
 * typical ones of the new tyre, not on from where a smaller rim had pushed them: a slider dragged over a 13″ rim and
 * back leaves the axle it found. Points the visitor set move with the hub.
 */
export function heightsRefitted(a: AxleParams, end: AxleEnd, tyre: TyreFields): ReturnType<typeof heightsOnTyre> {
  const typical = typicalAxle(a.layout, end);
  const was = heightsOnTyre(typical, a);
  const now = heightsOnTyre(typical, tyre);
  const out = heightsOnTyre(a, tyre);
  for (const group of HEIGHT_GROUPS) {
    if (group.every((key) => Math.abs(a[key] - was[key]) <= SAME_MM)) for (const key of group) out[key] = now[key];
  }
  return out;
}

/** The axle on another tyre: the same axle, standing higher or lower on it. */
export function onTyre(a: AxleParams, tyre: TyreFields): AxleParams {
  const { tyreWidthMm, tyreAspect, rimIn } = tyre;
  if (tyreWidthMm === a.tyreWidthMm && tyreAspect === a.tyreAspect && rimIn === a.rimIn) return a;
  return { ...a, tyreWidthMm, tyreAspect, rimIn, ...heightsOnTyre(a, tyre) };
}

/** Whether two axles stand on the same tyre size. */
export const sameTyre = (a: TyreFields, b: TyreFields): boolean =>
  a.tyreWidthMm === b.tyreWidthMm && a.tyreAspect === b.tyreAspect && a.rimIn === b.rimIn;

/** A layout's own typical geometry (layoutDefaults without the unsprung mass) on tyre `tyre`. */
export function typicalGeometryOn(layout: DesignLayout, end: AxleEnd, tyre: TyreFields): Partial<AxleParams> {
  const { unsprungKg: _unsprung, ...geometry } = layoutDefaults(layout, end);
  const fitted = onTyre(typicalAxle(layout, end), tyre);
  return Object.fromEntries((Object.keys(geometry) as AxleKey[]).map((key) => [key, fitted[key]])) as Partial<AxleParams>;
}

/** An axle of `layout`, typical but for `own`, its typical heights set on the tyre `own` gives it. */
export function typicalAxleWith(layout: DesignLayout, end: AxleEnd, own: Partial<AxleParams>): AxleParams {
  const typical = typicalAxle(layout, end);
  return { ...onTyre(typical, { ...typical, ...own }), ...own };
}
