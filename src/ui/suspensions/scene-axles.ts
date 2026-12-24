// The two axles and the shell of a car as the whole-car scenes draw them (roll, pitch, handling), each of which comes in a
// chunk of its own.

import { CARS } from '../../data/cars.ts';
import { CHASSIS_CARS } from '../../data/chassis.ts';
import { DRIVE_CARS } from '../../data/drive-cars.ts';
import { isCarId } from '../../data/ids.ts';
import type { SuspensionCarId } from '../../data/suspension-links.ts';
import { SUSPENSION_PAGES } from '../../data/suspensions.ts';
import { relayGear, type RelayGear } from '../../scene/suspension/relay-linkage.ts';
import type { RollAxle, RollBeamAxle, RollSolidAxle } from '../../scene/suspension/roll-model.ts';
import { solidBar, solidWheel } from '../../scene/suspension/solid-rig-model.ts';
import { carChassis, type CarChassis } from '../../suspension/car-chassis.ts';
import { factorySetup, resolveCorner } from '../../suspension/setup.ts';
import { beamSpec } from '../../suspension-designer/beam-page.ts';
import { axleOf, isSolid, type ChassisDesign } from '../../suspension-designer/design.ts';
import { brakeInboardAt, designCorner, solidSpec } from '../../suspension-designer/page-cars.ts';
import { chassisToSpec } from '../../suspension-designer/to-spec.ts';

/**
 * Whether the axle's 3D has a place for the bar's link (axle-model.ts, barLayout): a strut, a link the spring sits on
 * or that does not steer, or a wishbone. An axle with none of them turns with its bar in the numbers only.
 */
export function barSeat(corner: ReturnType<typeof resolveCorner>): boolean {
  const spec = corner.axle.spec;
  const link = spec.linkage;
  if (link.strut || link.wishbones.length > 0) return true;
  const onId = spec.spring.on ?? link.rods.find((r) => !r.steer)?.id;
  return link.rods.some((r) => r.id === onId);
}

/** A solid axle's tyre as the body slice takes it: the free radius from the size and the section width, m. */
const solidTyre = (a: { rimIn: number; tyreWidthMm: number; tyreAspect: number }): { freeRadiusM: number; widthM: number } => ({
  freeRadiusM: (a.rimIn * 0.0254) / 2 + (a.tyreWidthMm * a.tyreAspect) / 100 / 1000,
  widthM: a.tyreWidthMm / 1000,
});

/** One axle of a whole-car model: its two corners, a twist beam or a solid axle. */
export type SceneAxle = RollAxle | RollBeamAxle | RollSolidAxle;

/** The box and its relay linkage an independent front axle is drawn with, null for a rack. A page car whose front stands
 *  in for one the designer cannot build keeps the rack: the linkage of its own box is not the relay one
 *  (src/suspension-designer/steering-cars.ts, the Beetle). */
export function frontRelay(design: ChassisDesign, carId: SuspensionCarId | null): RelayGear | null {
  if (carId !== null && SUSPENSION_PAGES.some((p) => p.cars.some((c) => c.link.car === carId && c.frontStandIn))) return null;
  const steering = chassisToSpec(design).steering;
  return steering && !steering.beam ? relayGear(steering.gear) : null;
}

/** The two axles of a design as the whole-car models draw them (the roll and the pitch scenes): a twist beam (stage
 *  P6a) or a solid axle (stage P6b) whole, an independent one as its two corners, with
 *  the steering gear of the page car `carId` (frontRelay). */
export function sceneAxles(design: ChassisDesign, carId: SuspensionCarId | null = null): [SceneAxle, SceneAxle] {
  const axle = (end: 'F' | 'R', which: 'front' | 'rear'): SceneAxle => {
    const a = axleOf(design, end);
    if (isSolid(a.layout)) {
      return { which, solid: { spec: solidSpec(design, end), wheel: solidWheel(a), brakeInboard: brakeInboardAt(design, end), bar: solidBar(a) }, tyre: solidTyre(a) };
    }
    if (a.layout === 'twist-beam') {
      const { axle: spec, barMm } = beamSpec(design, end);
      const widthM = a.tyreWidthMm / 1000;
      const freeRadiusM = (a.rimIn * 0.0254) / 2 + (a.tyreWidthMm * a.tyreAspect) / 1e5;
      return { which, beam: { spec, barMm, body: false, wheel: { rimRadiusM: (a.rimIn * 0.0254) / 2, rimWidthM: widthM * 0.85, tyreWidthM: widthM } }, tyre: { freeRadiusM, widthM } };
    }
    const c = designCorner(design, end);
    const corner = resolveCorner(c, factorySetup(c));
    return { which, corner, barMm: barSeat(corner) ? a.barMm : 0, relay: end === 'F' ? frontRelay(design, carId) : null };
  };
  return [axle('F', 'front'), axle('R', 'rear')];
}

/** A real car's glass shell from P7-geom for the whole-car view, where the car has one. */
export function sceneShell(carId: SuspensionCarId | null): CarChassis | null {
  const chassis = isCarId(carId) ? CHASSIS_CARS[carId] : undefined;
  if (!isCarId(carId) || !chassis) return null;
  return carChassis(CARS[carId], chassis, DRIVE_CARS[carId]?.driveline.diffOutputs ?? {}, { typicalJoints: true });
}
