// What the body shell (src/scene/car/body-shell.ts) draws a lap's car from. A car of the overview has it all in its
// record. For the others this fills in what the record lacks from what every record has, the wheelbase, the tracks, the
// tyres and the height of the centre of mass: a usual car's height over it, overhangs and glass-house [estimates], and
// an engine bay that only says where the lid is. `simplified` tells the page that such a body is not the car's own shape.

import type { Metres } from '../../shared/units.ts';
import type { CarBody, CarDimensions, CarPackaging, CarRecord } from '../../vehicle/car.ts';
import { carPoint, cgHeightM } from '../../vehicle/car.ts';
import { parseTyreSize } from '../../vehicle/tyre-size.ts';
import type { ShellCar } from '../car/body-shell.ts';

/** The car a lap needs drawn: any record, with its engine's place where there is an engine. */
export type AttackCar = CarBody & Partial<Pick<CarRecord, 'mount' | 'packaging'>>;

export interface LapShell {
  car: ShellCar;
  /** The record has no dimensions of its own. */
  simplified: boolean;
}

/**
 * The height over that of the centre of mass: 2.56 to 2.81 on the site's cars that have both, sports cars and off-roaders
 * alike (in rolling radii they run from 3.7 to 5.9). The overhangs and the rest are a usual car's, m.
 */
const USUAL = { heightOverCg: 2.7, frontOverhangM: 0.84, rearOverhangM: 0.88, clearanceM: 0.13, besideTyresM: 0.04 } as const;
/** The side profile: heights as shares of the car's, places back from the front axle and ahead of the rear one, m. */
const PROFILE = { bonnet: 0.56, cowl: 0.72, cowlBehindM: 0.45, roofBehindM: 1.15, roofAheadOfRearM: 0.35 } as const;

function usualDimensions(car: AttackCar): CarDimensions {
  const { wheelbaseM, trackFrontM, trackRearM } = car.body;
  const heightM = USUAL.heightOverCg * cgHeightM(car);
  const front = trackFrontM + parseTyreSize(car.tyre.size).widthMm / 1000;
  const rear = trackRearM + parseTyreSize(car.tyre.sizeRear ?? car.tyre.size).widthMm / 1000;
  return {
    lengthM: (USUAL.frontOverhangM + wheelbaseM + USUAL.rearOverhangM) as Metres,
    widthM: (Math.max(front, rear) + USUAL.besideTyresM) as Metres,
    heightM: heightM as Metres,
    frontOverhangM: USUAL.frontOverhangM as Metres,
    rearOverhangM: USUAL.rearOverhangM as Metres,
    groundClearanceM: USUAL.clearanceM as Metres,
    shape: 'coupe',
    profile: {
      bonnetFront: [(USUAL.frontOverhangM - 0.1) as Metres, (PROFILE.bonnet * heightM) as Metres],
      cowl: [(-PROFILE.cowlBehindM) as Metres, (PROFILE.cowl * heightM) as Metres],
      roofX: [(-PROFILE.roofBehindM) as Metres, (-wheelbaseM + PROFILE.roofAheadOfRearM) as Metres],
    },
  };
}

/** A bay under the bonnet or the rear deck, low enough to leave the body's top line alone. */
function usualBay(d: CarDimensions, wheelbaseM: number, ahead: boolean): CarPackaging['bay'] {
  const top = 0.5 * d.heightM;
  const halfY = 0.3 * d.widthM;
  return ahead
    ? { min: carPoint((d.profile.cowl[0] + 0.15) as Metres, (-halfY) as Metres, d.groundClearanceM), max: carPoint((d.frontOverhangM - 0.2) as Metres, halfY as Metres, top as Metres) }
    : { min: carPoint((-(wheelbaseM + d.rearOverhangM) + 0.2) as Metres, (-halfY) as Metres, d.groundClearanceM), max: carPoint((-wheelbaseM + 0.45) as Metres, halfY as Metres, top as Metres) };
}

export function lapShell(car: AttackCar): LapShell {
  const position = car.mount?.position ?? 'front';
  const dimensions = car.dimensions ?? usualDimensions(car);
  const bay = car.packaging?.bay ?? usualBay(dimensions, car.body.wheelbaseM, position === 'front');
  return { car: { id: car.id, body: car.body, mount: { position }, dimensions, packaging: { bay } }, simplified: !car.dimensions };
}
