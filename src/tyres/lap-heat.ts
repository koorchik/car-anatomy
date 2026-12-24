// The state of the rubber on a lap (docs/tyre-model.md): what the tyres of each axle hold at every sample of the track,
// over their own friction, laid over any grip model of simulateLap. The share goes to the model that knows the axles and
// not to the limits it gives back: a limit is a sum over two axles, and a cap that has nothing to do with the rubber (a
// brake that fades) may be in it already. So the order of the wrappers makes no difference.

import type { AxleGripModel } from '../vehicle/lap.ts';

/** Friction of an axle's tyres over their own, a number a track sample. */
export interface AxleShares {
  readonly front: Float64Array;
  readonly rear: Float64Array;
}

/** One share all round the lap. */
export const evenShares = (samples: number, share: number): AxleShares => ({ front: new Float64Array(samples).fill(share), rear: new Float64Array(samples).fill(share) });

/** `grip` on tyres that hold `shares` of their friction; shares of 1 give its lap to the bit. */
export function withTyreHeat(grip: AxleGripModel, shares: AxleShares): AxleGripModel {
  // What a wrapper outside this one asks: another set of shares, a wet road.
  let front = 1;
  let rear = 1;
  return {
    ...grip,
    friction(f: number, r: number): void {
      front = f;
      rear = r;
    },
    at(sample: number): void {
      grip.friction(front * shares.front[sample]!, rear * shares.rear[sample]!);
      grip.at?.(sample);
    },
  };
}
