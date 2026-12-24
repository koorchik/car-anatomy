// The tyres of a car in the colours of their tread's temperature (tyres plan, stage T5a), on the scale of the laps
// against the clock and of the gauges beside the scene (heat-colour.ts). It paints the materials the wheels already
// have, so the car draws no more than before; `clear` gives the rubber back.

import * as THREE from 'three';
import type { Celsius } from '../../shared/units.ts';
import type { TyreId } from '../../vehicle/vehicle.ts';
import type { ChassisModel } from '../suspension/chassis-model.ts';
import { thickenGlass } from '../materials.ts';
import { warmRubber } from '../tyres/heat-colour.ts';

/** The X-ray's glass lets nearly all through, colour too: painted, it is this opaque from the front, and gives off this
 * share of the colour. The brake and the rim behind it still show. */
const GLASS = { base: 0.3, light: 1 } as const;

interface Painted {
  readonly material: THREE.MeshStandardMaterial;
  readonly rubber: THREE.Color;
  readonly light: THREE.Color;
}

export class TyreTint {
  /** FL, FR, RL, RR; empty for an axle whose wheels share their materials (AxleModel.tyreMaterials). */
  private readonly wheels: readonly (readonly Painted[])[];

  constructor({ front, rear }: Pick<ChassisModel, 'front' | 'rear'>) {
    this.wheels = [front, rear].flatMap((axle) =>
      ([0, 1] as const).map((side) => (axle.tyreMaterials?.(side) ?? []).map((material) => ({ material, rubber: material.color.clone(), light: material.emissive.clone() }))),
    );
  }

  show(type: TyreId, tread: ArrayLike<number>): void {
    for (let w = 0; w < this.wheels.length; w++) {
      for (const { material, rubber } of this.wheels[w]!) {
        thickenGlass(material, GLASS.base);
        warmRubber(material, rubber, type, tread[w] as Celsius, material.transparent ? GLASS.light : undefined);
      }
    }
  }

  clear(): void {
    for (const wheel of this.wheels) {
      for (const { material, rubber, light } of wheel) {
        thickenGlass(material, null);
        material.color.copy(rubber);
        material.emissive.copy(light);
      }
    }
  }
}
