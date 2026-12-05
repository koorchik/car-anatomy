// How far the overview's camera stands (stage C1d): every car is framed for one sphere, the largest car's body with a
// little room round it, so cars opened one after another show at true size. Framing each car by its own bounds would
// not: a car whose exhaust or wheels reach a little further would be drawn a little smaller.

import * as THREE from 'three';
import { carById } from '../../data/cars.ts';
import { fitBox } from '../../scene/stage.ts';
import { OVERVIEW_CARS } from './overview-cars.ts';

/**
 * How far past its body a car's drawn parts may reach (the wheels' faces, overlays a view hides), as a share. The
 * suspension's toe overlay stands a fixed distance ahead of the front axle, hidden but in the bounds, so on the longest
 * body (the WRX STI, stage C8b) it reaches a little past the 7 % the shorter cars needed.
 */
export const FRAME_ROOM = 1.08;

/** The radius every overview car is framed for, scene units (1 = 100 mm): half the largest body's diagonal, with room. */
export function overviewFrameRadius(): number {
  const halfDiagonal = (id: string): number => {
    const d = carById(id)!.dimensions!;
    return Math.hypot(d.lengthM, d.widthM, d.heightM) / 2;
  };
  return FRAME_ROOM * 10 * Math.max(...OVERVIEW_CARS.map(halfDiagonal));
}

/** The radius the stage frames this car's model by on its own (Stage.fit: its bounds' sphere). */
export const ownFrameRadius = (model: THREE.Object3D): number => fitBox(model).getBoundingSphere(new THREE.Sphere()).radius;

/** Stage's frameScale for a car's model: the one that frames it for the overview's common sphere. */
export const overviewFrameScale = (model: THREE.Object3D): number => overviewFrameRadius() / ownFrameRadius(model);
