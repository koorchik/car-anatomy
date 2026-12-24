// Road surfaces as a share of the dry friction of the same tyre, per wheel (the differential page puts the left and
// the right wheels on different ones). Estimates [T]: textbook shares, docs/vehicle-model.md.
//
// Loose gravel is the odd one: its friction is a third of a dry road's, and a wheel that slides ploughs a wedge of stones in
// front of itself (SURFACE_PLOUGH), so locked wheels stop shorter there than an anti-lock. The brakes offer all
// five roads. The pages that put a car on a road to drive away, and the bend that compares the types of tyre, offer the
// four of ROAD_SURFACE_IDS: every type has the same friction on gravel, and the wedge holds only along the wheel.
//
// They mean a car shod for the weather, for whoever asks no type of tyre: 0.3 on snow is a winter tyre, where a summer
// one has 0.16. Whoever knows the type takes surfaceShare of src/tyres/grip.ts instead.

export type SurfaceId = 'dry' | 'wet' | 'snow' | 'ice' | 'gravel';

/** @source vehicle/surface-shares */
export const SURFACE_MU: Readonly<Record<SurfaceId, number>> = { dry: 1, wet: 0.7, snow: 0.3, ice: 0.1, gravel: 0.34 };

export const SURFACE_IDS: readonly SurfaceId[] = ['dry', 'wet', 'snow', 'ice', 'gravel'];

/** The hard roads, without the gravel. */
export type RoadSurfaceId = Exclude<SurfaceId, 'gravel'>;
export const ROAD_SURFACE_IDS: readonly RoadSurfaceId[] = ['dry', 'wet', 'snow', 'ice'];

/**
 * What a wheel ploughs up, over its load, when all of its patch slides (stepTyre's last parameter). One number for every
 * car, fitted together with the share of gravel above, so that the catalogue's cars stop there on 0.41 with an anti-lock
 * and on 0.51 with locked wheels, 27 % sooner (NHTSA, SAE 1999-01-1287, the middle of its nine cars);
 * tests/tyre-gravel.test.ts holds it there.
 * @source vehicle/gravel-wedge
 */
export const SURFACE_PLOUGH: Readonly<Record<SurfaceId, number>> = { dry: 0, wet: 0, snow: 0, ice: 0, gravel: 0.27 };
