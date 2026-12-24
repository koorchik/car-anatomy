// The pair page's two scenes on the move without the page (stage W8): the runs each asks for and the pair of tyres a
// third run swaps. Both cars get the same road, the same driver and the same pedal, each on its own driveline; the only
// thing of a request that differs is the car. The tests run the same requests in Node.

import { carById } from '../../../data/cars.ts';
import { cgHeightOf } from '../../../data/drive-layouts.ts';
import { drivelineById } from '../../../data/drivelines.ts';
import { hasK2Car, type K2Request } from '../../../data/k2-car.ts';
import { CORNER_STOCK, cornerRun, type CornerSetup } from '../../../drive-layout/corner.ts';
import type { K2Record } from '../../../drive-layout/k2-record.ts';
import { sharedEndS, gasResult, startResult, START_M, type GasResult, type StartResult } from '../../../drive-layout/pair-motion.ts';
import type { MotionScene } from '../compare-modes.ts';
import type { CarRecord } from '../../../vehicle/car.ts';
import { SURFACE_MU } from '../../../vehicle/surface.ts';
import { tyreFor } from '../../../vehicle/tyre.ts';
import { parseTyreSize } from '../../../vehicle/tyre-size.ts';
import { isCarId, type BodyCarId, type CarId } from '../../../data/ids.ts';
import { KmPerH, type NewtonMetres } from '../../../shared/units.ts';

export type { MotionScene };
export const MOTION_SCENES: readonly MotionScene[] = ['launch', 'corner'];

/** The roads of the slippery start. */
export type StartSurface = 'snow' | 'ice' | 'wet';
export const START_SURFACES: readonly StartSurface[] = ['snow', 'ice', 'wet'];

/** What the visitor sets, for both cars at once. */
export interface MotionSetup {
  readonly surface: StartSurface;
  readonly corner: CornerSetup;
  /** The car with wider tyres behind stands on the other one's, one size all round. */
  readonly alike: boolean;
}
export const MOTION_START: MotionSetup = Object.freeze({ surface: 'snow', corner: CORNER_STOCK, alike: false });

export type PairIds = readonly [CarId, CarId];

/** Whether both cars can be run on the whole car's model. */
export const canMove = (ids: readonly [BodyCarId, BodyCarId]): ids is PairIds => ids.every((id) => isCarId(id) && hasK2Car(id));

export const recordOf = (id: CarId): CarRecord => carById(id)!;

const staggered = ({ tyre }: CarRecord): boolean => tyre.sizeRear !== undefined && tyre.sizeRear !== tyre.size;

/** A tyre narrower than this share of a car's own front one is no tyre to try on it [our choice]: a sports car on an off-roader's would show the tyre alone. */
const FITS_WIDTH = 0.8;

/** Which car of the pair changes its tyres and whose it gets: the one with two sizes the other's one size. Null when neither or both have two, or the other's would not do. */
export function tyreSwap(ids: PairIds): { side: 0 | 1; from: CarId } | null {
  const [a, b] = ids.map((id) => staggered(recordOf(id)));
  if (a === b) return null;
  const side = a ? 0 : 1;
  const [own, other] = [ids[side], ids[1 - side]!].map((id) => parseTyreSize(recordOf(id).tyre.size).widthMm);
  return other! < FITS_WIDTH * own! ? null : { side, from: ids[1 - side]! };
}

/** Both cars' runs, the left car's first, and with a swap that car's once more on the other's tyres. */
export function motionRequests(scene: MotionScene, ids: PairIds, setup: MotionSetup): K2Request[] {
  const mu = scene === 'launch' ? SURFACE_MU[setup.surface] : 1;
  // As the launch of a layout page, but for the speed it ends at: what is compared here is the way.
  const run: K2Request['run'] = scene === 'launch' ? { toKmh: KmPerH(0), toM: START_M } : cornerRun(setup.corner);
  const one = (id: CarId): K2Request => ({ car: id, lane: 'own', sized: true, figures: { cgHeightM: cgHeightOf(recordOf(id)).m }, surfaceMu: [mu, mu, mu, mu], run });
  const swap = tyreSwap(ids);
  return [...ids.map(one), ...(swap ? [{ ...one(ids[swap.side]), tyresOf: swap.from }] : [])];
}

/** The runs of a scene as the page reads them. */
export interface MotionRuns {
  /** Each car as made. */
  readonly made: readonly [K2Record, K2Record];
  /** The car of the swap on the other's tyres; null without one. */
  readonly swapped: K2Record | null;
}
export const motionRuns = (records: readonly K2Record[]): MotionRuns => ({ made: [records[0]!, records[1]!], swapped: records[2] ?? null });

/** The two runs the picture plays. */
export function playedRuns(ids: PairIds, runs: MotionRuns, alike: boolean): readonly [K2Record, K2Record] {
  const swap = tyreSwap(ids);
  if (!alike || !swap || !runs.swapped) return runs.made;
  return swap.side === 0 ? [runs.swapped, runs.made[1]] : [runs.made[0], runs.swapped];
}

/** The most the car's coupling holds, N·m; null for a car without one. */
export function couplingOf(id: CarId): number | null {
  const { link } = drivelineById(id)!;
  return link?.kind === 'coupling' ? link.coupling.maxNm : null;
}

export const startOf = (id: CarId, record: K2Record, surface: StartSurface): StartResult => startResult(record, tyreFor(recordOf(id)).set, SURFACE_MU[surface], couplingOf(id) as NewtonMetres | null);
export const gasOf = (ids: PairIds, runs: readonly K2Record[]): readonly [GasResult, GasResult] => {
  const end = sharedEndS(runs);
  return [gasResult(runs[0]!, couplingOf(ids[0]) as NewtonMetres | null, end), gasResult(runs[1]!, couplingOf(ids[1]) as NewtonMetres | null, end)];
};
